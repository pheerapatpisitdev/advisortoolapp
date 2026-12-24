import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LineMessage } from "@/lib/line/client";

/**
 * ผู้ช่วยในแชท at the webhook itself (src/lib/line/conversation.ts): who gets the new card, and that a customer, an
 * agent it is off for, and an agent ordering a clip are answered exactly as before.
 */
const replies: LineMessage[][] = [];
const kept: { slots: unknown; added: { content: string }[] }[] = [];
const session = { messages: [], slots: { intent: "quote", product: "ishield", age: 40, sex: "F" } as unknown, mutedUntil: null, handedOverAt: null, conversationId: "c" };
const rows: Record<string, unknown>[] = [];
let columns = true;
function from() {
  const tests: ((r: Record<string, unknown>) => boolean)[] = [];
  let patch: Record<string, unknown> | null = null;
  let asked = "";
  const q = {
    select: (c: string) => { asked = c; return q; },
    eq: (k: string, v: unknown) => { tests.push((r) => r[k] === v); return q; },
    limit: () => q, is: () => q, in: () => q, gte: () => q, order: () => q,
    update: (p: Record<string, unknown>) => { patch = p; return q; },
    then: (ok: (v: unknown) => void) => {
      if (!columns && asked.includes("assistant_on")) return ok({ data: null, error: { message: "no such column" } });
      const hit = rows.filter((r) => tests.every((t) => t(r)));
      if (patch) { for (const r of hit) Object.assign(r, patch); return ok({ data: null, error: null }); }
      ok({ data: hit.map((r) => ({ ...r })), error: null });
    },
  };
  return q;
}
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({ from }) }));
vi.mock("@/lib/line/client", async (orig) => ({
  ...(await orig<object>()), reply: async (_t: string, m: LineMessage[]) => { replies.push(m); }, push: async () => { throw new Error("nothing is pushed"); }, showLoading: async () => {},
}));
vi.mock("@/lib/chat/session", async (orig) => ({ ...(await orig<object>()), claimEvent: async () => true, loadSession: async () => session, saveTurn: async (_c: string, _h: string, t: never) => { kept.push(t); } }));
vi.mock("@/lib/chat/transcript", async (orig) => ({ ...(await orig<object>()), keepTranscript: async () => {}, gathered: async (_c: string, _h: string, text: string) => ({ latest: true, text }) }));
vi.mock("@/lib/chat/record", () => ({ openConversation: async () => "c", record: async () => {}, openLead: async () => {} }));
vi.mock("@/lib/chat/lessons-store", () => ({ loadLessons: async () => [], countLessonHit: () => {} }));
vi.mock("@/lib/chat/intro-store", () => ({ loadIntroPictures: async () => ({}) }));
// eight messages a minute is the chat's own limit; one agent sends more than that here
vi.mock("@/lib/assistant/rate-limit", async (orig) => ({ ...(await orig<object>()), allow: () => true }));
vi.mock("@/lib/line/owner-alert", () => ({ tryLink: async () => false }));
vi.mock("@/lib/line/settings", () => ({ lineBotEnabled: async () => true }));
const answerAny = vi.fn(async () => ({ messages: [{ text: "คำตอบของบอทเดิม" }], slots: { intent: "x" } }) as unknown);
vi.mock("@/lib/assistant/dispatch", () => ({ answerAny }));
const VIEWER = { kind: "unitos", agentId: "A1", code: "1", name: "สมหญิง", tenantId: "t", tenantSlug: "t", tenantName: "t", trial: false, staff: null };
vi.mock("@/lib/auth/viewer", () => ({ viewerOfAgent: async () => VIEWER }));
vi.mock("@/lib/quote-video/check-input", async (orig) => ({ ...(await orig<object>()), payAndPen: async () => [[], true] }));
vi.mock("@/lib/quote-video/start", () => ({ startQuoteClip: async () => ({ ok: true, id: "x" }), NOT_PRICED: "คิดราคาไม่ได้" }));
vi.mock("@/lib/quote-video/make", () => ({ costView: async () => ({ kind: "wallet", balance: "฿150.00", satang: 15_000, prices: {} }), videoPrice: () => 500, clipEstimates: async () => ({}) }));
vi.mock("@/lib/quote-video/fail-alert", () => ({ pushesNearFull: async () => false, clipWhat: () => "", lineVideo: async () => ({}) }));
vi.mock("@/lib/wallet/store", () => ({ walletPrices: async () => ({ drawStandard: 200 }) }));

