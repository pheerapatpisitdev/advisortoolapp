import { beforeEach, describe, expect, it, vi } from "vitest";
import { allOn, changed, type BotSwitches } from "@/lib/bots/switches";

const T1 = "2026-12-25T01:00:00.000Z";
const PAGE = "105982528649026";
const EXPAT = "112079600278201";
let switches: BotSwitches = allOn();
const sent: { text: string; page?: string }[] = [];
const kept: { role: string; text: string; user: string }[] = [];
const claimed = new Set<string>();
const recorded: unknown[] = [];
const session = { messages: [], slots: null, mutedUntil: null, handedOverAt: null as string | null, conversationId: "c" };
const answerAny = vi.fn(async () => ({ messages: [{ text: "คำตอบ" }], slots: {} }));
const loadLessons = vi.fn(async () => []);

vi.mock("@/lib/bots/store", () => ({ readBotSwitches: async () => switches }));
vi.mock("@/lib/facebook/client", () => ({
  sendMessage: async (_p: string, text: string, _r: unknown, o?: { pageId?: string }) => { sent.push({ text, page: o?.pageId }); },
  sendImage: async () => {}, sendFile: async () => {}, sendImageFile: async () => {}, showTyping: async () => {},
}));
let due: { userHash: string; psid: string; pageId: string | null; stage: number }[] = [];
vi.mock("@/lib/chat/followup", () => ({
  armFollowup: async () => {}, dropFollowup: async () => {}, sweepFollowups: async () => {},
  claimDueFollowups: async () => due, followupMessage: () => ({ text: "ตามต่อ", replies: [] }),
}));
vi.mock("@/lib/chat/session", async (orig) => ({
  ...(await orig<object>()),
  claimEvent: async (_c: string, id: string) => { if (claimed.has(id)) return false; claimed.add(id); return true; },
  loadSession: async () => session, saveSession: async () => {}, saveTurn: async () => {},
}));
vi.mock("@/lib/chat/record", () => ({
  record: async (...a: unknown[]) => { recorded.push(a); }, openConversation: async () => "c", openLead: async () => {}, attribute: async () => {}, markStalled: async () => {},
}));
vi.mock("@/lib/chat/transcript", async (orig) => ({
  ...(await orig<object>()),
  keepTranscript: async (t: { userHash: string }, turns: { role: string; text: string }[]) => { for (const x of turns) kept.push({ ...x, user: t.userHash }); },
  gathered: async (_c: string, _u: string, text: string) => ({ latest: true, text }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({ from: () => {
    let user = ""; let words: string[] = [];
    const q = {
      select: () => q, gte: () => q,
      eq: (k: string, v: string) => { if (k === "user_hash") user = v; return q; },
      in: (_k: string, v: string[]) => { words = v; return q; },
      limit: async () => ({ data: kept.filter((r) => r.role === "bot" && r.user === user && words.includes(r.text)), error: null }),
    };
    return q;
  } }),
}));
vi.mock("@/lib/assistant/dispatch", () => ({ answerAny }));
vi.mock("@/lib/chat/lessons-store", () => ({ loadLessons, countLessonHit: () => {} }));
vi.mock("@/lib/chat/intro-store", () => ({ loadIntroPictures: async () => [] }));
vi.mock("@/lib/chat/page-welcome-store", () => ({ loadWelcome: async () => undefined }));
vi.mock("@/lib/facebook/ad-arrival", () => ({ rememberAdArrival: async () => {}, takeAdArrival: async () => undefined }));
vi.mock("@/lib/chat/cron-token", () => ({ cronCallerIsOurs: async () => true }));
const later: Promise<unknown>[] = [];
vi.mock("@/lib/later", () => ({ finishAfter: (f: () => Promise<unknown>) => { later.push(f()); } }));

process.env.FB_APP_SECRET = "secret";
process.env.GATHER_MS = "0";
const { handle } = await import("@/lib/facebook/conversation");
const { BOT_OFF, BOT_OFF_EN } = await import("@/lib/facebook/bot-off");
const followups = await import("@/app/api/facebook/followups/route");
let n = 0;
const write = (psid: string, text: string, page = PAGE) => handle({ sender: { id: psid }, message: { mid: `m${n++}`, text } }, page);

beforeEach(() => {
  switches = changed(allOn(), { what: "page", pageId: PAGE, on: false }, T1);
  sent.length = 0; kept.length = 0; claimed.clear(); recorded.length = 0; session.handedOverAt = null; due = []; later.length = 0;
  answerAny.mockClear(); loadLessons.mockClear();
});

describe("a Page whose bot is off", () => {
  it("tells each person once, keeps every message, and answers nothing", async () => {
    await write("a", "หญิง 35 เท่าไหร่");
    await write("a", "ฮัลโหล");
    await write("b", "สนใจ");
    expect(sent).toEqual([{ text: BOT_OFF, page: PAGE }, { text: BOT_OFF, page: PAGE }]);
    expect(kept.filter((k) => k.role === "customer").map((k) => k.text)).toEqual(["หญิง 35 เท่าไหร่", "ฮัลโหล", "สนใจ"]);
    expect(recorded).toHaveLength(3);
    expect(answerAny).not.toHaveBeenCalled();
  });

  it("still tells them once when the event ids have been pruned", async () => {
    await write("a", "หนึ่ง");
    claimed.clear();
    await write("a", "สอง");
    expect(sent).toHaveLength(1);
  });

  it("tells them once when two messages arrive together", async () => {
    await Promise.all([write("a", "หนึ่ง"), write("a", "สอง")]);
    expect(sent).toHaveLength(1);
  });

  it("says nothing in a thread a person already has", async () => {
    session.handedOverAt = T1;
    await write("a", "หนึ่ง");
    expect(sent).toHaveLength(0);
  });

  it("leaves the other Pages answering", async () => {
    await write("a", "สนใจ", "103716981993581");
    expect(answerAny).toHaveBeenCalledTimes(1);
    expect(sent.map((s) => s.text)).toEqual(["คำตอบ"]);
  });

  it("writes in English to an English message on an Expat Page", async () => {
    switches = changed(allOn(), { what: "facebook", on: false }, T1);
    await write("a", "How much is health insurance?", EXPAT);
    expect(sent.map((s) => s.text)).toEqual([BOT_OFF_EN]);
  });

  it("sends none of its follow-ups", async () => {
    due = [{ userHash: "a", psid: "a", pageId: PAGE, stage: 1 }, { userHash: "b", psid: "b", pageId: "103716981993581", stage: 1 }];
    const res = await followups.POST({ headers: new Headers() } as never);
    await Promise.all(later);
    expect(await res.json()).toEqual({ sent: 1 });
    expect(sent.map((s) => s.page)).toEqual(["103716981993581"]);
  });
});

describe("the taught answers", () => {
  it("are not loaded while their set is closed", async () => {
    switches = allOn();
    await write("a", "สนใจ");
    expect(loadLessons).toHaveBeenCalledTimes(1);
    switches = changed(allOn(), { what: "source", channel: "facebook", key: "notes", on: false }, T1);
    await write("a", "สนใจ");
    expect(loadLessons).toHaveBeenCalledTimes(1);
    expect(answerAny).toHaveBeenCalledTimes(2);
  });
});
