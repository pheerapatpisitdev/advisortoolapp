import type { FullTableRow } from "@/lib/ihealthy-full-card";
import type { Lang } from "@/lib/ihealthy-lang";

/**
 * The benefit table in the look of the company's own brochure (owner, 2026-12-16, mockup
 * https://claude.ai/artifact/FsQb8oDtM4Lue6j3o46SwS): its colours, a number column on the left,
 * and neighbours that say the same thing merged into one block. What a customer is sent wears
 * it — the PDF (src/components/ihealthy/BrochureSheet.tsx) and the table's picture
 * (src/app/api/ihealthy-card/brochure.tsx) of both iHealthy pages — and so does the table the
 * agent reads on screen (owner, 2026-12-17, mockup https://claude.ai/artifact/A9aH5s4nSBc9s5wTPs1ADv).
 *
 * Only the arrangement is here, so paper and picture cannot merge a row differently. A module of
 * its own, and nothing but types from the cards: the modules that make those are part of the
 * drawing code the clips' Remotion image is built from.
 */

/** Read off the brochure as a Mac shows it. */
export const BROCHURE = {
  ink: "#292d78",
  /** the head over the numbers */
  numberHead: "#636463",
  /** the yearly ceiling's own row */
  limit: "#cbcccb",
  /** the number column, category by category */
  numbers: ["#e4e4e3", "#f2f1f0"],
  /** a benefit's name, row by row */
  labels: ["#ffffff", "#e9ebf0"],
  /** one answer across plans */
  covered: "#f7f7fa",
  notCovered: "#bec0d6",
  premium: "#0d5d35",
  premiumLabel: "#dff1e2",
  premiumCell: "#f2f1f0",
  paper: "#ffffff",
} as const;

/** The bands between sections, and the names of the main categories: page 1's blue, page 2's brown. */
const BLUE = { band: "#4670aa", head: "#d7ecf5" };
const BROWN = { band: "#a07a4d", head: "#e2d7c9" };

export interface PlanColour { band: string; wash: string; ink: string }
const PLAN: Record<string, PlanColour> = {
  SMART: { band: "#90baab", wash: "#c7dcd5", ink: BROCHURE.paper },
  BRONZE: { band: "#8b6d44", wash: "#c5b6a1", ink: BROCHURE.paper },
  SILVER: { band: "#9fa29f", wash: "#cfd0cf", ink: BROCHURE.paper },
  GOLD: { band: "#a99455", wash: "#d4c9aa", ink: BROCHURE.paper },
  DIAMOND: { band: "#b3d5e6", wash: "#d7e9f2", ink: BROCHURE.ink },
  PLATINUM: { band: "#aaa897", wash: "#d4d3cb", ink: BROCHURE.paper },
};

/** A plan's two colours, by its name as the tables print it. */
export const planColour = (name: string): PlanColour => PLAN[name.toUpperCase()] ?? PLAN.SILVER;

/** The brochure gives Diamond and Platinum a page of their own, in brown. */
export const bandColours = (plans: string[]) =>
  plans.every((p) => /^(diamond|platinum)$/i.test(p)) ? BROWN : BLUE;

/** Past this many columns a plan's name is written small, as the mockup has it. */
export const NAMES_IN_CAPITALS = 4;

interface BrochureWords {
  /** over the category numbers */
  number: string;
  /** over the benefits */
  cover: string;
  /** a plan that does not pay; the sheet's own word for it */
  notCovered: string;
  /** the year's bill added up, under its contracts */
  yearTotal: string;
}

