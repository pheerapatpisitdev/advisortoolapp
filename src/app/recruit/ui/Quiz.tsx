"use client";
import { useEffect, useRef, useState } from "react";
import { artOf, NICK_MAX, QUESTIONS, tick, type Answers, type Brief, type Question } from "@/lib/recruit/ticks";
import { Card, Scene } from "./Art";
import { Frame } from "./Frame";
import { Icon } from "./icons";

const LETTERS = ["ก", "ข", "ค", "ง", "จ", "ฉ", "ช", "ซ"];
/** the nickname, then the ticked ones */
export const STEPS: readonly (Question | null)[] = [null, ...QUESTIONS];

export type Draft = { nick: string; a: Partial<Answers> };

interface Props {
  start: Draft;
  /** one question alone, to change its answer; without it, all of them from the first */
  only?: number;
  busy: boolean;
  error: string;
  onDone: (b: Brief) => void;
  /** out of the first question, or out of the one being changed */
  onLeave?: () => void;
}

/** ติ๊กโจทย์: one question a page, answered on picture cards as in an exam paper. */
export function Quiz({ start, only, busy, error, onDone, onLeave }: Props) {
  const [draft, setDraft] = useState<Draft>(start);
  const [at, setAt] = useState(only ?? 0);
  const heading = useRef<HTMLHeadingElement>(null);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const q = STEPS[at];
  const mine = q ? draft.a[q.id] ?? [] : [];
  const lastOne = only !== undefined || at === STEPS.length - 1;

  useEffect(() => () => clearTimeout(wait.current), []);
  const seen = useRef(at);
  useEffect(() => {
    if (seen.current === at) return;
    seen.current = at;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [at]);

  const forward = (d: Draft) => {
    clearTimeout(wait.current);
    if (lastOne) onDone(d as Brief);
    else setAt(at + 1);
  };
  const press = (v: string) => {
    if (!q || busy) return;
    clearTimeout(wait.current);
    const next = { ...draft, a: { ...draft.a, [q.id]: tick(q, mine, v) } };
    setDraft(next);
    // one answer is the whole question: shown ticked for a moment, then the next one comes by itself
    if (q.max === 1) wait.current = setTimeout(() => forward(next), 350);
  };
  const back = () => {
    clearTimeout(wait.current);
    if (only === undefined && at > 0) setAt(at - 1);
    else onLeave?.();
  };

  return (
    <Frame title="พรีเซนต์ใหม่" back="/recruit" onBack={at > 0 || onLeave ? back : undefined}>
      <div className="tk-quiz">
        <p className="tk-at">ข้อ {at + 1} จาก {STEPS.length}</p>
        <div className="tk-bar" aria-hidden="true">{STEPS.map((_, i) => <i key={i} data-on={i <= at || undefined} />)}</div>
        <h2 id="tk-q" ref={heading} tabIndex={-1}>{q ? q.ask : "วันนี้คุยกับใคร"}</h2>
        {q ? (
          <>
            <p className="tk-how">{q.max > 1 ? `เลือกได้ไม่เกิน ${q.max} ข้อ` : "เลือก 1 ข้อ"}</p>
            <div className="tk-cards" role={q.max > 1 ? "group" : "radiogroup"} aria-labelledby="tk-q">
              {q.options.map((o, i) => {
                const on = mine.includes(o.id);
                return (
                  <button
                    key={o.id} type="button" className="tk-card" role={q.max > 1 ? "checkbox" : "radio"} aria-checked={on}
                    disabled={q.max > 1 && !on && mine.length >= q.max && o.id !== "none"} onClick={() => press(o.id)}
                  >
                    <Card art={artOf(q.id, o.id)} />
                    <span className="tk-letter" aria-hidden="true">{on ? <Icon name="check" size={18} /> : LETTERS[i]}</span>
                    <span><strong>{o.label}</strong>{o.note && <small>{o.note}</small>}</span>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <Scene art="meet" className="tk-meet" />
            <label className="tk-how" htmlFor="tk-nick">ใส่แค่ชื่อเล่น หรือข้ามไปก่อนก็ได้</label>
            <input
              id="tk-nick" className="rc-input tk-nick" maxLength={NICK_MAX} autoComplete="off" placeholder="เช่น นัท" value={draft.nick}
              onChange={(e) => setDraft({ ...draft, nick: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && !busy) forward(draft); }}
            />
          </>
        )}
        {error && <p className="rc-alert" role="alert"><Icon name="alert" size={20} />{error}</p>}
        <button type="button" className="rc-btn rc-btn-main" disabled={busy || (!!q && !mine.length)} onClick={() => forward(draft)}>
          {busy ? "กำลังบันทึก" : only !== undefined ? "เสร็จ" : lastOne ? "ทำพรีเซนต์" : "ถัดไป"}
        </button>
      </div>
    </Frame>
  );
}
