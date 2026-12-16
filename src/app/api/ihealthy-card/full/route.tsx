import type { NextRequest } from "next/server";
import { billPartsOf } from "@/lib/ihealthy-bill";
import { brochureSheet } from "@/lib/ihealthy-brochure";
import { billLines, calculatorNotes } from "@/lib/ihealthy-brochure-rows";
import { iHealthyFacts, planLabel } from "@/lib/ihealthy-facts";
import { iHealthyFullCard } from "@/lib/ihealthy-full-card";
import { initialFrom } from "@/lib/ihealthy-link";
import { ONLY_KEY, onlyFrom, pricedAlone } from "@/lib/ihealthy-only";
import { iHealthyTable } from "@/lib/ihealthy-table";
import { translateFacts } from "@/lib/ihealthy-translate";
import { WORDS } from "@/lib/ihealthy-words";
import { wholeTablePicture } from "../whole-table";

export const runtime = "nodejs";
/** The figures come from a dated rate table, so a day of caching is as far as it can go. */
export const revalidate = 86400;

/**
 * The whole benefit table as one picture: every category, all six plans, and what each plan
 * costs (owner, 2026-10-25, mockup https://claude.ai/artifact/6Wk2LKxWA5hqojpF2LfnHt), in the
 * company brochure's look since 2026-12-16 (src/lib/ihealthy-brochure.ts).
 *
 * A customer asked for it. The quote card under the send panel carries the five rows a phone
 * shows; this one carries the twenty-eight the page does, so the customer can keep the full
 * comparison without the page. Only the plans the age can buy; with `only=`, that plan's alone.
 */
export async function GET(req: NextRequest) {
  return wholeTablePicture(req, (asked) => {
    const query = pricedAlone(asked);
    const card = iHealthyFullCard(query);
    const w = WORDS[card.lang];
    const table = iHealthyTable();
    const v = initialFrom(table, Object.fromEntries(query));
    const facts = translateFacts(iHealthyFacts(), card.lang);
    const keep = card.columns.flatMap((c, i) => ((onlyFrom(query.get(ONLY_KEY)) ? c.selected : c.sold) ? [i] : []));
    const plans = keep.flatMap((i) => facts.plans.filter((p) => planLabel(p.code) === card.columns[i].name));
    const priced = card.premiumRows.length > 0;
    return brochureSheet(card, {
      keep,
      heading: `${w.premiumHeading} (${w.baht})`,
      ...(priced ? {
        split: billLines(table, v, plans.map((p) => p.code), w.baseWithSum(card.base.name, card.base.sum), billPartsOf(query, w), card.lang),
      } : {}),
      notes: calculatorNotes(table, {
        w, lang: card.lang, base: v.base, coverage: v.coverage, plans, death: card.death,
        participationNote: facts.terms.participationNote, copayPercent: facts.copayPercent, priced,
        monthlyRefused: card.premiumRows.some((r) => r.label === w.mode.monthly && keep.some((i) => r.cells[i].text === "-")),
      }),
    });
  });
}
