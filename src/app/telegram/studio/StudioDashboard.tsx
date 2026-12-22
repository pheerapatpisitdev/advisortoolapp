"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { STUDIO_CHIPS, StudioFigures, studioDays } from "@/components/stats/StudioFigures";
import type { StudioPeriod } from "@/lib/stats/studio";
import type { StudioPage } from "@/lib/stats/studio-read";

/** The mockup's page (ก, 2026-12-22): one column for a phone, everything open, the period on top. */

interface TelegramApp { initData: string; ready(): void; expand(): void }
const telegram = () => (window as Window & { Telegram?: { WebApp?: TelegramApp } }).Telegram?.WebApp;

type Trouble = "outside" | "denied" | "failed";
const TROUBLE: Record<Trouble, string> = {
  outside: "หน้านี้เปิดได้จากปุ่ม “สตูดิโอ” ในบอท Telegram เท่านั้น",
  denied: "เปิดไม่ได้ หน้านี้ใช้ได้เฉพาะบัญชี Telegram ของเจ้าของ ถ้าเป็นบัญชีของคุณ ให้ปิดแล้วกดเปิดจากบอทใหม่อีกครั้ง",
  failed: "อ่านข้อมูลไม่สำเร็จ ลองใหม่อีกครั้ง",
};

export function StudioDashboard() {
  const [period, setPeriod] = useState<StudioPeriod>("7d");
  const [data, setData] = useState<StudioPage | null>(null);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [busy, setBusy] = useState(true);
  // the last press wins: an earlier period answering late is dropped
  const turn = useRef(0);

  const load = useCallback(async (p: StudioPeriod) => {
    const mine = ++turn.current;
    setPeriod(p);
    setBusy(true);
    setTrouble(null);
    const initData = telegram()?.initData;
    let next: StudioPage | null = null;
    let wrong: Trouble | null = initData ? null : "outside";
    if (initData) {
      try {
        const res = await fetch("/api/telegram/studio", {
          method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ initData, period: p }),
        });
        if (res.ok) next = (await res.json()) as StudioPage;
        else wrong = res.status === 401 ? "denied" : "failed";
      } catch {
        wrong = "failed";
      }
    }
    if (mine !== turn.current) return;
    setData(next);
    setTrouble(wrong);
    setBusy(false);
  }, []);

  const begin = useCallback(() => {
    const app = telegram();
    app?.ready();
    app?.expand();
    void load("7d");
  }, [load]);

  // an answer that comes after the page is closed is dropped
  useEffect(() => () => { turn.current++; }, []);

  return (
    <main className="mx-auto min-h-screen max-w-xl text-[15px] text-[var(--bot-ink)]">
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="afterInteractive" onReady={begin} onError={() => { setTrouble("failed"); setBusy(false); }} />
      <header className="flex items-center justify-between gap-3 bg-[var(--bot-navy)] px-4 py-3 text-white">
        <div>
          <h1 className="text-lg font-semibold">สตูดิโอ</h1>
          <p className="text-[13px] text-[var(--bot-navy-soft)]">{data ? studioDays(data) : "สถิติการใช้งาน"}</p>
        </div>
        <button type="button" disabled={busy} onClick={() => load(period)} className="min-h-11 rounded-lg border border-white/40 px-3 text-sm disabled:opacity-50">
          {busy ? "กำลังอ่าน" : "อ่านใหม่"}
        </button>
      </header>
      <div className="space-y-3 p-3">
        <div role="group" aria-label="ช่วงเวลา" className="grid grid-cols-4 gap-1.5">
          {STUDIO_CHIPS.map((p) => (
            <button key={p.key} type="button" aria-pressed={period === p.key} onClick={() => load(p.key)}
              className={`min-h-11 rounded-full border text-sm ${period === p.key ? "border-[var(--bot-navy)] bg-[var(--bot-navy)] font-semibold text-white" : "border-[var(--bot-line)] bg-[var(--bot-surface)]"}`}>
              {p.label}
            </button>
          ))}
        </div>
        <div aria-live="polite">
          {trouble && <p className="rounded-xl bg-[var(--bot-surface)] p-4">{TROUBLE[trouble]}</p>}
          {!data && !trouble && <p className="p-4 text-center text-[var(--bot-ink-mute)]">กำลังอ่านข้อมูล…</p>}
        </div>
        {data && <div className={busy ? "opacity-50" : ""}><StudioFigures s={data} /></div>}
      </div>
    </main>
  );
}
