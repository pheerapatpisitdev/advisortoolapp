import type { Figures } from "./figures";
import { assumptions, casesForGoal, incomeView, LIMITS, type IncomeInput } from "./income";
import { GOALS } from "./ticks";

/** "อยากมีเพิ่มเดือนละเท่านี้": the cases it takes, with a slower and a busier month beside it, in baht and never a rate */
export interface GoalStep {
  goal: number;
  /** null when no number of cases the calculator takes gets there */
  cases: number | null;
  three: { cases: number; total: number }[];
}
export interface GoalTable { steps: GoalStep[]; /** what the sums rest on, for the line under them */ notes: string[] }

/**
 * Every goal the page's buttons can reach, worked out before the talk begins: a press answers at once, and the
 * page still works where the signal does not. Persistency stays at the whole of the bonus and is not named: what is said to
 * a candidate never mentions it (owner, 2026-12-26).
 */
export function goalTable(raw: IncomeInput, f: Figures): GoalTable {
  const input = { ...raw, persistencyPct: 100 };
  const steps: GoalStep[] = [];
  for (let goal: number = GOALS.min; goal <= GOALS.max; goal += GOALS.step) {
    const cases = casesForGoal(goal, input, f);
    const v = incomeView({ ...input, cases: cases ?? LIMITS.cases.max }, f);
    steps.push({ goal, cases, three: [v.low, v.now, v.high].map((m) => ({ cases: m.cases, total: m.total })) });
  }
  return { steps, notes: assumptions(input, incomeView(input, f).figures).filter((t) => !t.startsWith("ความยั่งยืน")) };
}
