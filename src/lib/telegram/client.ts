/**
 * The owner's own Telegram bot, for back-office alerts only (owner, 2026-12-15: the back office
 * tells the owner through Telegram; customers and agents stay on LINE OA as before).
 *
 * The bot is the owner's, made in BotFather; its token is the Worker secret TELEGRAM_BOT_TOKEN.
 * Until the owner's menu is set up, nothing listens for the bot's messages: linking reads the
 * bot's recent messages once (getUpdates) when the owner presses ตรวจ. Once ติดตั้งเมนู has set the
 * webhook (/api/telegram), Telegram refuses getUpdates and the webhook links the chat instead.
 * Telegram sends freely: no monthly quota like LINE's 300 pushes.
 */

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.telegram.org";
/** Telegram takes at most this many characters in one message */
export const MAX_TEXT = 4096;

export function telegramReady(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN);
}

function token(): string {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  return t;
}

async function call<T>(method: string, body?: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${API}/bot${token()}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string } | null;
  // the token is in the address, so an error names the method, never the address
  if (!res.ok || !json?.ok) throw new Error(`Telegram ${method}: ${json?.description ?? `HTTP ${res.status}`}`);
  return json.result as T;
}

/** Cut at Telegram's ceiling, counted in characters a person sees. */
export function fitText(text: string): string {
  const chars = Array.from(text);
  return chars.length <= MAX_TEXT ? text : `${chars.slice(0, MAX_TEXT - 1).join("")}…`;
}

/** Rows of buttons under a message: each sends `callback_data` back to the bot, or opens a page inside Telegram. */
export type Button = { text: string; callback_data: string } | { text: string; web_app: { url: string } };
export type Buttons = Button[][];

/** One plain-text message to a chat; links stay tappable, no previews. */
export async function sendTelegram(chatId: string, text: string, buttons?: Buttons): Promise<void> {
  await call("sendMessage", {
    chat_id: chatId, text: fitText(text), link_preview_options: { is_disabled: true },
    ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
  });
}

/** Stops the spinner on a pressed button. */
export async function answerButton(callbackId: string): Promise<void> {
  await call("answerCallbackQuery", { callback_query_id: callbackId });
}

/**
 * The header Telegram sends with every update to the webhook, so a request that lacks it did not
 * come from Telegram. Made from the bot's own token, so there is no second secret to set: a new
 * bot makes a new one, and the menu is set up again with it (ติดตั้งเมนู on /admin/telegram).
 */
export function webhookSecret(): string {
  return createHash("sha256").update(`advisortool-telegram-webhook:${token()}`).digest("hex");
}

/** Whether `got` is the webhook header, compared in constant time. */
export function isWebhookSecret(got: string | null): boolean {
  if (!got || !telegramReady()) return false;
  const want = Buffer.from(webhookSecret());
  const have = Buffer.from(got);
  return have.length === want.length && timingSafeEqual(have, want);
}

/** how long a page opened from the bot may go on reading before it must be opened again */
export const PAGE_HOURS = 12;

/**
 * Whose Telegram opened a page inside the app (web_app), read from the initData Telegram gives the
 * page: signed with the bot's token, so nobody else can make one. Null when the signature is wrong,
 * it is older than PAGE_HOURS, or no user is in it. A private chat's id is its user's id, so this is
 * compared with the owner's linked chat.
 */
export function openedBy(initData: unknown, now = new Date()): string | null {
  if (typeof initData !== "string" || !initData || initData.length > 8192 || !telegramReady()) return null;
  const fields = new URLSearchParams(initData);
  const got = fields.get("hash") ?? "";
  if (!/^[a-f0-9]{64}$/.test(got)) return null;
  const check = [...fields.entries()].filter(([k]) => k !== "hash").map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const key = createHmac("sha256", "WebAppData").update(token()).digest();
  const want = createHmac("sha256", key).update(check).digest();
  if (!timingSafeEqual(want, Buffer.from(got, "hex"))) return null;
  const age = now.getTime() / 1000 - Number(fields.get("auth_date"));
  if (!Number.isFinite(age) || age > PAGE_HOURS * 3600 || age < -300) return null;
  try {
    const id = (JSON.parse(fields.get("user") ?? "null") as { id?: unknown } | null)?.id;
    return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? String(id) : null;
  } catch {
    return null;
  }
}

/** The commands now under the owner's ☰ เมนู, to tell whether a newer list is waiting to be set. */
export async function ownerCommands(chatId: string): Promise<{ command: string; description: string }[]> {
  return call("getMyCommands", { scope: { type: "chat", chat_id: chatId } });
}

/** The commands shown under the chat's ☰ เมนู button, for the owner's chat only. */
export async function setOwnerMenu(url: string, chatId: string, commands: { command: string; description: string }[]): Promise<void> {
  await call("setWebhook", {
    url, secret_token: webhookSecret(), allowed_updates: ["message", "callback_query"], drop_pending_updates: true,
  });
  await call("setMyCommands", { commands, scope: { type: "chat", chat_id: chatId } });
  await call("setChatMenuButton", { chat_id: chatId, menu_button: { type: "commands" } });
}

/** Where Telegram sends the bot's messages now; "" when nowhere (getUpdates). */
export async function webhookUrl(): Promise<string> {
  return (await call<{ url?: string }>("getWebhookInfo")).url ?? "";
}

/** The bot's @name, for the t.me link that opens its chat. */
export async function botUsername(): Promise<string> {
  const me = await call<{ username?: string }>("getMe");
  if (!me.username) throw new Error("Telegram getMe: no username");
  return me.username;
}

export interface TelegramUpdate {
  update_id: number;
  message?: { text?: string; chat?: { id: number; type?: string } };
  /** a press of a button under one of the bot's messages */
  callback_query?: { id: string; data?: string; message?: { chat?: { id: number; type?: string } } };
}

/** The bot's messages from the last day that nobody has read yet. */
export async function recentUpdates(): Promise<TelegramUpdate[]> {
  return call<TelegramUpdate[]>("getUpdates", { allowed_updates: ["message"], limit: 100 });
}

/**
 * The private chat that sent this code, as /start CODE (the t.me link) or ผูก CODE typed by hand.
 * The newest such message wins. Null when no chat has sent it.
 */
export function chatWithCode(updates: TelegramUpdate[], code: string): string | null {
  for (const u of [...updates].reverse()) {
    const m = u.message;
    if (!m?.chat || (m.chat.type && m.chat.type !== "private")) continue;
    const text = (m.text ?? "").replace(/[​-‍﻿]/g, "").trim();
    const said = text.match(/^\/start\s+(\d{6})$/) ?? text.match(/^ผูก\s*(\d{6})$/);
    if (said && said[1] === code) return String(m.chat.id);
  }
  return null;
}
