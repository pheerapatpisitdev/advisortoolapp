import type { CSSProperties, ReactNode } from "react";
import {
  bandColours, BROCHURE, BROCHURE_WORDS, NAMES_IN_CAPITALS, planColour, type BrochureSheet, type SheetCell, type SheetRow,
} from "@/lib/ihealthy-brochure";
import type { Lang } from "@/lib/ihealthy-lang";

/**
 * The benefit table in the company brochure's look, as a picture (src/lib/ihealthy-brochure.ts).
 *
 * Every cell is put down at its own place on a canvas whose size is worked out first: a cell can
 * stand over several rows and several plans at once, which the drawing library has no table for.
 */

export const EDGE = 45;
const NUMBER = 70;
const BORDER = 4;
/** the white between two cells */
const GAP = 2;
const HEIGHT = { head: 54, limit: 50, band: 46, row: 46, tall: 76, premium: 46, total: 56 };

/** The benefit's and one plan's column, by how long each language's words run; a plan on its own has more room. */
const WIDTHS: Record<Lang, { name: number; plan: number }> = {
  th: { name: 520, plan: 172 },
  en: { name: 520, plan: 186 },
  zh: { name: 470, plan: 172 },
  ru: { name: 520, plan: 290 },
  my: { name: 600, plan: 320 },
  fr: { name: 540, plan: 190 },
  de: { name: 560, plan: 300 },
};
const ALONE = 480;

const planWidth = (sheet: BrochureSheet) => (sheet.plans.length === 1 ? ALONE : WIDTHS[sheet.lang].plan);
const tableWidth = (sheet: BrochureSheet) =>
  BORDER * 2 + NUMBER + WIDTHS[sheet.lang].name + planWidth(sheet) * sheet.plans.length;
/** How wide the picture is: what the table needs, and the paper around it. */
export const sheetWidth = (sheet: BrochureSheet) => EDGE * 2 + tableWidth(sheet);

const rowHeight = (row: SheetRow) =>
  row.kind === "band" ? HEIGHT.band : row.cells.some((c) => c.note && c.rows === 1) ? HEIGHT.tall : HEIGHT.row;

export function tableHeight(sheet: BrochureSheet): number {
  const premium = sheet.premium
    ? HEIGHT.band + sheet.premium.lines.reduce((sum, l) => sum + (l.total ? HEIGHT.total : HEIGHT.premium), 0)
    : 0;
  return BORDER * 2 + HEIGHT.head + HEIGHT.limit + sheet.rows.reduce((sum, r) => sum + rowHeight(r), 0) + premium;
}

interface Place { x: number; y: number; w: number; h: number }

/** One cell, on its ground. A white line is left to its right and below, unless it is `flush`. */
function box(
  key: string, { x, y, w, h }: Place, background: string, children: ReactNode,
  { flush = false, indent, ...style }: CSSProperties & { flush?: boolean; indent?: number } = {},
) {
  return (
    <div
      key={key}
      style={{
        position: "absolute", left: x, top: y, width: flush ? w : w - GAP, height: flush ? h : h - GAP,
        display: "flex", flexDirection: "column", alignItems: indent === undefined ? "center" : "flex-start", justifyContent: "center",
        paddingLeft: indent ?? 0, background, color: BROCHURE.ink, fontSize: 22, lineHeight: 1.25, whiteSpace: "nowrap", ...style,
      }}
    >
      {children}
    </div>
  );
}

