import { includedNotes } from "@/lib/ihealthy-brochure-rows";
import type { Lang } from "@/lib/ihealthy-lang";
import { initialFrom, ridersFrom } from "@/lib/ihealthy-link";
import { priceRiders } from "@/lib/ihealthy-rider-quote";
import { iHealthyTable } from "@/lib/ihealthy-table";
import type { IHealthyWords } from "@/lib/ihealthy-words";

/**
 * `includedNotes` for a picture, its riders read from its address as the card itself reads them
 * (src/lib/ihealthy-card.ts): no `r` at all is the agency's standard daily cash, which has a row.
 */
export function includedOn(query: URLSearchParams, w: IHealthyWords, lang: Lang, today: Date = new Date()): string[] {
  const riders = ridersFrom(query.getAll("r"));
  if (riders.length === 0) return [];
  const { base, age, sex, sumAssured, plan, territory, coverage } = initialFrom(iHealthyTable(today), Object.fromEntries(query));
  const priced = priceRiders({ base, age, sex, sumAssured, plan, territory, coverage, mode: "annual", riders });
  return includedNotes(w, lang, riders, priced.extraCodes);
}
