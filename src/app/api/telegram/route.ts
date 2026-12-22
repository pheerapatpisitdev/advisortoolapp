import type { NextRequest } from "next/server";
import { isWebhookSecret, type TelegramUpdate } from "@/lib/telegram/client";
import { handleUpdate } from "@/lib/telegram/menu-bot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * The owner's Telegram bot's messages (owner, 2026-12-15: a dashboard menu in the chat). Set up by
 * ติดตั้งเมนู on /admin/telegram, which tells Telegram this address and the header it must send.
 * A request without that header did not come from Telegram and is turned away.
 */
export async function POST(req: NextRequest) {
  if (!isWebhookSecret(req.headers.get("x-telegram-bot-api-secret-token"))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const update = (await req.json().catch(() => null)) as TelegramUpdate | null;
  if (update && typeof update === "object") await handleUpdate(update);
  // always 200 once it is Telegram's: anything else makes it send the same update again
  return Response.json({ ok: true });
}
