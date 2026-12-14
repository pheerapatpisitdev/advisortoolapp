import crypto from "crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { tryAgentLink } from "@/lib/line/agent-line";
import { push, reply } from "@/lib/line/client";
import { siteUrl } from "@/lib/site-url";
import { botUsername, chatWithCode, recentUpdates, sendTelegram, telegramReady } from "@/lib/telegram/client";

/**
 * Alerts to the owner's own LINE, sent by the official account (owner chose ก, 2026-10-15: one
 * message for every new member, the moment they join).
 *
 * The webhook keeps customers only as a hash, so the account cannot know which chat is the
 * owner's until the owner says so: /admin/line shows a code, the owner types it into the chat,
 * and that chat's id is kept. Each alert is a push, one of the month's 300.
 *
 * Telegram (owner, 2026-12-15): once the owner links their own Telegram bot, every alert here goes
 * there instead, and LINE only takes one when Telegram refuses it. Customers' and agents' LINE
 * messages are not alerts and do not come through here.
 */

const LINK_TTL_MS = 10 * 60_000;
/** what the owner types: the word and the six digits on /admin/line */
const LINK_WORDS = /^ผูก\s*(\d{6})$/;

export interface OwnerLine {
  linked: boolean;
  linkedAt: string | null;
  notifyNewMember: boolean;
  /** a message when an AI provider stops answering and when it comes back (owner chose ก ก, 2026-10-19) */
  notifyAiDown: boolean;
  /** a message for every clip that fails, the owner's own too (owner chose ก ก, 2026-10-19) */
  notifyClipFailed: boolean;
  /** a message when a way in stops working and when it is back (owner chose ก, 2026-11-03) */
  notifySigninDown: boolean;
  /** the code waiting to be typed, while it is still good */
  pendingCode: string | null;
  pendingUntil: string | null;
  telegram: OwnerTelegram;
}

export interface OwnerTelegram {
  /** the bot's token is set as a Worker secret */
  ready: boolean;
  linked: boolean;
  linkedAt: string | null;
  pendingCode: string | null;
  pendingUntil: string | null;
}

interface Row {
  owner_line_user_id: string | null;
  owner_line_linked_at: string | null;
  owner_line_link_code: string | null;
  owner_line_link_expires: string | null;
  notify_new_member: boolean | null;
  notify_ai_down: boolean | null;
  notify_clip_failed: boolean | null;
  notify_signin_down: boolean | null;
  owner_telegram_chat_id: string | null;
  owner_telegram_linked_at: string | null;
  owner_telegram_link_code: string | null;
  owner_telegram_link_expires: string | null;
}

const LINE_COLUMNS = "owner_line_user_id, owner_line_linked_at, owner_line_link_code, owner_line_link_expires, notify_new_member, notify_ai_down, notify_clip_failed, notify_signin_down";
const TELEGRAM_COLUMNS = "owner_telegram_chat_id, owner_telegram_linked_at, owner_telegram_link_code, owner_telegram_link_expires";

async function row(): Promise<Row | null> {
  const db = supabaseAdmin();
  const { data, error } = await db.from("ins_ai_settings").select(`${LINE_COLUMNS}, ${TELEGRAM_COLUMNS}`).maybeSingle();
  if (!error) return data as Row | null;
  // the Telegram columns come with 20261224_owner_telegram.sql: until it has run, LINE alerts carry on as before
  if (!/owner_telegram/.test(error.message)) throw new Error(error.message);
  const old = await db.from("ins_ai_settings").select(LINE_COLUMNS).maybeSingle();
  if (old.error) throw new Error(old.error.message);
  return old.data ? { ...(old.data as Omit<Row, "owner_telegram_chat_id">), owner_telegram_chat_id: null, owner_telegram_linked_at: null, owner_telegram_link_code: null, owner_telegram_link_expires: null } : null;
}

