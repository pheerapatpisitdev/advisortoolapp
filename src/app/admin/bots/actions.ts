"use server";
import { revalidatePath } from "next/cache";
import { audit, requireStaff } from "@/lib/auth/viewer";
import { pageConnections } from "@/lib/facebook/connection";
import { saveBotSwitch } from "@/lib/bots/store";
import { isBotChannel, isSource, readsSource, type BotChange } from "@/lib/bots/switches";

/** Returned rather than thrown: Next hides a thrown message in production (see src/app/admin/ai/actions.ts). */
export type BotSwitchResult = { ok: true } | { ok: false; error: string };

const FAILED = "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง";

async function save(change: BotChange, target: string | null): Promise<BotSwitchResult> {
  try {
    await saveBotSwitch(change);
  } catch (e) {
    console.error("bot switch not saved:", e instanceof Error ? e.message : e);
    return { ok: false, error: FAILED };
  }
  await audit(change.on ? "bot-on" : "bot-off", target, { ...change });
  revalidatePath("/admin/bots");
  return { ok: true };
}

/** every Page's Facebook bot (LINE's own switch is setBotAction, src/app/admin/line/actions.ts) */
export async function setFacebookBot(on: boolean): Promise<BotSwitchResult> {
  await requireStaff("backoffice");
  return save({ what: "facebook", on: on === true }, null);
}

export async function setPageBot(pageId: string, on: boolean): Promise<BotSwitchResult> {
  await requireStaff("backoffice");
  try {
    if (!(await pageConnections()).some((p) => p.pageId === pageId)) return { ok: false, error: "ไม่พบเพจนี้ในเพจที่เชื่อมไว้" };
  } catch (e) {
    console.error("pages not read:", e instanceof Error ? e.message : e);
    return { ok: false, error: FAILED };
  }
  return save({ what: "page", pageId, on: on === true }, pageId);
}

export async function setBotSource(channel: string, key: string, on: boolean): Promise<BotSwitchResult> {
  await requireStaff("backoffice");
  if (!isBotChannel(channel) || !isSource(key) || !readsSource(channel, key)) return { ok: false, error: "ไม่พบชุดข้อมูลนี้" };
  return save({ what: "source", channel, key, on: on === true }, `${channel}:${key}`);
}
