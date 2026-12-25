/**
 * The company's rates and promotion rules for one year, as data.
 *
 * Advisor Recruit (owner, 2026-12-25: a tool of its own, on Advisor Tool's back end). The rates are the
 * company's own and this repository is public, so NO REAL RATE IS WRITTEN IN IT: not here, not in a test,
 * not in a migration. They live in ins_recruit_figures, one row a year, read on the server only
 * (./figures-store.ts); the browser is sent worked-out amounts. What the repository has is ./sample.ts,
 * made-up numbers for trying the screens. A new year is a new row, not a code change.
 */

export type PayMode = "annual" | "semi" | "monthly";
export const PAY_MODES: readonly { id: PayMode; label: string }[] = [
  { id: "annual", label: "รายปี" },
  { id: "semi", label: "ราย 6 เดือน" },
  { id: "monthly", label: "รายเดือน" },
];

/** from `min` baht up, the bonus is `rate` of the amount (0.1 = 10%) */
export interface Tier { min: number; rate: number }

/**
 * One line of the promotion list. "sum" adds other lines up, each no further than its cap; "done" is
 * finished or not (a course); the rest are a number to reach.
 */
export interface GrowthRule {
  id: string;
  label: string;
  kind: "baht" | "people" | "percent" | "months" | "done" | "sum";
  target: number;
  hint?: string;
  /** for "sum" */
  of?: { id: string; cap?: number }[];
}

export interface Figures {
  /** พ.ศ. */
  year: number;
  /** made-up numbers: every screen says so */
  sample: boolean;
  /** the owner has checked them against the company's own paper */
  confirmed: boolean;
  /** what a commission counts for toward the quarterly bonus, by how the premium is paid */
  modeFactor: Record<PayMode, number>;
  quarterTiers: Tier[];
  yearTiers: Tier[];
  /**
   * What the year-end bonus is worked out on: the first-year commission, or the credit (commission × modeFactor).
   * The owner's two calculators disagree (blueprint, 2026-12-25), so it is a setting of the year, not of the code.
   */
  yearEndBase: "commission" | "credit";
  /** a bonus is multiplied by the persistency, no higher than this */
  persistencyCapPct: number;
  /** the next step for an agent, and what it takes */
  promotion: { title: string; rules: GrowthRule[]; /** months (1–12) a promotion takes effect on the 1st of */ rounds: number[] };
}

const num = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

function tiers(v: unknown): Tier[] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const out: Tier[] = [];
  for (const t of v as Tier[]) {
    if (!t || !num(t.min, 0, 1e9) || !num(t.rate, 0, 1)) return null;
    if (out.length && t.min <= out[out.length - 1].min) return null;
    out.push({ min: t.min, rate: t.rate });
  }
  return out;
}

const KINDS = ["baht", "people", "percent", "months", "done", "sum"];

function rules(v: unknown): GrowthRule[] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const seen = new Set<string>();
  const out: GrowthRule[] = [];
  for (const r of v as GrowthRule[]) {
    if (!r || typeof r.id !== "string" || !r.id || seen.has(r.id) || typeof r.label !== "string" || !r.label) return null;
    if (!KINDS.includes(r.kind) || !num(r.target, 0, 1e9)) return null;
    if (r.kind === "sum" && !(Array.isArray(r.of) && r.of.length > 0 && r.of.every((p) => seen.has(p.id) && (p.cap === undefined || num(p.cap, 0, 1e9))))) return null;
    seen.add(r.id);
    out.push({ id: r.id, label: r.label, kind: r.kind, target: r.target, ...(r.hint ? { hint: String(r.hint) } : {}), ...(r.kind === "sum" ? { of: r.of } : {}) });
  }
  return out;
}

/**
 * A year's figures out of the database, or null when anything in them is not as it should be: a page
 * with no income on it is better than one with a wrong income on it.
 */
export function parseFigures(year: number, confirmed: boolean, raw: unknown): Figures | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  const mode = d.modeFactor as Record<PayMode, number> | undefined;
  const quarterTiers = tiers(d.quarterTiers);
  const yearTiers = tiers(d.yearTiers);
  const promo = d.promotion as Figures["promotion"] | undefined;
  const list = rules(promo?.rules);
  if (!mode || !PAY_MODES.every((m) => num(mode[m.id], 0, 2)) || !quarterTiers || !yearTiers || !list) return null;
  if (d.yearEndBase !== "commission" && d.yearEndBase !== "credit") return null;
  if (!num(d.persistencyCapPct, 1, 200) || typeof promo?.title !== "string" || !promo.title) return null;
  if (!Array.isArray(promo.rounds) || !promo.rounds.every((m) => Number.isInteger(m) && num(m, 1, 12))) return null;
  return {
    year, sample: false, confirmed,
    modeFactor: { annual: mode.annual, semi: mode.semi, monthly: mode.monthly },
    quarterTiers, yearTiers, yearEndBase: d.yearEndBase, persistencyCapPct: d.persistencyCapPct,
    promotion: { title: promo.title, rules: list, rounds: [...promo.rounds].sort((a, b) => a - b) },
  };
}

/** what a screen may know about the figures it shows: never a rate */
export interface FiguresNote { year: number; sample: boolean; confirmed: boolean }
export const noteOf = (f: Figures): FiguresNote => ({ year: f.year, sample: f.sample, confirmed: f.confirmed });

/** the year in พ.ศ., as it is in Bangkok */
export function thaiYear(at: Date = new Date()): number {
  return new Date(at.getTime() + 7 * 3_600_000).getUTCFullYear() + 543;
}
