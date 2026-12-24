import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LineMessage } from "@/lib/line/client";

/**
 * Who pays for an answer the AI writes in LINE (owner, 2026-12-24: "หักจากกระเป๋าตัวแทน"), from the webhook's event to the
 * wallet. The wallet here is in memory and keeps the database functions' own rules: a hold comes off the balance, a
 * settle or a release ends it once, and a second settle finds nothing.
 */
const wallet = { balance: 0, frozen: false, enabled: true, holds: new Map<string, number>(), entries: [] as { satang: number; cost: number; round: string }[], down: false };
let holdNo = 0;
vi.mock("@/lib/wallet/store", () => ({
  walletSettings: async () => { if (wallet.down) throw new Error("db down"); return { enabled: wallet.enabled, multiplier: 3 }; },
  walletPrices: async () => ({ videoClassic: 500, videoMotion: 800, videoLongClassic: 900, drawStandard: 200, drawSharp: 200, lineAsk: 50 }),
  walletFrozen: async () => wallet.frozen,
  walletStatus: async () => ({ satang: wallet.balance, own: wallet.balance, credit: 0, frozen: wallet.frozen }),
  walletEntries: async () => [],
  holdWallet: async (_a: string, satang: number, round: string) => {
    if (wallet.frozen || wallet.balance < satang) return null;
    wallet.balance -= satang;
    const id = `${round}:${holdNo++}`;
    wallet.holds.set(id, satang);
    return id;
  },
  settleWallet: async (id: string, charge: number, cost: number) => {
    const held = wallet.holds.get(id);
    if (held === undefined) return null;
    wallet.holds.delete(id);
    const took = Math.min(held, charge);
    wallet.balance += held - took;
    wallet.entries.push({ satang: took, cost, round: id.split(":")[0] });
    return took;
  },
  releaseWallet: async (id: string) => { wallet.balance += wallet.holds.get(id) ?? 0; wallet.holds.delete(id); },
}));

const tables: Record<string, Record<string, unknown>[]> = {};
function from(name: string) {
  const rows = (tables[name] ??= []);
  const eq: [string, unknown][] = [];
  let patch: Record<string, unknown> | null = null;
  const q = {
    select: () => q, order: () => q, limit: () => q, is: () => q, neq: () => q, gte: () => q, in: () => q, maybeSingle: () => q,
    eq: (k: string, v: unknown) => { eq.push([k, v]); return q; },
    update: (p: Record<string, unknown>) => { patch = p; return q; },
    insert: async (r: Record<string, unknown>) => { rows.push(r); return { error: null }; },
    then: (ok: (v: unknown) => void) => {
      const hit = rows.filter((r) => eq.every(([k, v]) => r[k] === v));
      if (patch) for (const r of hit) Object.assign(r, patch);
      ok({ data: patch ? null : hit.map((r) => ({ ...r })), error: null });
    },
  };
  return q;
}
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({ from }) }));

let viewer: Record<string, unknown> | null = null;
vi.mock("@/lib/auth/viewer", () => ({ viewerOfAgent: async () => viewer }));
let pass: unknown = { gated: false };
vi.mock("@/lib/members/access", async (orig) => ({ ...(await orig<object>()), memberAccess: async () => pass }));

const sent: LineMessage[][] = [];
let line: "up" | "reply-lost" | "down" = "up";
vi.mock("@/lib/line/client", async (orig) => ({
  ...(await orig<object>()), showLoading: async () => {},
  reply: async (_t: string, m: LineMessage[]) => { if (line !== "up") throw new Error("token lapsed"); sent.push(m); },
  push: async (_u: string, m: LineMessage[]) => { if (line === "down") throw new Error("LINE down"); sent.push(m); },
}));
const session = { messages: [], slots: {}, mutedUntil: null, handedOverAt: null, conversationId: "c" };
const claimed = new Set<string>();
vi.mock("@/lib/chat/session", async (orig) => ({
  ...(await orig<object>()), loadSession: async () => session, saveTurn: async () => {},
  claimEvent: async (_c: string, id: string) => !claimed.has(id) && Boolean(claimed.add(id)),
}));
vi.mock("@/lib/chat/transcript", async (orig) => ({ ...(await orig<object>()), keepTranscript: async () => {}, gathered: async (_c: string, _h: string, text: string) => ({ latest: true, text }) }));
vi.mock("@/lib/chat/record", () => ({ openConversation: async () => "c", record: async () => {}, openLead: async () => {} }));
vi.mock("@/lib/chat/lessons-store", () => ({ loadLessons: async () => [], countLessonHit: () => {} }));
vi.mock("@/lib/chat/intro-store", () => ({ loadIntroPictures: async () => ({}) }));
vi.mock("@/lib/assistant/rate-limit", async (orig) => ({ ...(await orig<object>()), allow: () => true, limiter: () => () => true }));
vi.mock("@/lib/line/owner-alert", () => ({ tryLink: async () => false }));
vi.mock("@/lib/line/settings", () => ({ lineBotEnabled: async () => true }));
const oldBot = vi.fn(async () => ({ messages: [{ text: "คำตอบของบอทเดิม" }], slots: {} }) as unknown);
vi.mock("@/lib/assistant/dispatch", () => ({ answerAny: oldBot }));
vi.mock("@/lib/quote-video/check-input", async (orig) => ({ ...(await orig<object>()), payAndPen: async () => [[], true] }));

