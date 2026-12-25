import { withSources } from "@/lib/bots/sources";
import { readBotSwitches } from "@/lib/bots/store";
import { closedSources } from "@/lib/bots/switches";
import { hashUserId } from "@/lib/line/verify";
import { claimEvent, loadSession, saveTurn } from "@/lib/chat/session";
import { push, reply, showLoading, type LineMessage } from "@/lib/line/client";
import { lineBotEnabled } from "@/lib/line/settings";
import { tryLink } from "@/lib/line/owner-alert";
import { allow } from "@/lib/assistant/rate-limit";
import { openConversation, record, type RecordedEvent } from "@/lib/chat/record";
import { GATHER_MS, botTurn, gathered, keepTranscript } from "@/lib/chat/transcript";
import { answerClipChat } from "@/lib/line/clip-order-run";
import { asksForClip, startsClip, startsOrder } from "@/lib/line/clip-order";
import { answerMenu, isPressed, notInChat, verifyCard } from "@/lib/line/menu-answers";
import { answerPrep } from "@/lib/line/prep";
import { plainClipOrder } from "@/lib/line/plain-clip";
import { premiumFirst } from "@/lib/line/premium-chat";
import { say as words } from "@/lib/line/premium-cards";
import { agentOfLine, type Assisted } from "@/lib/line/quote-store";
import { answerTalk } from "@/lib/line/talk";
import { closeTill, type Till } from "@/lib/line/talk-bill";
import { chatBefore } from "@/lib/line/talk-memory";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** the wait for a burst; a test sets GATHER_MS=0 rather than wait five seconds a turn */
const gatherMs = () => (process.env.GATHER_MS !== undefined ? Number(process.env.GATHER_MS) : GATHER_MS);

/**
 * One event from the LINE official account, answered. The account serves agents only (owner,
 * 2026-12-25): the customers' sales bot no longer answers here, on any message, and no lead is
 * opened from LINE. A LINE linked to an agent is answered by the menu's own answers, the premium
 * and clip chats and the assistant; any other is answered with the card that links it. Messenger
 * and the website keep the customers' bot.
 */

export interface LineEvent {
  type: string;
  replyToken?: string;
  webhookEventId?: string;
  source?: { type?: string; userId?: string };
  message?: { type: string; text?: string };
}

const MAX_CHARS = 1000;
const BUSY = "ตอนนี้มีคำถามเข้ามาเยอะครับ รบกวนรอสักครู่แล้วถามใหม่นะครับ";
const BROKEN = "ขออภัยครับ ระบบขัดข้องชั่วคราว ลองใหม่อีกครั้งในอีกสักครู่นะครับ";

function productOf(slots: unknown): string | null {
  return (slots as { product?: string } | null)?.product ?? null;
}

/** A reply, or — when its token lapsed while the model was thinking — a push. */
async function say(replyToken: string, userId: string, messages: LineMessage[]): Promise<void> {
  if (!messages.length) return;
  try {
    await reply(replyToken, messages);
  } catch (e) {
    console.error("LINE reply failed, pushing instead:", e);
    await push(userId, messages);
  }
}

/**
 * What a linked agent is answered, in the order it is looked for: a button of the menu, the customer
 * being got ready for (src/lib/line/prep.ts), a premium asked for while a clip order waits, the clip chat
 * (ทาง ค, 2026-11-27, src/lib/line/clip-order-run.ts), then the assistant (src/lib/line/talk.ts). Never nothing, and never the customers' bot.
 */
async function answerAgent(
  asked: string, userId: string, who: Assisted,
  session: Awaited<ReturnType<typeof loadSession>>, userHash: string, till: Till,
): Promise<LineMessage[]> {
  const menu = await answerMenu(asked, userId, who);
  if (menu) return menu;

  // เตรียมนัด (owner, 2026-12-25): a customer the agent is getting ready for, and what is said of them after
  const busy = () => { void showLoading(userId).catch(() => {}); };
  const ready = await answerPrep(asked, who, await chatBefore(userHash, session.messages), till, busy).catch(async (e) => {
    await closeTill(till, false);
    console.error("[line] prep not answered:", e);
    return null;
  });
  if (ready) return ready;

  let failed = false;
  const talk = async () => answerTalk(asked, userId, who, await chatBefore(userHash, session.messages), till).catch(async (e) => {
    await closeTill(till, false);
    console.error("[line] assistant did not answer:", e);
    failed = true;
    return null;
  });
  const first = premiumFirst(asked, who) ? await talk() : null;
  if (first) return first;

  // plain words are written as the order the clip chat reads (src/lib/line/plain-clip.ts)
  const order = await plainClipOrder(asked, who).catch((e) => { console.error("[line] plain order not read:", e); return asked; });
  // null: the quote the customers' bot once kept in this chat's session is nobody's now; the assistant's own is on `who`
  const clip = await answerClipChat(order, userId, null, who.agentId).catch((e) => {
    console.error("[line] clip order not answered:", e);
    return startsOrder(asked) || asksForClip(asked) || startsClip(asked) ? [words(CLIP_ORDER_FAILED)] : null;
  });
  if (clip) return clip;
  return (await talk()) ?? (failed ? [words(BROKEN)] : notInChat(asked));
}

