import { supabaseAdmin } from "@/lib/supabase/admin";
import { providerMap } from "@/lib/ai/provider-of";
import { buildProfit, type Profit } from "./ai-profit";
import { all } from "./usage-read";

/**
 * Reads what กำไรค่า AI counts for one period [from, to): the ledger's lines, the wallets'
 * charges, top-ups and refunds, and the members' passes; and what is in the wallets now. A
 * table that cannot be read throws, so the page says so rather than showing a profit that is
 * quietly wrong.
 */
export async function readProfit(from: Date, to: Date): Promise<Profit> {
  const db = supabaseAdmin();
  const lo = from.toISOString();
  const hi = to.toISOString();
  const [models, ledger, wallet, passes, balances, owners, supers] = await Promise.all([
    db.from("model_configs").select("provider, model_name"),
    all("ledger", (a, b) => db.from("ins_usage_ledger").select("model, task, agent_id, cost_thb")
      .gte("created_at", lo).lt("created_at", hi).order("created_at").order("id").range(a, b)),
    all("wallet", (a, b) => db.from("ins_wallet_entries").select("kind, round, amount_satang, credit_satang, cost_thb")
      .in("kind", ["charge", "topup", "clawback"]).gte("created_at", lo).lt("created_at", hi).order("created_at").order("id").range(a, b)),
    all("passes", (a, b) => db.from("ins_member_passes").select("kind, amount_satang, revokes")
      .in("kind", ["paid", "revoked"]).gte("created_at", lo).lt("created_at", hi).order("id").range(a, b)),
    // what is in the wallets now: the same however far back the period goes
    all("balances", (a, b) => db.from("ins_wallets").select("balance_satang").order("agent_id").range(a, b)).catch((e) => {
      console.error("ai profit: wallet balances not read:", e);
      return null;
    }),
    // who uses everything free: the owner's UnitOS account and the Super Admins
    db.from("ins_staff").select("agent_id").eq("is_owner", true),
    db.from("ins_super_admins").select("id"),
  ]);
  if (models.error) throw new Error(`models: ${models.error.message}`);
  if (owners.error) throw new Error(`owners: ${owners.error.message}`);
  if (supers.error) throw new Error(`super admins: ${supers.error.message}`);

  // agents given ใช้ฟรี on /admin/team are the owner's own cost too (2026-12-20); unreadable leaves them out
  const free = await db.from("ins_special_access").select("agent_id").eq("free_use", true);
  if (free.error) console.error("ai profit: free-use agents not read:", free.error.message);

  // a refund's row names the pass it cancels; what it takes back is what that pass was sold for
  const revokes = passes.filter((p) => p.kind === "revoked" && p.revokes != null).map((p) => Number(p.revokes));
  const sold = new Map<number, number>();
  if (revokes.length) {
    const { data, error } = await db.from("ins_member_passes").select("id, amount_satang").in("id", revokes);
    if (error) throw new Error(`passes refunded: ${error.message}`);
    for (const r of data ?? []) sold.set(Number(r.id), Number(r.amount_satang ?? 0));
  }

  return buildProfit({
    providerOf: providerMap((models.data ?? []) as { provider: string; model_name: string }[]),
    owners: new Set([...(owners.data ?? []).map((r) => String(r.agent_id)), ...(supers.data ?? []).map((r) => String(r.id)), ...(free.data ?? []).map((r) => String(r.agent_id))]),
    ledger: ledger.map((r) => ({ model: typeof r.model === "string" ? r.model : null, task: typeof r.task === "string" ? r.task : "", agentId: typeof r.agent_id === "string" ? r.agent_id : null, thb: Number(r.cost_thb ?? 0) })),
    charges: chargesOf(wallet),
    passes: passes.map((p) => ({
      satang: p.kind === "paid" ? Number(p.amount_satang ?? 0) : -(sold.get(Number(p.revokes)) ?? 0),
    })).filter((p) => p.satang !== 0),
    // a clawback is what a refund took back from a wallet; a shortfall it could not take is paid
    // later by more clawbacks, so over time they add up to what was refunded
    moneyIn: wallet.filter((r) => r.kind === "topup" || r.kind === "clawback")
      .map((r) => ({ kind: r.kind as "topup" | "clawback", satang: Number(r.amount_satang ?? 0) })),
    unspentSatang: balances ? balances.reduce((n, r) => n + Number(r.balance_satang ?? 0), 0) : null,
  });
}

/**
 * The wallets' charges as paid work. A member's pass credit paid for part or all of some rounds
 * (owner, 2026-10-17): that part's money came in with the pass, so only the own money's share of
 * a round counts as paid work and the rest of its cost falls under free rounds, as the pass's
 * rounds did; a round the credit paid in full is left out.
 */
export function chargesOf(rows: Record<string, unknown>[]): { round: string | null; satang: number; costThb: number }[] {
  return rows.filter((r) => r.kind === "charge").flatMap((r) => {
    const own = -Number(r.amount_satang ?? 0), credit = Number(r.credit_satang ?? 0), cost = Number(r.cost_thb ?? 0);
    if (credit > 0 && own <= 0) return [];
    return [{ round: typeof r.round === "string" ? r.round : null, satang: -own, costThb: credit > 0 ? cost * (own / (own + credit)) : cost }];
  });
}
