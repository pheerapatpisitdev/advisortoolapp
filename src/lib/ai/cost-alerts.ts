import { supabaseAdmin } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/site-url";
import { alertMoney, claimBudgetAlert, moneySwitches } from "@/lib/line/owner-alert";
import { walletChargedThb } from "@/lib/wallet/store";
import { monthSpend, RESERVATION_MODEL, spendSince } from "./ledger";

/**
 * Two of the owner's money alerts on AI (owner, 2026-12-15, by Telegram):
 *  - every morning, what each AI provider cost yesterday (Thai day), with the total and the month so far;
 *  - the moment the month's AI budget is reached, once per budget and spend period.
 * The third, a paid wallet top-up, is in src/lib/wallet/topup-alert.ts.
 */

/** Thailand keeps UTC+7 all year; the same constant as src/lib/ai/ledger.ts */
const BKK_MS = 7 * 60 * 60_000;

/** Yesterday in Thailand, as the two instants that bound it and the date the message names. */
export function bangkokYesterday(now = new Date()): { from: Date; to: Date; label: string } {
  const bkk = new Date(now.getTime() + BKK_MS);
  const todayStart = Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth(), bkk.getUTCDate()) - BKK_MS;
  const from = new Date(todayStart - 24 * 60 * 60_000);
  const label = from.toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", weekday: "short", day: "numeric", month: "short" });
  return { from, to: new Date(todayStart), label };
}

/** How each provider is named in the message. */
const PROVIDER_LABEL: Record<string, string> = {
  anthropic: "Anthropic (Claude)",
  openai: "OpenAI (GPT)",
  google: "Google (Gemini)",
  openrouter: "OpenRouter",
  elevenlabs: "ElevenLabs (เสียง)",
  paxa: "Paxa Labs (เสียง)",
  cloudrun: "Google Cloud Run (เรนเดอร์คลิป)",
};

export const providerLabel = (p: string) => PROVIDER_LABEL[p] ?? p;

/**
 * Which provider a ledger line's model was paid to: the model table's word when it knows the
 * name, else read from the name itself. The render service writes "cloudrun" (src/lib/video/jobs.ts).
 */
export function providerOf(model: string, known: Map<string, string>): string {
  const k = known.get(model);
  if (k) return k;
  const m = model.toLowerCase();
  if (m === "cloudrun" || m.startsWith("cloudrun")) return "cloudrun";
  if (m.includes("/") || m.endsWith(":free")) return "openrouter";
  if (m.startsWith("claude")) return "anthropic";
  if (/^(gpt|o\d|dall-e|whisper|tts-1|chatgpt|text-embedding)/.test(m)) return "openai";
  if (/^(gemini|imagen|veo|text-embedding-004|embedding-)/.test(m)) return "google";
  if (m.includes("eleven")) return "elevenlabs";
  if (m.startsWith("paxa")) return "paxa";
  return "อื่น ๆ";
}

export interface ProviderCost { provider: string; baht: number; calls: number }

/** One line per provider, the dearest first; reservations (money set aside, not spent) left out. */
export function byProvider(rows: { model: string | null; cost_thb: number | string | null }[], known: Map<string, string>): ProviderCost[] {
  const acc = new Map<string, ProviderCost>();
  for (const r of rows) {
    if (!r.model || r.model === RESERVATION_MODEL) continue;
    const p = providerOf(r.model, known);
    const line = acc.get(p) ?? { provider: p, baht: 0, calls: 0 };
    line.baht += Number(r.cost_thb ?? 0);
    line.calls += 1;
    acc.set(p, line);
  }
  return [...acc.values()].sort((a, b) => b.baht - a.baht);
}

