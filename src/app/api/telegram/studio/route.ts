import type { NextRequest } from "next/server";
import { ownerTelegramChat } from "@/lib/line/owner-alert";
import { readStudioPeriod } from "@/lib/stats/studio";
import { readStudio } from "@/lib/stats/studio-read";
import { openedBy } from "@/lib/telegram/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * The figures of สถิติสตูดิโอ in Telegram, for the owner's linked Telegram account and no other.
 * The page itself holds none: it sends Telegram's signed initData here, in the body so that it
 * stays out of the logs. Read only.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { initData?: unknown; period?: unknown } | null;
  const user = openedBy(body?.initData);
  if (!user) return answer({ error: "unauthorized" }, 401);
  try {
    if (user !== (await ownerTelegramChat())) return answer({ error: "unauthorized" }, 401);
    return answer(await readStudio(readStudioPeriod(body?.period)));
  } catch (e) {
    console.error("[telegram-studio] not read:", e);
    return answer({ error: "unreadable" }, 500);
  }
}
