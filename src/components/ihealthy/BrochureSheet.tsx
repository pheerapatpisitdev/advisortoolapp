"use client";
import { useEffect, useRef, type CSSProperties } from "react";
import {
  bandColours, BROCHURE, BROCHURE_WORDS, NAMES_IN_CAPITALS, planColour, type BrochureSheet as Sheet, type SheetCell,
} from "@/lib/ihealthy-brochure";
import { HTML_LANG } from "@/lib/ihealthy-lang";

/**
 * What an A4 page leaves inside the margins theme.css gives these pages (`@page ihu`) is 281 mm.
 * Six under it: paper rounds the height of every row, and forty of them come to a few millimetres
 * — over the page, a blank sheet follows.
 */
const PAGE_HEIGHT_MM = 275;
const PX_PER_MM = 96 / 25.4;

/**
 * Sets the type as large as one A4 page holds. Measured where the reader cannot see it: the
 * sheet takes no room on the screen, so it is laid out for the length of this call only.
 */
function fitToPage(el: HTMLElement) {
  el.setAttribute("data-fitting", "");
  const values = [...el.querySelectorAll<HTMLElement>(".ihb-value")];
  for (const cell of values) cell.removeAttribute("data-wrap");
  fitHeight(el);
  // a figure stays on one line unless the language's words run over the next column (Burmese, German)
  const over = values.filter((cell) => cell.scrollWidth > cell.clientWidth);
  if (over.length) {
    for (const cell of over) cell.setAttribute("data-wrap", "");
    fitHeight(el);
  }
  el.removeAttribute("data-fitting");
}

function fitHeight(el: HTMLElement) {
  let type = 1.5;
  let pad = 0.8;
  const set = () => {
    el.style.setProperty("--ihb-type", `${type}em`);
    el.style.setProperty("--ihb-pad", `${pad}em`);
  };
  set();
  while (el.getBoundingClientRect().height > PAGE_HEIGHT_MM * PX_PER_MM && type > 0.8) {
    // the air between rows goes first, then the size of the type
    if (pad > 0.16 + (type - 1) * 0.5) pad -= 0.02;
    else type -= 0.01;
    set();
  }
}

/** How much of the sheet one plan's column takes, in percent, by how many plans stand on it. */
const PLAN_WIDTH = [38, 38, 20, 16, 14, 12, 10.4];

/**
 * The benefit table in the company brochure's look, for paper and the PDF
 * (src/lib/ihealthy-brochure.ts). One A4 page whatever is on it.
 */
