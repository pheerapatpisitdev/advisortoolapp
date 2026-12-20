import type { ModePremium } from "@/calc/mode-premiums";
import { formatBaht } from "@/calc/money";
import { budgetFit, type PageBudget } from "@/lib/budget-sum";
import { iHealthyCard } from "@/lib/ihealthy-card";
import { iShieldModes, termAt as iShieldTermAt, termTakes } from "@/lib/ishield-quote";
import { iShieldTable } from "@/lib/ishield-table";
import { lifeProtectModes, termAt as lifeProtectTermAt } from "@/lib/lifeprotect-quote";
import { lifeProtectTable } from "@/lib/lifeprotect-table";
import { lifeProtectPriced } from "@/lib/lifeprotect-card";
import { ISHIELD_SUMS, LIFEPROTECT_BUDGET_SUMS } from "@/lib/quote-pdf/pages";
import { legacyFromBudget } from "./legacy";
import { pensionFromBudget } from "./pension";
import { plbFromBudget } from "./plb";
import { gsFromBudget } from "./gsaving";
import { easyProtectFromBudget } from "./easyprotect";
import { lifeTreasureFromBudget } from "./lifetreasure";
import { ci123FromBudget } from "./ci123";
import { cancerFromBudget } from "./cancer";
import { twelvePlFromBudget } from "./twelvepl";
import { setupQuery } from "./ihealthy-setup";
import { iHealthyPlanCodes } from "./script";
import type { VideoInput } from "./script";

/**
 * วิดีโอนำเสนอ from a budget (owner, 2026-10-11): the agent gives what the customer can save and
 * the plan is worked out for them — the biggest sum whose instalment fits (Life Protect, iShield:
 * the sales pages' own budgetFit on their own sum lists) or the richest health plan whose
 * instalment fits (iHealthy Ultra), or the sum the premium buys to the baht (บำนาญ 95), or the
 * largest legacy whose instalment fits, monthly only where the company takes it (มรดก, legacy.ts), or the
 * largest of the /plb page's sums on the chosen term, likewise (Protection Life, plb.ts). What comes back is an ordinary arrangement, so everything
 * after it — facts, script, drawing — is the clip it always was.
 */

export interface Budget { baht: number; per: "month" | "year" }
export const BUDGET_LIMITS = { month: { min: 500, max: 1_000_000 }, year: { min: 6_000, max: 12_000_000 } } as const;

const NOT_SOLD = "แผนนี้คิดราคาไม่ได้ในอายุนี้ ลองเปลี่ยนอายุหรือแผน";

export function cleanBudget(raw: unknown): Budget | string {
  const b = raw as Partial<Budget> | undefined;
  if (!b || (b.per !== "month" && b.per !== "year") || !Number.isFinite(b.baht)) return "ใส่งบให้ถูกต้อง";
  const baht = Math.floor(b.baht as number);
  const { min, max } = BUDGET_LIMITS[b.per];
  if (baht < min || baht > max) return `งบ${b.per === "month" ? "ต่อเดือน" : "ต่อปี"}ใส่ได้ ${min.toLocaleString("en-US")} – ${max.toLocaleString("en-US")} บาท`;
  return { baht, per: b.per };
}

const word = (per: Budget["per"]) => (per === "month" ? "เดือนละ" : "ปีละ");
const pick = (modes: ModePremium[] | undefined, per: Budget["per"]) => modes?.find((m) => m.mode === (per === "month" ? "monthly" : "annual"));

/** a sum list's own words when the budget is under its smallest: what the smallest costs */
function tooLow(smallest: number, modes: ModePremium[] | undefined, budget: Budget): string {
  const at = pick(modes, budget.per);
  return at
    ? `งบนี้ยังไม่พอสำหรับทุนต่ำสุด ${smallest.toLocaleString("en-US")} (เริ่มที่${word(budget.per)} ${formatBaht(at.total)} บาท)`
    : NOT_SOLD;
}

/**
 * The arrangement this budget buys, or the words for why it buys none. `v` is the form as sent
 * (its sum or plan is ignored); the answer carries the budget on, for the clip's own words.
 */