/** An answer said and kept: in the transcript and in the session, whose quote stays as it was. */
async function sayToAgent(
  messages: LineMessage[], asked: string, userId: string, replyToken: string,
  session: Awaited<ReturnType<typeof loadSession>>, thread: Parameters<typeof keepTranscript>[0], till: Till = {},
): Promise<void> {
  // an answer is paid for once LINE has it, and not before (src/lib/line/talk-bill.ts)
  await say(replyToken, userId, messages).catch(async (e) => { await closeTill(till, false); throw e; });
  await closeTill(till, true);
  const texts = messages.map((m) => (m.type === "text" ? m.text : m.type === "flex" ? m.altText : m.type === "video" ? "[วิดีโอ]" : "")).filter(Boolean);
  const said = texts.map((text) => ({ text }));
  await keepTranscript({ ...thread, product: productOf(session.slots) }, [botTurn(said, undefined)]);
  await saveTurn("line", thread.userHash, {
    base: session,
    added: [{ role: "user", content: asked }, { role: "assistant", content: texts.join("\n\n") }],
    slots: session.slots,
    conversationId: thread.conversationId,
  });
}

const CLIP_ORDER_FAILED = "ขออภัยครับ ระบบสั่งคลิปขัดข้องชั่วคราว ลองอีกครั้ง หรือสั่งที่หน้าวิดีโอนำเสนอ advisortool.app/studio/quote-video";

/**
 * `destination` is the account's own id, from the webhook body. It stands where Messenger puts
 * the Page's id, so the report can tell which account a conversation came in on. There is no clock
 * on the turn here: each AI call of the assistant's has its own, and they fit a Worker's 30-second
 * tail together (src/lib/line/talk.ts).
 */
export async function handle(event: LineEvent, destination = "", opts: { followed?: boolean } = {}): Promise<void> {
  // a person, one to one: a group or a room is not an agent asking for something
  if (event.source?.type && event.source.type !== "user") return;
  if (event.type !== "message" || event.message?.type !== "text") return;
  const userId = event.source?.userId;
  const replyToken = event.replyToken;
  const text = (event.message.text ?? "").trim().slice(0, MAX_CHARS);
  if (!userId || !replyToken || !text) return;

  // LINE redelivers an event it believes failed; the second arrival must not be answered again
  if (event.webhookEventId && !(await claimEvent("line", event.webhookEventId))) return;
  // the owner's code from /admin/line, or an agent's from ตั้งค่าส่วนตัว, which links this chat: not a question
  if (await tryLink(text, userId, replyToken)) return;

  const userHash = hashUserId(userId);
  const session = await loadSession("line", userHash);

  let conversationId = session.conversationId;
  if (!conversationId) {
    conversationId = await openConversation("line", destination, userHash, undefined, undefined);
  }
  const ledger: RecordedEvent[] = [{ kind: "message" }];
  const thread = { channel: "line" as const, pageId: destination, userHash, conversationId };
  await keepTranscript({ ...thread, product: productOf(session.slots) }, [{ role: "customer", text }]);

  /**
   * A thread a person has taken. The form no longer counts as one (owner, 2026-09-26: the bot
   * answers until a person writes) — and LINE never tells the webhook what an agent types in
   * OA Manager, so here only a stamp set some other way silences the bot. The message is
   * still counted.
   */
  if (session.handedOverAt) {
    await record(conversationId, ledger, productOf(session.slots));
    return;
  }
  // the switch on /admin/line: a person is answering in LINE OA Manager
  if (!(await lineBotEnabled())) {
    await record(conversationId, ledger, productOf(session.slots));
    return;
  }

  if (!allow(`line:${userHash}`)) {
    await say(replyToken, userId, [words(BUSY)]);
    return;
  }

  // a moment for the next message, as on Messenger: the latest of a burst answers for it all
  await showLoading(userId).catch(() => {});
  // a message with the next one already in hand waits for nothing: that one answers for both
  if (opts.followed) {
    await record(conversationId, ledger, productOf(session.slots));
    return;
  }
  // a button is the whole of what was meant: nothing more is coming, so it is answered at once
  if (!isPressed(text)) await pause(gatherMs());
  const burst = await gathered("line", userHash, text);
  if (!burst.latest) {
    await record(conversationId, ledger, productOf(session.slots));
    return;
  }
  // the press alone is answered, whatever was typed in the moment before it
  const asked = isPressed(text) ? text : burst.text;

  const till: Till = {};
  try {
    const who = await agentOfLine(userId);
    const closed = who ? closedSources(await readBotSwitches(), "line") : [];
    const messages = who ? await withSources(closed, () => answerAgent(asked, userId, who, session, userHash, till)) : [verifyCard()];
    await sayToAgent(messages, asked, userId, replyToken, session, thread, till);
  } catch (e) {
    await say(replyToken, userId, [words(BROKEN)]).catch((err) => console.error("apology not sent:", err));
    ledger.push({ kind: "failed" });
    await record(conversationId, ledger, null);
    throw e;
  }
  // written last, outside the apology's reach: the agent has already been answered
  await record(conversationId, ledger, productOf(session.slots));
}
