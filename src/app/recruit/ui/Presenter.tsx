"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { kindOf, shownSlide, visibleSlides, type Deck } from "@/lib/recruit/deck";
import type { Speaker } from "@/lib/recruit/gate";
import { LIMITS, type IncomeView } from "@/lib/recruit/income";
import type { LookId } from "@/lib/recruit/looks";
import { screensOf } from "../looks";
import { MoreInputs } from "../looks/plain/IncomeTool";
import { Icon } from "./icons";
import { Stepper } from "./Stepper";
import { useIncome } from "./use-income";

interface Props { deck: Deck; speaker: Speaker; first: IncomeView | null; look: LookId }

/** The calculator is a hook, so a year with no figures takes the other door rather than call it on nothing. */
export function Presenter(props: Props) {
  return props.first ? <WithIncome {...props} first={props.first} /> : <Show {...props} income={null} />;
}
function WithIncome(props: Props & { first: IncomeView }) {
  return <Show {...props} income={useIncome(props.first)} />;
}

/**
 * The presentation, full screen: arrows, space, a swipe or the buttons turn the page. Numbers changed while
 * talking are for this talk only; the deck keeps its own.
 */
function Show({ deck, speaker, income, look }: Props & { income: ReturnType<typeof useIncome> | null }) {
  const router = useRouter();
  const slides = visibleSlides(deck);
  const [at, setAt] = useState(0);
  const sheet = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [canFull, setCanFull] = useState(false);
  const { SlideBody } = screensOf(look);

  const go = useCallback((by: number) => setAt((i) => Math.min(slides.length - 1, Math.max(0, i + by))), [slides.length]);
  const close = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    router.push(`/recruit/decks/${deck.id}`);
  }, [router, deck.id]);

  useEffect(() => setCanFull(!!document.fullscreenEnabled), []);
  useEffect(() => { body.current?.scrollTo(0, 0); }, [at]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (sheet.current?.open) return;
      // a button under the finger answers to space and enter by itself
      const onControl = (e.target as HTMLElement | null)?.closest?.("button, input, summary");
      if (e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && !onControl)) { e.preventDefault(); go(1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(-1); }
      else if (e.key === "Home") setAt(0);
      else if (e.key === "End") setAt(slides.length - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, slides.length]);
  // the screen stays on while somebody is talking over it
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let over = false;
    const hold = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock?.request("screen").then((l) => { if (over) void l.release(); else lock = l; }).catch(() => undefined);
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => { over = true; document.removeEventListener("visibilitychange", hold); void lock?.release().catch(() => undefined); };
  }, []);

  const slide = shownSlide(slides[at], deck.audience);
  const money = !!kindOf(slide.id).money;
  const full = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => undefined); };

  return (
    <div className="rs" data-slide={slide.id}>
      {slide.id !== "cover" && (
        <header className="rs-top"><h1>{slide.title}</h1><p aria-label={`หน้า ${at + 1} จาก ${slides.length}`}>{at + 1} / {slides.length}</p></header>
      )}
      <div
        ref={body} className="rs-body"
        onTouchStart={(e) => { touch.current = (e.target as HTMLElement).closest("button, input") ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
        onTouchEnd={(e) => {
          const from = touch.current;
          if (!from) return;
          const dx = e.changedTouches[0].clientX - from.x;
          const dy = e.changedTouches[0].clientY - from.y;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
        }}
      >
        <SlideBody slide={slide} speaker={speaker} income={income} />
        {money && income?.failed && <p className="rc-alert" role="alert"><Icon name="alert" size={20} />ยังคิดตัวเลขใหม่ไม่ได้<button type="button" onClick={income.retry}>ลองอีกครั้ง</button></p>}
      </div>
      <footer className="rs-nav">
        <button type="button" onClick={() => go(-1)} disabled={at === 0} aria-label="หน้าก่อน"><Icon name="back" size={28} /></button>
        <span>
          {money && income && <button type="button" onClick={() => sheet.current?.showModal()}><Icon name="sliders" size={22} />ปรับตัวเลข</button>}
          {canFull && <button type="button" onClick={full} aria-label="เปิดหรือปิดเต็มจอ"><Icon name="full" size={22} /></button>}
          <button type="button" onClick={close}><Icon name="close" size={22} />ปิดพรีเซนต์</button>
        </span>
        <button type="button" onClick={() => go(1)} disabled={at === slides.length - 1} aria-label="หน้าถัดไป"><Icon name="next" size={28} /></button>
      </footer>
      {income && (
        <dialog ref={sheet} className="rc-sheet" aria-label="ปรับตัวเลข" onClick={(e) => { if (e.target === sheet.current) sheet.current?.close(); }}>
          <div className="rc-sheet-in">
            <div className="rc-sheet-top"><h2>ปรับตัวเลข</h2><button type="button" className="rc-round" aria-label="ปิด" onClick={() => sheet.current?.close()}><Icon name="close" /></button></div>
            <Stepper label="เคสต่อเดือน" value={income.input.cases} limits={LIMITS.cases} onChange={(cases) => income.set({ cases })} />
            <Stepper label="เบี้ยเฉลี่ยต่อเคส" value={income.input.premium} limits={LIMITS.premium} onChange={(premium) => income.set({ premium })} />
            <Stepper label="ค่าคอมปีแรก" value={income.input.ratePct} suffix="%" limits={LIMITS.ratePct} onChange={(ratePct) => income.set({ ratePct })} />
            <MoreInputs income={income} />
            <p className="rc-note">เปลี่ยนเฉพาะการพรีเซนต์ครั้งนี้ ตัวเลขในชุดยังเหมือนเดิม</p>
          </div>
        </dialog>
      )}
    </div>
  );
}
