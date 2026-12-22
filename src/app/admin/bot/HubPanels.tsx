"use client";
import { useRef, useState } from "react";
import { Icon, type HubIcon } from "./icons";

export interface Tile {
  key: string;
  label: string;
  icon: HubIcon;
  /** a figure under the label; absent when it could not be read or there is none to give */
  count?: number;
  /** what the figure means for the owner: something waiting, something to follow, or neither */
  tone?: "wait" | "follow" | "plain";
}

const TONE: Record<NonNullable<Tile["tone"]>, string> = {
  wait: "border-[var(--bot-sand-line)] bg-[var(--bot-sand-soft)] text-[var(--bot-sand-ink)]",
  follow: "border-[var(--bot-line-strong)] bg-[var(--bot-navy-soft)] text-[var(--bot-navy)]",
  plain: "border-[var(--bot-line)] bg-white text-[var(--bot-ink-foot)]",
};

/**
 * แชตบอต Facebook's tiles and the panel each opens (owner, 2026-12-23, แบบ ก: one page, icon
 * tiles, the part opened under them).
 *
 * Every panel is drawn once and kept, hidden rather than unmounted, as สอนบอท's tabs are: a
 * conversation in the test chat is still there after a look at the customers. A tile pressed
 * scrolls its panel into view, because on a phone the panel opens below the fold.
 */
export function HubPanels({ todo, tools, panels, first }: {
  todo: Tile[];
  tools: Tile[];
  panels: Record<string, { title: string; content: React.ReactNode }>;
  first: string;
}) {
  const [on, setOn] = useState(panels[first] ? first : Object.keys(panels)[0]);
  const area = useRef<HTMLDivElement>(null);
  const open = (key: string) => {
    setOn(key);
    requestAnimationFrame(() => area.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const tile = (t: Tile, big: boolean) => {
    const pressed = on === t.key;
    return (
      <button
        key={t.key}
        type="button"
        aria-pressed={pressed}
        aria-controls={`hub-${t.key}`}
        onClick={() => open(t.key)}
        className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-2 text-center ${big ? "py-3.5" : "py-3"} ${TONE[t.tone ?? "plain"]} ${pressed ? "ring-2 ring-[var(--bot-navy)] ring-offset-1" : "hover:brightness-[0.97]"}`}
      >
        <Icon name={t.icon} className={big ? "h-6 w-6" : "h-5 w-5"} />
        {big && t.count !== undefined && <span className="text-xl font-bold tabular-nums leading-none">{t.count.toLocaleString("en-US")}</span>}
        <span className="text-xs leading-snug">
          {t.label}
          {!big && t.count !== undefined && <> · {t.count.toLocaleString("en-US")}</>}
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <section aria-label="งานของบอทวันนี้">
        <h2 className="mb-2 text-sm font-semibold text-[var(--bot-ink-foot)]">งานที่รอคุณ</h2>
        <div className="grid grid-cols-3 gap-2">{todo.map((t) => tile(t, true))}</div>
      </section>
      <section aria-label="ส่วนของแชตบอต">
        <h2 className="mb-2 text-sm font-semibold text-[var(--bot-ink-foot)]">ลูกค้าและสอนบอท</h2>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{tools.map((t) => tile(t, false))}</div>
      </section>
      <div ref={area} className="scroll-mt-4">
        {Object.entries(panels).map(([key, p]) => (
          <section key={key} id={`hub-${key}`} hidden={on !== key} aria-label={p.title}>
            <h2 className="mb-3 text-lg font-semibold text-[var(--bot-navy-deep)]">{p.title}</h2>
            {p.content}
          </section>
        ))}
      </div>
    </div>
  );
}
