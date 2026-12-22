import { iHealthyFacts, isHeading } from "@/lib/ihealthy-facts";
import { FULL_ROW_LABEL, fullRowKey, SHARED_LIMIT_NOTE, SHARED_OPD } from "@/lib/ihealthy-full-rows";
import type { SheetNames } from "@/lib/ihealthy-brochure-rows";
import type { Lang } from "@/lib/ihealthy-lang";

/**
 * The short names the calculator's printed sheet is written in — the whole-table picture's own —
 * in one language, so the browser is handed that one rather than all seven. In the order of the
 * company's sheet, which every translation follows line for line.
 */
export function sheetNames(lang: Lang): SheetNames {
  const names = FULL_ROW_LABEL[lang];
  const keys = iHealthyFacts().rows.map(fullRowKey);
  const [first, second] = SHARED_OPD.map((k) => keys.indexOf(k));
  return {
    rows: iHealthyFacts().rows.map((entry, i) => {
      const key = keys[i];
      return key ? names[key] : isHeading(entry) ? entry.heading : entry.title;
    }),
    groups: keys.flatMap((k, i) => (k === "inpatient" || k === "outpatient" ? [i] : [])),
    endorsement: names.endorsement,
    shared: { first, second, note: SHARED_LIMIT_NOTE[lang] },
  };
}
