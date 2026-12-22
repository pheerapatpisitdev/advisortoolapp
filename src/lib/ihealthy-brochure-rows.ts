import { benefitCell } from "@/components/ihealthy/BenefitTable";
import { BROCHURE_WORDS } from "@/lib/ihealthy-brochure";
import { compareCells, visibleLines, type CompareLine } from "@/lib/ihealthy-compare";
import { planLabel, isHeading, type IHealthyFacts } from "@/lib/ihealthy-facts";
import type { FullTableRow } from "@/lib/ihealthy-full-card";
import { figure, type Lang } from "@/lib/ihealthy-lang";
import { RIDER_GROUPS, riderShortName } from "@/lib/ihealthy-rider-lines";
import type { AttachedRider } from "@/lib/ihealthy-rider-quote";
import { REAL_ROOM_WORDS, realRoomText } from "@/lib/ihealthy-real-room";
import type { IHealthyTable } from "@/lib/ihealthy-table";
import type { IHealthyWords } from "@/lib/ihealthy-words";

/**
 * The rows of the printed sheet, worked out in the browser from what is on screen. The pictures
 * get theirs from the cards (ihealthy-full-card.ts, ihealthy-compare-card.ts), which read the
 * rate tables and stay on the server; tests/calc/ihealthy-brochure.test.ts holds the two equal.
 */

/** One language's short names, made on the server (ihealthy-brochure-names.ts). */
export interface SheetNames {
  /** a name for every line of the company's sheet, in its order */
  rows: string[];
  /** the lines that open a benefit group */
  groups: number[];
  /** over the plan-dependent benefits, which the sheet marks on each row instead */
  endorsement: string;
  /** the two categories paid from one yearly limit */
  shared: { first: number; second: number; note: string };
}

interface Extras {
  lang: Lang;
  w: IHealthyWords;
  /** the real-room line under the room row */
  room: boolean;
  /** the daily cash attached; null or undefined where there is none */
  dailyCash: number | null | undefined;
}

const cell = (text: string) => ({ text, dim: false });

const roomRow = (plans: string[], lang: Lang): FullTableRow => ({
  label: REAL_ROOM_WORDS[lang].label, cells: plans.map((code) => cell(realRoomText(code, lang))), kind: "sub",
});

const cashRow = ({ w, lang, dailyCash }: Extras): FullTableRow[] =>
  dailyCash === null || dailyCash === undefined
    ? []
    : [{ label: w.dailyCashRow, cells: [], span: `${figure(dailyCash, lang)} ${w.perDay}` }];

const ceilingRow = (facts: IHealthyFacts["plans"], plans: string[], w: IHealthyWords): FullTableRow => ({
  label: w.annualLimit,
  cells: plans.map((code) => {
    const big = w.big(facts.find((p) => p.code === code)?.annualMax ?? 0);
    return cell(`${big.num} ${big.unit}`);
  }),
});

/** Every category of the sheet under these plans: the calculator's. */
export function fullSheetRows(
  facts: Pick<IHealthyFacts, "rows" | "plans">, names: SheetNames, plans: string[], age: number, extras: Extras,
): FullTableRow[] {
  const { lang, room } = extras;
  const said = (i: number) => plans.map((code) => cell(benefitCell(facts.rows[i], code, age, plans, lang).text));
  const { first, second, note } = names.shared;
  const one = first >= 0 && second === first + 1 && said(first).every((c, i) => c.text === said(second)[i].text);
  let endorsed = false;
  const body = facts.rows.flatMap((entry, i): FullTableRow[] => {
    const label = names.rows[i];
    if (isHeading(entry)) return [{ label, cells: [], kind: names.groups.includes(i) ? "group" : "heading" }];
    if (one && i === second) return [];
    const opens = entry.endorsement && !endorsed;
    if (opens) endorsed = true;
    return [
      ...(opens ? [{ label: names.endorsement, cells: [], kind: "group" as const }] : []),
      {
        label, cells: said(i),
        ...(entry.no === null ? { kind: "sub" as const } : {}),
        ...(one && i === first ? { pair: { lines: [label, names.rows[second]] as [string, string], note } } : {}),
      },
      ...(room && entry.no === 1 ? [roomRow(plans, lang)] : []),
    ];
  });
  return [ceilingRow(facts.plans, plans, extras.w), ...body, ...cashRow(extras)];
}

