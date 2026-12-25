"use client";
import { useState } from "react";
import { Icon } from "./icons";

interface Props {
  label: string;
  value: number;
  onChange: (n: number) => void;
  limits: { min: number; max: number; step: number };
  /** after the number: "%" */
  suffix?: string;
}

/** A number with − and + beside it; the number itself can be typed over. */
export function Stepper({ label, value, onChange, limits: { min, max, step }, suffix = "" }: Props) {
  const [typing, setTyping] = useState<string | null>(null);
  const fit = (n: number) => Math.min(max, Math.max(min, n));
  // off a typed number, the buttons go to the next round step rather than carry the odd baht along
  const less = () => onChange(fit((Math.ceil(value / step) - 1) * step));
  const more = () => onChange(fit((Math.floor(value / step) + 1) * step));
  const done = () => {
    if (typing === null) return;
    const digits = typing.replace(/\D/g, "");
    if (digits) onChange(fit(Number(digits)));
    setTyping(null);
  };
  return (
    <div className="rc-stepper" role="group" aria-label={label}>
      <span className="rc-stepper-label">{label}</span>
      <button type="button" onClick={less} disabled={value <= min} aria-label={`ลด${label}`}><Icon name="minus" size={20} /></button>
      <input
        inputMode="numeric" aria-label={label} value={typing ?? `${value.toLocaleString("en-US")}${suffix}`}
        onFocus={(e) => { setTyping(String(value)); const el = e.currentTarget; requestAnimationFrame(() => el.select()); }}
        onChange={(e) => setTyping(e.target.value)} onBlur={done}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setTyping(null); e.stopPropagation(); }}
      />
      <button type="button" onClick={more} disabled={value >= max} aria-label={`เพิ่ม${label}`}><Icon name="plus" size={20} /></button>
    </div>
  );
}

/** One of a few, side by side. */
export function Pick<T extends string>({ label, value, onChange, options, wide }: { label: string; value: T; onChange: (v: T) => void; options: readonly { id: T; label: string }[]; wide?: boolean }) {
  return (
    <div className={wide ? "rc-pick rc-pick-wide" : "rc-pick"} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === value} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}