export const BROCHURE_WORDS: Record<Lang, BrochureWords> = {
  th: { number: "หมวด", cover: "ความคุ้มครอง", notCovered: "ไม่คุ้มครอง", yearTotal: "รวมรายปี" },
  en: { number: "No.", cover: "Benefits", notCovered: "Not covered", yearTotal: "Total per year" },
  zh: { number: "项目", cover: "保障内容", notCovered: "不保障", yearTotal: "每年合计" },
  ru: { number: "№", cover: "Покрытие", notCovered: "Не покрывается", yearTotal: "Итого за год" },
  my: { number: "စဉ်", cover: "အကာအကွယ်", notCovered: "အကာအကွယ်မပေးပါ", yearTotal: "တစ်နှစ် စုစုပေါင်း" },
  fr: { number: "N°", cover: "Garanties", notCovered: "Non couvert", yearTotal: "Total par an" },
  de: { number: "Nr.", cover: "Leistungen", notCovered: "Nicht gedeckt", yearTotal: "Gesamt pro Jahr" },
};

/** What a table prints where a plan does not pay. */
const DASH = "-";

export interface SheetCell {
  /** the first plan it stands under, and how many plans and rows it covers */
  col: number;
  cols: number;
  rows: number;
  text: string;
  /** a second line: the shared limit's note, or what a child's limit is counted against */
  note?: string;
  /** one plan's figure, one answer for every plan it covers, not covered, or nothing to say */
  tone: "plan" | "covered" | "none" | "blank";
}

export interface SheetRow {
  /** a section's band across the table, or a benefit */
  kind: "band" | "row";
  label: string;
  /** the category's number, over its sub-rows too; null where the row has none of its own */
  number?: { text: string; rows: number; shade: 0 | 1 } | null;
  /** a main category's name, or one of the rows that take turns */
  tone: "head" | 0 | 1;
  sub: boolean;
  strong: boolean;
  /** the cells that start on this row; one from a row above may still be covering it */
  cells: SheetCell[];
}

interface Line {
  kind: "band" | "heading" | "row";
  label: string;
  sub: boolean;
  texts?: string[];
  note?: string;
  /** the two categories paid from one limit */
  pair?: 0 | 1;
  /** one answer whatever the plan: a contract of its own beside the health cover */
  own?: boolean;
}

const hasFigure = (text: string) => /\d/.test(text);

function linesOf(rows: FullTableRow[], plans: number, notCovered: string): Line[] {
  const lines = rows.flatMap((r): Line[] => {
    const sub = r.kind === "sub";
    if (r.kind === "group") return [{ kind: "band", label: r.label, sub }];
    if (r.kind === "heading") return [{ kind: "heading", label: r.label, sub }];
    if (r.span !== undefined) {
      // "1,000 ต่อวัน · ทุกแผนเท่ากัน": a cell across every plan says the second half itself
      const text = r.span.split(" · ")[0];
      return text === DASH ? [] : [{ kind: "row", label: r.label, sub, own: true, texts: Array<string>(plans).fill(text) }];
    }
    const said = r.cells.map((c) => c.text);
    if (said.every((t) => t === DASH)) return [];
    const texts = said.map((t) => (t === DASH ? notCovered : plans > 1 ? t.replace(" – ", "–") : t));
    if (!r.pair) return [{ kind: "row", label: r.label, sub, texts }];
    const { note } = r.pair;
    return r.pair.lines.map((label, i) => ({ kind: "row", label, sub, texts, note, pair: i as 0 | 1 }));
  });
  // a category whose figures are on its sub-rows joins the one answer they open with
  lines.forEach((line, i) => {
    const next = lines[i + 1];
    if (line.kind === "heading" && next?.texts?.every((t) => !hasFigure(t))) line.texts = next.texts;
  });
  // a section with nothing left under it goes; another contract's row does not count as its own
  return lines.filter((line, i) => {
    const next = lines[i + 1];
    return line.kind !== "band" || (next !== undefined && next.kind !== "band" && !next.own);
  });
}

