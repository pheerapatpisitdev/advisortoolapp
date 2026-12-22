import { supabaseAdmin } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/site-url";
import { displayNames } from "@/lib/auth/viewer";
import { readOverview, type Attention } from "@/lib/admin/overview-read";
import { conversationsSince } from "@/lib/crm/load";
import { rangeStart, summarise } from "@/lib/crm/summary";
import { readHealth } from "@/lib/ai/health";
import { healthLabel, type Health } from "@/lib/ai/health-rules";
import { spendSince } from "@/lib/ai/ledger";
import { budgetSpent, byProvider, knownModels, ledgerBetween, monthlyBudget, providerLabel, type ProviderCost } from "@/lib/ai/cost-alerts";
import { activityOf } from "@/lib/ai/activity-alert";

/**
 * The figures behind the owner's Telegram menu (owner, 2026-12-15: "ลิสต์เมนูในช่องแชท Telegram
 * สำหรับดูข้อมูลแดชบอร์ดต่างๆ", all seven chosen). Read only: nothing here writes. Each reader is
 * the same source the back-office page reads, so a figure in the chat is the figure on the page.
 * The words are made by pure functions apart from the reads, so they can be tested.
 */

/** Thailand keeps UTC+7 all year */
const BKK_MS = 7 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
const PAGE = 500;

/** Midnight in Thailand at the start of the day `now` falls in. */
export function bangkokToday(now = new Date()): Date {
  const b = new Date(now.getTime() + BKK_MS);
  return new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) - BKK_MS);
}

/** Midnight in Thailand on the first of this month. */
export function bangkokMonthStart(now = new Date()): Date {
  const b = new Date(now.getTime() + BKK_MS);
  return new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), 1) - BKK_MS);
}

