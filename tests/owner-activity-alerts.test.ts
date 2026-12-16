import { describe, expect, it } from "vitest";
import { activityOf, activityText, bangkokTime, noteActivity, RENDER_TASK } from "@/lib/ai/activity-alert";
import { VIDEO_TASK_RENDER } from "@/lib/quote-video/rows";

describe("which AI use is told", () => {
  it("tells a picture, a post, a question and a finished clip", () => {
    expect(activityOf("content-image")?.did).toBe("สร้างรูปภาพด้วย AI");
    expect(activityOf("content-image-look")?.did).toBe("สร้างรูปภาพด้วย AI");
    expect(activityOf("content")?.did).toBe("เขียนโพสต์ด้วย AI");
    expect(activityOf("library")?.did).toBe("ถาม AI");
    expect(activityOf("quote-video-render")?.did).toBe("สร้างวิดีโอเสร็จ");
  });

  it("keeps a clip's steps, the customer bots and the system quiet", () => {
    for (const t of ["quote-video-brief", "quote-video-voice", "quote-video-post", "ad-video-script", "ad-video-photo",
      "prompt-story-picture", "route", "plan_info", "small_talk", "content-image-test", "content-bakeoff", "survey-voice"]) {
      expect(activityOf(t), t).toBeNull();
    }
  });

  it("names the render the way the clip rows write it", () => {
    expect(RENDER_TASK).toBe(VIDEO_TASK_RENDER);
  });
});

describe("the message", () => {
  it("gives the name, what was done and the Thai time, with no link", () => {
    const at = new Date("2026-12-15T04:41:00Z");
    expect(bangkokTime(at)).toBe("11:41");
    expect(activityText("สมชาย", { icon: "🎬", did: "สร้างวิดีโอเสร็จ" }, at)).toBe("🎬 สมชาย สร้างวิดีโอเสร็จ · 11:41 น.");
  });

  it("adds what the round was about on its own line", () => {
    const at = new Date("2026-12-15T04:41:00Z");
    expect(activityText("สมชาย", { icon: "🎬", did: "สร้างวิดีโอเสร็จ" }, at, "วิดีโอนำเสนอ iShield · “93 บาทต่อวัน”"))
      .toBe("🎬 สมชาย สร้างวิดีโอเสร็จ · 11:41 น.\n📌 วิดีโอนำเสนอ iShield · “93 บาทต่อวัน”");
    expect(activityText("สมชาย", { icon: "💬", did: "ถาม AI" }, at, "  ")).not.toContain("📌");
  });
});

describe("once a round", () => {
  it("marks the round before sending, so its later calls stay quiet", async () => {
    const who = { agentId: "a", askId: "r" };
    // no bot token in tests: nothing goes out, but the round is marked
    await noteActivity(who, "content");
    expect((who as { told?: boolean }).told).toBe(true);
    expect(await noteActivity(who, "content-image")).toBe(false);
  });

  it("does not mark a round for a step that is not told", async () => {
    const who = { agentId: "a", askId: "r2" };
    await noteActivity(who, "quote-video-voice");
    expect((who as { told?: boolean }).told).toBeUndefined();
  });

  it("tells nobody's use for a call with no person", async () => {
    expect(await noteActivity(undefined, "content")).toBe(false);
  });
});
