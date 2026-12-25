import { siteUrl } from "@/lib/site-url";
import { hashUserId } from "@/lib/line/verify";
import { claimEvent, loadSession, saveTurn } from "@/lib/chat/session";
import { push, reply, showLoading, toBatches, toMessages, MAX_MESSAGES, type LineMessage, type Said } from "@/lib/line/client";
import { lineBotEnabled } from "@/lib/line/settings";
import { tryLink } from "@/lib/line/owner-alert";
import { answerAny } from "@/lib/assistant/dispatch";
import { countLessonHit, loadLessons } from "@/lib/chat/lessons-store";
import { loadIntroPictures } from "@/lib/chat/intro-store";
import { allow } from "@/lib/assistant/rate-limit";
import { BudgetExceeded, TurnTimeout, withTurnDeadline } from "@/lib/ai/client";
import { turnBudgetMs } from "@/lib/chat/batch";
import type { ChatMessage } from "@/lib/ai/types";
import { openConversation, openLead, record, type RecordedEvent } from "@/lib/chat/record";
import { WANTS_IN } from "@/lib/assistant/common";
import { RECRUIT_PRODUCT } from "@/lib/crm/plans";
import { GATHER_MS, botTurn, gathered, keepTranscript } from "@/lib/chat/transcript";
import { withoutForm } from "@/lib/line/no-form";
import { answerClipChat } from "@/lib/line/clip-order-run";
import { asksForClip, startsClip, startsOrder } from "@/lib/line/clip-order";
import { answerPrep } from "@/lib/line/prep";
import { plainClipOrder } from "@/lib/line/plain-clip";
import { premiumFirst } from "@/lib/line/premium-chat";
import { assistedAgent } from "@/lib/line/quote-store";
import { answerTalk } from "@/lib/line/talk";
import { closeTill, type Till } from "@/lib/line/talk-bill";
import { chatBefore } from "@/lib/line/talk-memory";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** the wait for a burst; a test sets GATHER_MS=0 rather than wait five seconds a turn */
const gatherMs = () => (process.env.GATHER_MS !== undefined ? Number(process.env.GATHER_MS) : GATHER_MS);

/**
 * One event from the LINE official account, answered — the same brains, the same session
 * store and the same report as the Page's inbox, so a customer who writes to either gets the
 * same figure and the owner sees both in one place.
 *
 * What the Messenger side has and this does not, and why:
 *
 * - No follow-up five minutes after a quotation. A follow-up is a push, every push is one of
 *   the account's 300 a month, and the owner chose not to spend them (2026-09-25).
 * - No pause when an agent types. LINE does not tell the webhook what an agent writes in the
 *   OA Manager, so there is no signal to pause on. The form's hand-over still silences the
 *   bot for good, the same as on Messenger — that is the moment a person takes over.
 * - No advertisement attribution. A LINE chat carries no referral.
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
/** the agency reads this account, as it reads the Page, so the apology says a person is coming */
const BROKEN = "ขออภัยครับ ระบบขัดข้องชั่วคราว เดี๋ยวแอดมินกลับมาตอบให้นะครับ 🙏";
const OUT_OF_BUDGET = "ขอเวลาสักครู่นะครับ เดี๋ยวกลับมาตอบในแชทนี้";

function handedOver(slots: unknown): boolean {
  return Boolean((slots as { formSent?: boolean } | null)?.formSent);
}

function productOf(slots: unknown): string | null {
  return (slots as { product?: string } | null)?.product ?? null;
}

/**
 * The answer, with one more attempt before giving up, both inside the turn's clock — the same
 * reasoning as Messenger's (src/lib/facebook/conversation.ts).
 */
async function answered(history: ChatMessage[], slots: Parameters<typeof answerAny>[1], turnMs: number) {
  // the answers the owner taught word for word (/admin/teach); only those taught for every Page reach LINE
  const [lessons, intro] = await Promise.all([loadLessons(), loadIntroPictures()]);
  return withTurnDeadline(turnMs, async () => {
    try {
      return await answerAny(history, slots, "line", undefined, undefined, undefined, lessons, intro);
    } catch (e) {
      if (e instanceof BudgetExceeded || e instanceof TurnTimeout) throw e;
      console.error("answer failed, trying once more:", e);
      return await answerAny(history, slots, "line", undefined, undefined, undefined, lessons, intro);
    }
  });
}

/** a value table's picture, whose own words can be spared when there are too many bubbles */
const TABLE_PICTURE = "/api/card/table?";

