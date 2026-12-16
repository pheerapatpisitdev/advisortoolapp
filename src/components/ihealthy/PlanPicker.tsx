"use client";
import { planLabel } from "@/lib/ihealthy-facts";
import type { Lang } from "@/lib/ihealthy-lang";
import { ONLY_WORDS } from "@/lib/ihealthy-only";

/**
 * "ส่งแผนไหนให้ลูกค้า", over the PDF and ส่งให้ลูกค้า buttons of both iHealthy pages: every plan, or
 * one of them alone (src/lib/ihealthy-only.ts). Only the plans the age can buy have a button, and
 * an age with a single plan has nothing to choose.
 */
export function PlanPicker(
  { codes, only, onPick, perRow, lit, lang }: {
    codes: string[];
    /** the plan sent alone; undefined is every plan */
    only: string | undefined;
    onPick: (code: string | undefined) => void;
    /** how many plans to a row */
    perRow: number;
    /** the plan the pictures light when every plan goes; the compare page lights none */
    lit?: string;
    lang: Lang;
  },
) {
  if (codes.length < 2) return null;
  const words = ONLY_WORDS[lang];
  const button = (code: string | undefined, text: string) => {
    const on = code === only;
    const hue = code ? `var(--ihu-${code.toLowerCase()})` : "var(--bot-navy)";
    return (
      <button
        key={code ?? "all"} type="button" aria-pressed={on} onClick={() => onPick(code)}
        className={`min-h-11 rounded-sm border px-1 py-2 text-center text-sm transition-colors ${
          on ? "font-semibold text-[var(--bot-surface)]" : "border-[var(--lg-panel-line)] bg-[var(--lg-raise)] text-[var(--lg-mute)]"
        } ${code ? "" : "col-span-full"}`}
        style={on ? { background: hue, borderColor: hue } : undefined}
      >
        {text}
      </button>
    );
  };
  return (
    <div
      role="group" aria-labelledby="ihu-send-plan"
      className="rounded-sm border-2 border-[var(--bot-navy)] bg-[var(--lg-raise)] p-3 print:hidden"
    >
      <p id="ihu-send-plan" className="text-sm font-semibold text-[var(--lg-white)]">{words.title}</p>
      <div className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(perRow, codes.length)}, minmax(0, 1fr))` }}>
        {button(undefined, words.all(codes.length))}
        {codes.map((code) => button(code, planLabel(code)))}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-[var(--lg-mute)]" role="status">
        {only ? words.one(planLabel(only)) : lit ? words.everyLit(codes.length, planLabel(lit)) : words.every(codes.length)}
      </p>
    </div>
  );
}