const { currentWho } = await import("@/lib/ai/who");
/** what the answering model says: a vouched answer, nothing found, words nobody can vouch for, or a failure */
let writes: "good" | "none" | "made-up" | "fails" = "good";
let about = "ask";
const chat = vi.fn(async (o: { task: string; messages: { content: string }[] }) => {
  const who = currentWho();
  if (o.task === "line-agent-talk-read") {
    if (who) who.spentThb = (who.spentThb ?? 0) + 0.013;
    return { text: JSON.stringify({ about, question: "iHealthy Ultra ไส้เลื่อนรอกี่วัน", plans: ["IHEALTHY"], account: "wallet", say: about === "chat" ? "ยินดีครับ" : "" }) };
  }
  if (writes === "fails") throw new Error("AI off");
  if (who) who.spentThb = (who.spentThb ?? 0) + 0.12;
  const row = o.messages[0].content.split("\n").find((l) => l.startsWith("[") && l.includes("120 วัน"));
  const no = Number(/^\[(\d+)\]/.exec(row ?? "")?.[1]);
  if (writes === "none") return { text: JSON.stringify({ lines: [], reply: "", missing: "ระยะรอคอยไส้เลื่อน" }) };
  return { text: JSON.stringify({ lines: [no], reply: writes === "good" ? "ไส้เลื่อนรอ 120 วันครับ" : "ไส้เลื่อนรอ 45 วันครับ", missing: "" }) };
});
vi.mock("@/lib/ai/client", () => ({ chat: (o: never) => chat(o), withTurnDeadline: async (_ms: number, run: () => Promise<unknown>) => run(), BudgetExceeded: class extends Error {}, TurnTimeout: class extends Error {} }));

process.env.LINE_CHANNEL_SECRET = "secret";
process.env.GATHER_MS = "0";
const { handle } = await import("@/lib/line/conversation");
const { TOLD } = await import("@/lib/line/talk-bill");
let n = 0;
const ASK = "ไส้เลื่อนต้องรอนานไหมครับ ถ้าทำประกันสุขภาพ";
const send = async (text = ASK, id = `e${n++}`) => {
  sent.length = 0;
  await handle({ type: "message", replyToken: "rt", webhookEventId: id, source: { type: "user", userId: "Uon" }, message: { type: "text", text } });
  return sent.flat().map((m) => ("text" in m ? m.text : "altText" in m ? (m as { altText: string }).altText : ""));
};
const tell = () => (tables.ins_audit = [{ id: 1, agent_id: "A1", action: TOLD }]);

