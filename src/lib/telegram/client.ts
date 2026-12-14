/**
 * The owner's own Telegram bot, for back-office alerts only (owner, 2026-12-15: the back office
 * tells the owner through Telegram; customers and agents stay on LINE OA as before).
 *
 * The bot is the owner's, made in BotFather; its token is the Worker secret TELEGRAM_BOT_TOKEN.
 * Nothing listens for the bot's messages: linking reads the bot's recent messages once
 * (getUpdates) when the owner presses ตรวจ on /admin/line, so no webhook has to be set up.
 * Telegram sends freely: no monthly quota like LINE's 300 pushes.
 */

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

/** One plain-text message to a chat; links stay tappable, no previews. */
export async function sendTelegram(chatId: string, text: string): Promise<void> {
  await call("sendMessage", { chat_id: chatId, text: fitText(text), link_preview_options: { is_disabled: true } });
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
