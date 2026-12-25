"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { cardAllowed, formatBaht, PASS_FIRST, perPostUnder, postsFor, TOPUP_THB, type TopUpThb } from "@/lib/wallet/money";
import type { Prices } from "@/lib/wallet/prices";
import { entryLabel } from "@/lib/wallet/labels";
import type { WalletEntry } from "@/lib/wallet/store";
import { neverEnds, type CreditLotView } from "@/lib/members/credit";
import type { TopUpPromo } from "@/lib/wallet/promo";
import { HelpLink } from "@/components/help/HelpLink";
import { PriceList } from "./PriceList";
import { startTopUp, topUpStatus } from "./actions";

const signed = (satang: number) => `${satang >= 0 ? "+" : "−"}${formatBaht(Math.abs(satang))}`;

/** polls every two seconds for up to a minute after Stripe sends the agent back */
const POLL_MS = 2000;
// ten asks over about two and a half minutes, each further apart (owner, 2026-10-18: it was 30 every 2 s)
const POLL_TRIES = 10;

/** one line of the history: a wallet entry, or a credit lot given or run out (owner, 2026-10-17) */
interface Line { id: string; label: string; satang: number; at: string; strong: boolean }

const TZ = "Asia/Bangkok";
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("th-TH", { timeZone: TZ, day: "numeric", month: "short" });

/** the last minute a promotion runs, as people say it: ends_at is midnight, so 23:59 of the day before */
const promoEnd = (iso: string) => {
  const last = new Date(new Date(iso).getTime() - 60_000);
  return `${shortDate(last.toISOString())} ${last.toLocaleTimeString("th-TH", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })} น.`;
};

/**
 * The history as the member reads it: a charge the credit paid shows its whole price, marked
 * เครดิตสมาชิก; each lot is a line when it is given and, once over, what was left of it goes as
 * a line of its own (mockup 3NoZWL3b).
 */
export function historyLines(entries: WalletEntry[], lots: CreditLotView[], now: Date): Line[] {
  const lines: Line[] = entries.map((e) => {
    const paid = e.amountSatang - e.creditSatang;
    const by = e.creditSatang > 0 ? (e.amountSatang < 0 ? ` · เครดิต ${formatBaht(e.creditSatang)}` : " · เครดิตสมาชิก") : "";
    return { id: e.id, label: `${entryLabel(e)}${by}`, satang: e.kind === "charge" ? paid : e.amountSatang, at: e.createdAt, strong: e.amountSatang >= 0 && e.kind !== "charge" };
  });
  for (const l of lots) {
    const name = l.kind === "bonus" ? "โบนัสเติมเงิน x2" : l.kind === "special" ? "งบพิเศษรายเดือน" : l.kind === "starter" ? "เครดิตเริ่มต้น UnitClub" : l.kind === "trial" ? "เครดิตทดลอง" : "เครดิตสมาชิก 30 วัน";
    lines.push({ id: `lot-${l.id}`, label: name, satang: l.amountSatang, at: l.startsAt, strong: true });
    const ended = l.voidedAt ?? (new Date(l.expiresAt).getTime() <= now.getTime() ? l.expiresAt : null);
    if (ended && l.leftSatang > 0) {
      lines.push({ id: `lot-${l.id}-end`, label: l.voidedAt ? `${name} ถูกยกเลิก (${l.kind === "bonus" ? "คืนเงินยอดเติม" : "คืนเงินค่าสมาชิก"})` : `${name} หมดอายุ`, satang: -l.leftSatang, at: ended, strong: false });
    }
  }
  return lines.sort((a, b) => b.at.localeCompare(a.at));
}

