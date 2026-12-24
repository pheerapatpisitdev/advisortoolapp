import { ROUND_NAMES } from "@/lib/wallet/labels";
import { buildStats, periodRange, ROUND_TOOL, taskTool, type StatsInput, type ToolKey } from "./usage";

/**
 * สถิติสตูดิโอ, the owner's page inside Telegram (owner chose ก, 2026-12-22, mockup
 * https://claude.ai/artifact/WbRojLfBfqCFQoaafbZdCC): what is made in Studio alone, counted by the
 * same rules as /admin/stats (usage.ts), so a tool's figure here is its figure there. The
 * calculators, ถาม AI and FHC are left out. Pure: studio-read.ts hands over the rows.
 */

export type StudioPeriod = "today" | "7d" | "30d" | "month";
export const STUDIO_PERIODS: StudioPeriod[] = ["today", "7d", "30d", "month"];
export const readStudioPeriod = (v: unknown): StudioPeriod => STUDIO_PERIODS.find((p) => p === v) ?? "7d";

const NAMES: Partial<Record<ToolKey, string>> = {
  video: "วิดีโอ", draw: "วาดภาพ", write: "เขียนโพสต์", claim: "รีวิวเคลม", describe: "ถอดรูป", clip: "ถอดเสียงคลิป", thumbnail: "ภาพปก", post: "โพสต์ขึ้นเพจ",
};
const isStudio = (tool: string) => tool in NAMES;

/** the period, and the one before it to compare with: yesterday, the days before, or last month */
export function studioRanges(p: StudioPeriod, now: Date): { from: Date; to: Date; before: Date } {
  const [from, to] = periodRange(p, now);
  const before = p === "month" ? periodRange("month", new Date(from.getTime() - 1))[0] : new Date(from.getTime() - (to.getTime() - from.getTime()));
  return { from, to, before };
}

/** Studio's rows alone. A round that did any Studio work keeps all its lines, so its whole cost is counted. */
export function studioRows(s: StatsInput): StatsInput {
  const rounds = new Set(s.ledger.filter((l) => l.askId && isStudio(taskTool(l.task))).map((l) => l.askId));
  return {
    ...s,
    ledger: s.ledger.filter((l) => isStudio(taskTool(l.task)) || (l.askId && rounds.has(l.askId))),
    rounds: s.rounds.filter((r) => isStudio(ROUND_TOOL[r.action] ?? "")),
    customers: [], sends: [], opens: [],
  };
}

export interface Count { name: string; n: number }
export interface StudioCharge { round: string | null; satang: number; creditSatang: number }
export interface StudioClip { status: string; look: string }
interface Totals { uses: number; people: number; thb: number; paidSatang: number }

export interface StudioStats {
  period: StudioPeriod;
  /** the first and last day counted, YYYY-MM-DD */
  from: string; to: string;
  now: Totals & { creditSatang: number };
  before: Totals;
  daily: { day: string; uses: number }[];
  tools: Count[]; looks: Count[]; plans: Count[];
  people: { id: string; uses: number }[];
  clips: { done: number; failed: number; making: number };
}

/** the biggest `max`, the rest put together as อื่น ๆ, always last */
export function topOf(list: Count[], max: number): Count[] {
  const named = list.filter((c) => c.name !== "อื่น ๆ").sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  const rest = [...named.slice(max), ...list.filter((c) => c.name === "อื่น ๆ")].reduce((t, c) => t + c.n, 0);
  return [...named.slice(0, max), ...(rest ? [{ name: "อื่น ๆ", n: rest }] : [])];
}

const charged = (list: StudioCharge[]) => {
  const mine = list.filter((c) => c.round !== null && c.round in ROUND_NAMES && c.round !== "line-ask");
  // `|| 0`: nothing taken is 0, not -0
  return { paidSatang: -mine.reduce((t, c) => t + c.satang, 0) || 0, creditSatang: mine.reduce((t, c) => t + c.creditSatang, 0) };
};

export function buildStudio(a: {
  period: StudioPeriod; now: StatsInput; before: StatsInput; charges: StudioCharge[]; chargesBefore: StudioCharge[]; clips: StudioClip[];
}): StudioStats {
  const s = buildStats(studioRows(a.now));
  const b = buildStats(studioRows(a.before));
  const looks = new Map<string, number>();
  for (const c of a.clips) looks.set(c.look || "อื่น ๆ", (looks.get(c.look || "อื่น ๆ") ?? 0) + 1);
  const done = a.clips.filter((c) => c.status === "done").length;
  const failed = a.clips.filter((c) => c.status === "failed").length;
  return {
    period: a.period, from: s.daily[0]?.day ?? "", to: s.daily.at(-1)?.day ?? "",
    now: { uses: s.totals.uses, people: s.totals.people, thb: s.totals.thbUser, ...charged(a.charges) },
    before: { uses: b.totals.uses, people: b.totals.people, thb: b.totals.thbUser, paidSatang: charged(a.chargesBefore).paidSatang },
    daily: s.daily,
    tools: s.tools.filter((t) => t.uses > 0).map((t) => ({ name: NAMES[t.key] ?? t.name, n: t.uses })),
    looks: topOf([...looks].map(([name, n]) => ({ name, n })), 6),
    plans: topOf((s.tools.find((t) => t.key === "video")?.parts ?? []).map((x) => ({ name: x.name, n: x.uses })), 5),
    people: s.people.filter((p) => p.uses > 0).slice(0, 5).map((p) => ({ id: p.agentId, uses: p.uses })),
    clips: { done, failed, making: a.clips.length - done - failed },
  };
}