export function BrochureSheet(
  { sheet, printedAt, more = false }: {
    sheet: Sheet;
    /** "จัดทำเมื่อ …", written in as the page is printed */
    printedAt: (when: string) => string;
    /** something else prints after it, on a page of its own */
    more?: boolean;
  },
) {
  const root = useRef<HTMLDivElement>(null);
  const stamp = useRef<HTMLSpanElement>(null);
  const { lang, plans } = sheet;
  useEffect(() => {
    const prepare = () => {
      // not rendered: the server's clock and the browser's would disagree as the page hydrates
      if (stamp.current) {
        stamp.current.textContent = printedAt(new Date().toLocaleString(HTML_LANG[lang], { dateStyle: "long", timeStyle: "short" }));
      }
      if (root.current) fitToPage(root.current);
    };
    window.addEventListener("beforeprint", prepare);
    return () => window.removeEventListener("beforeprint", prepare);
  }, [lang, printedAt]);

  const words = BROCHURE_WORDS[lang];
  const bands = bandColours(plans);
  const colours = plans.map(planColour);
  const across = plans.length + 2;
  const ground = (c: SheetCell) => (
    c.tone === "none" ? BROCHURE.notCovered : c.tone === "plan" ? colours[c.col].wash : BROCHURE.covered
  );
  const planWidth = PLAN_WIDTH[plans.length];

  return (
    <div
      ref={root} lang={HTML_LANG[lang]} className="ihb-sheet" data-more={more || undefined}
      style={{ color: BROCHURE.ink, "--ihb-band": bands.band } as CSSProperties}
    >
      <div className="ihb-top">
        <div><b>{sheet.title}</b><span>{sheet.subtitle}</span></div>
        <div className="ihb-who"><b>{sheet.who}</b><span ref={stamp} /></div>
      </div>
      <table className="ihb-table">
        <colgroup>
          <col style={{ width: "5.5%" }} />
          <col />
          {plans.map((p) => <col key={p} style={{ width: `${planWidth}%` }} />)}
        </colgroup>
        <tbody>
          <tr>
            <th rowSpan={2} className="ihb-n" style={{ background: BROCHURE.numberHead, color: BROCHURE.paper }}>{words.number}</th>
            <th className="ihb-flush" style={{ background: BROCHURE.ink, color: BROCHURE.paper }}>{words.cover}</th>
            {plans.map((p, i) => (
              <th key={p} className="ihb-flat ihb-value" style={{ background: colours[i].band, color: colours[i].ink }}>
                {plans.length > NAMES_IN_CAPITALS ? p : p.toUpperCase()}
              </th>
            ))}
          </tr>
          <tr>
            <th className="ihb-flush" style={{ background: BROCHURE.limit }}>{sheet.limit.label}</th>
            {sheet.limit.cells.map((text, i) => (
              <th key={plans[i]} className="ihb-flat ihb-value" style={{ background: colours[i].wash }}>{text}</th>
            ))}
          </tr>
          {sheet.rows.map((row, y) => row.kind === "band" ? (
            <tr key={y}><th colSpan={across} className="ihb-band" style={{ background: bands.band }}>{row.label}</th></tr>
          ) : (
            <tr key={y}>
              {row.number !== undefined && (
                <td
                  rowSpan={row.number?.rows} className="ihb-n"
                  style={{ background: BROCHURE.numbers[row.number?.shade ?? 1] }}
                >
                  {row.number?.text}
                </td>
              )}
              <td
                className={`ihb-label ${row.sub ? "ihb-sub" : ""} ${row.strong ? "ihb-strong" : ""}`}
                style={{ background: row.tone === "head" ? bands.head : BROCHURE.labels[row.tone] }}
              >
                {row.label}
              </td>
              {row.cells.map((c) => (
                <td
                  key={c.col} colSpan={c.cols} rowSpan={c.rows} style={{ background: ground(c) }}
                  className={`ihb-value ${c.tone === "plan" || c.tone === "none" ? "ihb-strong" : ""} ${c.col === 0 ? "ihb-first" : ""}`}
                >
                  {c.text.includes("–") && plans.length > 1 ? <span className="ihb-range">{c.text}</span> : c.text}
                  {c.note && <small>{c.note}</small>}
                </td>
              ))}
            </tr>
          ))}
          {sheet.premium && (
            <>
              <tr><th colSpan={across} className="ihb-band" style={{ background: BROCHURE.premium }}>{sheet.premium.heading}</th></tr>
              {sheet.premium.lines.map((line) => (
                <tr key={line.label}>
                  <td
                    colSpan={2} className={`ihb-label ihb-ruled ${line.total ? "ihb-strong" : ""}`}
                    style={{ background: BROCHURE.premiumLabel }}
                  >
                    {line.label}
                  </td>
                  {line.cells.map((text, i) => (
                    <td
                      key={plans[i]} style={{ background: line.total ? colours[i].wash : BROCHURE.premiumCell }}
                      className={`ihb-value ihb-strong ${line.total ? "ihb-total" : ""} ${i === 0 ? "ihb-first" : ""}`}
                    >
                      {text}
                    </td>
                  ))}
                </tr>
              ))}
            </>
          )}
        </tbody>
      </table>
      {sheet.notes.map((note) => <p key={note}>{note}</p>)}
    </div>
  );
}
