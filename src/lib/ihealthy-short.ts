import {
  BROCHURE_WORDS, brochureSheet, type BrochureSheet, type PremiumLine, type SheetRow, type SheetSource,
} from "@/lib/ihealthy-brochure";
import { arrangementNotes, payingNotes, type Arrangement } from "@/lib/ihealthy-brochure-rows";
import { iHealthyFacts } from "@/lib/ihealthy-facts";
import type { FullTableRow } from "@/lib/ihealthy-full-card";
import { figure, type Lang } from "@/lib/ihealthy-lang";
import { REAL_ROOM_WORDS } from "@/lib/ihealthy-real-room";
import { SHORT_WORDS } from "@/lib/ihealthy-short-words";
import type { IHealthyTable } from "@/lib/ihealthy-table";
import type { IHealthyWords } from "@/lib/ihealthy-words";

/**
 * The short quote (owner, 2026-12-17, mockup https://claude.ai/artifact/4SjKuQRhFn7R3u3WJ3PsE6):
 * one A4 page, or one picture for a chat, in the brochure's look, for one plan or for every plan.
 * The rows a customer asks about first, the daily cash, the year's bill, and no category numbers
 * (owner's own correction).
 *
 * Cut from the whole table's own rows, so the short quote and the full one cannot disagree: the
 * page hands it what its printed sheet is made of, the picture what the whole-table picture is.
 */

/** The address key of the PDF: `short=1` prints this page in place of the full one. */
export const SHORT_KEY = "short";
export const shortAsked = (value: string | string[] | null | undefined): boolean =>
  (Array.isArray(value) ? value[0] : value) === "1";

/** The categories kept, and the ground each name stands on. */
const KEPT: Record<string, SheetRow["tone"]> = { 1: "head", 5: "head", 7: 0, 10: 1, 18: 0 };
const DASH = "-";

/** An attached rider as what it pays: its name over the lines that say it. */
export type RiderRow = Pick<FullTableRow, "label" | "span" | "kind">;

/**
 * The daily cash and DCI under their own headings, as the quote card writes them
 * (src/lib/ihealthy-card.ts, which stays on the server; tests/calc/ihealthy-short.test.ts holds
 * the two equal). Neither is there unless it is attached.
 */
export function riderRows(
  w: IHealthyWords, lang: Lang, dailyCash: number | null | undefined, dci: number | undefined,
): RiderRow[] {
  const rr = w.riderRows;
  const perDay = (baht: number) => rr.perDay(figure(Math.round(baht), lang));
  return [
    ...(dailyCash ? [
      { label: rr.mebHeading, kind: "group" as const },
      { label: rr.mebAny, span: perDay(dailyCash) },
      { label: rr.mebIcu, span: perDay(dailyCash * 2) },
      { label: rr.mebSurgery, span: perDay(dailyCash * 2.5) },
    ] : []),
    ...(dci ? [
      { label: rr.dciHeading, kind: "group" as const },
      { label: rr.dciFound, span: rr.dciCash(figure(dci, lang)) },
    ] : []),
  ];
}

function riderBlock(rows: RiderRow[], plans: number, samePlans: string): SheetRow[] {
  let turn = 0;
  return rows.map((r): SheetRow => {
    if (r.kind === "group") {
      turn = 0;
      return { kind: "band", label: r.label.replace(` · ${samePlans}`, ""), tone: 0, sub: false, strong: true, cells: [] };
    }
    return {
      kind: "row", label: r.label, tone: (turn++ % 2) as 0 | 1, sub: false, strong: false,
      cells: [{ col: 0, cols: plans, rows: 1, text: r.span ?? DASH, tone: "covered" }],
    };
  });
}

const numberOf = (label: string) => /^(\d+)\.\s/.exec(label)?.[1];

