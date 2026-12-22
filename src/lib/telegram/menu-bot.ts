import { siteUrl } from "@/lib/site-url";
import { linkTelegramFrom, ownerTelegramChat } from "@/lib/line/owner-alert";
import { answerButton, ownerCommands, sendTelegram, setOwnerMenu, telegramReady, webhookUrl, type Button, type Buttons, type TelegramUpdate } from "./client";
import { aiReport, membersReport, statusReport, todayReport, topUpReport, weekReport, whoReport } from "./dashboard";

/**
 * The owner's dashboard menu in their Telegram bot (owner, 2026-12-15, all seven chosen). The bot
 * answers the owner's linked chat and no other: anyone else who finds the bot gets silence, so the
 * bot gives away nothing, not even that it exists. Every menu only reads; none changes anything.
 */

export type MenuKey = "today" | "ai" | "topup" | "who" | "members" | "status" | "week";

export const MENU: { key: MenuKey; label: string; description: string; report: (now?: Date) => Promise<string> }[] = [
  { key: "today", label: "📋 ภาพรวมวันนี้", description: "ภาพรวมวันนี้ และเรื่องที่ค้าง", report: todayReport },
  { key: "ai", label: "🤖 ค่า AI", description: "ค่า AI วันนี้ เดือนนี้ เทียบงบ", report: aiReport },
  { key: "topup", label: "💰 เติมเงิน", description: "ยอดเติมเงินวันนี้และเดือนนี้", report: topUpReport },
  { key: "who", label: "👥 ใครใช้งานวันนี้", description: "ใครใช้ AI วันนี้ ใช้ทำอะไร", report: whoReport },
  { key: "members", label: "🆕 สมาชิกใหม่", description: "สมาชิกใหม่วันนี้และ 7 วัน", report: membersReport },
  { key: "status", label: "🩺 สถานะ AI", description: "AI แต่ละเจ้าปกติหรือล่ม", report: statusReport },
  { key: "week", label: "📈 สรุป 7 วัน", description: "สรุปตัวเลข 7 วันล่าสุด", report: weekReport },
];

/** สถิติสตูดิโอ as a full page inside Telegram (owner chose ก, 2026-12-22, mockup https://claude.ai/artifact/WbRojLfBfqCFQoaafbZdCC) */
export const STUDIO_PATH = "/telegram/studio";
const studioButton = (): Button => ({ text: "🎬 สตูดิโอ (เปิดหน้าสถิติ)", web_app: { url: siteUrl(STUDIO_PATH) } });

/** the commands under the chat's ☰ เมนู button, /menu first */
export const COMMANDS = [
  { command: "menu", description: "เปิดเมนูแดชบอร์ด" },
  { command: "studio", description: "สถิติการใช้งานสตูดิโอ" },
  ...MENU.map((m) => ({ command: m.key, description: m.description })),
];

/** the buttons under every answer, the Studio page first, then two to a row, so the next figure is one press away */
export function menuButtons(): Buttons {
  const rows: Buttons = [[studioButton()]];
  for (let i = 0; i < MENU.length; i += 2) rows.push(MENU.slice(i, i + 2).map((m) => ({ text: m.label, callback_data: `m:${m.key}` })));
  return rows;
}

/**
 * What a message or a press asks for: a menu key, "menu" for the list itself, "studio" for the page's button, or null when it is
 * not for the menu. A command may carry the bot's name (/ai@SomeBot) and anything after it.
 */
export function askedFor(update: TelegramUpdate): MenuKey | "menu" | "studio" | null {
  const data = update.callback_query?.data;
  if (data?.startsWith("m:")) {
    const key = data.slice(2);
    return MENU.some((m) => m.key === key) ? (key as MenuKey) : null;
  }
  const text = update.message?.text?.trim();
  if (!text) return null;
  const cmd = text.match(/^\/([a-z]+)(?:@\w+)?(?:\s|$)/i)?.[1]?.toLowerCase();
  if (cmd === "studio") return "studio";
  if (cmd && MENU.some((m) => m.key === cmd)) return cmd as MenuKey;
  // /start, /menu, /help and plain words all open the list
  return "menu";
}

