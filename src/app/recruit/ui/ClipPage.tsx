"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SaveVideoButton } from "@/app/studio/quote-video/SaveVideoButton";
import { ANGLES, previewPath, previewScenes } from "@/lib/recruit/clip";
import type { ClipView } from "@/lib/recruit/clips";
import { youOf, type Brief } from "@/lib/recruit/ticks";
import { clipNow } from "../actions";
import { Frame } from "./Frame";
import { Icon } from "./icons";

const EVERY_MS = 4000;
/** the still a clip is shown by */
export const stillOf = (c: Pick<ClipView, "angle" | "who" | "look">, brief: Brief): string =>
  previewPath(c.look, previewScenes(c.angle, brief.a.job[0], c.who)[ANGLES.find((a) => a.id === c.angle)!.at]);

/** One clip: being made, ready, or failed. The page may be closed meanwhile; the clip is in the person's presentation. */
export function ClipPage({ deckId, brief, trial, ...first }: { deckId: string; brief: Brief; clip: ClipView; trial: boolean }) {
  const [clip, setClip] = useState(first.clip);
  const making = clip.state === "making", you = youOf(brief), still = stillOf(clip, brief), name = ANGLES.find((a) => a.id === clip.angle)!.name;
  useEffect(() => {
    if (!making) return;
    let busy = false;
    const ask = async () => {
      if (busy || document.hidden) return;
      busy = true;
      // unanswered, the next ask tries again
      const now = await clipNow(deckId, clip.id).catch(() => null);
      busy = false;
      if (now) setClip(now);
    };
    const t = setInterval(() => void ask(), trial ? 1000 : EVERY_MS);
    const shown = () => void ask();
    document.addEventListener("visibilitychange", shown);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", shown); };
  }, [making, deckId, clip.id, trial]);

  const deck = `/recruit/decks/${deckId}`, again = `${deck}/clip`;
  if (making) return (
    <Frame title={`ทำคลิปให้${you}`} back={deck}>
      <div className="ck-wait">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small still, already its size */}
        <img className="ck-big" src={still} alt="" />
        <h2>กำลังทำคลิป</h2>
        <p className="tk-how">ปิดหน้านี้ได้ เสร็จแล้วอยู่ในชุด{brief.nick ? `ของ${you}` : "นี้"}</p>
        <div className="tk-bar" role="progressbar" aria-label="กำลังทำคลิป" aria-valuemin={0} aria-valuemax={100} aria-valuenow={clip.pct}><i><b style={{ width: `${clip.pct}%` }} /></i></div>
      </div>
    </Frame>
  );
  if (clip.state === "failed") return (
    <Frame title="ทำคลิปไม่สำเร็จ" back={deck}>
      <div className="ck-done">
        <h2>{name}</h2>
        <p className="rc-alert" role="alert"><Icon name="alert" size={20} />{clip.error}</p>
        <Link href={again} className="rc-btn rc-btn-main">ทำใหม่อีกครั้ง</Link>
      </div>
    </Frame>
  );
  return (
    <Frame title="คลิปพร้อมแล้ว" back={deck}>
      <div className="ck-done">
        <h2>{name}</h2>
        <video controls playsInline preload="metadata" poster={still} src={clip.watch} />
        {clip.line
          ? <a className="rc-btn rc-btn-main" href={clip.line} target="_blank" rel="noopener noreferrer"><Icon name="chat" size={22} />ส่งทาง LINE</a>
          : <button type="button" className="rc-btn rc-btn-main" disabled><Icon name="chat" size={22} />ส่งทาง LINE</button>}
        {clip.watch && clip.save && <SaveVideoButton href={clip.save} watch={clip.watch} filename={clip.file ?? "clip.mp4"} className="rc-btn" label={<><Icon name="down" size={22} />บันทึกลงเครื่อง</>} />}
        <Link href={again} className="rc-btn"><Icon name="plus" size={22} />ทำอีกมุม</Link>
        <p className="rc-note">{trial ? "โหมดทดลองเล่นคลิปตัวอย่าง และส่ง LINE ไม่ได้" : "ลิงก์ที่ส่งทาง LINE เปิดดูได้ 30 วัน"}</p>
      </div>
    </Frame>
  );
}