/** The first five as the reply, the rest as pushes, in order. */
async function sayAll(replyToken: string, userId: string, batches: LineMessage[][]): Promise<void> {
  const [first, ...rest] = batches;
  if (!first) return;
  await say(replyToken, userId, first);
  /**
   * The reply is out. A push after it that fails (the month's 300 spent) cuts the answer
   * short and nothing more: the turn is still saved, and an apology now would follow words
   * the customer already has — and could not be sent anyway (review, 2026-10-11).
   */
  for (const batch of rest) {
    try {
      await push(userId, batch);
    } catch (e) {
      console.error("[line] answer cut short, turn kept:", e);
      return;
    }
  }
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
 * สั่งคลิปในแชท (ทาง ค, owner chose ก ก ก, 2026-11-27): a linked agent ordering a clip, answering the
 * bot's questions about one, pressing the card's buttons or asking "ขอคลิป" (src/lib/line/clip-order-run.ts).
 * True when this turn was that; a customer, or words about nothing of the kind, goes on to the brains.
 * No lead is opened.
 */
async function answeredClipChat(
  asked: string, userId: string, replyToken: string,
  session: Awaited<ReturnType<typeof loadSession>>,
  thread: Parameters<typeof keepTranscript>[0],
  order: string = asked,
  assisted?: string,
): Promise<boolean> {
  const messages = await answerClipChat(order, userId, session.slots, assisted).catch((e) => {
    console.error("[line] clip order not answered:", e);
    // an order the bot failed on is still answered as one, not handed to the sales bot
    return startsOrder(asked) || asksForClip(asked) || startsClip(asked) ? [{ type: "text" as const, text: CLIP_ORDER_FAILED }] : null;
  });
  if (!messages) return false;
  await sayToAgent(messages, asked, userId, replyToken, session, thread);
  return true;
}

/** An agent's own answer said and kept: in the transcript and in the session, whose quote stays as it was. No lead is opened. */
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
 * the Page's id, so the report can tell which account a conversation came in on. `startedAt`
 * is when the batch began, as on Messenger; `tail` shortens the turn's clock to a Worker's tail
 * (src/lib/chat/batch.ts).
 */
export async function handle(event: LineEvent, destination = "", opts: { startedAt?: number; followed?: boolean; tail?: boolean } = {}): Promise<void> {
  // a person, one to one: a group or a room is not a customer asking for a quotation
  if (event.source?.type && event.source.type !== "user") return;
  if (event.type !== "message" || event.message?.type !== "text") return;
  const userId = event.source?.userId;
  const replyToken = event.replyToken;
  const text = (event.message.text ?? "").trim().slice(0, MAX_CHARS);
  if (!userId || !replyToken || !text) return;

  // LINE redelivers an event it believes failed; the second arrival must not be answered again
  if (event.webhookEventId && !(await claimEvent("line", event.webhookEventId))) return;
  // the owner's code from /admin/line, which links this chat for alerts: not a customer's question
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
    await say(replyToken, userId, toMessages([{ text: BUSY }]));
    return;
  }

  // a moment for the next message, as on Messenger: the latest of a burst answers for it all
  await showLoading(userId).catch(() => {});
  // a message with the next one already in hand waits for nothing: that one answers for both
  if (opts.followed) {
    await record(conversationId, ledger, productOf(session.slots));
    return;
  }
  await pause(gatherMs());
  const burst = await gathered("line", userHash, text);
  if (!burst.latest) {
    await record(conversationId, ledger, productOf(session.slots));
    return;
  }
  const asked = burst.text;

  // ผู้ช่วยในแชท (owner, 2026-12-24), only for the agents it is on for; null for everybody else, for whom nothing changes
  const helped = await assistedAgent(userId).catch((e) => { console.error("[line] assistant not read:", e); return null; });
  const premium = async (): Promise<boolean> => {
    const till: Till = {};
    const quoted = helped && await answerTalk(asked, userId, helped, await chatBefore(userHash, session.messages), till).catch(async (e) => {
      await closeTill(till, false);
      console.error("[line] premium not answered:", e);
      return null;
    });
    if (quoted) await sayToAgent(quoted, asked, userId, replyToken, session, thread, till);
    return Boolean(quoted);
  };
  // เตรียมนัด (owner, 2026-12-25): a customer the agent is getting ready for, and what is said of them after
  const prepared = async (): Promise<boolean> => {
    if (!helped) return false;
    const till: Till = {};
    const busy = () => { void showLoading(userId).catch(() => {}); };
    const ready = await answerPrep(asked, helped, await chatBefore(userHash, session.messages), till, busy).catch(async (e) => {
      await closeTill(till, false);
      console.error("[line] prep not answered:", e);
      return null;
    });
    if (ready) await sayToAgent(ready, asked, userId, replyToken, session, thread, till);
    return Boolean(ready);
  };
  if (await prepared()) {
    await record(conversationId, ledger, productOf(session.slots));
    return;
  }
  // a premium asked for while a clip order waits in the same chat
  const premiumTook = helped !== null && premiumFirst(asked, helped) && await premium();

  // a linked agent ordering a clip in the chat, or asking ขอคลิป (src/lib/line/clip-order.ts); the assistant's agents
  // may order in plain words, which are written as the order it reads (src/lib/line/plain-clip.ts)
  const order = helped && !premiumTook ? await plainClipOrder(asked, helped).catch((e) => { console.error("[line] plain order not read:", e); return asked; }) : asked;
  if (premiumTook || await answeredClipChat(asked, userId, replyToken, session, thread, order, helped?.agentId) || (helped && await premium())) {
    await record(conversationId, ledger, productOf(session.slots));
    return;
  }

  const wantsIn = asked === WANTS_IN;
  const history: ChatMessage[] = [...session.messages, { role: "user", content: asked }];

  await showLoading(userId).catch(() => {});
  try {
    const got = await answered(history, session.slots, turnBudgetMs(opts.startedAt, Date.now(), opts.tail));
    // no form in LINE (owner, 2026-12-08): the admin gets in touch here instead (src/lib/line/no-form.ts)
    const answer = { ...got, messages: withoutForm(got.messages) };
    if (answer.taught) countLessonHit(answer.taught);

    // the words first and each card after the words it belongs to, as on Messenger
    const saidWith = (wordsOverTables: boolean): Said[] => answer.messages.flatMap((m) => [
      ...(m.text && (wordsOverTables || !m.card?.includes(TABLE_PICTURE)) ? [{ text: m.text }] : []),
      ...(m.card ? [{ image: siteUrl(m.card) }] : []),
      // a link LINE draws as a tap-to-open line: the file is one tap from the route. The flag
      // opens it in the phone's own browser, because LINE's on Android shows a PDF as nothing
      ...(m.file ? [{ text: `${siteUrl(m.file)}&openExternalBrowser=1` }] : []),
    ]);
    /**
     * A couple is two cards, two tables and a question, which is more than the five a reply
     * holds. A push spends one of the month's 300, so the words over the tables go first — the
     * picture says whose it is — and only what still does not fit is pushed after the reply.
     */
    let said = saidWith(true);
    if (said.length > MAX_MESSAGES) said = saidWith(false);
    await sayAll(replyToken, userId, toBatches(said, answer.replies));
    await keepTranscript({ ...thread, product: productOf(answer.slots) }, [botTurn(answer.messages, answer.replies)]);

    const spoken = answer.messages.map((m) => m.text).join("\n\n");
    // counted in the report, but it silences nothing any more
    const justSent = handedOver(answer.slots) && !handedOver(session.slots);
    // a second message answered beside this one is merged with, not written over
    await saveTurn("line", userHash, {
      base: session,
      added: [{ role: "user", content: asked }, { role: "assistant", content: spoken }],
      slots: answer.slots,
      conversationId,
    });

    // a would-be agent is filed under หาทีม, whatever plan the thread was about before
    const product = answer.recruit ? RECRUIT_PRODUCT : productOf(answer.slots);
    if (answer.priced) ledger.push({ kind: "quoted", data: { ...answer.quote } });
    // no form goes out in LINE: a customer who decides is handed to the admin, not sent a form
    if (wantsIn || justSent) ledger.push({ kind: "handover" });
    if (answer.formDone) ledger.push({ kind: "form_done" });
    if (answer.recruit) ledger.push({ kind: "recruit_interest" });

    // written last, and its failure is its own: the customer has already been answered
    await record(conversationId, ledger, product);
    const formSent = handedOver(answer.slots);
    if (answer.recruit) {
      await openLead(conversationId, userId, "interested", product);
    } else if (wantsIn || formSent || answer.formDone) {
      const stage = answer.formDone ? "form_done" : "interested";
      await openLead(conversationId, userId, stage, product);
    }
  } catch (e) {
    // the apology first: it is the one thing that has to be out before the function's limit
    await say(replyToken, userId, toMessages([{ text: e instanceof BudgetExceeded ? OUT_OF_BUDGET : BROKEN }]))
      .catch((err) => console.error("apology not sent:", err));
    ledger.push({ kind: "failed" });
    await record(conversationId, ledger, null);
    throw e;
  }
}
