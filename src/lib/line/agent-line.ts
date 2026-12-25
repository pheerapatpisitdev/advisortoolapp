import crypto from "crypto";
import { friendProfile, isFriend, push, reply, linkRichMenu, richMenuIdOfAlias, unlinkRichMenu, type LineMessage } from "@/lib/line/client";
import { AGENT_MENU, MENUS } from "@/lib/line/rich-menu";
import { isPromptStory } from "@/lib/prompt-story/types";
import { boardOf } from "@/lib/quote-video/board";
import { isStoryInput } from "@/lib/quote-video/story";
import { siteUrl } from "@/lib/site-url";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * เชื่อม LINE ของฉัน (owner chose ข, 2026-11-19; mockup https://claude.ai/artifact/DtxS7imFDnoq3EYjweC7aa):
 * each agent links their own LINE to the official account once, and the account then pushes them
 * their own alerts — a clip done, a clip failed, money running low.
 *
 * The webhook keeps chats only as a hash, so the account cannot know which chat is whose until the
 * agent says so: ตั้งค่าส่วนตัว shows a code (and a QR that types it), the agent sends it in the
 * chat, and that chat's id is kept. Every alert is a push, one of the account's monthly allowance
 * (300 on the free plan, shared with broadcasts and the owner's alerts).
 */

/** the official account's basic id, as LINE shows it under its name */
export const OA_ID = "@006crkvq";
const LINK_TTL_MS = 10 * 60_000;
/** below this the money-low message goes, once, until the balance is back above it */
export const MONEY_LOW_SATANG = 5_000;

export type AgentNotify = "clipDone" | "clipFailed" | "moneyLow";
const COLUMN: Record<AgentNotify, "notify_clip_done" | "notify_clip_failed" | "notify_money_low"> = {
  clipDone: "notify_clip_done", clipFailed: "notify_clip_failed", moneyLow: "notify_money_low",
};

interface Row {
  agent_id: string;
  line_user_id: string | null;
  linked_at: string | null;
  link_code: string | null;
  link_expires: string | null;
  notify_clip_done: boolean;
  notify_clip_failed: boolean;
  notify_money_low: boolean;
  money_low_sent: boolean;
}

export interface AgentLine {
  linked: boolean;
  linkedAt: string | null;
  notify: Record<AgentNotify, boolean>;
  /** the code waiting to be sent, while it is still good */
  pendingCode: string | null;
  pendingUntil: string | null;
}

const table = () => supabaseAdmin().from("ins_agent_line");
const COLUMNS = "agent_id, line_user_id, linked_at, link_code, link_expires, notify_clip_done, notify_clip_failed, notify_money_low, money_low_sent";

async function rowOf(agentId: string): Promise<Row | null> {
  const { data, error } = await table().select(COLUMNS).eq("agent_id", agentId).maybeSingle();
  if (error) throw new Error(`agent line not read: ${error.message}`);
  return data as Row | null;
}

async function save(agentId: string, patch: Partial<Row>): Promise<void> {
  const { error } = await table().upsert({ agent_id: agentId, ...patch, updated_at: new Date().toISOString() }, { onConflict: "agent_id" });
  if (error) throw new Error(`agent line not saved: ${error.message}`);
}

/** what ตั้งค่าส่วนตัว shows; no row = not linked, the default switches */
export function viewOf(r: Row | null, now = Date.now()): AgentLine {
  const live = Boolean(r?.link_code && r.link_expires && Date.parse(r.link_expires) > now);
  return {
    linked: Boolean(r?.line_user_id),
    linkedAt: r?.linked_at ?? null,
    notify: {
      clipDone: r ? r.notify_clip_done : true,
      clipFailed: r ? r.notify_clip_failed : true,
      moneyLow: r ? r.notify_money_low : false,
    },
    pendingCode: live ? r!.link_code : null,
    pendingUntil: live ? r!.link_expires : null,
  };
}

export async function agentLine(agentId: string): Promise<AgentLine> {
  return viewOf(await rowOf(agentId));
}

/** the words the agent sends: the same ones the owner's link reads (owner-alert.ts) */
export const linkWords = (code: string) => `ผูก ${code}`;

/** LINE's own link that opens the account's chat with the words already typed */
export function linkUrl(code: string): string {
  return `https://line.me/R/oaMessage/${encodeURIComponent(OA_ID)}/?${encodeURIComponent(linkWords(code))}`;
}

/** the account's add-friend link, for a chat that is not a friend yet */
export const addFriendUrl = () => `https://line.me/R/ti/p/${encodeURIComponent(OA_ID)}`;

/**
 * A fresh code for this agent, good for ten minutes; their earlier code stops working. Six digits
 * no other agent is waiting on (the unique index), drawn again on the rare clash.
 */
export async function startAgentLink(agentId: string): Promise<{ code: string; until: string }> {
  for (let i = 0; i < 5; i++) {
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
    const until = new Date(Date.now() + LINK_TTL_MS).toISOString();
    const { error } = await table().upsert(
      { agent_id: agentId, link_code: code, link_expires: until, updated_at: new Date().toISOString() },
      { onConflict: "agent_id" },
    );
    if (!error) return { code, until };
    if (error.code !== "23505") throw new Error(`link code not saved: ${error.message}`);
  }
  throw new Error("link code not saved: five clashes in a row");
}

/* ── whose menu (owner chose ข ก, 2026-11-24, src/lib/line/rich-menu.ts) ─────────────────────
 * Every friend sees the customers' menu; a LINE linked to an agent sees the agents'. Changing
 * one person's menu is a call to LINE, not a message: none of the month's pushes is spent.
 * Neither throws: a menu that did not change is no reason to undo a link. */

/** The agents' menu for this LINE, in place of the customers'. */
export async function showAgentMenu(lineUserId: string): Promise<void> {
  try {
    const id = await richMenuIdOfAlias(MENUS[AGENT_MENU].alias);
    if (id) await linkRichMenu(lineUserId, id);
  } catch (e) {
    console.error("[line] agents' menu not shown:", e);
  }
}

/** Back to the menu every friend sees. */
export async function showCustomerMenu(lineUserId: string): Promise<void> {
  try {
    await unlinkRichMenu(lineUserId);
  } catch (e) {
    console.error("[line] customers' menu not restored:", e);
  }
}

/** Every LINE linked to an agent: a rebuild shows each the new agents' menu (src/lib/line/rebuild.ts). */
export async function linkedLineIds(): Promise<string[]> {
  const { data, error } = await table().select("line_user_id").not("line_user_id", "is", null);
  if (error) throw new Error(`agent lines not read: ${error.message}`);
  return [...new Set(((data ?? []) as { line_user_id: string }[]).map((r) => r.line_user_id))];
}

/** the LINE this agent was linked to, when a new link or an unlink is about to replace it */
async function lineBefore(agentId: string): Promise<string | null> {
  return (await rowOf(agentId).catch(() => null))?.line_user_id ?? null;
}

export async function unlinkAgent(agentId: string): Promise<void> {
  const before = await lineBefore(agentId);
  await save(agentId, { line_user_id: null, linked_at: null, link_code: null, link_expires: null, money_low_sent: false });
  if (before) await showCustomerMenu(before);
}

export async function setAgentNotify(agentId: string, which: AgentNotify, on: boolean): Promise<void> {
  await save(agentId, { [COLUMN[which]]: on } as Partial<Row>);
}

/** the reply once linked; a chat that is not a friend is asked to add the account, or no push reaches it */
export function linkedText(friend: boolean | null): string {
  return [
    "เชื่อม LINE นี้กับบัญชี advisortool ของคุณแล้วครับ ✅",
    "เมนูด้านล่างเปลี่ยนเป็นเมนูตัวแทนแล้ว",
    "จะแจ้งที่นี่เมื่อคลิปทำเสร็จหรือไม่สำเร็จ เปิดปิดแต่ละเรื่องได้ที่หน้า ตั้งค่าส่วนตัว",
    ...(friend === false ? ["", `กดเพิ่มเพื่อนด้วยนะครับ ไม่อย่างนั้นแจ้งเตือนจะส่งมาไม่ถึง ${addFriendUrl()}`] : []),
  ].join("\n");
}

/**
 * Called by the owner's link (owner-alert.ts) with a code that was not the owner's. True when it
 * was an agent's live code, now linked to this chat; false leaves the "wrong code" reply to the caller.
 */
export async function tryAgentLink(code: string, userId: string, replyToken: string): Promise<boolean> {
  try {
    return await linkAgent(code, userId, replyToken);
  } catch (e) {
    console.error("[line] agent link failed:", e);
    return false;
  }
}

/**
 * ผู้ช่วยในแชท LINE comes on by itself for whoever links their LINE (owner, 2026-12-25: เปิดให้เองทุกคน).
 * One LINE is answered as one account: where another account on it already has the assistant, that
 * one keeps it and this one stays off. Never throws: an assistant still off is no reason to undo a link.
 */
async function assistantOn(agentId: string, lineUserId: string): Promise<void> {
  try {
    const { data, error } = await table().select("agent_id").eq("line_user_id", lineUserId).eq("assistant_on", true);
    if (error) throw new Error(error.message);
    const taken = ((data ?? []) as { agent_id: string }[]).some((r) => r.agent_id !== agentId);
    const { error: e2 } = await table().update({ assistant_on: !taken }).eq("agent_id", agentId);
    if (e2) throw new Error(e2.message);
  } catch (e) {
    console.error("[line] assistant not switched on:", e);
  }
}

async function linkAgent(code: string, userId: string, replyToken: string): Promise<boolean> {
  const { data, error } = await table().select(COLUMNS).eq("link_code", code).maybeSingle();
  if (error) {
    console.error("[line] agent link not read:", error.message);
    return false;
  }
  const r = data as Row | null;
  if (!r?.link_expires || Date.parse(r.link_expires) <= Date.now()) return false;
  const before = r.line_user_id;
  // the row moves once: the same code sent twice links once
  const { data: moved, error: e2 } = await table()
    .update({ line_user_id: userId, linked_at: new Date().toISOString(), link_code: null, link_expires: null, money_low_sent: false, updated_at: new Date().toISOString() })
    .eq("agent_id", r.agent_id).eq("link_code", code).select("agent_id").maybeSingle();
  if (e2 || !moved) {
    if (e2) console.error("[line] agent link not saved:", e2.message);
    return false;
  }
  await assistantOn(r.agent_id, userId);
  if (before && before !== userId) await showCustomerMenu(before);
  await showAgentMenu(userId);
  const friend = await isFriend(userId);
  await reply(replyToken, [{ type: "text", text: linkedText(friend) }]).catch((e) => console.error("[line] link reply not sent:", e));
  return true;
}

/* ── เชื่อม LINE inside LINE (owner chose ง, 2026-11-21, src/lib/line/liff.ts) ─────────────────── */

/**
 * This LINE now gets this agent's alerts: the LIFF page proved who holds the phone, the agent's
 * code (or a member's one-time link) said whose alerts. A code still waiting stops working.
 */
export async function linkAgentLine(agentId: string, lineUserId: string): Promise<void> {
  const before = await lineBefore(agentId);
  await save(agentId, {
    line_user_id: lineUserId, linked_at: new Date().toISOString(),
    link_code: null, link_expires: null, money_low_sent: false,
  });
  await assistantOn(agentId, lineUserId);
  if (before && before !== lineUserId) await showCustomerMenu(before);
  await showAgentMenu(lineUserId);
}

/** whose live one-time code this is (a member's link from ตั้งค่าส่วนตัว), or null */
export async function agentOfLinkCode(code: string, now = Date.now()): Promise<string | null> {
  if (!/^\d{6}$/.test(code)) return null;
  const { data, error } = await table().select("agent_id, link_expires").eq("link_code", code).maybeSingle();
  if (error) throw new Error(`link code not read: ${error.message}`);
  const r = data as { agent_id: string; link_expires: string | null } | null;
  return r?.link_expires && Date.parse(r.link_expires) > now ? r.agent_id : null;
}

/** whether this LINE already gets somebody's alerts: the LIFF page says so before asking again */
export async function lineIsLinked(lineUserId: string): Promise<boolean> {
  const { data, error } = await table().select("agent_id").eq("line_user_id", lineUserId).limit(1);
  if (error) throw new Error(`agent line not read: ${error.message}`);
  return (data ?? []).length > 0;
}

/**
 * Whether the linked LINE can be reached: a push goes only to a friend of the account. Its LINE
 * name comes with it. undefined = not linked or LINE could not be asked; the page then says nothing.
 */
export async function agentLineFriend(agentId: string): Promise<{ friend: boolean; name: string } | undefined> {
  const r = await rowOf(agentId);
  if (!r?.line_user_id) return undefined;
  const p = await friendProfile(r.line_user_id);
  if (p === undefined) return undefined;
  return p ? { friend: true, name: p.displayName } : { friend: false, name: "" };
}

export const agentTestText = () =>
  "✅ ทดสอบแจ้งเตือนจาก advisortool\nถ้าเห็นข้อความนี้ แจ้งเตือนคลิปทำเสร็จ คลิปไม่สำเร็จ และเงินใกล้หมดจะมาที่นี่";

/** The test button on ตั้งค่าส่วนตัว: one push, so the agent sees an alert arrive. */
export async function sendAgentTest(agentId: string): Promise<"sent" | "unlinked"> {
  const r = await rowOf(agentId);
  if (!r?.line_user_id) return "unlinked";
  await push(r.line_user_id, [{ type: "text", text: agentTestText() }]);
  return "sent";
}

/** what became of an alert: sent; not linked; that switch off; held back (the month's pushes near full); or the push failed */
export type Told = "sent" | "unlinked" | "off" | "held" | "failed";

/**
 * One alert to one agent, if linked and that switch is on (`force`: whatever the switch says — a
 * clip ordered in the LINE chat): its words, or its messages sent as one push (one of the month's
 * allowance however many it holds). `held`, asked last, keeps the push back. Never throws.
 */
async function tellAs(agentId: string, which: AgentNotify, said: string | LineMessage[], opts: { force?: boolean; held?: () => Promise<boolean> } = {}): Promise<Told> {
  try {
    const r = await rowOf(agentId);
    if (!r?.line_user_id) return "unlinked";
    if (!r[COLUMN[which]] && !opts.force) return "off";
    if (opts.held && (await opts.held())) return "held";
    await push(r.line_user_id, typeof said === "string" ? [{ type: "text", text: said }] : said);
    return "sent";
  } catch (e) {
    console.error(`[line] ${which} alert to agent ${agentId} not sent:`, e);
    return "failed";
  }
}

/** where the agent finds the clip: the board it was made on */
export function clipBoard(input: unknown): string {
  const v = (input && typeof input === "object" ? input : {}) as { product?: string; ad?: unknown };
  if (boardOf(v) === "ad") return "/studio/ad-video";
  if (isPromptStory(v)) return "/studio/prompt-story";
  if (isStoryInput(v)) return "/studio/story-clip";
  return "/studio/quote-video";
}

/** the clip's name as the agent knows it: "วิดีโอนำเสนอ · Life Protect · คุณสมชาย" */
export function clipName(what: string, customer: string): string {
  const who = customer.trim();
  return who ? `${what} · ${who.startsWith("คุณ") ? who : `คุณ${who}`}` : what;
}

export function clipDoneText(name: string, link: string): string {
  return ["🎬 คลิปทำเสร็จแล้ว", name, "", `ดูคลิป ${link}`].join("\n");
}

/**
 * The clip itself in the chat (owner chose ข, 2026-11-27, mockup
 * https://claude.ai/artifact/S5X3j9dZbvR7Kij2prLHsS): the words, the video LINE plays and the agent
 * passes on to a customer, then the board — three messages in the one push the text alone took.
 */
export function clipDoneMessages(name: string, link: string, video: ClipVideo): LineMessage[] {
  return [
    { type: "text", text: ["🎬 คลิปทำเสร็จแล้ว", name, "กดค้างที่คลิป → แชร์ เพื่อส่งต่อให้ลูกค้าได้เลย"].join("\n") },
    { type: "video", originalContentUrl: video.url, previewImageUrl: video.preview },
    { type: "text", text: `ดูทุกคลิป ${link}` },
  ];
}

export function clipFailedAgentText(name: string, refund: string, link: string): string {
  return ["⚠️ คลิปทำไม่สำเร็จ", name, refund, "", `ลองใหม่ได้ที่ ${link}`].join("\n");
}

export function moneyLowText(satang: number, link: string): string {
  const baht = (satang / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
  return ["💰 เงินในกระเป๋าเหลือ ฿" + baht, "เติมเงินได้ที่", link].join("\n");
}

/** a finished clip's file as LINE fetches it: an https mp4 and a picture for its cover */
export interface ClipVideo { url: string; preview: string }

/** the clip done: with its video when there is one, else the words and the link as before */
export async function tellAgentClipDone(agentId: string, input: unknown, what: string, customer: string, video?: ClipVideo | null): Promise<boolean> {
  return (await deliverClipDone(agentId, input, what, customer, video)) === "sent";
}

/**
 * tellAgentClipDone, saying what became of it: `force` for a clip ordered in the LINE chat, `held`
 * asked before the push (the month's allowance near full: "ขอคลิป" fetches it instead).
 */
export async function deliverClipDone(
  agentId: string, input: unknown, what: string, customer: string, video?: ClipVideo | null,
  opts: { force?: boolean; held?: () => Promise<boolean> } = {},
): Promise<Told> {
  const name = clipName(what, customer);
  const link = siteUrl(clipBoard(input));
  return tellAs(agentId, "clipDone", video ? clipDoneMessages(name, link, video) : clipDoneText(name, link), opts);
}

/** `force`: a clip ordered in the LINE chat, told there whatever the switch says */
export async function tellAgentClipFailed(agentId: string, input: unknown, what: string, customer: string, refund: string, force = false): Promise<boolean> {
  return (await tellAs(agentId, "clipFailed", clipFailedAgentText(clipName(what, customer), refund, siteUrl(clipBoard(input))), { force })) === "sent";
}

/**
 * After money was taken: below the line, one message until the balance is back above it (a top-up,
 * or money given back), when the next read clears the mark. Never throws.
 */
export async function checkMoneyLow(agentId: string, satang: number): Promise<boolean> {
  try {
    const r = await rowOf(agentId);
    if (!r?.line_user_id) return false;
    if (satang >= MONEY_LOW_SATANG) {
      if (r.money_low_sent) await save(agentId, { money_low_sent: false });
      return false;
    }
    if (r.money_low_sent || !r.notify_money_low) return false;
    // marked first: two clips finishing together send one message
    const { data } = await table().update({ money_low_sent: true, updated_at: new Date().toISOString() })
      .eq("agent_id", agentId).eq("money_low_sent", false).select("agent_id").maybeSingle();
    if (!data) return false;
    await push(r.line_user_id, [{ type: "text", text: moneyLowText(satang, siteUrl("/studio/wallet")) }]);
    return true;
  } catch (e) {
    console.error(`[line] money-low alert to agent ${agentId} not sent:`, e);
    return false;
  }
}
