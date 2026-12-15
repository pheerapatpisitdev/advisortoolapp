"use server";
import { revalidatePath } from "next/cache";
import { audit, requireStaff } from "@/lib/auth/viewer";
import { confirmTelegramLink, MONEY_SWITCHES, setActivitySwitch, setMoneySwitch, startTelegramLink, unlinkTelegram, type MoneySwitch } from "@/lib/line/owner-alert";
import { setUpOwnerMenu } from "@/lib/telegram/menu-bot";
import type { Result } from "../line/actions";

/* ── the owner's own Telegram bot, for back-office alerts (owner, 2026-12-15) ─────────────── */

export async function startTelegramLinkAction(): Promise<Result & { code?: string; until?: string; url?: string }> {
  await requireStaff("backoffice");
  try {
    const { code, until, url } = await startTelegramLink();
    await audit("telegram-owner-link-start", null);
    return { ok: true, code, until, url };
  } catch (e) {
    console.error("[telegram] link code not made:", e);
    const why = e instanceof Error && /TELEGRAM_BOT_TOKEN/.test(e.message) ? "ยังไม่ได้ใส่ token ของบอต Telegram" : "ติดต่อบอต Telegram ไม่สำเร็จ ตรวจ token แล้วลองใหม่";
    return { ok: false, error: why };
  }
}

export async function confirmTelegramLinkAction(): Promise<Result> {
  await requireStaff("backoffice");
  try {
    const got = await confirmTelegramLink();
    if (got === "waiting") return { ok: false, error: "ยังไม่เห็นรหัสในแชทบอต กด Start หรือส่งรหัสแล้วลองตรวจอีกครั้ง" };
    if (got === "expired") return { ok: false, error: "รหัสหมดเวลาแล้ว ขอรหัสใหม่" };
  } catch (e) {
    console.error("[telegram] link not confirmed:", e);
    return { ok: false, error: `ตรวจไม่สำเร็จ: ${e instanceof Error ? e.message.slice(0, 200) : String(e)}` };
  }
  await audit("telegram-owner-link", null);
  revalidatePath("/admin/telegram");
  revalidatePath("/admin/line");
  return { ok: true, note: "ผูก Telegram แล้ว แจ้งเตือนหลังบ้านจะไปที่ Telegram" };
}

export async function unlinkTelegramAction(): Promise<Result> {
  await requireStaff("backoffice");
  try {
    await unlinkTelegram();
  } catch (e) {
    console.error("[telegram] owner not unlinked:", e);
    return { ok: false, error: "ยกเลิกไม่สำเร็จ ลองใหม่อีกครั้ง" };
  }
  await audit("telegram-owner-unlink", null);
  revalidatePath("/admin/telegram");
  revalidatePath("/admin/line");
  return { ok: true };
}

/** The three money alerts' switches (owner, 2026-12-15): AI cost every morning, AI budget reached, paid top-up. */
export async function notifyMoneyAction(kind: MoneySwitch, on: boolean): Promise<Result> {
  await requireStaff("backoffice");
  if (!MONEY_SWITCHES.includes(kind)) return { ok: false, error: "ไม่รู้จักการแจ้งเตือนนี้" };
  try {
    await setMoneySwitch(kind, on === true);
  } catch (e) {
    console.error(`[telegram] ${kind} switch not saved:`, e);
    return { ok: false, error: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง" };
  }
  await audit(`telegram-${kind}`, null, { on });
  revalidatePath("/admin/telegram");
  return { ok: true };
}

/** The dashboard menu in the owner's chat (owner, 2026-12-15): points the bot at this site and lists the seven commands. */
export async function setUpMenuAction(): Promise<Result> {
  await requireStaff("backoffice");
  try {
    const got = await setUpOwnerMenu();
    if (got === "not-linked") return { ok: false, error: "ผูก Telegram ก่อน แล้วค่อยติดตั้งเมนู" };
  } catch (e) {
    console.error("[telegram] menu not set up:", e);
    return { ok: false, error: `ติดตั้งเมนูไม่สำเร็จ: ${e instanceof Error ? e.message.slice(0, 200) : String(e)}` };
  }
  await audit("telegram-owner-menu", null);
  return { ok: true, note: "ติดตั้งเมนูแล้ว เปิดแชตบอตแล้วกด ☰ เมนู หรือพิมพ์ /menu" };
}

/** Who used which AI tool, as it happens (owner, 2026-12-15). */
export async function notifyActivityAction(on: boolean): Promise<Result> {
  await requireStaff("backoffice");
  try {
    await setActivitySwitch(on === true);
  } catch (e) {
    console.error("[telegram] use switch not saved:", e);
    return { ok: false, error: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง" };
  }
  await audit("telegram-notify_ai_use", null, { on });
  revalidatePath("/admin/telegram");
  return { ok: true };
}