/** The table's rows, every merge worked out. `rows` are the cards' own, the yearly ceiling left off. */
export function brochureRows(rows: FullTableRow[], plans: number, notCovered: string): SheetRow[] {
  const lines = linesOf(rows, plans, notCovered);
  const taken = lines.map(() => Array<boolean>(plans).fill(false));
  const cells = lines.map((): SheetCell[] => []);

  lines.forEach((line, y) => {
    if (line.kind === "band") return;
    for (let x = 0; x < plans; x++) {
      if (taken[y][x]) continue;
      const said = line.texts?.[x];
      if (said === undefined) {
        // a category whose sub-rows each say something else has nothing to say itself
        let cols = 1;
        while (x + cols < plans && !taken[y][x + cols]) cols++;
        cells[y].push({ col: x, cols, rows: 1, text: "", tone: "blank" });
        x += cols - 1;
        continue;
      }
      const words = !hasFigure(said);
      // words join their neighbours; a figure is one plan's own, however alike two plans' are
      let cols = 1;
      if (words || line.own) while (x + cols < plans && line.texts![x + cols] === said && !taken[y][x + cols]) cols++;
      const joins = (next: Line | undefined, at: number) =>
        next?.texts !== undefined && (words || next.pair === 1) && !next.own
        && next.texts.slice(x, x + cols).every((t, i) => t === said && !taken[at][x + i]);
      let tall = 1;
      if (!line.own && (words || line.pair === 0)) while (joins(lines[y + tall], y + tall)) tall++;
      for (let i = y; i < y + tall; i++) taken[i].fill(true, x, x + cols);

      // a child's limit, "1,000 ต่อวัน*/ ตามที่จ่ายจริง", is two lines wherever the language breaks it
      const child = /^(.*\*)\s*\/\s*(.+)$/.exec(said);
      const note = child ? `/ ${child[2]}` : hasFigure(said) ? line.note : undefined;
      cells[y].push({
        col: x, cols, rows: tall, text: child ? child[1] : said,
        ...(note ? { note } : {}),
        tone: said === notCovered ? "none" : words || line.own ? "covered" : "plan",
      });
      x += cols - 1;
    }
  });

  let category = 0;
  let turn = 0;
  return lines.map((line, y): SheetRow => {
    if (line.kind === "band") {
      turn = 0;
      return { kind: "band", label: line.label, tone: 0, sub: false, strong: true, cells: [] };
    }
    const named = /^(\d+)\.\s+(.+)$/.exec(line.label);
    let number: SheetRow["number"] = line.sub ? undefined : null;
    if (named) {
      let tall = 1;
      while (lines[y + tall]?.sub) tall++;
      number = { text: named[1], rows: tall, shade: (category++ % 2) as 0 | 1 };
    }
    // the brochure's own five inpatient categories, and any that stands over sub-rows
    const main = named !== null && (Number(named[1]) < 6 || line.kind === "heading");
    const tone = main ? "head" : ((turn++ % 2) as 0 | 1);
    if (main) turn = 1;
    return {
      kind: "row", label: named ? named[2] : line.label, number, tone,
      sub: line.sub, strong: line.kind === "heading", cells: cells[y],
    };
  });
}

/** One line of what it costs, under the green band. */
export interface PremiumLine {
  label: string;
  cells: string[];
  /** the year's total, set larger on each plan's own colour */
  total?: boolean;
}

/** Everything a sheet says: what the PDF and the picture are both drawn from. */
export interface BrochureSheet {
  lang: Lang;
  title: string;
  /** what the cover rides on, under the title */
  subtitle: string;
  /** "ชาย 35 ปี", and whose face the picture draws beside it */
  who: string;
  sex: "M" | "F";
  plans: string[];
  limit: { label: string; cells: string[] };
  rows: SheetRow[];
  /** absent where no price may be shown */
  premium?: { heading: string; lines: PremiumLine[] };
  notes: string[];
  /** the short quote (src/lib/ihealthy-short.ts): a handful of rows, and no category numbers */
  short?: ShortPart;
}

/** What the short quote has that the whole table does not. */
export interface ShortPart {
  /** over the benefits */
  cover: string;
  /** one plan alone: its premium and its ceiling, large, over the table */
  hero?: {
    premium: { label: string; amount: string; others: { label: string; amount: string }[] } | { ask: string };
    limit: { label: string; amount: string; unit: string };
    baht: string;
  };
}

