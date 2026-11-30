import { afterEach, describe, expect, it, vi } from "vitest";
import { pageVideoState, postPageVideo, postReel, reelLink, reelState, PublishError } from "@/lib/facebook/publish";

/** Graph and rupload as a script of answers, in call order; every request is kept to look at. */
function graph(answers: { status?: number; body: unknown }[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const a = answers.shift() ?? { status: 500, body: {} };
    return new Response(typeof a.body === "string" ? a.body : JSON.stringify(a.body), { status: a.status ?? 200 });
  }));
  return calls;
}
const form = (init: RequestInit) => Object.fromEntries((init.body as FormData).entries());
afterEach(() => vi.unstubAllGlobals());

const opts = { pageId: "105", token: "t", fileUrl: "https://x.supabase.co/storage/v1/object/sign/content-video/a/b.mp4?token=s", caption: "แคปชัน" };

describe("postReel", () => {
  it("starts, hands Facebook the file's link, and finishes as published", async () => {
    const calls = graph([{ body: { video_id: "v1", upload_url: "u" } }, { body: { success: true } }, { body: { success: true } }]);
    expect(await postReel(opts)).toEqual({ id: "v1" });
    expect(calls[0].url).toBe("https://graph.facebook.com/v23.0/105/video_reels");
    expect(form(calls[0].init)).toMatchObject({ upload_phase: "start" });
    expect(calls[1].url).toBe("https://rupload.facebook.com/video-upload/v23.0/v1");
    expect(calls[1].init.headers).toMatchObject({ Authorization: "OAuth t", file_url: opts.fileUrl });
    expect(form(calls[2].init)).toMatchObject({ upload_phase: "finish", video_id: "v1", video_state: "PUBLISHED", description: "แคปชัน" });
  });

  it("holds it for a time as SCHEDULED, in Unix seconds", async () => {
    const calls = graph([{ body: { video_id: "v1" } }, { body: { success: true } }, { body: { success: true } }]);
    const at = new Date("2026-10-03T12:30:00Z");
    await postReel({ ...opts, at });
    expect(form(calls[2].init)).toMatchObject({ video_state: "SCHEDULED", scheduled_publish_time: String(at.getTime() / 1000) });
  });

  it("before finish nothing is on the Page: a refusal there is sure, whatever came back", async () => {
    graph([{ status: 400, body: { error: { code: 100, message: "bad" } } }]);
    await expect(postReel(opts)).rejects.toMatchObject({ unsure: false });
    graph([{ body: { video_id: "v1" } }, { status: 502, body: "<html>bad gateway</html>" }]);
    await expect(postReel(opts)).rejects.toMatchObject({ unsure: false });
    graph([{ body: {} }]);
    await expect(postReel(opts)).rejects.toMatchObject({ unsure: false });
  });

  it("a finish Graph explained is sure; one it did not answer is not", async () => {
    graph([{ body: { video_id: "v1" } }, { body: { success: true } }, { status: 400, body: { error: { code: 368, message: "blocked" } } }]);
    await expect(postReel(opts)).rejects.toMatchObject({ unsure: false, code: 368 });
    graph([{ body: { video_id: "v1" } }, { body: { success: true } }, { status: 502, body: "<html/>" }]);
    await expect(postReel(opts)).rejects.toMatchObject({ unsure: true });
    graph([{ body: { video_id: "v1" } }, { body: { success: true } }, { body: {} }]);
    await expect(postReel(opts)).rejects.toBeInstanceOf(PublishError);
  });

  it("network failure at start is sure — nothing on the Page yet", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("Connection reset");
    }));
    await expect(postReel(opts)).rejects.toMatchObject({ unsure: false, message: expect.stringContaining("ติดต่อ Facebook") });
  });

  it("network failure at rupload is sure — file upload before finish", async () => {
    let callCount = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      callCount++;
      if (callCount === 1) return new Response(JSON.stringify({ video_id: "v1" }));
      if (url.includes("rupload")) throw new Error("Connection reset");
      return new Response(JSON.stringify({ success: true }));
    }));
    await expect(postReel(opts)).rejects.toMatchObject({ unsure: false, message: expect.stringContaining("ดึงไฟล์") });
  });

  it("network failure at finish is unsure — may have uploaded", async () => {
    let callCount = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      callCount++;
      if (callCount === 1) return new Response(JSON.stringify({ video_id: "v1" }));
      if (callCount === 2) return new Response(JSON.stringify({ success: true }));
      throw new TypeError("fetch failed");
    }));
    await expect(postReel(opts)).rejects.toMatchObject({ unsure: true, message: expect.stringContaining("ตอบกลับไม่ชัด") });
  });
});

