"use client";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { PdfButton } from "@/components/ihealthy/PdfButton";
import type { Lang } from "@/lib/ihealthy-lang";
import { SEND_WORDS } from "@/lib/ihealthy-send-words";
import { SHORT_KEY } from "@/lib/ihealthy-short";
import { SHORT_WORDS } from "@/lib/ihealthy-short-words";

/**
 * Which of the two pages the print dialog is given. One of them is in the document at a time, the
 * full one unless the short button was pressed or the address asked for it (the PDF printer), so
 * Ctrl+P prints what it always did.
 */
export function useShortPrint(asked: boolean): { short: boolean; printShort: () => void; printFull: () => void } {
  const [short, setShort] = useState(asked);
  useEffect(() => {
    const after = () => setShort(asked);
    window.addEventListener("afterprint", after);
    return () => window.removeEventListener("afterprint", after);
  }, [asked]);
  const print = (want: boolean) => () => {
    flushSync(() => setShort(want));
    window.print();
  };
  return { short, printShort: print(true), printFull: print(false) };
}

/** The short quote's PDF and the full one's, over "ส่งให้ลูกค้า" on both iHealthy pages (owner, 2026-12-17). */
export function PdfButtons(
  { path, filename, lang, printShort, printFull }: {
    /** the full PDF's address; the short one's is the same with one key more. None where no price is shown */
    path?: string;
    /** without its ending */
    filename: string;
    lang: Lang;
    printShort: () => void;
    printFull: () => void;
  },
) {
  const words = SHORT_WORDS[lang];
  const { pdfMaking: making, pdfReady: ready, pdfFailed: failed } = SEND_WORDS[lang];
  return (
    <div className="space-y-2 print:hidden">
      <PdfButton
        path={path && `${path}&${SHORT_KEY}=1`} filename={`${filename}-short.pdf`} print={printShort}
        className="ihb-short-button w-full rounded-sm border px-3 py-3 text-center text-sm font-semibold"
        words={{ idle: words.pdfShort, making, ready, failed }}
      />
      <PdfButton
        path={path} filename={`${filename}.pdf`} print={printFull}
        className="w-full rounded-sm border border-[var(--lg-panel-line)] px-3 py-3 text-center text-sm text-[var(--lg-mute)]"
        words={{ idle: words.pdfFull, making, ready, failed }}
      />
    </div>
  );
}
