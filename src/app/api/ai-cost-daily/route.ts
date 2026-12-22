import type { NextRequest } from "next/server";
import { cronCallerIsOurs } from "@/lib/chat/cron-token";
import { runDailyCostSummary } from "@/lib/ai/cost-alerts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Yesterday's AI cost by provider to the owner's Telegram (owner, 2026-12-15). Called at 08:00 in
 * Thailand by the database's own scheduler (20261225_owner_money_alerts.sql), with the same token
 * as the AI health check.
 */
export async function POST(req: NextRequest) {
  if (!(await cronCallerIsOurs(req.headers.get("authorization")))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const r = await runDailyCostSummary();
    return Response.json({ ok: true, sent: r.sent, total: Number(r.total.toFixed(2)) });
  } catch (e) {
    console.error("[ai-cost] daily summary failed:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
