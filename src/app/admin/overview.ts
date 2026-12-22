"use server";
import { requireStaff } from "@/lib/auth/viewer";
import { readOverview, type Overview } from "@/lib/admin/overview-read";

/**
 * The back office's front page, behind the staff gate. The reading itself is in
 * src/lib/admin/overview-read.ts so the owner's Telegram menu (src/lib/telegram/menu-bot.ts) can
 * say the same things without a browser session: an ungated function here would be a server
 * action anyone could call.
 */
export async function loadOverview(): Promise<Overview> {
  await requireStaff("backoffice");
  return readOverview();
}