describe("reelState", () => {
  it("reads published, a failure, and anything still on its way", async () => {
    graph([{ body: { status: { video_status: "ready", publishing_phase: { status: "complete", publish_status: "published" } } } }]);
    expect(await reelState("v1", "t")).toBe("published");
    graph([{ body: { status: { video_status: "error" } } }]);
    expect(await reelState("v1", "t")).toBe("failed");
    graph([{ body: { status: { video_status: "upload_failed" } } }]);
    expect(await reelState("v1", "t")).toBe("failed");
    graph([{ body: { status: { video_status: "ready", processing_phase: { status: "error" } } } }]);
    expect(await reelState("v1", "t")).toBe("failed");
    graph([{ body: { status: { video_status: "processing", publishing_phase: { publish_status: "scheduled" } } } }]);
    expect(await reelState("v1", "t")).toBe("unknown");
  });
  it("throws on a Graph error — not evidence of anything", async () => {
    graph([{ status: 400, body: { error: { code: 190, message: "expired" } } }]);
    await expect(reelState("v1", "t")).rejects.toBeInstanceOf(PublishError);
  });
});

describe("postPageVideo", () => {
  it("schedules the original file as a Page video and keeps the returned id", async () => {
    const calls = graph([{ body: { id: "987" } }]);
    const at = new Date("2026-12-01T12:30:00Z");
    expect(await postPageVideo({ ...opts, at })).toEqual({ id: "987" });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://graph-video.facebook.com/v23.0/105/videos");
    expect(calls[0].init.headers).toEqual({ Authorization: "Bearer t" });
    expect(form(calls[0].init)).toEqual({
      file_url: opts.fileUrl, description: opts.caption, published: "false",
      unpublished_content_type: "SCHEDULED", scheduled_publish_time: String(at.getTime() / 1000),
    });
  });

  it("publishes immediately only when no time was requested", async () => {
    const calls = graph([{ body: { id: "987" } }]);
    await postPageVideo(opts);
    expect(form(calls[0].init)).toEqual({ file_url: opts.fileUrl, description: opts.caption, published: "true" });
  });

  it("distinguishes a Graph rejection from an ambiguous result, to avoid double posting", async () => {
    graph([{ status: 400, body: { error: { code: 389, message: "cannot read file" } } }]);
    await expect(postPageVideo(opts)).rejects.toMatchObject({ unsure: false, code: 389 });
    graph([{ status: 502, body: "<html/>" }]);
    await expect(postPageVideo(opts)).rejects.toMatchObject({ unsure: true });
    graph([{ body: {} }]);
    await expect(postPageVideo(opts)).rejects.toMatchObject({ unsure: true });
  });
});

it("checks that a Page video's encoding and publication are complete", async () => {
  const calls = graph([
    { body: { status: { video_status: "ready" }, published: false } },
    { body: { status: { video_status: "processing" }, published: true } },
    { body: { status: { video_status: "ready", publishing_phase: { publish_status: "scheduled" } }, published: true } },
    { body: { status: { video_status: "ready" }, published: true } },
    { body: { status: { video_status: "error" }, published: true } },
  ]);
  await expect(pageVideoState("987", "t")).resolves.toBe("unknown");
  await expect(pageVideoState("987", "t")).resolves.toBe("unknown");
  await expect(pageVideoState("987", "t")).resolves.toBe("unknown");
  await expect(pageVideoState("987", "t")).resolves.toBe("published");
  await expect(pageVideoState("987", "t")).resolves.toBe("failed");
  expect(calls[0].url).toBe("https://graph.facebook.com/v23.0/987?fields=status,published");
});

it("links a Reel by its video id", () => {
  expect(reelLink("v1")).toBe("https://www.facebook.com/reel/v1");
});
