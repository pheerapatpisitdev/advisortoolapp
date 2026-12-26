"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ANGLES, CLIP_LOOKS } from "@/lib/recruit/clip";
import type { ClipView } from "@/lib/recruit/clips";
import { hasStory, pagesOf, saidOf, STORY_MAX, STORY_PARTS, youOf, type Brief, type Story } from "@/lib/recruit/ticks";
import { removeDeck, saveStory, saveTicked } from "../actions";
import { Card, Scene } from "./Art";
import { stillOf } from "./ClipPage";
import { Frame } from "./Frame";
import { Icon } from "./icons";
import { Quiz, STEPS } from "./Quiz";

interface Props { id: string; brief: Brief; story: Story; /** the clips made for this person */ clips: ClipView[]; /** whether this year has figures to work an income out from */ money: boolean }
const FAILED = "บันทึกไม่สำเร็จ ลองอีกครั้ง";

/** A ticked presentation, ready: the answers, each open to change, and the pages they made. */
export function TickedDeck({ id, money, clips, ...kept }: Props) {
  const router = useRouter();
  const [brief, setBrief] = useState(kept.brief);
  const [story, setStory] = useState(kept.story);
  const [open, setOpen] = useState<number | "story" | null>(null);
  const [asking, setAsking] = useState(false);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const show = (what: number | "story" | null) => { setError(""); setOpen(what); window.scrollTo(0, 0); };

  if (open === "story") return <StoryForm story={story} busy={busy} error={error} onLeave={() => show(null)} onDone={(next) => start(async () => {
    try { await saveStory(next); setStory(next); show(null); } catch { setError(FAILED); }
  })} />;
  if (open !== null) return <Quiz key={open} start={brief} only={open} busy={busy} error={error} onLeave={() => show(null)} onDone={(next) => start(async () => {
    const nick = next.nick.trim();
    if (await saveTicked(id, { ...next, nick }).catch(() => false)) { setBrief({ ...next, nick }); show(null); }
    else setError(FAILED);
  })} />;

  const pages = pagesOf(brief, { story: hasStory(story), money });
  const present = (at: number) => {
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    router.push(`/recruit/present/${id}${at ? `?p=${at + 1}` : ""}`);
  };
  return (
    <Frame title="พรีเซนต์พร้อมแล้ว" back="/recruit/decks">
      <div className="tk-done">
        <section>
          <div className="rc-section"><h2>โจทย์ของคนนี้</h2></div>
          <div className="rc-card tk-said">
            {STEPS.map((q, i) => (
              <button key={i} type="button" onClick={() => show(i)}>
                <span><small>{q ? q.short : "ชื่อเล่น"}</small><strong>{q ? saidOf(brief, q.id) : brief.nick || "ไม่ได้ใส่"}</strong></span>
                <Icon name="pen" size={18} /><span className="tk-sr">แก้ข้อนี้</span>
              </button>
            ))}
          </div>
          <div className="rc-card tk-said">
            <button type="button" onClick={() => show("story")}>
              <span><small>ใช้ได้ทุกชุด</small><strong>เรื่องของฉัน</strong>{!hasStory(story) && <em>ยังไม่ได้กรอก หน้านี้จึงยังไม่ขึ้น</em>}</span>
              <Icon name="pen" size={18} /><span className="tk-sr">แก้</span>
            </button>
          </div>
          <button type="button" className="rc-btn rc-btn-main" onClick={() => present(0)}><Icon name="play" size={22} />เริ่มพรีเซนต์</button>
          <Link href={`/recruit/decks/${id}/clip`} className="rc-btn tk-clip"><Icon name="board" size={22} />ทำคลิป{brief.nick ? `ให้${youOf(brief)}` : "ให้คนนี้"}</Link>
          {sure
            ? <p className="rc-alert"><Icon name="trash" size={20} />{clips.length ? "ลบพรีเซนต์และคลิปในชุดนี้ เอากลับไม่ได้" : "ลบแล้วเอากลับไม่ได้"}<button type="button" disabled={busy} onClick={() => start(async () => { try { if (await removeDeck(id)) router.push("/recruit/decks"); else setError("มีคลิปกำลังทำอยู่ รอให้เสร็จก่อนแล้วค่อยลบ"); } catch { setError("ลบไม่สำเร็จ ลองอีกครั้ง"); } })}>ลบชุดนี้</button><button type="button" onClick={() => setSure(false)}>เก็บไว้</button></p>
            : <button type="button" className="rc-quiet" onClick={() => setSure(true)}><Icon name="trash" size={18} />ลบชุดนี้</button>}
          {error && <p className="rc-alert" role="alert"><Icon name="alert" size={20} />{error}</p>}
        </section>
        <section>
          {clips.length > 0 && <>
            <div className="rc-section"><h2>คลิป{brief.nick ? `ของ${youOf(brief)}` : "ของคนนี้"}</h2></div>
            <div className="rc-list ck-clips">
              {clips.map((c) => (
                <Link key={c.id} href={`/recruit/decks/${id}/clip/${c.id}`} className="rc-row ck-clip">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a small still, already its size */}
                  <img src={stillOf(c, brief)} alt="" />
                  <span><strong>{ANGLES.find((a) => a.id === c.angle)?.name}</strong><small>{c.state === "making" ? "กำลังทำ" : c.state === "failed" ? <em>ทำไม่สำเร็จ</em> : CLIP_LOOKS.find((l) => l.id === c.look)?.label}</small></span>
                  <Icon name={c.state === "done" ? "play" : "next"} />
                </Link>
              ))}
            </div>
          </>}
          <div className="rc-section tk-head">
            <h2>ได้ {pages.length} หน้า</h2>
            <button type="button" className="tk-ask" aria-pressed={asking} onClick={() => setAsking(!asking)}><Icon name="chat" size={18} />คำถามชวนคุย</button>
          </div>
          {asking && <p className="tk-how">เห็นเฉพาะผู้จัดการ ไม่ขึ้นในพรีเซนต์</p>}
          {!money && <p className="tk-how">ยังไม่มีอัตราของปีนี้ หน้ารายได้จึงไม่อยู่ในชุด</p>}
          <ol className="tk-pages">
            {pages.map((p, i) => (
              <li key={p.key}>
                <button type="button" className="rc-row" onClick={() => present(i)}>
                  <Card art={p.art} />
                  <span><strong>{p.title}</strong><small>{asking ? `“${p.ask}”` : p.why}</small></span>
                  <Icon name="next" size={20} />
                </button>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Frame>
  );
}

function StoryForm({ story, busy, error, onDone, onLeave }: { story: Story; busy: boolean; error: string; onDone: (s: Story) => void; onLeave: () => void }) {
  const [draft, setDraft] = useState(story);
  return (
    <Frame title="เรื่องของฉัน" back="/recruit/decks" onBack={onLeave}>
      <form className="tk-quiz tk-form" onSubmit={(e) => { e.preventDefault(); onDone({ was: draft.was.trim(), why: draft.why.trim(), proud: draft.proud.trim() }); }}>
        <Scene art="story" className="tk-meet" />
        <p className="tk-how">กรอกครั้งเดียว ใช้ได้ทุกชุด เว้นว่างได้ ไม่ต้องใส่ชื่อลูกค้า</p>
        {STORY_PARTS.map((p) => (
          <div key={p.key}>
            <label htmlFor={`tk-${p.key}`}>{p.label}</label>
            <textarea id={`tk-${p.key}`} className="rc-input" rows={2} maxLength={STORY_MAX} placeholder={p.hint} value={draft[p.key]} onChange={(e) => setDraft({ ...draft, [p.key]: e.target.value })} />
          </div>
        ))}
        {error && <p className="rc-alert" role="alert"><Icon name="alert" size={20} />{error}</p>}
        <button type="submit" className="rc-btn rc-btn-main" disabled={busy}>{busy ? "กำลังบันทึก" : "เสร็จ"}</button>
      </form>
    </Frame>
  );
}
