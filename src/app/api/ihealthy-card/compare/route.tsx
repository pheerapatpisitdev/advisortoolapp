import type { NextRequest } from "next/server";
import { brochureSheet } from "@/lib/ihealthy-brochure";
import { iHealthyCompareCard } from "@/lib/ihealthy-compare-card";
import { COMPARE_WORDS } from "@/lib/ihealthy-compare-words";
import { iHealthyFacts, planLabel } from "@/lib/ihealthy-facts";
import { figure } from "@/lib/ihealthy-lang";
import { ONLY_KEY, onlyFrom } from "@/lib/ihealthy-only";
import { translateFacts } from "@/lib/ihealthy-translate";
import { WORDS } from "@/lib/ihealthy-words";
import { wholeTablePicture } from "../whole-table";

export const runtime = "nodejs";
/** The figures come from a dated rate table, so a day of caching is as far as it can go. */
export const revalidate = 86400;

/**
 * The compare page's table as a picture (src/lib/ihealthy-compare-card.ts), or one of its plans
 * alone: `only=` naming a plan the table does not have at this age is every plan. In the company
 * brochure's look since 2026-12-16 (src/lib/ihealthy-brochure.ts).
 */
export async function GET(req: NextRequest) {
  return wholeTablePicture(req, (query) => {
    const card = iHealthyCompareCard(query);
    const w = WORDS[card.lang];
    const only = onlyFrom(query.get(ONLY_KEY));
    const column = only ? card.columns.findIndex((c) => c.name === planLabel(only)) : -1;
    const marked = card.rows.some((r) => r.cells.some((c) => c.text.includes("*")));
    return brochureSheet(card, {
      keep: column < 0 ? card.columns.map((_, i) => i) : [column],
      heading: `${w.premiumHeading} (${w.baht})`,
      notes: [
        COMPARE_WORDS[card.lang].note(card.base.name, figure(card.base.sum, card.lang), card.rows.some((r) => r.span !== undefined)),
        ...(marked ? [translateFacts(iHealthyFacts(), card.lang).terms.participationNote] : []),
      ],
    });
  });
}
