import { supabaseAdmin } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/site-url";
import { alertMoney } from "@/lib/line/owner-alert";
import { balanceSatang } from "./store";

/**
 * Tells the owner a wallet top-up was paid (owner, 2026-12-15): only a session Stripe says is paid
 * and that this webhook credited for the first time, never an expired or failed checkout, nor the
 * same event sent twice.
 */

const baht = (satang: number) => `฿${(satang / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

const when = (d: Date) => d.toLocaleString("th-TH", {
  timeZone: "Asia/Bangkok", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
});

export interface TopUpWho { name: string | null; code: string | null; unit: string | null; office: string | null }

/** The alert's words. */
export function topUpText(a: { who: TopUpWho; satang: number; balanceSatang: number | null; at: Date }): string {
  const name = a.who.name ?? "ไม่ทราบชื่อ";
  const tags = [a.who.code ? `ตัวแทน ${a.who.code}` : null, a.who.unit ? `หน่วย ${a.who.unit}` : null].filter(Boolean).join(" · ");
  return [
    "💰 มีคนเติมเงินเข้าระบบ",
    `${name}${tags ? ` (${tags})` : ""}`,
    ...(a.who.office ? [a.who.office] : []),
    `ยอดเติม ${baht(a.satang)}`,
    ...(a.balanceSatang !== null ? [`ยอดในกระเป๋าตอนนี้ ${baht(a.balanceSatang)}`] : []),
    `${when(a.at)} น.`,
    siteUrl("/admin/topups"),
  ].join("\n");
}

async function whoIs(agentId: string): Promise<TopUpWho> {
  const db = supabaseAdmin();
  const agent = await db.from("agents").select("name, agent_code, unit, tenant:tenants(name)").eq("id", agentId).maybeSingle();
  if (!agent.error && agent.data) {
    const a = agent.data as { name: string | null; agent_code: string | null; unit: string | null; tenant: { name: string | null } | { name: string | null }[] | null };
    const tenant = Array.isArray(a.tenant) ? a.tenant[0] : a.tenant;
    return { name: a.name, code: a.agent_code, unit: a.unit, office: tenant?.name ?? null };
  }
  const member = await db.from("ins_members").select("name, office").eq("id", agentId).maybeSingle();
  const m = member.data as { name: string | null; office: string | null } | null;
  return { name: m?.name ?? null, code: null, unit: null, office: m?.office ?? null };
}

/** Never throws: the money is already in the wallet, and a message that could not go out is only logged. */
export async function alertTopUp(agentId: string, satang: number, at = new Date()): Promise<boolean> {
  try {
    const [who, balance] = await Promise.all([
      whoIs(agentId).catch((): TopUpWho => ({ name: null, code: null, unit: null, office: null })),
      balanceSatang(agentId).catch(() => null),
    ]);
    return await alertMoney("notify_wallet_topup", topUpText({ who, satang, balanceSatang: balance, at }));
  } catch (e) {
    console.error(`[wallet] top-up alert for ${agentId} not sent:`, e);
    return false;
  }
}