export function BrochureTable({ sheet }: { sheet: BrochureSheet }) {
  const { plans } = sheet;
  const bands = bandColours(plans);
  const words = BROCHURE_WORDS[sheet.lang];
  const name = WIDTHS[sheet.lang].name;
  const plan = planWidth(sheet);
  const width = tableWidth(sheet);
  const inside = width - BORDER * 2;
  const at = (col: number) => NUMBER + name + plan * col;
  const colours = plans.map(planColour);
  const put: ReactNode[] = [];
  let y = 0;

  // the two header rows, the number's head standing over both
  const top = HEIGHT.head + HEIGHT.limit;
  put.push(
    box("number", { x: 0, y, w: NUMBER, h: top }, BROCHURE.numberHead, words.number, { flush: true, color: BROCHURE.paper, fontWeight: 600, fontSize: 19 }),
    box("cover", { x: NUMBER, y, w: name, h: HEIGHT.head }, BROCHURE.ink, words.cover, { flush: true, color: BROCHURE.paper, fontWeight: 600, fontSize: 25 }),
    box("limit", { x: NUMBER, y: HEIGHT.head, w: name, h: HEIGHT.limit }, BROCHURE.limit, sheet.limit.label, { flush: true, fontWeight: 600 }),
    ...plans.flatMap((p, i) => [
      box(`plan-${p}`, { x: at(i), y, w: plan, h: HEIGHT.head + GAP }, colours[i].band, plans.length > NAMES_IN_CAPITALS ? p : p.toUpperCase(), { color: colours[i].ink, fontWeight: 600, fontSize: 25 }),
      box(`limit-${p}`, { x: at(i), y: HEIGHT.head, w: plan, h: HEIGHT.limit + GAP }, colours[i].wash, sheet.limit.cells[i], { fontWeight: 600, fontSize: 25 }),
    ]),
  );
  y = top;

  const heights = sheet.rows.map(rowHeight);
  const over = (from: number, rows: number) => heights.slice(from, from + rows).reduce((sum, h) => sum + h, 0);
  const ground = (c: SheetCell) => (
    c.tone === "none" ? BROCHURE.notCovered : c.tone === "plan" ? colours[c.col].wash : BROCHURE.covered
  );
  sheet.rows.forEach((row, i) => {
    const h = heights[i];
    if (row.kind === "band") {
      put.push(box(`r${i}`, { x: 0, y, w: inside, h }, bands.band, row.label, { flush: true, indent: 14, color: BROCHURE.paper, fontWeight: 600, fontSize: 25 }));
      y += h;
      return;
    }
    if (row.number !== undefined) {
      put.push(row.number === null
        ? box(`n${i}`, { x: 0, y, w: NUMBER, h }, BROCHURE.numbers[1], "", { flush: true })
        : box(`n${i}`, { x: 0, y, w: NUMBER, h: over(i, row.number.rows) }, BROCHURE.numbers[row.number.shade], row.number.text, { flush: true, fontWeight: 600, fontSize: 24 }));
    }
    put.push(box(
      `l${i}`, { x: NUMBER, y, w: name, h }, row.tone === "head" ? bands.head : BROCHURE.labels[row.tone], row.label,
      { flush: true, indent: row.sub ? 34 : 14, fontWeight: row.strong ? 600 : 400 },
    ));
    for (const c of row.cells) {
      put.push(box(
        `c${i}-${c.col}`, { x: at(c.col), y, w: plan * c.cols, h: over(i, c.rows) }, ground(c),
        [
          <div key="text" style={{ display: "flex" }}>{c.text}</div>,
          c.note ? <div key="note" style={{ display: "flex", fontSize: 17, fontWeight: 400 }}>{c.note}</div> : null,
        ],
        { fontWeight: c.tone === "plan" || c.tone === "none" ? 600 : 400, ...(c.tone === "plan" ? { fontSize: c.text.includes("–") && plans.length > 1 ? 20 : 23 } : {}) },
      ));
    }
    y += h;
  });

  const premiumAt = y;
  if (sheet.premium) {
    y += HEIGHT.band;
    sheet.premium.lines.forEach((line, i) => {
      const h = line.total ? HEIGHT.total : HEIGHT.premium;
      put.push(
        box(`p${i}`, { x: 0, y, w: NUMBER + name, h }, BROCHURE.premiumLabel, line.label, { indent: 14, fontWeight: line.total ? 600 : 400 }),
        ...line.cells.map((text, col) => box(
          `p${i}-${col}`, { x: at(col), y, w: plan, h }, line.total ? colours[col].wash : BROCHURE.premiumCell, text,
          { fontWeight: 600, fontSize: line.total ? 28 : 23 },
        )),
      );
      y += h;
    });
  }

  // the brochure rules the figures off from what they are about; a band runs across unbroken
  put.push(<div key="rule" style={{ position: "absolute", left: at(0) - 1, top, width: 2, height: y - top, background: bands.band, display: "flex" }} />);
  if (sheet.premium) {
    put.push(box("premium", { x: 0, y: premiumAt, w: inside, h: HEIGHT.band }, BROCHURE.premium, sheet.premium.heading, { flush: true, indent: 14, color: BROCHURE.paper, fontWeight: 600, fontSize: 25 }));
  }

  return (
    <div
      style={{
        position: "relative", display: "flex", flexShrink: 0, boxSizing: "border-box",
        width, height: tableHeight(sheet), border: `${BORDER}px solid ${bands.band}`, background: BROCHURE.paper,
      }}
    >
      {put}
    </div>
  );
}

/** What stands under the table; its height is asked of the drawing library before the canvas is sized. */
export function SheetNotes({ notes, width }: { notes: string[]; width: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width, paddingTop: 18, gap: 8, fontFamily: "Plex", color: BROCHURE.ink }}>
      {notes.map((note) => (
        <div key={note} style={{ display: "flex", width, fontSize: 19, lineHeight: 1.45 }}>{note}</div>
      ))}
    </div>
  );
}
