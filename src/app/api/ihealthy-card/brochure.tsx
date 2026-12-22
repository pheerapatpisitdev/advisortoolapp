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
const BORDER = 4;
/** the white between two cells */
const GAP = 2;

/** The measure of the whole table, and of the short quote, whose few rows have more air. */
interface Look {
  /** the category numbers' column; the short quote has none */
  number: number;
  height: { head: number; limit: number; band: number; row: number; tall: number; premium: number; total: number };
  /** the type of the two header rows and the bands, of a figure, and of the year's total */
  head: number; figure: number; range: number; total: number; note: number;
  indent: number;
}
const WHOLE: Look = {
  number: 70, height: { head: 54, limit: 50, band: 46, row: 46, tall: 76, premium: 46, total: 56 },
  head: 25, figure: 23, range: 20, total: 28, note: 17, indent: 14,
};
const SHORT: Look = {
  number: 0, height: { head: 53, limit: 52, band: 54, row: 53, tall: 77, premium: 53, total: 60 },
  head: 23, figure: 22, range: 19, total: 25, note: 18, indent: 20,
};
const lookOf = (sheet: BrochureSheet) => (sheet.short ? SHORT : WHOLE);
/** one plan's ceiling is over the short table already */
const hasLimitRow = (sheet: BrochureSheet) => !sheet.short?.hero;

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
/** The short quote's own: one plan on a picture a phone fills with, and the plans side by side. */
const SHORT_WIDTHS: Record<Lang, { name: number; plan: number; alone: { name: number; plan: number } }> = {
  th: { name: 448, plan: 159, alone: { name: 464, plan: 338 } },
  en: { name: 448, plan: 172, alone: { name: 464, plan: 338 } },
  zh: { name: 420, plan: 159, alone: { name: 464, plan: 338 } },
  ru: { name: 500, plan: 290, alone: { name: 520, plan: 420 } },
  my: { name: 560, plan: 320, alone: { name: 600, plan: 460 } },
  fr: { name: 520, plan: 190, alone: { name: 560, plan: 420 } },
  de: { name: 500, plan: 300, alone: { name: 560, plan: 420 } },
};

/** a letter of the short quote's row names, on average and a little over */
const LETTER = 10.8;

function widthsOf(sheet: BrochureSheet): { name: number; plan: number } {
  const one = sheet.plans.length === 1;
  if (sheet.short) {
    const { name, plan } = one ? SHORT_WIDTHS[sheet.lang].alone : SHORT_WIDTHS[sheet.lang];
    // a name is one line here: a long one, "Health Ultra Package, Versicherungssumme 50.000", widens the column
    const letters = [...sheet.rows, ...(sheet.premium?.lines ?? [])].map((r) => r.label.replace(/\p{M}/gu, "").length);
    return { name: Math.max(name, Math.ceil(Math.max(...letters) * LETTER) + SHORT.indent * 2), plan };
  }
  return { name: WIDTHS[sheet.lang].name, plan: one ? ALONE : WIDTHS[sheet.lang].plan };
}
const tableWidth = (sheet: BrochureSheet) => {
  const { name, plan } = widthsOf(sheet);
  return BORDER * 2 + lookOf(sheet).number + name + plan * sheet.plans.length;
};
/** How wide the picture is: what the table needs, and the paper around it. */
export const sheetWidth = (sheet: BrochureSheet) => EDGE * 2 + tableWidth(sheet);

const rowHeight = (row: SheetRow, { height }: Look) =>
  row.kind === "band" ? height.band : row.cells.some((c) => c.note && c.rows === 1) ? height.tall : height.row;

