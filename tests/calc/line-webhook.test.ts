import crypto from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LineMessage } from "@/lib/line/client";

/**
 * The LINE official account's webhook: agents only (owner, 2026-12-25). What is tested here is who is
 * answered at all, that the customers' bot never is the one answering, and LINE's own rules: a reply is
 * free and a push is not, so a push goes only when the reply token has lapsed.
 */
const replies: LineMessage[][] = [];
const pushes: LineMessage[][] = [];
let replyFails = false;
let turnsSaved = 0;
const session = {
  messages: [] as { role: "user" | "assistant"; content: string }[],
  slots: null as unknown,
  mutedUntil: null as string | null,
  handedOverAt: null as string | null,
  conversationId: null as string | null,
};
let claimed = true;
let botOn = true;
const answerAny = vi.fn();
const openLead = vi.fn();
/** who this LINE is linked to; "down" = the row cannot be read */
let agent: { agentId: string; quote: null; clip: null } | null | "down" = null;

vi.mock("@/lib/line/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/line/client")>("@/lib/line/client");
  return {
    ...actual,
    reply: async (_t: string, m: LineMessage[]) => {
      if (replyFails) throw new Error("LINE 400: Invalid reply token");
      replies.push(m);
    },
    push: async (_to: string, m: LineMessage[]) => {
      pushes.push(m);
    },
    showLoading: async () => {},
  };
});
vi.mock("@/lib/chat/session", async () => {
  const actual = await vi.importActual<typeof import("@/lib/chat/session")>("@/lib/chat/session");
  return {
    ...actual,
    claimEvent: async () => claimed,
    loadSession: async () => session,
    saveSession: async () => {},
    saveTurn: async () => { turnsSaved += 1; },
  };
});
/** the transcript is the same code on both channels; the Messenger test checks what it keeps */
vi.mock("@/lib/chat/transcript", async () => ({
  ...await vi.importActual<typeof import("@/lib/chat/transcript")>("@/lib/chat/transcript"),
  keepTranscript: async () => {},
}));

vi.mock("@/lib/chat/record", () => ({
  openConversation: async () => "conv-1",
  record: async () => {},
  openLead,
}));
vi.mock("@/lib/assistant/dispatch", () => ({ answerAny }));
vi.mock("@/lib/line/owner-alert", () => ({
  tryLink: async (text: string, _user: string, token: string) => {
    if (!/^ผูก\s*\d{6}$/.test(text)) return false;
    replies.push([{ type: "text", text: `linked ${token}` }]);
    return true;
  },
}));
vi.mock("@/lib/line/quote-store", async (orig) => ({
  ...(await orig<object>()),
  agentOfLine: async () => { if (agent === "down") throw new Error("db down"); return agent; },
}));
vi.mock("@/lib/line/settings", () => ({ lineBotEnabled: async () => botOn }));
const { handle } = await import("@/lib/line/conversation");
const { toMessages } = await import("@/lib/line/client");
const { verifySignature } = await import("@/lib/line/verify");

const said = (text: string, extra: object = {}) => ({
  type: "message", replyToken: "rt", webhookEventId: "e1",
  source: { type: "user", userId: "U1" }, message: { type: "text", text }, ...extra,
});

beforeEach(() => {
  process.env.LINE_CHANNEL_SECRET = "secret";
  process.env.LINE_LIFF_ID = "2011423304-L4wJIP90";
  replies.length = 0; pushes.length = 0; replyFails = false; turnsSaved = 0; claimed = true; botOn = true;
  agent = null;
  session.messages = []; session.slots = null; session.handedOverAt = null;
  answerAny.mockReset(); openLead.mockReset();
});
/** a chat of its own each time, so the per-chat limit does not answer instead */
let n = 0;
const from = (text: string) => said(text, { source: { type: "user", userId: `U-${++n}` } });

