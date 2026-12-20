import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * ใช้ฟรี ไม่หักเครดิต (owner chose ก, 2026-12-20, mockup https://claude.ai/artifact/Xk2SojrZdPKeyLwAnz7q4W):
 * an agent on /admin/team's list whose Studio AI is never charged, and who has nothing else of the owner's.
 */
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), cache: <T,>(f: T) => f }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const session = vi.hoisted(() => ({ value: null as null | { agentId: string; issuedAt: number } }));
vi.mock("@/lib/auth/session", () => ({ readSession: async () => session.value }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc: async () => ({ data: [], error: null }) }) }));
vi.mock("@/lib/supabase/admin", async () => {
  const { db } = await import("../helpers/fake-db");
  return { supabaseAdmin: () => db.client };
});
const wallet = vi.hoisted(() => ({
  walletSettings: vi.fn(), walletPrices: vi.fn(), holdWallet: vi.fn(), walletFrozen: vi.fn(), balanceSatang: vi.fn(),
  releaseWallet: vi.fn(), settleWallet: vi.fn(), openTopUp: vi.fn(), topUpState: vi.fn(),
}));
vi.mock("@/lib/wallet/store", () => wallet);

import { db, has } from "../helpers/fake-db";
const { can, paysNothing } = await import("@/lib/auth/access");
const { getViewer, viewerOfAgent } = await import("@/lib/auth/viewer");
const { allowanceOf, takeRound } = await import("@/lib/auth/quota");
const { costView } = await import("@/lib/quote-video/make");
const { orderCost } = await import("@/lib/line/clip-order-run");
const { closedFor } = await import("@/lib/switches/store");
const { startTopUp } = await import("@/app/studio/wallet/actions");
const { setSpecialFree } = await import("@/app/admin/team/special-actions");
const { costLine } = await import("@/app/studio/quote-video/QuoteVideoBoard");
const { totalLine } = await import("@/lib/prompt-story/total");
const { roundsNote, moneyLeft, FREE_USE } = await import("@/lib/wallet/note");
const { DEFAULT_PRICES } = await import("@/lib/wallet/prices");

const AGENT = {
  id: "a1", agent_code: "086678", name: "ตัวแทน", role: "manager", is_admin: true, member_tier: "premium",
  membership_expires_at: null, created_at: "2026-01-01T00:00:00Z",
  tenant: { id: "t1", slug: "83g", name: "83G", status: "active", config: null, key_epoch: null },
};
const free = async () => (await viewerOfAgent("a1"))!;

beforeEach(() => {
  vi.clearAllMocks();
  db.reset();
  db.on("agents", { data: AGENT });
  db.on("ins_special_access", { data: { agent_id: "a1", free_use: true } });
  session.value = { agentId: "a1", issuedAt: Date.now() };
});

describe("who has ใช้ฟรี", () => {
  it("marks the agent in the app and in their LINE chat alike", async () => {
    expect((await getViewer())?.freeUse).toBe(true);
    expect((await free()).freeUse).toBe(true);
  });

  it("leaves everybody else as they were: not on the list, switched off, or unreadable", async () => {
    db.on("ins_special_access", { data: null });
    expect(await getViewer()).not.toHaveProperty("freeUse");
    db.on("ins_special_access", { data: { agent_id: "a1", free_use: false } });
    expect(await getViewer()).not.toHaveProperty("freeUse");
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    db.on("ins_special_access", { error: { message: "timeout" } });
    const v = await getViewer();
    said.mockRestore();
    expect(v?.agentId).toBe("a1");
    expect(v).not.toHaveProperty("freeUse");
  });

  it("gives none of the owner's rights", async () => {
    const v = await free();
    expect(paysNothing(v)).toBe(true);
    for (const perm of ["owner", "publish", "connect", "admin", "backoffice"] as const) expect(can(v, perm)).toBe(false);
  });

  it("keeps a tool that is switched off closed to them", async () => {
    db.on("ins_ai_settings", { data: { feature_switches: { thumbnail: { off: true, message: "ปิดปรับปรุง" } } } });
    expect(await closedFor(await free(), "thumbnail")).not.toBeNull();
  });
});

describe("nothing is charged", () => {
  it("starts a round with no hold and no count", async () => {
    const v = await free();
    expect(await takeRound(v, "ai-draw")).toEqual({ ok: true, paidBy: "staff", agentId: "a1" });
    expect(await allowanceOf(v)).toEqual({ limit: null, used: 0 });
    expect(wallet.holdWallet).not.toHaveBeenCalled();
    expect(db.log.some((l) => l.table === "rpc:ins_take_free_round")).toBe(false);
  });

  it("makes a clip free, and the LINE order says so", async () => {
    const v = await free();
    expect(await costView(v)).toEqual({ kind: "staff", freeUse: true });
    expect(await orderCost(v, {} as never)).toEqual({ ok: true, line: "ไม่ตัดเงิน (บัญชีนี้ใช้ฟรี)", price: "" });
    expect(wallet.balanceSatang).not.toHaveBeenCalled();
  });

  it("takes no top-up", async () => {
    expect(await startTopUp(100)).toEqual({ ok: false, error: "บัญชีนี้ใช้ฟรี ไม่ต้องเติมเงินครับ" });
    expect(wallet.openTopUp).not.toHaveBeenCalled();
  });
});

describe("what the buttons say", () => {
  it("says บัญชีนี้ใช้ฟรี, never เจ้าของใช้ฟรี", () => {
    expect(costLine({ kind: "staff", freeUse: true }, "videoClassic")).toEqual({ text: FREE_USE, blocked: false, topUp: false });
    expect(totalLine({ scenes: 5, painter: "standard" as never, prices: DEFAULT_PRICES, kind: "staff", freeUse: true })).toEqual({ text: FREE_USE, baht: "0" });
    expect(roundsNote({ used: 0, limit: 0, free: true }, "2.0")).toEqual({ text: FREE_USE, topUp: false });
  });

  it("still reckons with the content ceiling, which the server holds them to", () => {
    expect(moneyLeft({ cap: 100, spent: 40, rounds: { used: 0, limit: 0, free: true } })).toBe(60);
  });
});

describe("the switch on /admin/team", () => {
  it("is the Super Admin's alone", async () => {
    await expect(setSpecialFree("a1", true)).rejects.toThrow();
    expect(db.writes("ins_special_access", "update")).toHaveLength(0);
  });

  it("turns it off for the one agent", async () => {
    session.value = { agentId: "s1", issuedAt: Date.now() };
    db.on("agents", { data: null });
    db.on("ins_special_access", (steps) => ({ data: steps.some((s) => s.method === "update") ? [{ agent_id: "a1" }] : null }));
    db.on("ins_super_admins", { data: { id: "s1", email: "s@x.co", name: "S", revoked_at: null } });
    expect(await setSpecialFree("a1", false)).toEqual({ ok: true });
    const [write] = db.writes("ins_special_access", "update");
    expect(write.find((s) => s.method === "update")!.args[0]).toMatchObject({ free_use: false });
    expect(has(write, "eq", "agent_id", "a1")).toBe(true);
  });
});