/** What each plan is told on a row, whichever row or plan its cell was merged into. */
function tonesAt(sheet: BrochureSheet, y: number): (SheetCell["tone"] | undefined)[] {
  const tones = Array<SheetCell["tone"] | undefined>(sheet.plans.length).fill(undefined);
  sheet.rows.slice(0, y + 1).forEach((row, i) => row.cells.forEach((c) => {
    if (i + c.rows > y) tones.fill(c.tone, c.col, c.col + c.cols);
  }));
  return tones;
}

/**
 * The categories a narrower sheet leaves out because none of its plans has them, "20–28", and the
 * plans that do. Nothing where it has them all.
 */
export function missingCategories(whole: BrochureSheet, part: BrochureSheet): { categories: string; plans: string[] } | undefined {
  const numbers = (sheet: BrochureSheet) => sheet.rows.flatMap((r) => (r.number ? [Number(r.number.text)] : []));
  const there = numbers(part);
  const missing = numbers(whole).filter((n) => !there.includes(n));
  if (missing.length === 0) return undefined;
  const pays = new Set(whole.rows.flatMap((r, y) => (
    r.number && missing.includes(Number(r.number.text))
      ? tonesAt(whole, y).flatMap((tone, x) => (tone === "plan" || tone === "covered" ? [x] : []))
      : []
  )));
  const runs = missing.reduce<number[][]>((all, n) => {
    const last = all.at(-1);
    if (last && n === last.at(-1)! + 1) last.push(n);
    else all.push([n]);
    return all;
  }, []);
  return {
    categories: runs.map((r) => (r.length > 1 ? `${r[0]}–${r.at(-1)}` : `${r[0]}`)).join(", "),
    plans: whole.plans.filter((_, x) => pays.has(x)),
  };
}

/** The part of a card a sheet is made from, the yearly ceiling its first row (src/lib/ihealthy-full-card.ts). */
export interface SheetSource {
  lang: Lang;
  insuredLine: string;
  insuredWho: string;
  sex: "M" | "F";
  columns: { name: string }[];
  rows: FullTableRow[];
  premiumRows: { label: string; cells: { text: string }[] }[];
}

/**
 * The sheet of a card's table, for these of its columns. `split` is the year's bill contract by
 * contract, over a total that then says it is one.
 */
export function brochureSheet(
  card: SheetSource,
  { keep, heading, split = [], notes }: {
    /** the columns drawn, by their place on the card */
    keep: number[];
    /** over the premiums */
    heading: string;
    split?: PremiumLine[];
    notes: string[];
  },
): BrochureSheet {
  const cut = <C,>(cells: C[]) => keep.map((i) => cells[i]);
  const [limit, ...rows] = card.rows;
  const plans = cut(card.columns).map((c) => c.name);
  const lines = card.premiumRows.map((r, i): PremiumLine => ({
    label: i === 0 && split.length > 0 ? BROCHURE_WORDS[card.lang].yearTotal : r.label,
    cells: cut(r.cells).map((c) => c.text),
    ...(i === 0 ? { total: true } : {}),
  }));
  return {
    lang: card.lang,
    title: plans.length === 1 ? `iHealthy Ultra ${plans[0]}` : "iHealthy Ultra",
    subtitle: card.insuredLine,
    who: card.insuredWho,
    sex: card.sex,
    plans,
    limit: { label: limit.label, cells: cut(limit.cells).map((c) => c.text) },
    rows: brochureRows(
      rows.map((r) => (r.cells.length > 0 ? { ...r, cells: cut(r.cells) } : r)),
      plans.length, BROCHURE_WORDS[card.lang].notCovered,
    ),
    ...(lines.length > 0 ? { premium: { heading, lines: [...split, ...lines] } } : {}),
    notes,
  };
}
