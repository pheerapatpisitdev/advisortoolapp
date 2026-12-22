import Link from "next/link";
import { shiftMonth, thaiMonthYear } from "@/lib/content/calendar";
import { ChevronLeftIcon, ChevronRightIcon } from "../ui/icons";

export function CalendarNav({ year, month, today, query, listView }: {
  year: number;
  month: number;
  today: string;
  query: (over: Record<string, string | undefined>) => string;
  listView: boolean;
}) {
  const [ty, tm] = today.split("-").map(Number);
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const toggle = (on: boolean) => `inline-flex min-h-tap items-center rounded-full px-4 text-sm ${on ? "bg-[var(--ct-soft)] font-medium text-[var(--ct-accent)]" : "text-[var(--ct-mute)]"}`;
  const navBtn = "inline-flex min-h-tap min-w-11 items-center justify-center rounded-lg border border-[var(--ct-line)] bg-[var(--ct-panel)] px-3 text-sm";
  return (
    <nav aria-label="ปฏิทินโพสต์" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--ct-hair)] bg-[var(--ct-panel)] p-3">
      <div className="flex w-full items-center justify-between gap-1 sm:w-auto sm:gap-2">
        <Link href={query({ y: String(prev.year), m: String(prev.month) })} aria-label="เดือนก่อน" className={navBtn}><ChevronLeftIcon className="size-5" /></Link>
        <h2 className="min-w-0 text-center text-lg font-semibold sm:min-w-40">{thaiMonthYear(year, month)}</h2>
        <Link href={query({ y: String(next.year), m: String(next.month) })} aria-label="เดือนถัดไป" className={navBtn}><ChevronRightIcon className="size-5" /></Link>
      </div>
      <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto">
        <Link href={query({ y: String(ty), m: String(tm) })} className={navBtn}>วันนี้</Link>
        <div className="flex gap-1 rounded-2xl bg-[var(--ct-ground)] p-1">
          <Link href={query({ view: undefined })} aria-current={!listView ? "page" : undefined} className={toggle(!listView)}>เดือน</Link>
          <Link href={query({ view: "list" })} aria-current={listView ? "page" : undefined} className={toggle(listView)}>รายการ</Link>
        </div>
      </div>
    </nav>
  );
}
