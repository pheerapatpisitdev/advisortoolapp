import Link from "next/link";
import type { HistItem } from "@/lib/home/history";
import { SHORTCUTS, type Today, type TodoKind } from "@/lib/home/today";
import { HistoryList } from "./HistoryList";

/**
 * งานวันนี้, drawn (owner chose option ข, 2026-10-14). Colours are the home theme's --hm-*
 * tokens and the palette's own sand, the same as the chat this page replaced at /home.
 */

const PILL: Record<TodoKind, { word: string; style: React.CSSProperties }> = {
  clip: { word: "คลิป", style: { color: "var(--bot-ok)", background: "var(--bot-ok-soft)", borderColor: "var(--bot-ok-line)" } },
  fhc: { word: "FHC", style: { color: "var(--bot-sand-ink)", background: "var(--bot-sand-soft)", borderColor: "var(--bot-sand-line)" } },
  post: { word: "โพสต์", style: { color: "var(--bot-navy)", background: "var(--bot-navy-soft)", borderColor: "var(--bot-blue)" } },
};

const card = "advisor-card";

/**
 * `notice` is the member's pass bar, drawn under the greeting as the mockup has it. `history` is
 * the latest of ประวัติการทำงาน (option ก, 2026-10-14), under งานค้าง; null when unread.
 */
export function HomeToday({ today, notice, news, history }: {
  today: Today;
  notice?: React.ReactNode;
  /** มีอะไรใหม่'s bar, under the pass bar where the mockup has it (owner chose 1ข, 2026-11-14) */
  news?: React.ReactNode;
  history: (HistItem & { when: string })[] | null;
}) {
  return (
    <div className="flex flex-col gap-4">
      <header className="max-lg:ml-12">
        <h1 className="text-2xl font-semibold text-balance">{today.greeting}</h1>
        <p className="text-sm text-[var(--hm-mute)]">{today.date}</p>
      </header>

      {notice}
      {news}

      {today.tiles.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
          {today.tiles.map((t, n) => (
            <Link
              key={t.key}
              href={t.href}
              // on a phone an odd last tile takes the whole row rather than sitting alone in half of it
              className={`${t.tone !== "warn" && n === 0 ? "advisor-hero" : card} block min-w-0 px-3.5 py-3 no-underline ${n === today.tiles.length - 1 && n % 2 === 0 ? "max-sm:col-span-2" : ""}`}
              style={t.tone === "warn" ? { background: "var(--bot-sand-soft)", borderColor: "var(--bot-sand-line)", color: "var(--bot-sand-ink)" } : { color: n === 0 ? "var(--bot-surface)" : "var(--hm-ink)" }}
            >
              <span className="block text-[13px]" style={{ color: t.tone === "warn" || n === 0 ? "inherit" : "var(--hm-mute)" }}>{t.label}</span>
              <strong className="text-2xl tabular-nums">{t.value}</strong>{" "}
              <span className="text-[13px]" style={{ color: t.tone === "warn" || n === 0 ? "inherit" : "var(--hm-mute)" }}>{t.note}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className={`${card} min-w-0 px-4 py-3.5`}>
            <h2 className="mb-2 text-base font-semibold">งานค้าง</h2>
            {today.todos.length === 0 ? (
              <p className="py-2 text-sm text-[var(--hm-mute)]">ไม่มีงานค้างตอนนี้ เริ่มจากทางลัดด้านข้างได้เลย</p>
            ) : (
              <ul className="m-0 flex list-none flex-col p-0">
                {today.todos.map((t, n) => (
                  <li key={t.key} className={`flex items-start gap-2.5 py-2.5 ${n ? "border-t border-[var(--hm-hair)]" : "pt-0.5"}`}>
                    <span className="mt-0.5 shrink-0 rounded-full border px-2 text-xs" style={PILL[t.kind].style}>{PILL[t.kind].word}</span>
                    <div className="min-w-0 flex-1 text-[15px] leading-snug">
                      {t.title}
                      <small className="block text-[13px] text-[var(--hm-mute)]">{t.note}</small>
                    </div>
                    <Link href={t.href} className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-[var(--hm-accent)]">{t.action}</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {history && (
            <section className={`${card} min-w-0 px-4 py-3.5`}>
              <h2 className="mb-2 flex items-baseline justify-between gap-2 text-base font-semibold">
                ประวัติการทำงาน
                <Link href="/home/history" className="text-sm font-semibold text-[var(--hm-accent)]">ดูทั้งหมด →</Link>
              </h2>
              {history.length === 0 ? (
                <p className="py-2 text-sm text-[var(--hm-mute)]">ยังไม่มีงานใน 30 วันที่ผ่านมา</p>
              ) : (
                <HistoryList items={history} />
              )}
            </section>
          )}
        </div>

        <section className={`${card} min-w-0 self-start px-4 py-3.5`}>
          <h2 className="mb-2 text-base font-semibold">ทางลัด</h2>
          <div className="flex flex-col gap-1.5">
            {SHORTCUTS.map((s) => (
              <Link key={s.href} href={s.href} className="flex min-h-[46px] items-center justify-between gap-2 rounded-xl bg-[var(--hm-ground)] hover:bg-[var(--bot-navy-soft)] px-3 py-2 text-[15px] text-[var(--hm-ink)] no-underline">
                {s.label} <span className="text-[13px] text-[var(--hm-mute)]">{s.note}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
