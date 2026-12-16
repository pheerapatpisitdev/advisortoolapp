import type { NextRequest } from "next/server";
import { billPartsOf } from "@/lib/ihealthy-bill";
import { billLines } from "@/lib/ihealthy-brochure-rows";
import { iHealthyCard } from "@/lib/ihealthy-card";
import { iHealthyFacts, planLabel } from "@/lib/ihealthy-facts";
import { iHealthyFullCard } from "@/lib/ihealthy-full-card";
import { initialFrom } from "@/lib/ihealthy-link";
import { ONLY_KEY, onlyFrom, pricedAlone } from "@/lib/ihealthy-only";
import { shortSheet } from "@/lib/ihealthy-short";
import { iHealthyTable } from "@/lib/ihealthy-table";
import { translateFacts } from "@/lib/ihealthy-translate";
import { WORDS } from "@/lib/ihealthy-words";
import { wholeTablePicture } from "../whole-table";

export const runtime = "nodejs";
/** The figures come from a dated rate table, so a day of caching is as far as it can go. */
export const revalidate = 86400;

/**
 * The calculator's short quote as a picture (src/lib/ihealthy-short.ts): what "ส่งให้ลูกค้า" sends
 * first, in place of the old-colour card. Only the plans the age can buy; with `only=`, that
 * plan's alone. The old card (../route.tsx) is still the one the bot sends.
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
    return shortSheet(card, {
      keep, w, table,
      heading: `${w.premiumHeading} (${w.baht})`,
      split: card.premiumRows.length > 0
        ? billLines(table, v, plans.map((p) => p.code), w.baseWithSum(card.base.name, card.base.sum), billPartsOf(query, w), card.lang)
        : [],
      riders: iHealthyCard(query).rows.filter((r) => r.rider),
      about: {
        base: v.base, coverage: v.coverage, plans, death: card.death,
        participationNote: facts.terms.participationNote, copayPercent: facts.copayPercent,
      },
    });
  });
}