export function shortSheet(
  card: SheetSource,
  { keep, heading, split = [], riders, w, table, about, before = [] }: {
    /** the columns drawn, by their place on the card */
    keep: number[];
    /** over the premiums */
    heading: string;
    /** the year's bill contract by contract, where the page has one */
    split?: PremiumLine[];
    riders: RiderRow[];
    w: IHealthyWords;
    table: IHealthyTable;
    about: Arrangement;
    /** a line of the page's own, over the notes */
    before?: string[];
  },
): BrochureSheet {
  const { lang } = card;
  const words = SHORT_WORDS[lang];
  const alone = keep.length === 1;
  const [limit, ...rows] = card.rows;

  /** "9,000 ต่อวัน" on its own has the room to say baht; beside five others it has not */
  const perDay = (text: string) => {
    const said = /\d[\d.,]*/.exec(text)?.[0];
    return alone && said && !text.includes("*") ? w.riderRows.perDay(said) : text;
  };
  const tones: SheetRow["tone"][] = [];
  let opdNote: string | undefined;
  const kept = rows.flatMap((r): FullTableRow[] => {
    const number = numberOf(r.label);
    const room = r.label === REAL_ROOM_WORDS[lang].label;
    if (!room && (number === undefined || !(number in KEPT))) return [];
    tones.push(room ? 1 : KEPT[number!]);
    if (r.pair) opdNote = r.pair.note;
    return [{
      // "1.1 ค่าห้อง…" and "5. ผ่าตัด…" without their numbers
      label: r.pair ? words.opd : r.label.replace(/^\d+(\.\d+)?\.?\s+/, ""),
      cells: r.cells.map((c) => ({
        ...c, text: c.text === DASH ? BROCHURE_WORDS[lang].notCovered : number === "1" ? perDay(c.text) : c.text,
      })),
    }];
  });

  const sheet = brochureSheet({ ...card, rows: [limit, ...kept] }, { keep, heading, split, notes: [] });
  const benefits = sheet.rows.map((r, i): SheetRow => ({
    ...r, number: undefined, tone: tones[i],
    cells: r.label === words.opd
      ? r.cells.map((c) => (c.tone === "plan" && opdNote ? { ...c, note: alone ? `${w.baht} ${opdNote}` : opdNote } : c))
      : r.cells,
  }));

  const instalments = card.premiumRows.map((r) => ({ label: r.label, cells: keep.map((i) => r.cells[i].text) }));
  const priced = instalments.length > 0;
  const refused = instalments.some((r) => r.label === w.mode.monthly && r.cells.includes(DASH));
  const marked = benefits.some((r) => r.cells.some((c) => c.text.includes("*")));
  const { waitingDays, specialWaitingDays } = iHealthyFacts().terms;

  // one plan's instalments are over the table already: under it, only what the year is made of
  const premium = !alone ? sheet.premium
    : sheet.premium && split.length > 0 ? { heading, lines: sheet.premium.lines.slice(0, split.length + 1) } : undefined;

  return {
    lang, title: sheet.title, subtitle: sheet.subtitle, who: sheet.who, sex: sheet.sex, plans: sheet.plans, limit: sheet.limit,
    rows: [...benefits, ...riderBlock(riders, keep.length, w.samePlans)],
    ...(premium ? { premium } : {}),
    short: {
      cover: words.cover,
      ...(alone ? {
        hero: {
          premium: priced
            ? {
                label: words.yearly, amount: instalments[0].cells[0],
                others: instalments.slice(1).map((r) => ({ label: r.label, amount: r.cells[0] })),
              }
            : { ask: w.share.askPrice },
          limit: { label: sheet.limit.label, amount: sheet.limit.cells[0], unit: words.ofBaht },
          baht: w.baht,
        },
      } : {}),
    },
    notes: [
      ...before,
      words.waiting(waitingDays, specialWaitingDays),
      ...arrangementNotes(about, w, lang),
      ...(marked ? [about.participationNote] : []),
      ...(priced ? [[words.firstYear, ...payingNotes(table, about.base, w)].join(" · ")] : [w.expiredCard]),
      ...(refused ? [w.refused([w.mode.monthly], table.minMonthly)] : []),
      words.notQuote,
      ...(w.translationNote ? [w.translationNote] : []),
    ],
  };
}
