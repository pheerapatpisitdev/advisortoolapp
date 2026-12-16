import { riderParts, type BillPart, type RiderCost } from "@/lib/ihealthy-brochure-rows";
import { initialFrom, ridersFrom } from "@/lib/ihealthy-link";
import { iHealthyPricing } from "@/lib/ihealthy-quote";
import { priceRiders, type RiderQuoteInput } from "@/lib/ihealthy-rider-quote";
import { iHealthyTable } from "@/lib/ihealthy-table";
import type { IHealthyWords } from "@/lib/ihealthy-words";

/** What each attached rider costs a year, from the engine. */
export function riderCosts(input: RiderQuoteInput): RiderCost[] {
  const priced = priceRiders({ ...input, mode: "annual" });
  return priced.items
    .filter((i) => i.eligible && priced.extraCodes.includes(i.code))
    .map((i) => ({ code: i.code, annual: i.modal }));
}

/**
 * The riders on a picture's bill, read from its address as the card itself reads it
 * (src/lib/ihealthy-card.ts): no `r` at all is the agency's standard daily cash.
 */
export function billPartsOf(query: URLSearchParams, w: IHealthyWords, today: Date = new Date()): BillPart[] {
  const table = iHealthyTable(today);
  const v = initialFrom(table, Object.fromEntries(query));
  const { base, age, sex, sumAssured, plan, territory, coverage } = v;
  const arrangement = { base, age, sex, sumAssured, plan, territory, coverage };
  if (!query.has("r")) {
    const standard = iHealthyPricing(table, arrangement)?.standard?.premiums.find((m) => m.mode === "annual");
    const perDay = table.standard.plan[age - table.ageMin];
    return standard && standard.total > 0 && perDay !== null ? [{ label: w.dailyCash(perDay), annual: standard.total }] : [];
  }
  const riders = ridersFrom(query.getAll("r"));
  return riderParts(w, riders, riderCosts({ ...arrangement, mode: "annual", riders }));
}
