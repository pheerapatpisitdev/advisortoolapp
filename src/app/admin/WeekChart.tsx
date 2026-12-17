"use client";

import { useState } from "react";
import type { Week } from "@/lib/admin/overview-read";

const metrics = [
  { id: "arrived", label: "ทักเข้ามา" },
  { id: "priced", label: "เห็นราคาเบี้ย" },
  { id: "interested", label: "สนใจสมัคร" },
] as const;

const shortDate = new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });

export function WeekChart({ counts, byDay }: Pick<Week, "counts" | "byDay">) {
  const [metric, setMetric] = useState<(typeof metrics)[number]>(metrics[0]);
  if (!counts || !byDay) {
    return <p className="my-auto py-8 text-center text-sm text-[var(--bot-ink-mute)]">อ่านข้อมูลลูกค้าไม่สำเร็จ ลองรีเฟรชอีกครั้ง</p>;
  }
  const max = Math.max(1, ...byDay.map((d) => d[metric.id]));
  return (
    <>
      <div role="group" aria-label="เลือกตัวเลขที่จะแสดงในกราฟ" className="mt-4 grid grid-cols-3 gap-1 sm:gap-2">
        {metrics.map((m) => (
          <button key={m.id} type="button" aria-pressed={metric.id === m.id} onClick={() => setMetric(m)}
            className="rounded-xl border border-transparent px-1 py-2 text-center text-[var(--bot-ink-mute)] hover:bg-[var(--admin-ground)] aria-pressed:border-[var(--bot-blue)] aria-pressed:bg-[var(--admin-ground)] aria-pressed:text-[var(--bot-navy)] sm:px-4 sm:text-left">
            <span className="block text-xs sm:text-sm">{m.label}</span>
            <span className="block text-2xl font-semibold tabular-nums text-[var(--bot-navy-deep)] sm:text-[1.75rem]">{counts[m.id].toLocaleString("en-US")}</span>
          </button>
        ))}
      </div>
      <figure className="mt-6" aria-label={`จำนวนลูกค้าที่${metric.label}รายวัน`}>
        <div className="relative grid h-36 grid-cols-7 gap-1 pt-5 sm:h-40">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-5 bottom-0 flex flex-col justify-between border-b border-[var(--admin-rule)]">
            {[0, 1, 2, 3].map((i) => <div key={i} className="border-t border-dashed border-[var(--admin-rule)] last:border-none" />)}
          </div>
          {byDay.map((day, i) => {
            const value = day[metric.id];
            const today = i === byDay.length - 1;
            return (
              <div key={day.date} className="relative flex items-end justify-center">
                <div className={`relative w-3/5 max-w-10 rounded-t-md motion-safe:transition-[height] ${today ? "bg-[var(--bot-navy)]" : "bg-[var(--bot-blue)]"}`}
                  style={{ height: `${(value / max) * 100}%` }}>
                  <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-semibold tabular-nums">
                    <span className="sr-only">{shortDate.format(new Date(day.date))} </span>{value.toLocaleString("en-US")}
                  </span>
                </div>
                <time dateTime={day.date} aria-hidden className={`absolute top-full mt-2 whitespace-nowrap text-[11px] sm:text-xs ${today ? "font-semibold text-[var(--bot-navy)]" : "text-[var(--bot-ink-mute)]"}`}>
                  {today ? "วันนี้" : shortDate.format(new Date(day.date))}
                </time>
              </div>
            );
          })}
        </div>
        <figcaption className="sr-only" aria-live="polite">{metric.label} 7 วันล่าสุด {counts[metric.id]} คน</figcaption>
      </figure>
    </>
  );
}
