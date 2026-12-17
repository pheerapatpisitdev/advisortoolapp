import Link from "next/link";
import type { Attention, Overview, Week } from "@/lib/admin/overview-read";
import { PageHead } from "./ui";
import { WeekChart } from "./WeekChart";

const amount = (value: number) => value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const card = "min-w-0 rounded-2xl border border-[var(--admin-rule)] bg-white";
const heading = "text-base font-semibold text-[var(--bot-navy-deep)] sm:text-lg";
const action = "inline-flex min-h-10 items-center justify-center gap-1.5 text-sm font-semibold text-[var(--bot-navy)] hover:underline";

function Arrow() {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h15m-6-6 6 6-6 6" />
    </svg>
  );
}

function Tasks({ items, unanswered }: { items: Attention[]; unanswered: number | null }) {
  const questions = !items.some((item) => item.id === "unanswered") && (
    <Link className={action} href="/admin/teach?tab=unanswered">
      {unanswered === null ? "อ่านคำถามค้างตอบไม่สำเร็จ" : `คำถามค้างตอบ ${unanswered.toLocaleString("en-US")} ข้อ`} <Arrow />
    </Link>
  );
  if (!items.length) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-xl border border-[var(--bot-ok-line)] bg-[var(--bot-ok-soft)] px-4 py-2.5 text-[var(--bot-ok)]">
        <p className="flex items-center gap-2 font-semibold">
          <svg aria-hidden width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>
          ไม่มีงานค้าง
        </p>
        {questions}
      </div>
    );
  }
  const ordered = [...items].sort((a, b) => Number(b.urgency === "soon") - Number(a.urgency === "soon"));
  return (
    <section className={`${card} px-4 sm:px-6`}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 pt-4">
        <h2 className={`${heading} flex items-center gap-2`}>
          งานที่ต้องจัดการ
          <span className="rounded-full bg-[var(--admin-ground)] px-2.5 text-sm leading-6 text-[var(--bot-navy)]">{items.length}</span>
        </h2>
        {questions}
      </div>
      <ul className="divide-y divide-[var(--admin-rule)]">
        {ordered.map((item) => {
          const urgent = item.urgency === "soon";
          const detail = <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--bot-ink-mute)]">{item.detail}</p>;
          return (
            <li key={item.id} className="grid grid-cols-[auto_1fr] items-start gap-x-3 py-3 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:gap-x-4">
              <span className={`grid size-8 place-items-center rounded-full sm:size-9 ${urgent ? "bg-[var(--bot-red-soft)] text-[var(--bot-red-ink)]" : "bg-[var(--admin-ground)] text-[var(--bot-navy)]"}`}>
                <svg aria-hidden width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  {urgent ? <path d="M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 9v4m0 3v.3"/> : <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>}
                </svg>
                {urgent && <span className="sr-only">เร่งด่วน</span>}
              </span>
              {urgent || item.id === "read-failed" ? (
                <div>
                  <h3 className="text-[15px] font-semibold">{item.title}</h3>
                  {detail}
                </div>
              ) : (
                <details className="group">
                  <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
                    {item.title}
                    <svg aria-hidden width="16" height="16" className="shrink-0 text-[var(--bot-ink-mute)] group-open:rotate-180" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m5 8 5 5 5-5"/></svg>
                  </summary>
                  {detail}
                </details>
              )}
              <Link href={item.href} className={`${action} col-start-2 justify-self-start sm:col-start-3 sm:rounded-lg sm:border sm:border-[var(--admin-rule)] sm:px-3 sm:hover:bg-[var(--admin-ground)] sm:hover:no-underline`}>
                {item.action} <Arrow />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Budget({ week }: { week: Week }) {
  const { aiCostThisMonth: spent, budgetThb: limit, budgetReadFailed } = week;
  const percent = spent !== null && limit !== null && limit > 0 ? spent / limit * 100 : null;
  const color = percent !== null && percent >= 100 ? "var(--bot-red-ink)" : percent !== null && percent >= 80 ? "var(--bot-sand-line)" : "var(--bot-navy)";
  return (
    <section className={`${card} flex flex-col px-5 pt-5 sm:px-6`}>
      <h2 className={heading}>ค่า AI เดือนนี้</h2>
      <div className="my-auto flex flex-col items-center gap-1 py-5 text-center">
        {percent !== null && (
          <div className="relative mb-3 w-48 max-w-full">
            <svg aria-hidden viewBox="0 0 200 108" fill="none" strokeWidth="14" strokeLinecap="round">
              <path d="M10 98a90 90 0 0 1 180 0" stroke="var(--admin-rule)" />
              {percent > 0 && <path d="M10 98a90 90 0 0 1 180 0" pathLength="100" stroke={color} strokeDasharray={`${Math.min(100, percent)} 100`} />}
            </svg>
            <div className="absolute inset-x-0 bottom-0">
              <p className="text-[13px] text-[var(--bot-ink-mute)]">ใช้ไปแล้ว</p>
              <p className="text-3xl font-semibold tabular-nums text-[var(--bot-navy-deep)]">{percent > 999 ? ">999" : Math.floor(percent)}%</p>
            </div>
          </div>
        )}
        <p className="text-2xl font-semibold tabular-nums text-[var(--bot-navy-deep)]">
          {spent === null ? "อ่านค่า AI ไม่สำเร็จ" : <>{amount(spent)} <span className="text-base">บาท</span></>}
        </p>
        <p className="text-sm text-[var(--bot-ink-mute)]">
          {budgetReadFailed ? "อ่านงบไม่สำเร็จ" : limit === null ? "ยังไม่ได้ตั้งงบ" : `งบเดือนนี้ ${limit.toLocaleString("en-US")} บาท`}
        </p>
        {spent !== null && limit !== null && spent >= limit && (
          <p className="text-sm font-semibold text-[var(--bot-red-ink)]">{spent === limit ? "เต็มงบแล้ว" : `เกินงบ ${amount(spent - limit)} บาท`}</p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 border-t border-[var(--admin-rule)] py-2">
        <Link className={action} href="/admin/ai#budget">ตั้งงบ</Link>
        <Link className={action} href="/admin/stats?tab=provider">ดูการใช้งาน <Arrow /></Link>
      </div>
    </section>
  );
}

export function OverviewDashboard({ attention, week, now }: Overview & { now: Date }) {
  const date = now.toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Bangkok" });
  return (
    <>
      <PageHead title="ภาพรวมหลังบ้าน" hint={date}>
        <a href="/admin" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--admin-rule)] bg-white px-3 text-sm font-semibold text-[var(--bot-navy)] hover:border-[var(--bot-blue)]">
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10a8.5 8.5 0 1 0-1.3 7M20 4v6h-6"/></svg>
          รีเฟรช
        </a>
      </PageHead>
      <Tasks items={attention} unanswered={week.unanswered} />
      <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(260px,32%)]">
        <section className={`${card} flex flex-col px-4 pt-4 pb-12 sm:px-6`}>
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <h2 className={heading}>ลูกค้า 7 วันล่าสุด</h2>
            <Link href="/admin/crm?range=7d" className={action}>ดูลูกค้า <Arrow /></Link>
          </div>
          <WeekChart counts={week.counts} byDay={week.byDay} />
        </section>
        <Budget week={week} />
      </div>
    </>
  );
}
