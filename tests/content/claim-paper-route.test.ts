import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** The paper route on old Ads Studio claim ads: the owner's to see, and frozen (studio removed 2026-12-22). */

const run = vi.hoisted(() => ({ claimPaper: vi.fn(), checkPaper: vi.fn() }));
vi.mock("@/lib/content/claim-run", () => run);
const who = vi.hoisted(() => ({ role: "owner" as "owner" | "agent" | null }));
vi.mock("@/lib/auth/viewer", () => ({
  refuseUnless: vi.fn(async (perm?: string) => {
    if (!who.role) return Response.json({ ok: false }, { status: 401 });
    if (perm === "owner" && who.role !== "owner") return Response.json({ ok: false }, { status: 403 });
    return null;
  }),
}));
const store = vi.hoisted(() => ({ getContent: vi.fn() }));
vi.mock("@/lib/content/store", () => store);
const { GET, POST } = await import("@/app/api/content-claim/paper/route");

const ID = "11111111-1111-1111-1111-111111111111";
const get = () => GET(new NextRequest(`http://localhost/api/content-claim/paper?id=${ID}&i=0`));
const post = () => {
  const form = new FormData();
  form.set("id", ID);
  return POST(new NextRequest("http://localhost/api/content-claim/paper", { method: "POST", body: form }));
};

beforeEach(() => {
  vi.clearAllMocks();
  who.role = "owner";
  store.getContent.mockResolvedValue({ id: ID, format: "ad", campaignId: "C1" });
  run.claimPaper.mockResolvedValue({ bytes: Buffer.from([1]), mimeType: "image/png", ratio: 1 });
  run.checkPaper.mockResolvedValue({ ok: true });
});

describe("an old claim ad's papers", () => {
  it("are the owner's alone", async () => {
    who.role = "agent";
    expect((await get()).status).toBe(403);
    expect((await post()).status).toBe(403);
    expect(run.claimPaper).not.toHaveBeenCalled();
    expect(run.checkPaper).not.toHaveBeenCalled();
  });

  it("are shown to the owner but no longer changed, with or without its campaign", async () => {
    for (const campaignId of ["C1", null]) {
      store.getContent.mockResolvedValue({ id: ID, format: "ad", campaignId });
      expect((await get()).status).toBe(200);
      expect((await post()).status).toBe(409);
    }
    expect(run.checkPaper).not.toHaveBeenCalled();
  });

  it("are refused when the piece cannot be looked up", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    store.getContent.mockRejectedValue(new Error("db down"));
    expect((await get()).status).toBe(500);
    expect((await post()).status).toBe(500);
    expect(run.claimPaper).not.toHaveBeenCalled();
    expect(run.checkPaper).not.toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("an organic claim piece's papers", () => {
  it("stay as they were: any signed-in viewer", async () => {
    store.getContent.mockResolvedValue({ id: ID, format: "post", campaignId: null });
    who.role = "agent";
    expect((await get()).status).toBe(200);
    expect((await post()).status).toBe(200);
  });
});
