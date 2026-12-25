// A running top-up promotion, as the wallet page shows it (owner, 2026-12-25). The bonus itself is
// written by the database with the top-up (ins_wallet_credit_topup, 20261231_topup_promo.sql);
// nothing here gives any.
import { paysNothing, type Viewer } from "@/lib/auth/access";
import { memberAccess, passOpen } from "@/lib/members/access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { walletFrozen, walletSettings } from "./store";

export interface TopUpPromo {
  id: string;
  label: string;
  endsAt: string;
  capSatang: number;
  /** what this person can still earn of the cap */
  leftSatang: number;
}

/** The promotion running now, or null; null too when it cannot be read — the page then promises nothing. */
export async function runningPromo(agentId: string, now: Date = new Date()): Promise<TopUpPromo | null> {
  try {
    const db = supabaseAdmin();
    const { data, error } = await db.from("ins_topup_promos").select("id, label, ends_at, cap_satang")
      .lte("starts_at", now.toISOString()).gt("ends_at", now.toISOString())
      .order("starts_at", { ascending: false }).order("id").limit(1).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const { data: lots, error: lotError } = await db.from("ins_member_credits").select("amount_satang")
      .eq("member_id", agentId).eq("kind", "bonus").eq("promo_id", data.id);
    if (lotError) throw new Error(lotError.message);
    const earned = ((lots ?? []) as { amount_satang: number }[]).reduce((s, l) => s + Number(l.amount_satang), 0);
    const cap = Number(data.cap_satang);
    return { id: String(data.id), label: String(data.label), endsAt: String(data.ends_at), capSatang: cap, leftSatang: Math.max(0, cap - earned) };
  } catch (e) {
    console.error("top-up promotion unreadable:", e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * The promotion to put before someone as they open the app (owner, 2026-12-25): only for a person
 * who can top up now and has some of the cap left. The promotion is asked first, so on a day
 * without one this is a single small read. Null, never an error: a popup is no reason to lose a page.
 */
export async function promoFor(viewer: Viewer): Promise<TopUpPromo | null> {
  if (paysNothing(viewer) || viewer.kind === "demo") return null;
  try {
    const promo = await runningPromo(viewer.agentId);
    if (!promo || promo.leftSatang <= 0) return null;
    const [settings, frozen, access] = await Promise.all([walletSettings(), walletFrozen(viewer.agentId), memberAccess(viewer)]);
    return settings.enabled && !frozen && passOpen(access) ? promo : null;
  } catch (e) {
    console.error("promotion popup not read:", e instanceof Error ? e.message : e);
    return null;
  }
}
