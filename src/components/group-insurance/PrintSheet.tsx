"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { groupInputs, type PrintQuote } from "@/lib/group-insurance/print-link";
import { buildQuoteSheet } from "@/lib/group-insurance/sheet";
import { LangProvider, useLang } from "./lang";
import { QuoteSheetDoc } from "./QuoteSheetDoc";

function Sheet({ quote }: { quote: PrintQuote }) {
  const { t, lang } = useLang();
  const preview = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const frame = preview.current!;
    const page = frame.querySelector<HTMLElement>(".gi-sheet")!;
    const fit = () => {
      const width = page.offsetWidth;
      if (width) frame.style.setProperty("--sheet-fit", String(Math.min(1, frame.clientWidth / width)));
    };
    fit();
    // This standalone page spans the viewport. Observing its height would
    // trigger another resize every time WebKit applies a new zoom.
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const sheet = useMemo(() => buildQuoteSheet(quote.product, t, groupInputs(quote)), [quote, t]);

  // the printer waits for this (src/lib/quote-pdf/print.ts); the face first, or it prints boxes
  useEffect(() => {
    let live = true;
    document.fonts.ready.then(() => {
      if (live) document.documentElement.setAttribute("data-pdf-ready", "1");
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <>
      <button
        type="button"
        className="gi-preview-toggle"
        aria-controls="gi-preview"
        onClick={() => setExpanded(!expanded)}
      >
        {lang === "th" ? (expanded ? "ย่อให้พอดีจอ" : "ดูขนาดจริง") : (expanded ? "Fit to screen" : "Actual size")}
      </button>
      <div id="gi-preview" ref={preview} data-expanded={expanded}>
        <QuoteSheetDoc sheet={sheet} customerName={quote.customerName} quoteNo={quote.quoteNo} quoteDate={quote.quoteDate} />
      </div>
    </>
  );
}

/** The quotation as the dialog draws it, in the language it was made in. */
export function PrintSheet({ quote }: { quote: PrintQuote }) {
  return (
    <LangProvider fixed={quote.lang}>
      <Sheet quote={quote} />
    </LangProvider>
  );
}
