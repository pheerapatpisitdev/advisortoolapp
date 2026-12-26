"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./icons";

interface Props {
  deckId: string;
  pages: readonly { key: string; title: string }[];
  /** the page it opens on */
  start?: number;
  className?: string;
  children: (at: number) => React.ReactNode;
  /** a button of the page's own, beside the ones every page has */
  tools?: (at: number) => React.ReactNode;
}

/**
 * The full screen every presentation stands on: arrows, space, a swipe or the buttons turn the page, and the
 * screen stays on. What is on a page is the caller's; the first page has no heading of its own ("cover").
 */
export function Stage({ deckId, pages, start = 0, className = "", children, tools }: Props) {
  const router = useRouter();
  const last = pages.length - 1;
  const [at, setAt] = useState(Math.min(last, Math.max(0, start)));
  const body = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [canFull, setCanFull] = useState(false);

  const go = useCallback((by: number) => setAt((i) => Math.min(last, Math.max(0, i + by))), [last]);
  const close = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    router.push(`/recruit/decks/${deckId}`);
  }, [router, deckId]);

  useEffect(() => setCanFull(!!document.fullscreenEnabled), []);
  useEffect(() => { body.current?.scrollTo(0, 0); }, [at]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      // a button under the finger answers to space and enter by itself
      const onControl = (e.target as HTMLElement | null)?.closest?.("button, input, summary");
      if (e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && !onControl)) { e.preventDefault(); go(1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(-1); }
      else if (e.key === "Home") setAt(0);
      else if (e.key === "End") setAt(last);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, last]);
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

  const page = pages[at];
  const full = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => undefined); };

  return (
    <div className={`rs ${className}`} data-slide={page.key}>
      {page.key !== "cover" && (
        <header className="rs-top"><h1>{page.title}</h1><p aria-label={`หน้า ${at + 1} จาก ${pages.length}`}>{at + 1} / {pages.length}</p></header>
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
        {children(at)}
      </div>
      <footer className="rs-nav">
        <button type="button" onClick={() => go(-1)} disabled={at === 0} aria-label="หน้าก่อน"><Icon name="back" size={28} /></button>
        <span>
          {tools?.(at)}
          {canFull && <button type="button" onClick={full} aria-label="เปิดหรือปิดเต็มจอ"><Icon name="full" size={22} /></button>}
          <button type="button" onClick={close}><Icon name="close" size={22} />ปิดพรีเซนต์</button>
        </span>
        <button type="button" onClick={() => go(1)} disabled={at === last} aria-label="หน้าถัดไป"><Icon name="next" size={28} /></button>
      </footer>
    </div>
  );
}
