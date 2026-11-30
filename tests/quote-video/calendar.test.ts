import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VideoRow } from "@/lib/quote-video/rows";

const mock = vi.hoisted(() => ({
  download: vi.fn(), upload: vi.fn(), saveContent: vi.fn(), saveOutputIf: vi.fn(),
  videoOf: vi.fn(), requireStaff: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({ storage: { from: () => ({ download: mock.download, upload: mock.upload }) } }),
}));
vi.mock("@/lib/content/store", () => ({ saveContent: mock.saveContent, saveOutputIf: mock.saveOutputIf }));
vi.mock("@/lib/auth/pages", () => ({ myPages: async () => [{ pageId: "page" }] }));
vi.mock("@/lib/auth/viewer", () => ({ requireStaff: mock.requireStaff }));
vi.mock("@/lib/quote-video/make", async (original) => ({
  ...(await original<typeof import("@/lib/quote-video/make")>()), videoOf: mock.videoOf,
}));

const { addToCalendar } = await import("@/app/studio/quote-video/actions");
const at = "2026-11-30T12:00:00Z";
const row: VideoRow = {
  id: "clip", agent_id: "owner", created_at: at, updated_at: at, customer_name: "",
  input: {
    product: "FREESTORY", brief: "โจทย์", title: "คลิป", caption: "", scenes: [],
    style: "paper", size: "portrait", narrator: "F", painter: "standard", faces: { narrator: "w26" },
  },
  status: "done", job: null, video_path: "clip/video.mp4", duration_sec: 103, error: null,
  paid_by: null, hold_id: null, held_satang: null, multiplier: null, cost_thb: 0, charged_satang: null, progress: null,
};
const file = new Uint8Array([1, 2, 3]);

beforeEach(() => {
  vi.clearAllMocks();
  mock.requireStaff.mockResolvedValue({ agentId: "owner" });
  mock.download.mockResolvedValue({ data: new Blob([file]) });
  mock.upload.mockResolvedValue({ error: null });
  mock.saveContent.mockImplementation(async ({ output }) => ({ id: "piece", output }));
  mock.saveOutputIf.mockResolvedValue({ id: "piece" });
});

describe("a finished Studio clip added to the Page calendar", () => {
  it.each([92, 103])("keeps the original file and records the Page Video route at %i seconds", async (duration_sec) => {
    mock.videoOf.mockResolvedValue({ ...row, duration_sec });
    await expect(addToCalendar("clip", "page", "แคปชัน")).resolves.toEqual({ ok: true, pageId: "page" });
    expect(mock.requireStaff).toHaveBeenCalledWith("owner");
    expect(mock.videoOf).toHaveBeenCalledWith("owner", "clip");
    expect(mock.download).toHaveBeenCalledWith(row.video_path);
    expect(mock.upload).toHaveBeenCalledWith(expect.stringMatching(/^piece\/.+\.mp4$/), Buffer.from(file), {
      contentType: "video/mp4", upsert: false,
    });
    expect(mock.saveOutputIf).toHaveBeenCalledWith("piece", expect.objectContaining({
      video: expect.objectContaining({ durationSec: duration_sec, caption: "แคปชัน", facebookFormat: "video" }),
    }), undefined, null);
  });

  it("keeps a 90-second clip on the existing Reel route", async () => {
    mock.videoOf.mockResolvedValue({ ...row, duration_sec: 90 });
    await expect(addToCalendar("clip", "page", "")).resolves.toMatchObject({ ok: true });
    expect(mock.saveOutputIf.mock.calls[0][1].video).not.toHaveProperty("facebookFormat");
  });

  it("still keeps named clips off the Page", async () => {
    mock.videoOf.mockResolvedValue({ ...row, customer_name: "ลูกค้า" });
    await expect(addToCalendar("clip", "page", "")).resolves.toMatchObject({ ok: false });
    expect(mock.download).not.toHaveBeenCalled();
  });
});
