"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { TopUpPromo } from "@/lib/wallet/promo";

const WALLET = "/studio/wallet";

/** kept on this device: one person's popup of one promotion, closed */
export const seenKey = (promoId: string, agentId: string) => `topup-promo:${promoId}:${agentId}`;

/** whether to open it: not once closed here, not past the end, not over the wallet page it leads to */
export function shouldOpen(promo: Pick<TopUpPromo, "endsAt">, path: string, seen: boolean, now: number): boolean {
  return !seen && now < new Date(promo.endsAt).getTime() && !path.startsWith(WALLET);
}

/** "วันที่ 25 ธ.ค. ถึง 23:59 น.": ends_at is midnight, so the last minute of the day before */
const lastMinute = (iso: string) => {
  const last = new Date(new Date(iso).getTime() - 60_000);
  const tz = { timeZone: "Asia/Bangkok" } as const;
  return `${last.toLocaleDateString("th-TH", { ...tz, day: "numeric", month: "short" })} ${last.toLocaleTimeString("th-TH", { ...tz, hour: "2-digit", minute: "2-digit" })} น.`;
};

export function PromoDialog({ promo, agentId }: { promo: TopUpPromo; agentId: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  const key = seenKey(promo.id, agentId);

  useEffect(() => {
    let seen = false;
    // a browser that keeps nothing shows it again next time, which is no harm
    try { seen = localStorage.getItem(key) === "1"; } catch {}
    const box = ref.current;
    if (box && !box.open && shouldOpen(promo, path, seen, Date.now())) box.showModal();
  }, [key, path, promo]);

  // every way out ends in the dialog's own close event: the buttons, the backdrop, Esc
  const remember = () => { try { localStorage.setItem(key, "1"); } catch {} };
  const close = () => ref.current?.close();

  return (
    <dialog ref={ref} onClose={remember} onClick={(e) => { if (e.target === e.currentTarget) close(); }} aria-labelledby="promo-title"
      className="m-auto w-[calc(100%-40px)] max-w-[330px] overflow-hidden rounded-[18px] border-0 bg-white p-0 text-center text-[var(--promo-ink)] shadow-2xl backdrop:bg-black/60">
      <div className="bg-[var(--promo-red)] px-4 pb-[18px] pt-[22px] text-white">
        <svg viewBox="0 0 92 84" aria-hidden="true" className="mx-auto mb-2 block w-[92px]">
          <path d="M46 24C30 2 10 12 22 24zM46 24C62 2 82 12 70 24z" fill="var(--promo-bow)" />
          <rect x="12" y="38" width="68" height="44" rx="4" fill="#fff" />
          <rect x="6" y="24" width="80" height="17" rx="4" fill="var(--promo-lid)" />
          <rect x="39" y="24" width="14" height="58" fill="var(--promo-ribbon)" />
        </svg>
        <h2 id="promo-title" className="mx-auto max-w-[9.5em] text-2xl font-semibold leading-snug text-white">{promo.label}</h2>
      </div>
      <div className="px-[18px] pb-[18px] pt-4">
        <p className="text-base">เติม ฿100 ใช้ได้ ฿200 ทันที</p>
        <p className="mt-1.5 text-sm text-[var(--promo-mute)]">
          ถึง {lastMinute(promo.endsAt)}<br />โบนัสสูงสุด ฿{promo.capSatang / 100} ต่อคน
        </p>
        <Link href={WALLET} onClick={close} className="mt-3.5 block rounded-[10px] bg-[var(--promo-red)] p-3 text-base font-semibold text-white">เติมเงินเลย</Link>
        <button type="button" onClick={close} className="mt-1 min-h-11 w-full p-2.5 text-base text-[var(--promo-mute)]">ไว้ทีหลัง</button>
      </div>
    </dialog>
  );
}
