import { benefitCell } from "@/components/ihealthy/BenefitTable";
import type { PremiumLine } from "@/lib/ihealthy-brochure";
import { compareCells, visibleLines, type CompareLine } from "@/lib/ihealthy-compare";
import { planLabel, isHeading, type IHealthyFacts } from "@/lib/ihealthy-facts";
import type { FullTableRow } from "@/lib/ihealthy-full-card";
import { figure, type Lang } from "@/lib/ihealthy-lang";
import { iHealthyPricing, type IHealthyChoice } from "@/lib/ihealthy-quote";
import { riderShortName } from "@/lib/ihealthy-rider-lines";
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

/** A rider on the bill: what the customer reads, and its premium for a year in satang. */
export interface BillPart { label: string; annual: number }

/** A rider the engine priced and what it costs a year in satang, whichever way the quote is paid. */
export interface RiderCost { code: string; annual: number }

/** The bill's lines for these priced riders, each named with what was picked for it. */
export const riderParts = (w: IHealthyWords, riders: AttachedRider[], costs: RiderCost[]): BillPart[] =>
  costs.map(({ code, annual }) => {
    const rider = riders.find((r) => r.code === code);
    return { label: rider ? riderShortName(w, rider) : code, annual };
  });

/**
 * Satang as whole baht that add up to the total's whole baht. Each line rounded down on its own
 * left the bill a baht or two short of the sum under it; the lines with the most satang take them.
 */
export function wholeBaht(satang: number[]): number[] {
  const baht = satang.map((s) => Math.floor(s / 100));
  const short = Math.floor(satang.reduce((sum, s) => sum + s, 0) / 100) - baht.reduce((sum, b) => sum + b, 0);
  const most = satang.map((s, i) => ({ i, left: s % 100 })).sort((a, b) => b.left - a.left || a.i - b.i);
  for (const { i } of most.slice(0, short)) baht[i] += 1;
  return baht;
}

/** A year's bill under each plan, contract by contract: the base, the health cover, each rider. */
export function billLines(
  table: IHealthyTable, choice: Omit<IHealthyChoice, "plan">, plans: string[], baseLabel: string, parts: BillPart[], lang: Lang,
): PremiumLine[] {
  const columns = plans.map((plan) => {
    const priced = iHealthyPricing(table, { ...choice, plan });
    const annual = (of: "base" | "rider") => priced?.[of].find((m) => m.mode === "annual")?.total;
    const satang = [annual("base"), annual("rider"), ...parts.map((p) => p.annual)];
    const baht = wholeBaht(satang.map((s) => s ?? 0));
    return satang.map((s, i) => (s === undefined ? "-" : figure(baht[i], lang)));
  });
  return [baseLabel, "iHealthy Ultra", ...parts.map((p) => p.label)]
    .map((label, i) => ({ label, cells: columns.map((c) => c[i]) }));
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
  { w, lang, priced, monthlyRefused, ...arrangement }: Arrangement & {
    w: IHealthyWords;
    lang: Lang;
    priced: boolean;
    /** a plan whose monthly premium is under the company's floor, which the table shows as a dash */
    monthlyRefused: boolean;
  },
): string[] {
  return [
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