process.env.LINE_CHANNEL_SECRET = "secret";
const { handle } = await import("@/lib/line/conversation");
let n = 0;
const send = async (userId: string, text: string) => {
  replies.length = 0;
  await handle({ type: "message", replyToken: "rt", webhookEventId: `e${n++}`, source: { type: "user", userId }, message: { type: "text", text } });
  return replies[0] as (LineMessage & { altText?: string; text?: string })[] | undefined;
};

beforeEach(() => {
  columns = true; kept.length = 0; answerAny.mockClear();
  rows.length = 0;
  rows.push({ agent_id: "A1", line_user_id: "Uon", assistant_on: true, quote_draft: null, clip_draft: null }, { agent_id: "A2", line_user_id: "Uoff", assistant_on: false, quote_draft: null, clip_draft: null });
});

describe("who is answered by what", () => {
  it.each(["Ucustomer", "Uoff"])("%s asking for a premium: the bot that answers today", async (user) => {
    expect((await send(user, "หญิง 35 สุขภาพ งบเดือนละสามพัน"))![0].text).toBe("คำตอบของบอทเดิม");
    expect(answerAny).toHaveBeenCalledTimes(1);
  });
  it("an agent it is on for: the card, and the chat's own quote left as it was", async () => {
    expect((await send("Uon", "หญิง 35 สุขภาพ งบเดือนละสามพัน"))![0].altText).toContain("2,151");
    expect(answerAny).not.toHaveBeenCalled();
    expect(kept[0].slots).toEqual(session.slots);
  });
  it("and anything else they ask still goes to the bot", async () => {
    expect((await send("Uon", "โรคร้ายแรงมีกี่โรค"))![0].text).toBe("คำตอบของบอทเดิม");
  });
  it("before the columns are there, everybody is answered as today", async () => {
    columns = false;
    expect((await send("Uon", "หญิง 35 สุขภาพ งบเดือนละสามพัน"))![0].text).toBe("คำตอบของบอทเดิม");
  });
});

describe("clips ordered in the chat", () => {
  it.each(["Uoff", "Uon"])("%s: an order typed the way it always was gives the same card", async (user) => {
    expect((await send(user, "คลิป LP ชาย 35 ทุน 1 ล้าน คุณสมชาย"))![0].altText).toMatch(/^สรุปก่อนสร้างคลิป · Life Protect · จ่าย 19 ปี · คุณสมชาย · ชาย 35 · 1,000,000$/);
  });
  it("plain words: the summary card with its price, made only once สร้างคลิป is pressed", async () => {
    const card = (await send("Uon", "ทำวิดีโอประกันสุขภาพให้พี่ผู้หญิงสามสิบห้า งบเดือนละสามพัน"))!;
    expect(card[0].altText).toContain("สรุปก่อนสร้างคลิป");
    expect(JSON.stringify(card)).toContain("Bronze");
    expect(JSON.stringify(card)).toContain("฿5 จากกระเป๋า");
    expect((await send("Uon", "สร้างคลิป ฿5"))![0].text).toContain("กำลังสร้างคลิป");
  });
  it("one LINE linked to two accounts: the order is kept on the one the assistant is on for", async () => {
    rows.unshift({ agent_id: "A9", line_user_id: "Uon", assistant_on: false, quote_draft: null, clip_draft: null });
    await send("Uon", "คลิป iHealthy หญิง 35 แผน 2");
    expect(rows.find((r) => r.agent_id === "A9")!.clip_draft).toBeNull();
    expect(rows.find((r) => r.agent_id === "A1")!.clip_draft).not.toBeNull();
    expect((await send("Uon", "แผน 3"))![0].altText).toContain("Silver");
  });
  it("from a premium card to its clip, and back to a premium", async () => {
    await send("Uon", "หญิง 35 สุขภาพ แผน 3");
    expect(JSON.stringify(await send("Uon", "คลิป iHealthy แผน 3 หญิง 35"))).toContain("Silver");
    // the clip order waits; a premium asked for by name is a premium
    expect((await send("Uon", "เบี้ย LP ชาย 42 ทุน 6 แสน"))![0].altText).toContain("1,846");
    // and the next answer belongs to the later of the two
    expect((await send("Uon", "ขอรูปใบเสนอ"))![0].type).toBe("image");
  });
});
