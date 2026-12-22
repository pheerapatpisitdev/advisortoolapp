import type { Count, StudioPeriod } from "@/lib/stats/studio";
import type { StudioPage } from "@/lib/stats/studio-read";

/**
 * สถิติสตูดิโอ as drawn in both places, so the two never disagree: the owner's page inside Telegram
 * (owner chose ก, 2026-12-22) and /admin/studio-stats in the back office (owner chose ข, the same
 * day, mockup https://claude.ai/artifact/KTsdRihiRydmyiXFq2dKSk).
 */

/** the periods offered, and what the one before is called */
export const STUDIO_CHIPS: { key: StudioPeriod; label: string; before: string }[] = [
  { key: "today", label: "วันนี้", before: "เมื่อวานทั้งวัน" },
  { key: "7d", label: "7 วัน", before: "7 วันก่อน" },
  { key: "30d", label: "30 วัน", before: "30 วันก่อน" },
  { key: "month", label: "เดือนนี้", before: "เดือนก่อนทั้งเดือน" },
];

const num = (n: number) => n.toLocaleString("en-US");
const baht = (n: number) => `฿${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const say = (ymd: string, o: Intl.DateTimeFormatOptions) =>
  new Date(`${ymd}T12:00:00+07:00`).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", ...o });

/** the days counted, 16 ธ.ค. – 22 ธ.ค. 2569 */
export function studioDays(s: StudioPage): string {
  const o = { day: "numeric", month: "short", year: "numeric" } as const;
  return s.from === s.to ? say(s.to, o) : `${say(s.from, { day: "numeric", month: "short" })} – ${say(s.to, o)}`;
}


const card = "rounded-xl bg-[var(--bot-surface)] px-4 py-3 min-w-0";

/** The figures of one period, apart from how they were fetched. `wide` is the back office: four tiles in a row and the lists two by two. */
export function StudioFigures({ s, wide }: { s: StudioPage; wide?: boolean }) {
  const before = STUDIO_CHIPS.find((p) => p.key === s.period)!.before;
  const tiles = [
    { name: "ใช้งาน", now: `${num(s.now.uses)} ครั้ง`, was: num(s.before.uses) },
    { name: "คนใช้", now: `${num(s.now.people)} คน`, was: num(s.before.people) },
    { name: "ค่า AI", now: baht(s.now.thb), was: baht(s.before.thb) },
    { name: "หักจากตัวแทน", now: baht(s.now.paidSatang / 100), was: baht(s.before.paidSatang / 100), more: s.now.creditSatang > 0 ? `ใช้เครดิตแถมอีก ${baht(s.now.creditSatang / 100)}` : "" },
  ];
  // one card holding the four on a phone; four cards in the back office
  const Tiles = wide ? "div" : "section";
  const Tile = wide ? "section" : "div";
  return (
    <div className={`space-y-3 ${wide ? "[&_section]:border [&_section]:border-[var(--admin-rule)]" : ""}`}>
      <Tiles className={wide ? "grid grid-cols-2 gap-2 lg:grid-cols-4" : `${card} grid grid-cols-2 gap-x-4 gap-y-3`}>
        {tiles.map((t) => (
          <Tile key={t.name} className={`${wide ? card : "min-w-0"} text-[13px] text-[var(--bot-ink-mute)]`}>
            {t.name}
            <b className="block text-[22px] font-semibold leading-tight text-[var(--bot-ink)]">{t.now}</b>
            {before} {t.was}
            {t.more && <span className="block">{t.more}</span>}
          </Tile>
        ))}
      </Tiles>
      {s.now.uses === 0 ? <p className={card}>ยังไม่มีการใช้งานสตูดิโอในช่วงนี้</p> : (
        <>
          {s.daily.length > 1 && <Days daily={s.daily} />}
          <div className={wide ? "grid gap-3 lg:grid-cols-2" : "space-y-3"}>
            <Bars title="เครื่องมือที่ใช้" list={s.tools} />
            <Bars title="หน้าตาวิดีโอ" list={s.looks} />
            <Bars title="วิดีโอของแบบประกัน" list={s.plans} />
            <Bars title="คนที่ใช้มากสุด" list={s.people.map((p) => ({ name: p.name, n: p.uses }))} />
            {s.clips.done + s.clips.failed + s.clips.making > 0 && (
              <section className={card}>
                <h2 className="mb-1 font-semibold">ผลการทำวิดีโอ</h2>
                <p>สำเร็จ {num(s.clips.done)} · ไม่สำเร็จ {num(s.clips.failed)}{s.clips.making > 0 && ` · กำลังทำ ${num(s.clips.making)}`}</p>
              </section>
            )}
          </div>
        </>
      )}
      <p className="px-1 pb-4 text-[13px] text-[var(--bot-ink-mute)]">นับเฉพาะงานในสตูดิโอ ไม่รวมเครื่องคำนวณ ถาม AI และ FHC</p>
    </div>
  );
}

/** Uses a day; today, not over yet, in its own colour. A month's bars are too thin for figures, so only some days are named. */
function Days({ daily }: { daily: StudioPage["daily"] }) {
  const max = Math.max(1, ...daily.map((d) => d.uses));
  const few = daily.length <= 10;
  const step = Math.ceil(daily.length / 6);
  return (
    <section className={card}>
      <h2 className="mb-2 font-semibold">ใช้งานรายวัน{!few && <span className="font-normal text-[var(--bot-ink-mute)]"> · มากสุดวันละ {num(max)} ครั้ง</span>}</h2>
      <div className={`flex ${few ? "gap-1.5" : "gap-px"}`}>
        {daily.map((d, i) => {
          const last = i === daily.length - 1;
          const named = few || (daily.length - 1 - i) % step === 0;
          return (
            <div key={d.day} className="flex min-w-0 flex-1 flex-col items-center text-[13px]" title={`${say(d.day, { day: "numeric", month: "short" })}: ${d.uses} ครั้ง`}>
              <div className="flex h-24 w-full flex-col items-center justify-end">
                {few && <span>{num(d.uses)}</span>}
                <i className="block w-full rounded-t" style={{ height: `${(d.uses / max) * 72}px`, background: last ? "var(--bot-sand)" : "var(--bot-navy)" }} />
              </div>
              <span className="h-5 whitespace-nowrap">{named ? (few ? say(d.day, { weekday: "short" }) : Number(d.day.slice(8))) : ""}</span>
            </div>
          );
        })}
      </div>
      <p className="mt-1 text-[13px] text-[var(--bot-ink-mute)]">แท่งสุดท้ายคือวันนี้ ยังไม่จบวัน</p>
    </section>
  );
}

function Bars({ title, list }: { title: string; list: Count[] }) {
  if (list.length === 0) return null;
  const max = Math.max(1, ...list.map((x) => x.n));
  return (
    <section className={card}>
      <h2 className="mb-1 font-semibold">{title}</h2>
      {list.map((x, i) => (
        <div key={`${x.name}-${i}`} className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_2.5rem] items-center gap-2 py-1 text-sm">
          <span className="break-words leading-tight">{x.name}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-[var(--bot-panel)]"><i className="block h-full bg-[var(--bot-navy)]" style={{ width: `${(x.n / max) * 100}%` }} /></span>
          <b className="text-right font-semibold tabular-nums">{num(x.n)}</b>
        </div>
      ))}
    </section>
  );
}