async function save(patch: Partial<Row>): Promise<void> {
  const { error } = await supabaseAdmin().from("ins_ai_settings")
    .upsert({ id: true, ...patch, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) throw new Error(error.message);
}

export async function ownerLine(now = Date.now()): Promise<OwnerLine> {
  const r = await row();
  const live = r?.owner_line_link_code && r.owner_line_link_expires && Date.parse(r.owner_line_link_expires) > now;
  const tgLive = r?.owner_telegram_link_code && r.owner_telegram_link_expires && Date.parse(r.owner_telegram_link_expires) > now;
  return {
    linked: lineLinked(r),
    linkedAt: r?.owner_line_linked_at ?? null,
    notifyNewMember: r?.notify_new_member !== false,
    notifyAiDown: r?.notify_ai_down !== false,
    notifyClipFailed: r?.notify_clip_failed !== false,
    notifySigninDown: r?.notify_signin_down !== false,
    pendingCode: live ? r!.owner_line_link_code : null,
    pendingUntil: live ? r!.owner_line_link_expires : null,
    telegram: {
      ready: telegramReady(),
      linked: Boolean(r?.owner_telegram_chat_id),
      linkedAt: r?.owner_telegram_linked_at ?? null,
      pendingCode: tgLive ? r!.owner_telegram_link_code : null,
      pendingUntil: tgLive ? r!.owner_telegram_link_expires : null,
    },
  };
}

/** The owner's LINE alone, as /admin/line's LINE card shows it. */
export function lineLinked(r: Pick<Row, "owner_line_user_id"> | null): boolean {
  return Boolean(r?.owner_line_user_id);
}

/** Some way to reach the owner: their Telegram, their LINE, or both. */
function hasRoute(r: Pick<Row, "owner_line_user_id" | "owner_telegram_chat_id"> | null): boolean {
  return Boolean(r?.owner_line_user_id || (r?.owner_telegram_chat_id && telegramReady()));
}

/* ── the owner's own Telegram bot (owner, 2026-12-15) ─────────────────────────────────────── */

/** A fresh code and the t.me link that sends it, good for ten minutes. */
export async function startTelegramLink(): Promise<{ code: string; until: string; url: string }> {
  const bot = await botUsername();
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  const until = new Date(Date.now() + LINK_TTL_MS).toISOString();
  await save({ owner_telegram_link_code: code, owner_telegram_link_expires: until });
  return { code, until, url: `https://t.me/${bot}?start=${code}` };
}

/**
 * Looks through the bot's recent messages for the code the owner just sent, and keeps that chat.
 * "linked" once found, "waiting" while the code is good but not yet sent, "expired" otherwise.
 */
export async function confirmTelegramLink(): Promise<"linked" | "waiting" | "expired"> {
  const r = await row();
  const code = r?.owner_telegram_link_code;
  if (!code || !r.owner_telegram_link_expires || Date.parse(r.owner_telegram_link_expires) <= Date.now()) return "expired";
  const chatId = chatWithCode(await recentUpdates(), code);
  if (!chatId) return "waiting";
  await save({ owner_telegram_chat_id: chatId, owner_telegram_linked_at: new Date().toISOString(), owner_telegram_link_code: null, owner_telegram_link_expires: null });
  await sendTelegram(chatId, "ผูก Telegram นี้กับหลังบ้าน advisortool.app แล้วครับ แจ้งเตือนหลังบ้านทั้งหมดจะมาที่นี่แทน LINE").catch((e) => {
    console.error("[telegram] link confirmation not sent:", e);
  });
  return "linked";
}

export async function unlinkTelegram(): Promise<void> {
  await save({ owner_telegram_chat_id: null, owner_telegram_linked_at: null, owner_telegram_link_code: null, owner_telegram_link_expires: null });
}

/**
 * One alert to the owner: their Telegram when linked, else their LINE; LINE also takes it when
 * Telegram refuses it, so an alert is not lost while the switch settles. False when there is
 * nowhere to send it. Throws only when every way tried has failed.
 */
export async function deliver(r: Row, text: string): Promise<boolean> {
  if (r.owner_telegram_chat_id && telegramReady()) {
    try {
      await sendTelegram(r.owner_telegram_chat_id, text);
      return true;
    } catch (e) {
      if (!r.owner_line_user_id) throw e;
      console.error("[telegram] owner alert refused, sent to LINE instead:", e);
    }
  }
  if (!r.owner_line_user_id) return false;
  await push(r.owner_line_user_id, [{ type: "text", text }]);
  return true;
}

/** A fresh code for the owner to type, good for ten minutes; any earlier code stops working. */
export async function startLink(): Promise<{ code: string; until: string }> {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  const until = new Date(Date.now() + LINK_TTL_MS).toISOString();
  await save({ owner_line_link_code: code, owner_line_link_expires: until });
  return { code, until };
}

export async function unlink(): Promise<void> {
  await save({ owner_line_user_id: null, owner_line_linked_at: null, owner_line_link_code: null, owner_line_link_expires: null });
}

export async function setNotifyNewMember(on: boolean): Promise<void> {
  await save({ notify_new_member: on });
}

export async function setNotifyAiDown(on: boolean): Promise<void> {
  await save({ notify_ai_down: on });
}

export async function setNotifyClipFailed(on: boolean): Promise<void> {
  await save({ notify_clip_failed: on });
}

export async function setNotifySigninDown(on: boolean): Promise<void> {
  await save({ notify_signin_down: on });
}

/** The code's words with the invisible characters a phone keyboard slips in taken out. */
export function linkCodeIn(text: string): string | null {
  const m = text.replace(/[​-‍﻿]/g, "").trim().match(LINK_WORDS);
  return m ? m[1] : null;
}

/**
 * Called by the webhook with every text before the bot sees it. True when it was a link code — the
 * owner's or an agent's, right or wrong — so the bot does not answer it as a customer's question.
 */
export async function tryLink(text: string, userId: string, replyToken: string): Promise<boolean> {
  const code = linkCodeIn(text);
  if (!code) return false;
  const r = await row().catch(() => null);
  const good = r?.owner_line_link_code && r.owner_line_link_expires
    && Date.parse(r.owner_line_link_expires) > Date.now()
    && r.owner_line_link_code.length === code.length
    && crypto.timingSafeEqual(Buffer.from(r.owner_line_link_code), Buffer.from(code));
  if (!good) {
    // an agent's own code from ตั้งค่าส่วนตัว (agent-line.ts, owner chose ข, 2026-11-19)
    if (await tryAgentLink(code, userId, replyToken)) return true;
    await reply(replyToken, [{ type: "text", text: "รหัสไม่ถูกหรือหมดเวลาแล้วครับ ขอรหัสใหม่ได้ที่หน้า ตั้งค่าส่วนตัว ใน advisortool" }]).catch(() => {});
    return true;
  }
  await save({ owner_line_user_id: userId, owner_line_linked_at: new Date().toISOString(), owner_line_link_code: null, owner_line_link_expires: null });
  await reply(replyToken, [{ type: "text", text: "ผูก LINE นี้กับหลังบ้านแล้วครับ จะแจ้งที่นี่เมื่อมีสมาชิกใหม่ เมื่อ AI เจ้าไหนใช้ไม่ได้ และเมื่อคลิปไม่สำเร็จ" }]).catch(() => {});
  return true;
}

const when = (iso: string) => new Date(iso).toLocaleString("th-TH", {
  timeZone: "Asia/Bangkok", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
});

/** The alert's words for one new member. */
export function newMemberText(m: { name: string; email: string; office?: string | null; createdAt: string }, total: number | null): string {
  return [
    "🆕 สมาชิกใหม่",
    m.name,
    ...(m.office ? [`สำนักงาน: ${m.office}`] : []),
    m.email,
    `${when(m.createdAt)} น.`,
    "",
    ...(total !== null ? [`สมาชิกทั้งหมด ${total.toLocaleString("en-US")} คน`] : []),
    siteUrl("/admin/members"),
  ].join("\n");
}

async function pushToOwner(text: string): Promise<boolean> {
  const r = await row();
  if (!r || !hasRoute(r)) return false;
  return deliver(r, text);
}

/**
 * The บัญชีสาธิต's cap at 80% and full (owner chose 2ข, 2026-11-11, src/lib/auth/demo.ts). Never throws: a
 * message that could not go out is only written to the log.
 */
export async function alertDemo(text: string): Promise<void> {
  try {
    await pushToOwner(text);
  } catch (e) {
    console.error("[line] demo alert not sent:", e);
  }
}

/**
 * Tells the owner a member has just joined, once they have filled in สมัครสมาชิก (owner,
 * 2026-10-27). Never throws: the save it follows has already succeeded, and an alert that
 * could not go out is only written to the log.
 */
export async function alertNewMember(memberId: string): Promise<void> {
  try {
    const r = await row();
    if (!r || !hasRoute(r) || r.notify_new_member === false) return;
    const db = supabaseAdmin();
    const [m, count] = await Promise.all([
      db.from("ins_members").select("name, email, office, created_at").eq("id", memberId).maybeSingle(),
      db.from("ins_members").select("id", { count: "exact", head: true }),
    ]);
    if (m.error || !m.data) throw new Error(m.error?.message ?? "member not found");
    const d = m.data as { name: string; email: string; office: string | null; created_at: string };
    await deliver(r, newMemberText({ name: d.name, email: d.email, office: d.office, createdAt: d.created_at }, count.count ?? null));
  } catch (e) {
    console.error(`[line] new-member alert for ${memberId} not sent:`, e);
  }
}

/** The test button on /admin/line. */
export async function sendTestAlert(): Promise<boolean> {
  return pushToOwner("✅ ทดสอบแจ้งเตือนจากหลังบ้าน advisortool.app\nถ้าเห็นข้อความนี้ แจ้งเตือนหลังบ้านทั้งหมดจะมาที่นี่");
}

/**
 * Tells the owner an AI provider stopped answering or came back (src/lib/ai/health.ts). Never
 * throws: the check has already saved what it found, and a message that could not go out is
 * only written to the log. False when nothing was sent — not linked, or the switch is off.
 */
export async function alertAiDown(text: string): Promise<boolean> {
  try {
    const r = await row();
    if (!r || !hasRoute(r) || r.notify_ai_down === false) return false;
    return await deliver(r, text);
  } catch (e) {
    console.error("[line] AI-down alert not sent:", e);
    return false;
  }
}

/**
 * Tells the owner a way in (UnitOS code, UnitOS menu, Bluewealth, Google) stopped working or
 * came back (src/lib/signin-health). Never throws, as alertAiDown. False when nothing was sent.
 */
export async function alertSigninDown(text: string): Promise<boolean> {
  try {
    const r = await row();
    if (!r || !hasRoute(r) || r.notify_signin_down === false) return false;
    return await deliver(r, text);
  } catch (e) {
    console.error("[line] sign-in-down alert not sent:", e);
    return false;
  }
}

/**
 * A message to the owner with no switch of its own, for something that should never go quiet
 * (the daily read of the Global Savings index, src/lib/index-levels/store.ts). Never throws.
 * False when nothing was sent — not linked, or LINE refused it.
 */
export async function alertOwner(text: string): Promise<boolean> {
  try {
    return await pushToOwner(text);
  } catch (e) {
    console.error("[line] owner alert not sent:", e);
    return false;
  }
}

/**
 * Tells the owner a clip has just failed (src/lib/quote-video/fail-alert.ts). Never throws: the
 * clip is already marked failed and its money given back, and a message that could not go out is
 * only written to the log. False when nothing was sent — not linked, or the switch is off.
 */
export async function alertClipFailed(text: string): Promise<boolean> {
  try {
    const r = await row();
    if (!r || !hasRoute(r) || r.notify_clip_failed === false) return false;
    return await deliver(r, text);
  } catch (e) {
    console.error("[line] clip-failed alert not sent:", e);
    return false;
  }
}