export function resolveBudget(v: VideoInput, budget: Budget, today: Date = new Date()): VideoInput | string {
  const page: PageBudget = { baht: budget.baht, per: budget.per };
  if (v.product === "IHEALTHY") {
    const codes = iHealthyPlanCodes();
    // priced on the page's own arrangement when the clip came from it, the defaults otherwise
    const card = iHealthyCard(setupQuery({ age: v.age, sex: v.sex, setup: v.setup }), today);
    const row = card.premiumRows.find((r) => r.label === (budget.per === "month" ? "รายเดือน" : "รายปี"));
    if (!row) return NOT_SOLD;
    const price = (i: number) => Number((row.cells[i]?.text ?? "").replace(/[^\d]/g, "")) || 0;
    let best = -1;
    card.columns.forEach((c, i) => { if (c.sold && price(i) > 0 && price(i) <= budget.baht) best = i; });
    if (best < 0) {
      const first = card.columns.findIndex((c, i) => c.sold && price(i) > 0);
      return first < 0 ? NOT_SOLD : `งบนี้ยังไม่พอสำหรับแผนต่ำสุด ${card.columns[first].name} (เริ่มที่${word(budget.per)} ${price(first).toLocaleString("en-US")} บาท)`;
    }
    const plan = codes[best];
    return { ...v, plan, compare: v.compare.filter((c) => c !== plan), budget } as VideoInput;
  }

  // บำนาญ 95: the engine works a sum out of a premium itself, to the baht (pension.ts)
  if (v.product === "PENSION") return pensionFromBudget(v, budget);
  if (v.product === "LEGACY") return legacyFromBudget(v, budget, today);
  if (v.product === "PLB") return plbFromBudget(v, budget, today);
  // Global Savings is paid once a year only: a yearly budget is the premium itself (gsaving.ts), a monthly one is refused
  if (v.product === "GSAVING") return budget.per === "month" ? GS_YEARLY_ONLY : gsFromBudget(v, budget);
  if (v.product === "EASYPROTECT") return easyProtectFromBudget(v, budget, today);
  if (v.product === "LIFETREASURE") return lifeTreasureFromBudget(v, budget, today);
  if (v.product === "CI123") return ci123FromBudget(v, budget, today);
  if (v.product === "CANCER") return cancerFromBudget(v, budget, today);
  if (v.product === "PA") return PA_NO_BUDGET;
  if (v.product === "GROUP") return GROUP_NO_BUDGET;
  if (v.product === "TWELVEPL") return twelvePlFromBudget(v, budget, today);

  const product = v.product === "ISHIELD" ? "ISHIELD" : "LIFEPROTECT";
  if (product === "ISHIELD") {
    const t = iShieldTable(today);
    if (t.expired) return NOT_SOLD;
    const term = iShieldTermAt(t, v.variant);
    if (!termTakes(t, term, v.age)) return NOT_SOLD;
    const sums = ISHIELD_SUMS.filter((s) => s >= t.saMin && s <= t.saMax && s % 50_000 === 0);
    const price = (sum: number) => iShieldModes(t, term, { sex: v.sex, age: v.age, sumAssured: sum });
    const fit = budgetFit(sums, price, page);
    return fit ? { ...v, sumAssured: fit.sum, budget } as VideoInput : tooLow(sums[0], price(sums[0]), budget);
  }

  const t = lifeProtectTable(today);
  if (t.expired) return NOT_SOLD;
  const term = lifeProtectTermAt(t, v.variant);
  const sums = LIFEPROTECT_BUDGET_SUMS.filter((s) => s >= 500_000 && s <= 50_000_000);
  const plain = (sum: number) => lifeProtectModes(t, term, { sex: v.sex, age: v.age, sumAssured: sum });
  /**
   * With riders picked on the form (owner, 2026-11-18, 1ก) the budget is for the whole premium:
   * each sum is priced plan and riders together, the way the page and the card price it. A sum
   * the riders cannot be bought on (AP past 5 times it) has no price and is passed over.
   */
  const riders = "riders" in v ? v.riders : undefined;
  const price = riders
    ? (sum: number) => lifeProtectPriced({ kind: "plan", planCode: "LIFEPROTECT", variant: v.variant, age: v.age, sex: v.sex, sumAssured: sum, riders }, today)?.paid
    : plain;
  const fit = budgetFit(sums, price, page);
  if (fit) return { ...v, sumAssured: fit.sum, budget } as VideoInput;
  if (!riders) return tooLow(sums[0], plain(sums[0]), budget);
  // which it is: the riders cannot be bought at all here, or the budget is short of plan and riders together
  const first = sums.find((s) => price(s));
  const at = first === undefined ? undefined : pick(price(first), budget.per);
  return first === undefined || !at
    ? RIDERS_NOT_SOLD
    : `งบนี้ยังไม่พอสำหรับทุนต่ำสุด ${first.toLocaleString("en-US")} รวมสัญญาเพิ่มเติม (เริ่มที่${word(budget.per)} ${formatBaht(at.total)} บาท) ลดสัญญาเพิ่มเติมหรือเพิ่มงบ`;
}

/** a PA clip asked from a budget (an older tab): its plans are few and priced by class, so the agent picks the plan (owner, 2026-11-26) */
export const PA_NO_BUDGET = "PA เลือกแผนเอง ไม่คิดจากงบ";

/**
 * a Global Savings clip asked from a monthly budget (an older tab): the form takes the yearly premium alone (owner,
 * 2026-12-20). Kept here, not in gsaving.ts: that file is part of the drawing code the Remotion image is built from.
 */
export const GS_YEARLY_ONLY = "Global Savings คิดเบี้ยรายปีอย่างเดียว ใส่เป็นเบี้ยต่อปี";

/** a group clip asked from a budget (an older tab): it is priced per head from the page's tables, so the agent picks the plan (owner, 2026-11-26) */
export const GROUP_NO_BUDGET = "ประกันกลุ่ม เลือกแผนเอง ไม่คิดจากงบ";

/** said by the form's check too (actions.ts): riders picked that this insured cannot buy */
export const RIDERS_NOT_SOLD = "สัญญาเพิ่มเติมที่เลือกซื้อไม่ได้ในอายุหรือทุนนี้ เอาสัญญานั้นออก หรือเปลี่ยนอายุ / ทุน";