describe("a LINE nobody has linked", () => {
  it.each(["ชาย 35 ล้านนึง", "สนใจสมัคร", "คิดเบี้ย Life Protect", "เติมเงิน", "I want insurance"])("%s: the card that links it, and no sales bot, no lead", async (text) => {
    await handle(from(text));
    expect(replies).toHaveLength(1);
    expect(replies[0]).toHaveLength(1);
    expect(replies[0][0]).toMatchObject({ type: "flex", altText: "ยืนยันว่าเป็นตัวแทนก่อนนะครับ" });
    expect(JSON.stringify(replies[0])).toContain("https://liff.line.me/2011423304-L4wJIP90");
    expect(pushes).toHaveLength(0);
    expect(answerAny).not.toHaveBeenCalled();
    expect(openLead).not.toHaveBeenCalled();
    expect(turnsSaved).toBe(1);
  });

  it("the card is pushed instead when the reply token has lapsed", async () => {
    replyFails = true;
    await handle(from("สวัสดี"));
    expect(pushes).toHaveLength(1);
  });
});

describe("what is not answered", () => {
  it("the same message delivered again", async () => {
    claimed = false;
    await handle(from("สวัสดี"));
    expect(replies).toHaveLength(0);
  });

  it("a group, and a sticker", async () => {
    await handle(said("ชาย 35", { source: { type: "group", userId: "U1" } }));
    await handle({ ...said(""), message: { type: "sticker" } });
    expect(replies).toHaveLength(0);
  });

  it("a thread a person has taken", async () => {
    session.handedOverAt = new Date().toISOString();
    await handle(from("กรอกแล้วครับ"));
    expect(replies).toHaveLength(0);
  });

  // the switch on /admin/line (owner, 2026-10-15): a person answers in LINE OA Manager
  it("anybody, while the LINE bot is switched off", async () => {
    botOn = false;
    await handle(from("ชาย 35 ล้านนึง"));
    expect(replies).toHaveLength(0);
  });
});

it("a link code is answered by the link alone, or nobody could ever be linked", async () => {
  await handle(from("ผูก 048213"));
  expect(replies).toEqual([[{ type: "text", text: "linked rt" }]]);
});

describe("when something breaks", () => {
  it("an agent whose row cannot be read is told to try again, not to prove who they are", async () => {
    agent = "down";
    await expect(handle(from("ขอราคาหน่อย"))).rejects.toThrow("db down");
    expect(replies).toHaveLength(1);
    expect(replies[0][0]).toMatchObject({ type: "text", text: expect.stringContaining("ระบบขัดข้องชั่วคราว") });
  });
});

describe("a reply's shape", () => {
  it("never passes LINE's five, joining words before it drops a card", () => {
    const m = toMessages([
      { text: "หนึ่ง" }, { text: "สอง" }, { text: "สาม" }, { image: "https://x/a.png" },
      { text: "สี่" }, { image: "https://x/b.png" },
    ]);
    expect(m).toHaveLength(5);
    expect(m.filter((x) => x.type === "image")).toHaveLength(2);
  });

  it("cuts a button's label at twenty characters and keeps the whole question it sends", () => {
    const long = "ผู้ชาย 35 อยากมีประกันชีวิต 1 ล้าน จ่ายปีละเท่าไหร่";
    const [m] = toMessages([{ text: "x" }], [long]);
    const { label, text } = m.quickReply!.items[0].action;
    expect(Array.from(label).length).toBeLessThanOrEqual(20);
    expect(text).toBe(long);
  });
});

describe("the webhook's signature", () => {
  it("accepts LINE's and refuses anyone else's", () => {
    const body = JSON.stringify({ events: [] });
    const good = crypto.createHmac("sha256", "secret").update(body).digest("base64");
    expect(verifySignature(body, good)).toBe(true);
    expect(verifySignature(body, "forged")).toBe(false);
    expect(verifySignature(body, null)).toBe(false);
  });
});
