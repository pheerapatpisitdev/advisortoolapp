"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { ANGLES, CLIP_LOOKS, clipPages, previewPath, previewScenes, suits, WHO, type AngleId, type ClipLook, type Who } from "@/lib/recruit/clip";
import { hasStory, youOf, type Brief, type Story } from "@/lib/recruit/ticks";
import { makeClip } from "../actions";
import { Frame } from "./Frame";
import { Icon } from "./icons";

const atOf = (a: AngleId) => ANGLES.find((x) => x.id === a)!.at;

/** ทำคลิปให้คุณนัท: the angle, who is in the pictures and the look, with the pictures and the script changing at once */
export function ClipMaker({ id, brief, story }: { id: string; brief: Brief; story: Story }) {
  const router = useRouter();
  const fits = suits(brief), told = hasStory(story), job = brief.a.job[0], you = youOf(brief);
  const [angle, setAngle] = useState<AngleId>(fits);
  const [who, setWho] = useState<Who>("n");
  const [look, setLook] = useState<ClipLook>("board");
  const [at, setAt] = useState(atOf(fits));
  const [error, setError] = useState<{ text: string; contact?: boolean } | null>(null);
  const [busy, start] = useTransition();
  const press = useRef(""); // one press, one clip: the same id again is answered with the clip already made

  const pages = clipPages(angle, brief, story, who);
  // เรื่องของผู้จัดการ's example has all three parts; the clip has the ones filled in
  const scenes = previewScenes(angle, job, who);
  const pick = (next: { angle?: AngleId; who?: Who; look?: ClipLook }) => {
    press.current = "";
    setError(null);
    if (next.angle) { setAngle(next.angle); setAt(atOf(next.angle)); }
    if (next.who) { setWho(next.who); setAt(0); }
    if (next.look) setLook(next.look);
  };
  const go = () => start(async () => {
    setError(null);
    press.current ||= crypto.randomUUID();
    const made = await makeClip(id, { angle, who, look, press: press.current }).catch(() => null);
    if (made?.ok) router.push(`/recruit/decks/${id}/clip/${made.id}`);
    else { press.current = ""; setError({ text: made?.error ?? "เริ่มทำคลิปไม่สำเร็จ ลองอีกครั้ง", contact: made ? made.needContact : false }); }
  });

  return (
    <Frame title={`ทำคลิปให้${you}`} back={`/recruit/decks/${id}`}>
      <div className="ck">
        <div>
          <fieldset>
            <legend>มุมที่อยากเล่า</legend>
            <div className="ck-angles" role="radiogroup" aria-label="มุมที่อยากเล่า">
              {ANGLES.map((a) => {
                const shut = a.id === "me" && !told;
                return (
                  <button key={a.id} type="button" className="ck-a" role="radio" aria-checked={angle === a.id} disabled={shut} onClick={() => pick({ angle: a.id })}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- a small still, already its size */}
                    <img src={previewPath(look, previewScenes(a.id, job, who)[a.at])} alt="" loading="lazy" />
                    <span><strong>{a.name}</strong><small>{shut ? "ต้องกรอกเรื่องของฉันก่อน" : a.note}</small>{a.id === fits && <em>เหมาะกับคนนี้</em>}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="ck-pair">
            <fieldset><legend>คนในภาพ</legend><Choice label="คนในภาพ" now={who} of={WHO} onPick={(v) => pick({ who: v })} /></fieldset>
            <fieldset><legend>หน้าตาคลิป</legend><Choice label="หน้าตาคลิป" now={look} of={CLIP_LOOKS} onPick={(v) => pick({ look: v })} /></fieldset>
          </div>
        </div>
        <section className="ck-view" aria-label="ตัวอย่าง">
          {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
          <img className="ck-big" src={previewPath(look, scenes[at])} alt={`ฉากที่ ${at + 1} ${scenes[at].t.join(" ")}`} />
          <div className="ck-strip">
            {scenes.map((s, n) => (
              <button key={n} type="button" aria-label={`ดูฉากที่ ${n + 1}`} aria-current={n === at ? "true" : undefined} onClick={() => setAt(n)}>
                {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
                <img src={previewPath(look, s)} alt="" />
              </button>
            ))}
          </div>
          <p className="ck-note">ภาพตัวอย่าง คลิปจริงใส่ชื่อและจุดแข็งของ{brief.nick ? you : "เขา"}ให้</p>
          <details>
            <summary>อ่านบทพูด</summary>
            <ol>{pages.map((p, i) => <li key={i}><span>{p.say.join(" ")}</span></li>)}</ol>
          </details>
          <div className="ck-go">
            {error && <p className="rc-alert" role="alert"><Icon name="alert" size={20} />{error.text}{error.contact && <Link href="/studio/account">ไปบัญชีของฉัน</Link>}</p>}
            <button type="button" className="rc-btn rc-btn-main" disabled={busy} onClick={go}><Icon name="play" size={22} />{busy ? "กำลังเริ่ม" : "ทำคลิป"}</button>
          </div>
        </section>
      </div>
    </Frame>
  );
}

function Choice<T extends string>({ label, now, of, onPick }: { label: string; now: T; of: readonly { id: T; label: string }[]; onPick: (v: T) => void }) {
  return (
    <div className="ck-seg" role="radiogroup" aria-label={label}>
      {of.map((o) => <button key={o.id} type="button" role="radio" aria-checked={now === o.id} onClick={() => onPick(o.id)}>{o.label}</button>)}
    </div>
  );
}
