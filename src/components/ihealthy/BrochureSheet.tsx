"use client";
import { useEffect, useRef } from "react";
import { SheetTable } from "@/components/ihealthy/SheetTable";
import { BROCHURE, planColour, type BrochureSheet as Sheet } from "@/lib/ihealthy-brochure";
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
  // the short quote is set at its own size and leaves the foot of the page empty; only words
  // longer than Thai's, or a long list of riders, bring it down
  const short = el.dataset.short;
  let type = short ? (short === "one" ? 1 : 0.86) : 1.5;
  let pad = short ? 0.62 : 0.8;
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
const SHORT_PLAN_WIDTH = [42, 42, 26, 19, 15.5, 13, 11.2];

/**
 * The benefit table in the company brochure's look, for paper and the PDF
 * (src/lib/ihealthy-brochure.ts), or the short quote (src/lib/ihealthy-short.ts). One A4 page
 * whatever is on it.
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

  const { short } = sheet;
  const hero = short?.hero;

  return (
    <div
      ref={root} lang={HTML_LANG[lang]} className="ihb-sheet" data-more={more || undefined}
      data-short={short ? (plans.length === 1 ? "one" : "all") : undefined}
      style={{ color: BROCHURE.ink }}
    >
      <div className="ihb-top">
        <div><b>{sheet.title}</b><span>{sheet.subtitle}</span></div>
        <div className="ihb-who"><b>{sheet.who}</b><span ref={stamp} /></div>
      </div>
      {hero && (
        <div className="ihb-hero">
          <div style={{ background: BROCHURE.premium, color: BROCHURE.paper }}>
            {"ask" in hero.premium ? <b>{hero.premium.ask}</b> : (
              <>
                <span>{hero.premium.label}</span>
                <strong>{hero.premium.amount} <small>{hero.baht}</small></strong>
                <div>{hero.premium.others.map((o) => <span key={o.label}>{o.label} <b>{o.amount}</b></span>)}</div>
              </>
            )}
          </div>
          <div style={{ background: planColour(plans[0]).band, color: planColour(plans[0]).ink }}>
            <span>{hero.limit.label}</span>
            <strong>{hero.limit.amount} <small>{hero.limit.unit}</small></strong>
          </div>
        </div>
      )}
      <SheetTable
        sheet={sheet} className="ihb-table" numberWidth="5.5%"
        planWidth={`${(short ? SHORT_PLAN_WIDTH : PLAN_WIDTH)[plans.length]}%`}
      />
      {sheet.notes.map((note) => <p key={note}>{note}</p>)}
    </div>
  );
}