export function tableHeight(sheet: BrochureSheet): number {
  const look = lookOf(sheet);
  const { height } = look;
  const premium = sheet.premium
    ? height.band + sheet.premium.lines.reduce((sum, l) => sum + (l.total ? height.total : height.premium), 0)
    : 0;
  return BORDER * 2 + height.head + (hasLimitRow(sheet) ? height.limit : 0)
    + sheet.rows.reduce((sum, r) => sum + rowHeight(r, look), 0) + premium;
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

/** "1,000 บาทต่อวัน" with its figure the heavier, as the short quote has it. */
function figureFirst(text: string): ReactNode {
  return text.split(/(\d[\d.,]*)/).filter(Boolean).map((part, i) => (
    <div key={i} style={{ display: "flex", whiteSpace: "pre", fontWeight: /^\d/.test(part) ? 600 : 400 }}>{part}</div>
  ));
}

export function BrochureTable({ sheet }: { sheet: BrochureSheet }) {
  const { plans } = sheet;
  const bands = bandColours(plans);
  const words = BROCHURE_WORDS[sheet.lang];
  const look = lookOf(sheet);
  const { number: NUMBER, height: HEIGHT } = look;
  const { name, plan } = widthsOf(sheet);
  const limited = hasLimitRow(sheet);
  const width = tableWidth(sheet);
  const inside = width - BORDER * 2;
  const at = (col: number) => NUMBER + name + plan * col;
  const colours = plans.map(planColour);
  const put: ReactNode[] = [];
  let y = 0;

  // the two header rows, the number's head standing over both
  const top = HEIGHT.head + (limited ? HEIGHT.limit : 0);
  const bold = { fontWeight: 600, fontSize: look.head } as const;
  put.push(
    NUMBER > 0 && box("number", { x: 0, y, w: NUMBER, h: top }, BROCHURE.numberHead, words.number, { flush: true, color: BROCHURE.paper, fontWeight: 600, fontSize: 19 }),
    box("cover", { x: NUMBER, y, w: name, h: HEIGHT.head }, BROCHURE.ink, sheet.short?.cover ?? words.cover, { flush: true, color: BROCHURE.paper, ...bold }),
    ...plans.map((p, i) => (
      box(`plan-${p}`, { x: at(i), y, w: plan, h: HEIGHT.head + GAP }, colours[i].band, plans.length > NAMES_IN_CAPITALS ? p : p.toUpperCase(), { color: colours[i].ink, ...bold })
    )),
  );
  if (limited) {
    put.push(
      box("limit", { x: NUMBER, y: HEIGHT.head, w: name, h: HEIGHT.limit }, BROCHURE.limit, sheet.limit.label, { flush: true, fontWeight: 600 }),
      ...plans.map((p, i) => box(`limit-${p}`, { x: at(i), y: HEIGHT.head, w: plan, h: HEIGHT.limit + GAP }, colours[i].wash, sheet.limit.cells[i], bold)),
    );
  }
  y = top;

  const heights = sheet.rows.map((r) => rowHeight(r, look));
  const over = (from: number, rows: number) => heights.slice(from, from + rows).reduce((sum, h) => sum + h, 0);
  const ground = (c: SheetCell) => (
    c.tone === "none" ? BROCHURE.notCovered : c.tone === "plan" ? colours[c.col].wash : BROCHURE.covered
  );
  sheet.rows.forEach((row, i) => {
    const h = heights[i];
    if (row.kind === "band") {
      put.push(box(`r${i}`, { x: 0, y, w: inside, h }, bands.band, row.label, { flush: true, indent: look.indent, color: BROCHURE.paper, ...bold }));
      y += h;
      return;
    }
    if (NUMBER > 0 && row.number !== undefined) {
      put.push(row.number === null
        ? box(`n${i}`, { x: 0, y, w: NUMBER, h }, BROCHURE.numbers[1], "", { flush: true })
        : box(`n${i}`, { x: 0, y, w: NUMBER, h: over(i, row.number.rows) }, BROCHURE.numbers[row.number.shade], row.number.text, { flush: true, fontWeight: 600, fontSize: 24 }));
    }
    put.push(box(
      `l${i}`, { x: NUMBER, y, w: name, h }, row.tone === "head" ? bands.head : BROCHURE.labels[row.tone], row.label,
      { flush: true, indent: row.sub ? 34 : look.indent, fontWeight: row.strong ? 600 : 400 },
    ));
    for (const c of row.cells) {
      put.push(box(
        `c${i}-${c.col}`, { x: at(c.col), y, w: plan * c.cols, h: over(i, c.rows) }, ground(c),
        [
          <div key="text" style={{ display: "flex" }}>{sheet.short && c.tone === "covered" ? figureFirst(c.text) : c.text}</div>,
          c.note ? <div key="note" style={{ display: "flex", fontSize: look.note, fontWeight: 400 }}>{c.note}</div> : null,
        ],
        { fontWeight: c.tone === "plan" || c.tone === "none" ? 600 : 400, ...(c.tone === "plan" ? { fontSize: c.text.includes("–") && plans.length > 1 ? look.range : look.figure } : {}) },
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
        box(`p${i}`, { x: 0, y, w: NUMBER + name, h }, BROCHURE.premiumLabel, line.label, { indent: look.indent, fontWeight: line.total ? 600 : 400, ...(sheet.short && line.total ? { fontSize: look.total } : {}) }),
        ...line.cells.map((text, col) => box(
          `p${i}-${col}`, { x: at(col), y, w: plan, h }, line.total ? colours[col].wash : BROCHURE.premiumCell, text,
          { fontWeight: 600, fontSize: line.total ? look.total : look.figure },
        )),
      );
      y += h;
    });
  }

  // the brochure rules the figures off from what they are about; a band runs across unbroken
  put.push(<div key="rule" style={{ position: "absolute", left: at(0) - 1, top, width: 2, height: y - top, background: bands.band, display: "flex" }} />);
  if (sheet.premium) {
    put.push(box("premium", { x: 0, y: premiumAt, w: inside, h: HEIGHT.band }, BROCHURE.premium, sheet.premium.heading, { flush: true, indent: look.indent, color: BROCHURE.paper, ...bold }));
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

/** One plan's premium and ceiling, over the short quote's table. Measured before it is drawn. */
export function Hero({ sheet, width }: { sheet: BrochureSheet; width: number }) {
  const hero = sheet.short?.hero;
  if (!hero) return <div style={{ display: "flex" }} />;
  const { premium, limit } = hero;
  const colour = planColour(sheet.plans[0]);
  const left = Math.round((width * 1.25) / 2.25);
  const block = (w: number, background: string, color: string) => ({
    display: "flex", flexDirection: "column", width: w, padding: "22px 26px", background, color, fontSize: 22, lineHeight: 1.5,
  }) as const;
  /** "25 ล้าน" is said in five letters, "100 millions" in twelve */
  const size = (text: string) => (Array.from(text).length > 8 ? 46 : 68);
  const amount = (text: string, unit: string, large: number) => (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 10 }}>
      <div style={{ display: "flex", fontSize: large, fontWeight: 600, lineHeight: 1.15 }}>{text}</div>
      <div style={{ display: "flex", fontSize: 25 }}>{unit}</div>
    </div>
  );
  return (
    <div style={{ display: "flex", width, fontFamily: "Plex" }}>
      <div style={block(left, BROCHURE.premium, BROCHURE.paper)}>
        {"ask" in premium ? <div style={{ display: "flex", fontSize: 30, fontWeight: 600 }}>{premium.ask}</div> : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex" }}>{premium.label}</div>
            {amount(premium.amount, hero.baht, 68)}
            {premium.others.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", columnGap: 35, marginTop: 8 }}>
                {premium.others.map((o) => (
                  <div key={o.label} style={{ display: "flex", gap: 7 }}>
                    <div style={{ display: "flex" }}>{o.label}</div>
                    <div style={{ display: "flex", fontWeight: 600 }}>{o.amount}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <div style={block(width - left, colour.band, colour.ink)}>
        <div style={{ display: "flex" }}>{limit.label}</div>
        {amount(limit.amount, limit.unit, size(limit.amount))}
      </div>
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