const baht = (n: number) => `฿${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const count = (n: number) => n.toLocaleString("en-US");

/** The morning message's words. */
export function dailyCostText(a: {
  label: string;
  lines: ProviderCost[];
  /** everything the ledger holds since the spend period began, whoever paid */
  monthTotal: number | null;
  /** what counts against the owner's budget (agents' wallet rounds taken off), with the budget */
  budget: { spent: number; limit: number } | null;
}): string {
  const total = a.lines.reduce((s, l) => s + l.baht, 0);
  const calls = a.lines.reduce((s, l) => s + l.calls, 0);
  const out = [`📊 ค่า AI เมื่อวาน (${a.label})`, `รวม ${baht(total)} · ${count(calls)} ครั้ง`, ""];
  if (a.lines.length === 0) out.push("ไม่มีการใช้ AI");
  for (const l of a.lines) out.push(`• ${providerLabel(l.provider)}: ${baht(l.baht)} (${count(l.calls)} ครั้ง)`);
  out.push("");
  if (a.monthTotal !== null) out.push(`เดือนนี้ถึงตอนนี้ ${baht(a.monthTotal)}`);
  if (a.budget) {
    const pct = a.budget.limit > 0 ? Math.round((a.budget.spent / a.budget.limit) * 100) : 0;
    out.push(`นับเข้างบ ${baht(a.budget.spent)} จากงบ ${baht(a.budget.limit)} (${pct}%)`);
  }
  out.push(siteUrl("/admin/ai"));
  return out.join("\n");
}

/** The budget alert's words. */
export function budgetReachedText(spent: number, limit: number): string {
  return [
    "🚨 ค่า AI ถึงงบของเดือนนี้แล้ว",
    `ใช้ไป ${baht(spent)} จากงบ ${baht(limit)}`,
    "บอทและงาน AI ที่ใช้งบของคุณหยุดแล้ว งานที่ตัวแทนจ่ายจากกระเป๋าเงินยังทำได้",
    "เพิ่มงบหรือรีเซ็ตยอดได้ที่หน้า ตั้งค่า AI",
    siteUrl("/admin/ai"),
  ].join("\n");
}

/** rows per page when reading the ledger; under the library's own cap */
const PAGE = 500;

export async function ledgerBetween(from: Date, to: Date): Promise<{ model: string | null; cost_thb: number | null }[]> {
  const db = supabaseAdmin();
  const all: { model: string | null; cost_thb: number | null }[] = [];
  for (let at = 0; ; at += PAGE) {
    const { data, error } = await db.from("ins_usage_ledger").select("model, cost_thb")
      .gte("created_at", from.toISOString()).lt("created_at", to.toISOString())
      .order("created_at").range(at, at + PAGE - 1);
    if (error) throw new Error(`อ่านค่าใช้จ่าย AI ไม่ได้: ${error.message}`);
    const rows = (data ?? []) as { model: string | null; cost_thb: number | null }[];
    all.push(...rows);
    if (rows.length < PAGE) break;
  }
  return all;
}

export async function knownModels(): Promise<Map<string, string>> {
  const { data, error } = await supabaseAdmin().from("model_configs").select("model_name, provider");
  if (error) {
    console.error("[ai-cost] model table not read; providers read from names:", error.message);
    return new Map();
  }
  return new Map(((data ?? []) as { model_name: string; provider: string }[]).map((m) => [m.model_name, m.provider]));
}

export async function monthlyBudget(): Promise<number | null> {
  const { data, error } = await supabaseAdmin().from("ins_ai_settings").select("monthly_budget_thb").maybeSingle();
  if (error) throw new Error(error.message);
  const v = (data as { monthly_budget_thb: number | string | null } | null)?.monthly_budget_thb;
  const n = v === null || v === undefined ? NaN : Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** What counts against the owner's budget: the period's spend less agents' wallet rounds, as the guard reads it. */
export async function budgetSpent(since: Date): Promise<{ all: number; owner: number }> {
  const [spend, paidByAgents] = await Promise.all([monthSpend(since), walletChargedThb(since).catch(() => 0)]);
  return { all: spend.baht, owner: Math.max(0, spend.baht - paidByAgents) };
}

/** The morning summary, run by the database's scheduler (20261225_owner_money_alerts.sql). */
export async function runDailyCostSummary(now = new Date()): Promise<{ sent: boolean; total: number }> {
  const day = bangkokYesterday(now);
  const [rows, known, since, limit] = await Promise.all([
    ledgerBetween(day.from, day.to), knownModels(), spendSince(now), monthlyBudget().catch(() => null),
  ]);
  const lines = byProvider(rows, known);
  const month = await budgetSpent(since).catch((e) => { console.error("[ai-cost] month not read:", e); return null; });
  const text = dailyCostText({
    label: day.label, lines, monthTotal: month?.all ?? null,
    budget: limit !== null && month ? { spent: month.owner, limit } : null,
  });
  // the budget may have been reached by a call the guard never saw refused; the morning run tells it too
  if (limit !== null && month) await alertIfBudgetReached(month.owner, limit, since);
  const sent = await alertMoney("notify_ai_cost_daily", text);
  return { sent, total: lines.reduce((s, l) => s + l.baht, 0) };
}

/**
 * Tells the owner, once, that the month's budget is reached. Called by the AI client the moment it
 * refuses a call over budget, and by the scheduled checks. Never throws.
 */
export async function alertIfBudgetReached(spent: number, limit: number, since: Date): Promise<boolean> {
  if (!(limit > 0) || spent < limit) return false;
  try {
    const switches = await moneySwitches();
    if (!switches?.notify_ai_budget) return false;
    if (!(await claimBudgetAlert(`${since.toISOString()}|${limit}`))) return false;
    return await alertMoney("notify_ai_budget", budgetReachedText(spent, limit));
  } catch (e) {
    console.error("[ai-cost] budget alert not sent:", e);
    return false;
  }
}

/** The budget read fresh and checked, for the scheduled runs (every 30 minutes with the AI health check). */
export async function checkBudgetNow(now = new Date()): Promise<boolean> {
  try {
    const limit = await monthlyBudget();
    if (limit === null) return false;
    const since = await spendSince(now);
    const { owner } = await budgetSpent(since);
    return await alertIfBudgetReached(owner, limit, since);
  } catch (e) {
    console.error("[ai-cost] budget not checked:", e);
    return false;
  }
}