const dayLabel = (d: Date) => d.toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", weekday: "short", day: "numeric", month: "short" });
const clock = (d: Date) => d.toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" });
const stamp = (d: Date) => `${dayLabel(d)} · ${clock(d)} น.`;
export const baht = (n: number) => `฿${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const n = (v: number) => v.toLocaleString("en-US");
/** a figure that could not be read is a dash, never a zero */
const or = <T>(v: T | null, show: (v: T) => string) => (v === null ? "— (อ่านไม่สำเร็จ)" : show(v));

async function safe<T>(what: string, read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (e) {
    console.error(`[telegram-menu] ${what} not read:`, e);
    return null;
  }
}

/* ── readers ──────────────────────────────────────────────────────────────────────────── */

export interface TopUps { count: number; people: number; satang: number; latest: { name: string; satang: number; at: Date }[] }

/** Paid top-ups since `from`, by when they were paid. */
export async function readTopUps(from: Date, to = new Date(), latest = 0): Promise<TopUps> {
  const rows: { agent_id: string; amount_satang: number | string; paid_at: string }[] = [];
  for (let at = 0; ; at += PAGE) {
    const { data, error } = await supabaseAdmin().from("ins_wallet_topups").select("agent_id, amount_satang, paid_at")
      .eq("status", "paid").gte("paid_at", from.toISOString()).lt("paid_at", to.toISOString())
      .order("paid_at", { ascending: false }).range(at, at + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as typeof rows));
    if ((data ?? []).length < PAGE) break;
  }
  const top = rows.slice(0, latest);
  const names = top.length ? await displayNames(top.map((r) => r.agent_id)).catch(() => ({} as Record<string, string>)) : {};
  return {
    count: rows.length,
    people: new Set(rows.map((r) => r.agent_id)).size,
    satang: rows.reduce((s, r) => s + Number(r.amount_satang ?? 0), 0),
    latest: top.map((r) => ({ name: names[r.agent_id] ?? "ผู้ใช้", satang: Number(r.amount_satang ?? 0), at: new Date(r.paid_at) })),
  };
}

export interface UseLine { task: string; agent_id: string | null; ask_id: string | null; id: string | number }

/** Ledger lines with a person behind them since `from`. */
async function usesBetween(from: Date, to: Date): Promise<UseLine[]> {
  const all: UseLine[] = [];
  for (let at = 0; ; at += PAGE) {
    const { data, error } = await supabaseAdmin().from("ins_usage_ledger").select("id, task, agent_id, ask_id")
      .not("agent_id", "is", null).gte("created_at", from.toISOString()).lt("created_at", to.toISOString())
      .order("created_at").range(at, at + PAGE - 1);
    if (error) throw new Error(error.message);
    all.push(...((data ?? []) as UseLine[]));
    if ((data ?? []).length < PAGE) break;
  }
  return all;
}

export interface PersonUse { id: string; uses: number; tools: { icon: string; did: string; times: number }[] }

/**
 * Each person's uses, counted as the live alert counts them: one per round (ask), a clip once
 * when its render is back, and none for the system's own calls. The busiest first.
 */
export function usesByPerson(lines: UseLine[]): PersonUse[] {
  const people = new Map<string, Map<string, { icon: string; did: string; rounds: Set<string> }>>();
  for (const l of lines) {
    if (!l.agent_id) continue;
    const a = activityOf(l.task);
    if (!a) continue;
    const tools = people.get(l.agent_id) ?? new Map();
    const t = tools.get(a.did) ?? { ...a, rounds: new Set<string>() };
    t.rounds.add(l.ask_id ?? `row:${l.id}`);
    tools.set(a.did, t);
    people.set(l.agent_id, tools);
  }
  return [...people.entries()].map(([id, tools]) => {
    const list = [...tools.values()].map((t) => ({ icon: t.icon, did: t.did, times: t.rounds.size })).sort((a, b) => b.times - a.times);
    return { id, uses: list.reduce((s, t) => s + t.times, 0), tools: list };
  }).sort((a, b) => b.uses - a.uses);
}

export interface NewMembers { count: number; latest: { name: string; office: string | null; at: Date }[] }

async function readNewMembers(from: Date, latest = 0): Promise<NewMembers> {
  const { data, error, count } = await supabaseAdmin().from("ins_members").select("name, office, created_at", { count: "exact" })
    .gte("created_at", from.toISOString()).order("created_at", { ascending: false }).limit(Math.max(latest, 1));
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { name: string | null; office: string | null; created_at: string }[];
  return { count: count ?? rows.length, latest: rows.slice(0, latest).map((r) => ({ name: r.name ?? "ไม่ทราบชื่อ", office: r.office, at: new Date(r.created_at) })) };
}

async function aiCostBetween(from: Date, to: Date): Promise<ProviderCost[]> {
  const [rows, known] = await Promise.all([ledgerBetween(from, to), knownModels()]);
  return byProvider(rows, known);
}

const sum = (lines: ProviderCost[]) => lines.reduce((s, l) => s + l.baht, 0);

/* ── the seven menus' words ───────────────────────────────────────────────────────────── */

export function todayText(a: {
  now: Date; attention: Attention[] | null;
  counts: { arrived: number; priced: number; interested: number } | null;
  aiCost: number | null; activePeople: number | null; topUps: TopUps | null; newMembers: number | null;
}): string {
  const out = [`📋 ภาพรวมวันนี้ (${stamp(a.now)})`, ""];
  out.push(`💬 คนทักเข้ามา ${or(a.counts, (c) => `${n(c.arrived)} · ได้เบี้ย ${n(c.priced)} · สนใจสมัคร ${n(c.interested)}`)}`);
  out.push(`🤖 ค่า AI ${or(a.aiCost, baht)}`);
  out.push(`👥 คนใช้งาน AI ${or(a.activePeople, (v) => `${n(v)} คน`)}`);
  out.push(`💰 เติมเงิน ${or(a.topUps, (t) => `${baht(t.satang / 100)} (${n(t.count)} ครั้ง)`)}`);
  out.push(`🆕 สมาชิกใหม่ ${or(a.newMembers, (v) => `${n(v)} คน`)}`);
  out.push("");
  if (a.attention === null) out.push("⚠️ อ่านเรื่องที่ค้างไม่สำเร็จ");
  else if (a.attention.length === 0) out.push("✅ ไม่มีเรื่องค้าง ระบบทำงานปกติ");
  else {
    out.push("⚠️ เรื่องที่ค้าง");
    for (const x of a.attention) out.push(`• ${x.title}`);
  }
  out.push("", siteUrl("/admin"));
  return out.join("\n");
}

export function aiText(a: {
  now: Date; today: ProviderCost[] | null; monthAll: number | null; budget: { spent: number; limit: number } | null;
}): string {
  const out = [`🤖 ค่า AI (${stamp(a.now)})`, ""];
  if (a.today === null) out.push("วันนี้: — (อ่านไม่สำเร็จ)");
  else {
    out.push(`วันนี้ ${baht(sum(a.today))} · ${n(a.today.reduce((s, l) => s + l.calls, 0))} ครั้ง`);
    if (a.today.length === 0) out.push("ยังไม่มีการใช้ AI วันนี้");
    for (const l of a.today) out.push(`• ${providerLabel(l.provider)}: ${baht(l.baht)} (${n(l.calls)} ครั้ง)`);
  }
  out.push("");
  out.push(`เดือนนี้ถึงตอนนี้ ${or(a.monthAll, baht)}`);
  if (a.budget) {
    const pct = a.budget.limit > 0 ? Math.round((a.budget.spent / a.budget.limit) * 100) : 0;
    out.push(`นับเข้างบ ${baht(a.budget.spent)} จากงบ ${baht(a.budget.limit)} (${pct}%)${pct >= 100 ? " 🚨" : pct >= 80 ? " ⚠️" : ""}`);
  } else out.push("งบรายเดือน: ยังไม่ได้ตั้ง หรืออ่านไม่สำเร็จ");
  out.push("", siteUrl("/admin/ai"));
  return out.join("\n");
}

export function topUpText(a: { now: Date; today: TopUps | null; month: TopUps | null }): string {
  const line = (t: TopUps) => `${baht(t.satang / 100)} · ${n(t.count)} ครั้ง · ${n(t.people)} คน`;
  const out = [`💰 เติมเงิน (${stamp(a.now)})`, ""];
  out.push(`วันนี้ ${or(a.today, line)}`);
  for (const x of a.today?.latest ?? []) out.push(`• ${clock(x.at)} ${x.name} ${baht(x.satang / 100)}`);
  out.push("", `เดือนนี้ ${or(a.month, line)}`);
  out.push("", siteUrl("/admin/topups"));
  return out.join("\n");
}

export function whoText(a: { now: Date; people: PersonUse[] | null; names: Record<string, string> }): string {
  const out = [`👥 ใครใช้งานวันนี้ (${stamp(a.now)})`, ""];
  if (a.people === null) out.push("อ่านไม่สำเร็จ ลองใหม่อีกครั้ง");
  else if (a.people.length === 0) out.push("วันนี้ยังไม่มีใครใช้ AI");
  else {
    out.push(`${n(a.people.length)} คน · ใช้ ${n(a.people.reduce((s, p) => s + p.uses, 0))} ครั้ง`, "");
    const shown = a.people.slice(0, 25);
    for (const p of shown) out.push(`• ${a.names[p.id] ?? "ผู้ใช้"}: ${p.tools.map((t) => `${t.icon}${t.times}`).join(" ")}`);
    if (a.people.length > shown.length) out.push(`…และอีก ${n(a.people.length - shown.length)} คน`);
    out.push("", "🎬 วิดีโอ 🎨 รูปภาพ ✍️ โพสต์ 💬 ถาม AI 📄 รีวิวเคลม ✂️ คลิป 🖼️ ภาพ/ถอดรูป 📊 FHC");
  }
  out.push("", siteUrl("/admin/history"));
  return out.join("\n");
}

export function membersText(a: { now: Date; today: number | null; week: NewMembers | null }): string {
  const out = [`🆕 สมาชิกใหม่ (${stamp(a.now)})`, ""];
  out.push(`วันนี้ ${or(a.today, (v) => `${n(v)} คน`)}`);
  out.push(`7 วันล่าสุด ${or(a.week, (w) => `${n(w.count)} คน`)}`);
  if (a.week?.latest.length) {
    out.push("", "ล่าสุด");
    for (const m of a.week.latest) out.push(`• ${dayLabel(m.at)} ${clock(m.at)} ${m.name}${m.office ? ` · ${m.office}` : ""}`);
  }
  out.push("", siteUrl("/admin/members"));
  return out.join("\n");
}

export function statusText(a: { now: Date; health: Health[] | null }): string {
  const out = [`🩺 สถานะ AI (${stamp(a.now)})`, ""];
  if (a.health === null) out.push("อ่านสถานะไม่สำเร็จ ลองใหม่อีกครั้ง");
  else if (a.health.length === 0) out.push("ยังไม่มีผลตรวจ (ตรวจทุก 30 นาที)");
  else {
    const down = a.health.filter((h) => !h.ok);
    out.push(down.length === 0 ? "✅ ใช้ได้ทุกเจ้า" : `❌ ใช้ไม่ได้ ${n(down.length)} เจ้า`, "");
    for (const h of [...a.health].sort((x, y) => Number(x.ok) - Number(y.ok))) {
      const since = !h.ok && h.downSince ? ` ตั้งแต่ ${stamp(new Date(h.downSince))}` : "";
      out.push(`${h.ok ? "✅" : "❌"} ${healthLabel(h.provider)}${since}`);
    }
    const last = a.health.map((h) => h.lastChecked).filter((x): x is string => Boolean(x)).sort().at(-1);
    if (last) out.push("", `ตรวจล่าสุด ${clock(new Date(last))} น.`);
  }
  out.push("", siteUrl("/admin/ai"));
  return out.join("\n");
}

export function weekText(a: {
  now: Date; counts: { arrived: number; priced: number; interested: number } | null; unanswered: number | null;
  aiCost: number | null; topUps: TopUps | null; newMembers: number | null; activePeople: number | null;
}): string {
  return [
    `📈 สรุป 7 วัน (ถึง ${stamp(a.now)})`, "",
    `💬 คนทักเข้ามา ${or(a.counts, (c) => n(c.arrived))}`,
    `📑 ได้เบี้ยไป ${or(a.counts, (c) => n(c.priced))}`,
    `✋ สนใจสมัคร ${or(a.counts, (c) => n(c.interested))}`,
    `❓ คำถามค้างตอบ ${or(a.unanswered, n)}`,
    `🤖 ค่า AI ${or(a.aiCost, baht)}`,
    `👥 คนใช้งาน AI ${or(a.activePeople, (v) => `${n(v)} คน`)}`,
    `💰 เติมเงิน ${or(a.topUps, (t) => `${baht(t.satang / 100)} (${n(t.count)} ครั้ง)`)}`,
    `🆕 สมาชิกใหม่ ${or(a.newMembers, (v) => `${n(v)} คน`)}`,
    "", siteUrl("/admin/crm?range=7d"),
  ].join("\n");
}

/* ── reading and wording, one menu at a time ──────────────────────────────────────────── */

export async function todayReport(now = new Date()): Promise<string> {
  const start = bangkokToday(now);
  const [overview, conv, cost, uses, topUps, members] = await Promise.all([
    safe("ภาพรวม", () => readOverview()),
    safe("บทสนทนา", () => conversationsSince(rangeStart("today", now))),
    safe("ค่า AI", () => aiCostBetween(start, now)),
    safe("การใช้งาน", () => usesBetween(start, now)),
    safe("เติมเงิน", () => readTopUps(start, now)),
    safe("สมาชิก", () => readNewMembers(start)),
  ]);
  const counts = conv === null ? null : summarise(conv, "today").counts;
  return todayText({
    now, attention: overview?.attention ?? null, counts,
    aiCost: cost === null ? null : sum(cost), activePeople: uses === null ? null : usesByPerson(uses).length,
    topUps, newMembers: members?.count ?? null,
  });
}

export async function aiReport(now = new Date()): Promise<string> {
  const [today, since, limit] = await Promise.all([
    safe("ค่า AI วันนี้", () => aiCostBetween(bangkokToday(now), now)),
    safe("รอบงบ", () => spendSince(now)),
    safe("งบ", () => monthlyBudget()),
  ]);
  const month = since ? await safe("ค่า AI เดือนนี้", () => budgetSpent(since)) : null;
  return aiText({ now, today, monthAll: month?.all ?? null, budget: limit !== null && month ? { spent: month.owner, limit } : null });
}

export async function topUpReport(now = new Date()): Promise<string> {
  const [today, month] = await Promise.all([
    safe("เติมเงินวันนี้", () => readTopUps(bangkokToday(now), now, 10)),
    safe("เติมเงินเดือนนี้", () => readTopUps(bangkokMonthStart(now), now)),
  ]);
  return topUpText({ now, today, month });
}

export async function whoReport(now = new Date()): Promise<string> {
  const lines = await safe("การใช้งาน", () => usesBetween(bangkokToday(now), now));
  const people = lines === null ? null : usesByPerson(lines);
  const names = people?.length ? await displayNames(people.map((p) => p.id)).catch(() => ({} as Record<string, string>)) : {};
  return whoText({ now, people, names });
}

export async function membersReport(now = new Date()): Promise<string> {
  const [today, week] = await Promise.all([
    safe("สมาชิกวันนี้", () => readNewMembers(bangkokToday(now))),
    safe("สมาชิก 7 วัน", () => readNewMembers(new Date(bangkokToday(now).getTime() - 6 * DAY_MS), 10)),
  ]);
  return membersText({ now, today: today?.count ?? null, week });
}

export async function statusReport(now = new Date()): Promise<string> {
  return statusText({ now, health: await safe("สถานะ AI", () => readHealth()) });
}

export async function weekReport(now = new Date()): Promise<string> {
  const start = new Date(bangkokToday(now).getTime() - 6 * DAY_MS);
  const [overview, cost, uses, topUps, members] = await Promise.all([
    safe("ภาพรวม", () => readOverview()),
    safe("ค่า AI", () => aiCostBetween(start, now)),
    safe("การใช้งาน", () => usesBetween(start, now)),
    safe("เติมเงิน", () => readTopUps(start, now)),
    safe("สมาชิก", () => readNewMembers(start)),
  ]);
  return weekText({
    now, counts: overview?.week.counts ?? null, unanswered: overview?.week.unanswered ?? null,
    aiCost: cost === null ? null : sum(cost), activePeople: uses === null ? null : usesByPerson(uses).length,
    topUps, newMembers: members?.count ?? null,
  });
}