/** The compare page's lines under these plans. */
export function compareSheetRows(
  facts: IHealthyFacts["plans"], lines: CompareLine[], plans: string[], age: number, extras: Extras,
): FullTableRow[] {
  const { lang, room } = extras;
  const body = visibleLines(lines, plans, age).flatMap((line): FullTableRow[] => {
    if (line.kind === "group") return [{ label: line.label, cells: [], kind: "group" }];
    return [
      {
        label: line.label, cells: compareCells(line.entry, plans, age, lang).map((c) => cell(c.text)),
        ...(line.pair ? { pair: line.pair } : {}),
      },
      ...(room && "no" in line.entry && line.entry.no === 1 ? [roomRow(plans, lang)] : []),
    ];
  });
  return [ceilingRow(facts, plans, extras.w), ...body, ...cashRow(extras)];
}

/**
 * What else the premium pays for, "เบี้ยนี้รวม …", said only where riders beyond the daily cash are
 * attached: the table has a row for that one and none for the others. The bill contract by
 * contract that used to name them is gone (owner, 2026-12-22, mockup
 * https://claude.ai/artifact/1Xjhz9V4vEAdHyy9qsnsGB).
 *
 * `codes` are what the engine charged for: a tick this age may not buy is not in the premium.
 */
export function includedNotes(w: IHealthyWords, lang: Lang, riders: AttachedRider[], codes: string[]): string[] {
  const order: string[] = RIDER_GROUPS.flatMap((g) => [...g.codes]);
  const rank = (code: string) => (order.includes(code) ? order.indexOf(code) : order.length);
  const names = riders.filter((r) => r.code !== "MEB" && codes.includes(r.code))
    .sort((a, b) => rank(a.code) - rank(b.code))
    .map((r) => riderShortName(w, r));
  return names.length > 0 ? [`${BROCHURE_WORDS[lang].included} ${names.join(" · ")}`] : [];
}

/** The arrangement a sheet is about, as its notes describe it. */
export interface Arrangement {
  base: string;
  coverage: string | undefined;
  /** the plans on the sheet */
  plans: IHealthyFacts["plans"];
  /** what the family receives; none for the fixed health package */
  death: { label: string; amount: number }[];
  participationNote: string;
  copayPercent: number;
}

/** What the customer pays towards a claim, and what the family receives. */
export function arrangementNotes(
  { coverage, plans, death, copayPercent }: Arrangement, w: IHealthyWords, lang: Lang,
): string[] {
  const shares = [...new Set(plans.map((p) => p.deductible))].map((baht) => {
    const named = plans.filter((p) => p.deductible === baht).map((p) => planLabel(p.code));
    return named.length === plans.length ? w.deductible(baht) : `${named.join(", ")}: ${w.deductible(baht)}`;
  });
  return [
    ...(coverage === "Deductible" ? [shares.join(" · ")] : []),
    ...(coverage === "Co-Payment" ? [w.copay(copayPercent)] : []),
    ...(death.length > 0 ? [death.map((d) => `${d.label} ${figure(d.amount, lang)} ${w.baht}`).join(" · ")] : []),
  ];
}

/** How the bill changes after the years this base is paid for; nothing for a base paid for life. */
export function payingNotes(table: IHealthyTable, base: string, w: IHealthyWords): string[] {
  const years = table.bases.find((b) => b.variant === base)?.payYears;
  return years === undefined ? [] : [`${w.afterYears(years)} ${w.afterSplit}`];
}

/**
 * What stands under the calculator's sheet. The cards the old printed page carried said these
 * beside the plan they priced; the sheet has room for the table and these lines.
 */
export function calculatorNotes(
  table: IHealthyTable,
  { w, lang, priced, monthlyRefused, included, ...arrangement }: Arrangement & {
    w: IHealthyWords;
    lang: Lang;
    priced: boolean;
    /** a plan whose monthly premium is under the company's floor, which the table shows as a dash */
    monthlyRefused: boolean;
    /** the riders in the premium that the table has no row for (`includedNotes`) */
    included: string[];
  },
): string[] {
  return [
    ...(priced ? included : []),
    ...arrangementNotes(arrangement, w, lang),
    arrangement.participationNote,
    ...(priced
      ? [[
          w.firstYearOnly,
          ...payingNotes(table, arrangement.base, w),
          ...(monthlyRefused ? [w.refused([w.mode.monthly], table.minMonthly)] : []),
        ].join(" · ")]
      : [w.expiredCard]),
  ];
}