beforeEach(() => {
  Object.assign(wallet, { balance: 1000, frozen: false, enabled: true, down: false }); wallet.holds.clear(); wallet.entries.length = 0;
  tables.ins_audit = [];
  tables.ins_agent_line = [{ agent_id: "A1", line_user_id: "Uon", assistant_on: true, quote_draft: null, clip_draft: null }];
  viewer = { kind: "unitos", agentId: "A1", code: "1", name: "สมหญิง", tenantId: "t", tenantSlug: "t", tenantName: "t", trial: false, staff: null };
  pass = { gated: false }; line = "up"; writes = "good"; about = "ask"; chat.mockClear(); oldBot.mockClear();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("an answer about a plan", () => {
  it("the first is free and says what the next will cost", async () => {
    const said = await send();
    expect(said[0]).toContain("120 วัน");
    expect(said[1]).toContain("คำตอบละ 0.50 บาท");
    expect(wallet).toMatchObject({ balance: 1000, entries: [] });
    expect(tables.ins_audit).toMatchObject([{ agent_id: "A1", action: TOLD }]);
  });
  it("after that takes the price once, with the answer's own cost beside it", async () => {
    tell();
    expect(await send()).toEqual(["ไส้เลื่อนรอ 120 วันครับ"]);
    expect(wallet.balance).toBe(950);
    expect(wallet.entries).toMatchObject([{ satang: 50, round: "line-ask" }]);
    // the reading before it (0.013) is the owner's
    expect(wallet.entries[0].cost).toBeCloseTo(0.12, 6);
    expect(wallet.holds.size).toBe(0);
  });
  it("the same message sent again by LINE is not answered or charged again", async () => {
    tell();
    await send(ASK, "same");
    expect(await send(ASK, "same")).toEqual([]);
    expect(wallet.entries).toHaveLength(1);
    expect(wallet.balance).toBe(950);
  });
  it("the same message arriving twice at once is charged once", async () => {
    tell();
    await Promise.all([send(ASK, "twin"), send(ASK, "twin")]);
    expect(wallet.entries).toHaveLength(1);
  });
  it("a reply token that lapsed is pushed instead, and charged once", async () => {
    tell(); line = "reply-lost";
    expect(await send()).toHaveLength(1);
    expect(wallet).toMatchObject({ balance: 950 });
    expect(wallet.entries).toHaveLength(1);
  });
  it("one that never reached the chat gives the money back", async () => {
    tell(); line = "down";
    await send().catch(() => undefined);
    expect(wallet).toMatchObject({ balance: 1000, entries: [] });
    expect(wallet.holds.size).toBe(0);
  });
  it("a first answer that never arrived has told nobody the price", async () => {
    line = "down";
    await send().catch(() => undefined);
    expect(tables.ins_audit).toEqual([]);
  });
});

describe("what is not charged", () => {
  it.each(["none", "made-up", "fails"] as const)("an answer the AI could not write (%s)", async (w) => {
    tell(); writes = w;
    expect((await send()).length).toBeGreaterThan(0);
    expect(wallet).toMatchObject({ balance: 1000, entries: [] });
    expect(wallet.holds.size).toBe(0);
  });
  it("a premium, small talk and the balance, with an empty wallet too", async () => {
    tell(); wallet.balance = 0;
    expect((await send("หญิง 35 สุขภาพ งบเดือนละสามพัน"))[0]).toContain("2,151");
    about = "chat"; expect((await send("ขอบคุณมากเลยครับวันนี้ช่วยได้เยอะ"))[0]).toContain("ยินดี");
    about = "account"; expect((await send("ตอนนี้ผมเหลือเงินอยู่เท่าไหร่ครับ"))[0]).toContain("เหลือ 0 บาท");
    expect(wallet.entries).toEqual([]);
  });
  it("the owner, and an agent given ใช้ฟรี", async () => {
    viewer = { ...viewer, freeUse: true }; wallet.balance = 0;
    expect(await send()).toEqual(["ไส้เลื่อนรอ 120 วันครับ"]);
    expect(wallet.entries).toEqual([]);
  });
});

describe("a wallet that cannot pay", () => {
  const answersAsked = () => chat.mock.calls.filter(([o]) => o.task === "line-agent-talk-answer").length;
  it("empty: says the price and what is still free, and no answer is written", async () => {
    tell(); wallet.balance = 49;
    const said = await send();
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(/เงินในกระเป๋าไม่พอ.*0\.50 บาท[\s\S]*ฟรีเหมือนเดิม/);
    expect(answersAsked()).toBe(0);
    expect(oldBot).not.toHaveBeenCalled();
    expect(wallet.balance).toBe(49);
  });
  it("two questions at once with money for one: one is paid, one is refused, never below zero", async () => {
    tell(); wallet.balance = 50;
    await Promise.all([send(ASK, "a1"), send(ASK, "a2")]);
    expect(wallet.balance).toBe(0);
    expect(wallet.entries).toHaveLength(1);
  });
  it.each([
    ["frozen", () => { wallet.frozen = true; }, "ถูกพัก"],
    ["unreadable", () => { wallet.down = true; }, "เช็กยอดเงินไม่ได้"],
    ["switched off", () => { wallet.enabled = false; }, "ปิดอยู่"],
    ["a member whose pass ran out", () => { pass = { gated: true, state: { status: "expired" } }; }, "สมาชิกหมดอายุ"],
  ] as const)("%s: refused, not answered unpaid", async (_n, set, words) => {
    tell(); set();
    expect((await send())[0]).toContain(words);
    expect(answersAsked()).toBe(0);
    expect(wallet.entries).toEqual([]);
  });
});