export function WalletClient({ enabled, multiplier, balanceSatang, frozen = false, passEnded = false, creditUnread = false, entries, rounds, videos, prices, paid, credit = null, bonus = { satang: 0, lots: [] }, promo = null }: {
  enabled: boolean;
  /**
   * a member's pass credit (owner, 2026-10-17) or a UnitClub agent's starter credit (2026-10-18):
   * the balance split, and the lots for the history; null while there are still free rounds
   */
  /** name: "เครดิตเริ่มต้น UnitClub" for a UnitClub agent, "เครดิตสมาชิก" for a member, whatever its lots */
  credit?: { name: string; own: number; satang: number; expiresAt: string | null; lots: CreditLotView[] } | null;
  /** what is left of the top-up promotions' bonuses, and their lots for the history (owner, 2026-12-25) */
  bonus?: { satang: number; lots: CreditLotView[] };
  /** the promotion running now */
  promo?: TopUpPromo | null;
  /** the credit lots could not be read */
  creditUnread?: boolean;
  /** the owner's price list, shown under the top-ups (owner, 2026-10-12) */
  prices: Prices;
  /** the free วิดีโอนำเสนอ clips left of all of them; null when they could not be counted */
  videos: { left: number; of: number } | null;
  /** a refund or a dispute paused the wallet until the owner lifts it (owner, 2026-10-01) */
  frozen?: boolean;
  /** a member's pass ran out: renew first, no top-up buttons */
  passEnded?: boolean;
  /** the owner's price multiplier, for what each top-up buys in posts */
  multiplier: number;
  balanceSatang: number;
  entries: WalletEntry[];
  rounds: { used: number; limit: number };
  paid: string | null;
}) {
  const [balance, setBalance] = useState(balanceSatang);
  const [waiting, setWaiting] = useState<"checking" | "late" | "failed" | "notYours" | null>(paid ? "checking" : null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!paid) return;
    let tries = 0;
    let stop = false;
    const tick = async () => {
      if (stop) return;
      const r = await topUpStatus(paid).catch(() => null);
      if (stop) return;
      if (r?.status === "paid") {
        setBalance(r.balanceSatang);
        setWaiting(null);
        // the history above was read before the money came: read the page again
        window.location.replace("/studio/wallet");
        return;
      }
      if (r?.status === "failed" || r?.status === "expired") return setWaiting("failed");
      // the top-up's row is written before Stripe opens, so none at all is somebody else's link (2026-10-18)
      if (r && r.status === null) return setWaiting("notYours");
      if (++tries >= POLL_TRIES) return setWaiting("late");
      // asked less and less often: most top-ups land in the first seconds (owner, 2026-10-18 — Vercel CPU)
      setTimeout(tick, POLL_MS * 1.5 ** (tries - 1));
    };
    void tick();
    return () => { stop = true; };
  }, [paid]);

  const topUp = (thb: TopUpThb) => start(async () => {
    setError(null);
    // a page left open past the promotion's end still says x2: read it again before any money moves
    if (promo && Date.now() >= new Date(promo.endsAt).getTime()) return window.location.reload();
    const r = await startTopUp(thb);
    if (r.ok) window.location.assign(r.url);
    else setError(r.error);
  });

  const freeLeft = Math.max(0, rounds.limit - rounds.used);
  const lines = historyLines(entries, [...(credit?.lots ?? []), ...bonus.lots], new Date());
  const bonusFor = (thb: number) => (promo ? Math.min(thb, promo.leftSatang / 100) : 0);

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <HelpLink clip="topup">ดูคลิปวิธีเติมเงิน</HelpLink>
      <section className="rounded-xl border border-[var(--ct-hair)] bg-[var(--ct-panel)] p-5">
        <p className="text-sm text-[var(--ct-mute)]">ยอดในกระเป๋า</p>
        <p className="mt-1 text-3xl font-semibold tabular-nums">{formatBaht(balance)}</p>
        {bonus.satang > 0 && (
          <p className="mt-2 flex justify-between gap-3 text-sm tabular-nums">
            <span>โบนัสเติมเงิน (ใช้ก่อนเงินที่เติม · ไม่มีวันหมดอายุ)</span><b>{formatBaht(bonus.satang)}</b>
          </p>
        )}
        {credit ? (
          <div className="mt-2 space-y-1 text-sm tabular-nums">
            <p className="flex justify-between gap-3">
              <span>
                {credit.name} (ใช้ก่อน
                {credit.expiresAt && !neverEnds(credit.expiresAt) ? ` · หมดอายุ ${shortDate(credit.expiresAt)}` : " · ไม่มีวันหมดอายุ"})
              </span>
              <b>{formatBaht(credit.satang)}</b>
            </p>
            <p className="flex justify-between gap-3"><span>เงินที่เติมเอง (ไม่มีวันหมดอายุ)</span><b>{formatBaht(credit.own)}</b></p>
            <p className="text-[var(--ct-mute)]">
              <a href="#prices" className="font-medium text-[var(--ct-ink)] underline underline-offset-2">ดูราคา</a>
            </p>
          </div>
        ) : creditUnread ? (
          // the credit could not be read: said, not shown as "0/0 free rounds" (owner, 2026-10-18)
          <p className="mt-2 text-sm text-[var(--ct-warn-ink)]" role="status">อ่านเครดิตไม่ได้ ลองเปิดหน้านี้ใหม่</p>
        ) : (
          <p className="mt-2 text-sm text-[var(--ct-mute)]">
            รอบ AI ฟรีเหลือ {freeLeft}/{rounds.limit}{videos ? ` · วิดีโอฟรีเหลือ ${videos.left}/${videos.of}` : ""} · หมดแล้วจึงตัดจากกระเป๋าตามราคา ·{" "}
            {/* the way to the price list, now the menu has no ราคา of its own for agents (owner, 2026-10-13) */}
            <a href="#prices" className="font-medium text-[var(--ct-ink)] underline underline-offset-2">ดูราคา</a>
          </p>
        )}
        {frozen && (
          <p className="mt-3 text-sm font-medium text-[var(--ct-warn-ink)]" role="status">
            กระเป๋าเงินถูกพักไว้ชั่วคราว เพราะมีการคืนเงินหรือโต้แย้งการชำระเงินที่เติมไว้ — ระหว่างนี้ใช้ AI จากกระเป๋าและเติมเงินไม่ได้ กรุณาติดต่อสำนักงานครับ
          </p>
        )}
        {waiting === "checking" && <p className="mt-3 text-sm font-medium" role="status">กำลังยืนยันการชำระเงิน…</p>}
        {waiting === "late" && <p className="mt-3 text-sm" role="status">ยังไม่ได้รับการยืนยันจาก Stripe — ยอดจะเข้าเองเมื่อ Stripe แจ้ง ลองเปิดหน้านี้ใหม่ภายหลังนะครับ</p>}
        {waiting === "notYours" && <p className="mt-3 text-sm text-[var(--ct-warn-ink)]" role="status">ไม่พบรายการเติมเงินนี้ในบัญชีของคุณ</p>}
        {waiting === "failed" && <p className="mt-3 text-sm text-[var(--ct-warn-ink)]" role="status">การชำระเงินไม่สำเร็จ ยังไม่ได้ตัดเงินครับ</p>}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">เติมเงิน</h2>
        {frozen ? (
          <p className="text-sm text-[var(--ct-mute)]">เติมเงินได้อีกครั้งเมื่อสำนักงานปลดการพักกระเป๋าแล้วครับ</p>
        ) : passEnded ? (
          <p className="text-sm">
            {PASS_FIRST}{" "}
            <Link href="/membership" className="font-medium underline underline-offset-2">ต่ออายุสมาชิก</Link>
          </p>
        ) : enabled ? (
          <>
            {promo && (
              <div className="rounded-xl bg-[var(--promo-red)] px-4 py-3 text-white">
                <p className="text-lg font-semibold">{promo.label}</p>
                <p className="text-sm">
                  {promo.leftSatang > 0
                    ? `ถึง ${promoEnd(promo.endsAt)} · โบนัสสูงสุด ฿${promo.capSatang / 100} ต่อคน${promo.leftSatang < promo.capSatang ? ` · คุณรับเพิ่มได้อีก ฿${promo.leftSatang / 100}` : ""}`
                    : `คุณรับโบนัสครบ ฿${promo.capSatang / 100} แล้ว เติมต่อได้ตามปกติ`}
                </p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TOPUP_THB.map((thb) => (
                <button key={thb} type="button" disabled={pending} onClick={() => topUp(thb)}
                  className="min-h-14 rounded-lg border border-[var(--ct-line)] px-3 py-2 text-left disabled:opacity-50">
                  <span className="block text-base font-semibold">฿{thb}</span>
                  {/* in posts, not rounds: "10 rounds for ฿50" read as ฿5 a go (owner, 2026-10-01) */}
                  {bonusFor(thb) > 0 && <span className="block text-sm font-semibold text-[var(--ct-accent)]">ใช้ได้ ฿{(thb + bonusFor(thb)).toLocaleString("en-US")}</span>}
                  <span className="block text-sm">ได้โพสต์ประมาณ {postsFor(thb + bonusFor(thb), multiplier)} ชิ้น</span>
                  <span className="mt-0.5 block text-xs text-[var(--ct-mute)]">{cardAllowed(thb) ? "PromptPay / บัตร" : "PromptPay"}</span>
                </button>
              ))}
            </div>
            {error && <p className="text-sm text-[var(--ct-warn-ink)]" role="alert">{error}</p>}
            <p className="text-sm">เฉลี่ยโพสต์ละไม่ถึง ฿{perPostUnder(multiplier).toFixed(2)} · รูปและวิดีโอดูราคาด้านล่าง</p>
            <p className="text-xs text-[var(--ct-mute)]">ชำระผ่าน Stripe · เงินในกระเป๋าไม่มีวันหมดอายุ และใช้ได้กับ AI ใน Studio เท่านั้น{promo ? " · โบนัสแลกหรือคืนเป็นเงินสดไม่ได้ ถ้าคืนเงินยอดเติม โบนัสที่เหลือของยอดนั้นถูกยกเลิก" : ""}</p>
          </>
        ) : (
          <p className="text-sm text-[var(--ct-mute)]">ตอนนี้ยังเติมเงินไม่ได้ครับ</p>
        )}
      </section>

      <PriceList prices={prices} multiplier={multiplier} />

      <section className="space-y-2">
        <h2 className="text-sm font-medium">ประวัติ</h2>
        {lines.length === 0 ? (
          <p className="text-sm text-[var(--ct-mute)]">ยังไม่มีรายการ</p>
        ) : (
          <ul className="divide-y divide-[var(--ct-hair)] rounded-xl border border-[var(--ct-hair)]">
            {lines.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block truncate">{e.label}</span>
                  <span className="block text-xs text-[var(--ct-mute)]">{new Date(e.at).toLocaleString("th-TH", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" })}</span>
                </span>
                <span className={`shrink-0 tabular-nums ${e.strong ? "font-medium" : "text-[var(--ct-mute)]"}`}>{signed(e.satang)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
