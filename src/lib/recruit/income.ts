import { PAY_MODES, noteOf, type Figures, type FiguresNote, type PayMode, type Tier } from "./figures";

/**
 * What an agent earns in the first year from a number of cases a month. Pure, and run on the server: it
 * takes the figures, and what goes to the browser (`IncomeView`) has amounts in it and no rate.
 *
 * Two things the owner's earlier calculator got wrong are right here (blueprint, 2026-12-25): each quarter's
 * bonus is worked out on that quarter's own amount, never on the year's, and what the year-end bonus counts
 * is the figures' to say (`yearEndBase`).
 */

export interface IncomeInput {
  /** cases closed a month */
  cases: number;
  /** first-year premium a case, baht */
  premium: number;
  /** first-year commission, % */
  ratePct: number;
  mode: PayMode;
  persistencyPct: number;
}

export const LIMITS = {
  cases: { min: 0, max: 30, step: 1 },
  premium: { min: 5_000, max: 500_000, step: 5_000 },
  ratePct: { min: 1, max: 40, step: 1 },
  persistencyPct: { min: 0, max: 100, step: 5 },
  goal: { min: 5_000, max: 500_000, step: 5_000 },
} as const;

export const DEFAULT_INPUT: IncomeInput = { cases: 2, premium: 20_000, ratePct: 30, mode: "annual", persistencyPct: 100 };

const clamp = (v: unknown, { min, max }: { min: number; max: number }, or: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : or;

/** whatever a browser sent, made into an input the calculator can take */
export function cleanInput(raw: Partial<IncomeInput> | null | undefined): IncomeInput {
  const d = DEFAULT_INPUT;
  return {
    cases: clamp(raw?.cases, LIMITS.cases, d.cases),
    premium: clamp(raw?.premium, LIMITS.premium, d.premium),
    ratePct: clamp(raw?.ratePct, LIMITS.ratePct, d.ratePct),
    mode: PAY_MODES.some((m) => m.id === raw?.mode) ? raw!.mode! : d.mode,
    persistencyPct: clamp(raw?.persistencyPct, LIMITS.persistencyPct, d.persistencyPct),
  };
}

/** the rate of the highest tier reached; satang-rounded first, so 0.1 + 0.2 never misses a tier by a hair */
function tierRate(tiers: Tier[], amount: number): number {
  const a = Math.round(amount * 100) / 100;
  let rate = 0;
  for (const t of tiers) if (a >= t.min) rate = t.rate;
  return rate;
}

export interface YearIncome { commission: number; quarters: number[]; yearEnd: number }

/** a year of it, from each month's cases (twelve of them), unrounded */
export function yearIncome(casesByMonth: number[], input: Omit<IncomeInput, "cases">, f: Figures): YearIncome {
  const keep = Math.min(input.persistencyPct, f.persistencyCapPct) / 100;
  const byMonth = casesByMonth.map((c) => c * input.premium * (input.ratePct / 100));
  const commission = byMonth.reduce((a, b) => a + b, 0);
  const credit = commission * f.modeFactor[input.mode];
  const quarters = [0, 3, 6, 9].map((from) => {
    const q = byMonth.slice(from, from + 3).reduce((a, b) => a + b, 0) * f.modeFactor[input.mode];
    return q * tierRate(f.quarterTiers, q) * keep;
  });
  const base = f.yearEndBase === "credit" ? credit : commission;
  return { commission, quarters, yearEnd: base * tierRate(f.yearTiers, base) * keep };
}

/** a month's share of the year, each part in whole baht and the total their sum, so the screen adds up */
export interface MonthIncome { cases: number; commission: number; quarterly: number; yearEnd: number; total: number }

export function monthIncome(input: IncomeInput, f: Figures): MonthIncome {
  const y = yearIncome(Array(12).fill(input.cases), input, f);
  const commission = Math.round(y.commission / 12);
  const quarterly = Math.round(y.quarters.reduce((a, b) => a + b, 0) / 12);
  const yearEnd = Math.round(y.yearEnd / 12);
  return { cases: input.cases, commission, quarterly, yearEnd, total: commission + quarterly + yearEnd };
}

/** the two always shown beside it, one selling less and one selling more: nobody sees a good month alone */
export function besideCases(cases: number): [low: number, high: number] {
  return [Math.floor(cases / 2), Math.max(1, cases * 2)];
}

export interface IncomeView {
  input: IncomeInput;
  now: MonthIncome;
  low: MonthIncome;
  high: MonthIncome;
  /** the fewest cases a month at which the quarterly bonus steps up again, when some number does */
  stepUp: { cases: number } | null;
  figures: FiguresNote;
}

export function incomeView(input: IncomeInput, f: Figures): IncomeView {
  const [low, high] = besideCases(input.cases);
  const rateAt = (cases: number) => tierRate(f.quarterTiers, cases * 3 * input.premium * (input.ratePct / 100) * f.modeFactor[input.mode]);
  const here = rateAt(input.cases);
  let step: { cases: number } | null = null;
  for (let c = input.cases + 1; c <= LIMITS.cases.max && !step; c++) if (rateAt(c) > here) step = { cases: c };
  return {
    input,
    now: monthIncome(input, f),
    low: monthIncome({ ...input, cases: low }, f),
    high: monthIncome({ ...input, cases: high }, f),
    stepUp: input.persistencyPct > 0 ? step : null,
    figures: noteOf(f),
  };
}

/** the fewest whole cases a month that reach `goal` baht a month, or null past the calculator's end */
export function casesForGoal(goal: number, input: IncomeInput, f: Figures): number | null {
  for (let cases = 1; cases <= LIMITS.cases.max; cases++) if (monthIncome({ ...input, cases }, f).total >= goal) return cases;
  return null;
}

export const baht = (n: number) => Math.round(n).toLocaleString("en-US");

/** the words every income carries, in the same frame as the figure; nobody can switch them off */
export const NOT_A_PROMISE = "ตัวอย่างการคำนวณ ไม่ใช่รายได้ที่รับรอง";

export function assumptions(input: IncomeInput, note: FiguresNote): string[] {
  return [
    `เบี้ย ${baht(input.premium)} บาทต่อเคส`,
    `ค่าคอม ${input.ratePct}%`,
    `ชำระ${PAY_MODES.find((m) => m.id === input.mode)!.label}`,
    `ความยั่งยืน ${input.persistencyPct}%`,
    note.sample ? `อัตราสมมติ ปี ${note.year}` : `อัตราปี ${note.year}${note.confirmed ? "" : " (ยังไม่ยืนยัน)"}`,
    "ยังไม่หักภาษี",
    "ไม่รวมค่าคอมปีต่อ",
  ];
}
