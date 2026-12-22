import type { NextRequest } from "next/server";
import { iHealthyCompareCard } from "@/lib/ihealthy-compare-card";
import { compareDailyCash } from "@/lib/ihealthy-compare-premiums";
import { COMPARE_WORDS } from "@/lib/ihealthy-compare-words";
import { iHealthyFacts, planLabel } from "@/lib/ihealthy-facts";
import { figure } from "@/lib/ihealthy-lang";
import { initialFrom } from "@/lib/ihealthy-link";
import { ONLY_KEY, onlyFrom } from "@/lib/ihealthy-only";
import { riderRows, shortSheet } from "@/lib/ihealthy-short";
import { iHealthyTable } from "@/lib/ihealthy-table";
import { translateFacts } from "@/lib/ihealthy-translate";
import { WORDS } from "@/lib/ihealthy-words";
import { wholeTablePicture } from "../../whole-table";

export const runtime = "nodejs";
/** The figures come from a dated rate table, so a day of caching is as far as it can go. */
export const revalidate = 86400;

/** The compare page's short quote as a picture: its plans, or the one sent alone, at its own premiums. */
export async function GET(req: NextRequest) {
  return wholeTablePicture(req, (query) => {
    const card = iHealthyCompareCard(query);
    const w = WORDS[card.lang];
    const table = iHealthyTable();
    const { age, base, coverage } = initialFrom(table, Object.fromEntries(query));
    const facts = translateFacts(iHealthyFacts(), card.lang);
    const only = onlyFrom(query.get(ONLY_KEY));
    const column = only ? card.columns.findIndex((c) => c.name === planLabel(only)) : -1;
    const keep = column < 0 ? card.columns.map((_, i) => i) : [column];
    const dailyCash = compareDailyCash(table.standard.plan[age - table.ageMin], age, table.juvenileBelowAge);
    return shortSheet(card, {
      keep, w, table,
      heading: `${w.premiumHeading} (${w.baht})`,
      riders: riderRows(w, card.lang, dailyCash, undefined),
      before: [COMPARE_WORDS[card.lang].note(card.base.name, figure(card.base.sum, card.lang), dailyCash !== null)],
      about: {
        base, coverage, death: [],
        plans: keep.flatMap((i) => facts.plans.filter((p) => planLabel(p.code) === card.columns[i].name)),
        participationNote: facts.terms.participationNote, copayPercent: facts.copayPercent,
      },
    });
  });
}