/** The chat an update came from, when it is a private chat. */
export function chatOf(update: TelegramUpdate): string | null {
  const chat = update.message?.chat ?? update.callback_query?.message?.chat;
  if (!chat || (chat.type && chat.type !== "private")) return null;
  return String(chat.id);
}

const MENU_TEXT = "📊 แดชบอร์ด Advisor Tool\nเลือกเรื่องที่อยากดูได้เลยครับ";

/**
 * One update from Telegram, answered. Never throws: Telegram sends an update again until it gets
 * a 200, and an answer that failed once would fail again.
 */
export async function handleUpdate(update: TelegramUpdate, now = new Date()): Promise<"linked" | "answered" | "ignored"> {
  try {
    // a code from the link button on /admin/telegram links that chat; nothing else is said to strangers
    if (update.message && (await linkTelegramFrom(update))) return "linked";
    const chat = chatOf(update);
    const owner = await ownerTelegramChat();
    if (!chat || !owner || chat !== owner) return "ignored";
    if (update.callback_query) {
      // a spinner left turning is only untidy; the answer still goes
      try { await answerButton(update.callback_query.id); } catch { /* ignored */ }
    }
    const asked = askedFor(update);
    if (asked === null) return "ignored";
    if (asked === "menu") {
      await sendTelegram(owner, MENU_TEXT, menuButtons());
      return "answered";
    }
    if (asked === "studio") {
      await sendTelegram(owner, "🎬 สถิติสตูดิโอ\nกดปุ่มแรกเพื่อเปิดหน้าสถิติครับ", menuButtons());
      return "answered";
    }
    const item = MENU.find((m) => m.key === asked)!;
    const text = await item.report(now).catch((e) => {
      console.error(`[telegram-menu] ${asked} not made:`, e);
      return `${item.label}\nอ่านข้อมูลไม่สำเร็จ ลองกดใหม่อีกครั้งครับ`;
    });
    await sendTelegram(owner, text, menuButtons());
    return "answered";
  } catch (e) {
    console.error("[telegram-menu] update not answered:", e);
    return "ignored";
  }
}

/**
 * The menu set up without anyone pressing anything (owner, 2026-12-15: "คุณติดตั้งให้เลยไม่ได้เหรอ"):
 * run with the AI health check every 30 minutes. When the owner's chat is linked and Telegram is
 * not yet sending the bot's messages here (a new deploy, or a new bot token), or a command was added
 * since the menu was set (สตูดิโอ, 2026-12-22), it sets the menu up and sends it once; otherwise it
 * does nothing. Never throws.
 */
export async function ensureOwnerMenu(): Promise<"set-up" | "already" | "not-linked" | "no-bot" | "failed"> {
  try {
    if (!telegramReady()) return "no-bot";
    const owner = await ownerTelegramChat();
    if (!owner) return "not-linked";
    // by name alone: a description Telegram stored a little differently would send the menu every 30 minutes
    const names = (list: { command: string }[]) => list.map((c) => c.command).join(" ");
    if ((await webhookUrl()) === siteUrl("/api/telegram") && names(await ownerCommands(owner)) === names(COMMANDS)) return "already";
    return (await setUpOwnerMenu()) === "done" ? "set-up" : "not-linked";
  } catch (e) {
    console.error("[telegram-menu] menu not set up by itself:", e);
    return "failed";
  }
}

/**
 * Points the bot's messages at this site and puts the commands under the owner's ☰ เมนู
 * (ติดตั้งเมนูในแชต on /admin/telegram, or ensureOwnerMenu). Needs a linked chat: the commands are
 * shown in that chat only.
 */
export async function setUpOwnerMenu(): Promise<"done" | "not-linked"> {
  const owner = await ownerTelegramChat();
  if (!owner) return "not-linked";
  await setOwnerMenu(siteUrl("/api/telegram"), owner, COMMANDS);
  await sendTelegram(owner, `${MENU_TEXT}\n(กดปุ่ม ☰ เมนู ข้างช่องพิมพ์ หรือพิมพ์ /menu ได้ทุกเมื่อ)`, menuButtons());
  return "done";
}
