"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { cleanSlides, kindOf, NAME_MAX, ownPoints, POINT_MAX, POINTS_MAX, shownSlide, TITLE_MAX, visibleSlides, type Deck, type DeckSlide, type SlideId } from "@/lib/recruit/deck";
import { baht, LIMITS, type IncomeInput } from "@/lib/recruit/income";
import { MoreInputs } from "../looks/plain/IncomeTool";
import { removeDeck, saveDeck } from "../actions";
import { Icon, type IconName } from "./icons";
import { LibraryPicker, type Pickable } from "./LibraryPicker";
import { Stepper } from "./Stepper";

export const SLIDE_ICON: Record<SlideId, IconName> = {
  cover: "board", day: "calendar", why: "heart", income: "briefcase", yours: "calc", path: "trend", team: "users", license: "badge", next: "chat",
};

/** One presentation: its order, which pages show, their words and its numbers. Every change is saved as it is made. */
export function DeckEditor({ deck, year, library }: { deck: Deck; /** this year's figures; null while there are none */ year: number | null; /** what คลังข้อมูล lets Advisor Recruit use */ library: Pickable[] }) {
  const router = useRouter();
  const [name, setName] = useState(deck.name);
  const [slides, setSlides] = useState(deck.slides);
  const [income, setIncome] = useState<IncomeInput>(deck.income);
  const [workedYear, setWorkedYear] = useState(deck.year);
  const [open, setOpen] = useState<SlideId | null>(null);
  const [state, setState] = useState<"" | "saving" | "saved" | "failed">("");
  const [sure, setSure] = useState(false);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const last = useRef(0);

  // one save after another, in the order they were made: an older one never lands on a newer one
  const save = (patch: Parameters<typeof saveDeck>[1]) => {
    const mine = ++last.current;
    setState("saving");
    line.current = line.current.then(async () => {
      const kept = await saveDeck(deck.id, patch).catch(() => null);
      if (kept) setWorkedYear(kept.year);
      if (mine === last.current || !kept) setState(kept ? "saved" : "failed");
    });
    return line.current;
  };
  const change = (next: DeckSlide[]) => { setSlides(next); void save({ slides: next }); };
  const move = (i: number, by: number) => { const next = [...slides]; [next[i], next[i + by]] = [next[i + by], next[i]]; change(next); };
  const hide = (i: number) => {
    const next = slides.map((s, j) => { if (j !== i) return s; const { hidden, ...rest } = s; return hidden ? rest : { ...rest, hidden: true as const }; });
    if (visibleSlides({ slides: next }).length) change(next);
  };
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const setNumbers = (patch: Partial<IncomeInput>) => {
    const next = { ...income, ...patch };
    setIncome(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save({ income: next }), 400);
  };
  const old = year !== null && workedYear !== year;
  const present = async () => {
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
    clearTimeout(timer.current);
    await save({ income });
    router.push(`/recruit/present/${deck.id}`);
  };

  return (
    <div className="rc-deck">
      <div className="rc-deck-side">
        <label className="rc-label" htmlFor="deck-name">ชื่อชุด</label>
        <input id="deck-name" className="rc-input" maxLength={NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim()) void save({ name }); else setName(deck.name); }} />
        {old && (
          <p className="rc-alert"><Icon name="alert" size={20} />ชุดนี้คิดด้วยอัตราปี {workedYear}<button type="button" onClick={() => void save({ again: true })}>คิดใหม่ด้วยปี {year}</button></p>
        )}
        <button type="button" className="rc-btn rc-btn-main" disabled={old} onClick={() => void present()}><Icon name="play" size={20} />เปิดเต็มจอ</button>
        <details className="rc-card rc-numbers">
          <summary><span className="rc-tile"><Icon name="sliders" /></span><span><strong>ตัวเลขในพรีเซนต์</strong><small>{income.cases} เคสต่อเดือน · เบี้ย {baht(income.premium)} บาท</small></span></summary>
          <Stepper label="เคสต่อเดือน" value={income.cases} limits={LIMITS.cases} onChange={(cases) => setNumbers({ cases })} />
          <Stepper label="เบี้ยเฉลี่ยต่อเคส" value={income.premium} limits={LIMITS.premium} onChange={(premium) => setNumbers({ premium })} />
          <Stepper label="ค่าคอมปีแรก" value={income.ratePct} suffix="%" limits={LIMITS.ratePct} onChange={(ratePct) => setNumbers({ ratePct })} />
          <MoreInputs income={{ input: income, set: setNumbers }} />
        </details>
        <p className="rc-state" role="status">{state === "saving" ? "กำลังบันทึก" : state === "saved" ? "บันทึกแล้ว" : state === "failed" ? "บันทึกไม่สำเร็จ ลองแก้อีกครั้ง" : ""}</p>
      </div>

      <section>
        <div className="rc-section"><h2>{visibleSlides({ slides }).length} หน้าที่จะขึ้นจอ</h2></div>
        <ol className="rc-slides">
          {slides.map((s, i) => {
            const shown = shownSlide(s, deck.audience);
            const editable = !kindOf(s.id).money && s.id !== "license";
            return (
              <li key={s.id} className="rc-card" data-hidden={s.hidden || undefined}>
                <div className="rc-slide-head">
                  <span className="rc-tile"><Icon name={SLIDE_ICON[s.id]} /></span>
                  <strong>{shown.title}</strong>
                  <span className="rc-slide-do">
                    <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`เลื่อน ${shown.title} ขึ้น`}><Icon name="up" size={18} /></button>
                    <button type="button" disabled={i === slides.length - 1} onClick={() => move(i, 1)} aria-label={`เลื่อน ${shown.title} ลง`}><Icon name="down" size={18} /></button>
                    <button type="button" onClick={() => hide(i)} aria-pressed={!!s.hidden} aria-label={`ซ่อน ${shown.title}`}><Icon name={s.hidden ? "hidden" : "eye"} size={18} /></button>
                    <button type="button" disabled={!editable} onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id} aria-label={`แก้คำ ${shown.title}`}><Icon name="pen" size={18} /></button>
                  </span>
                </div>
                {open === s.id && <Words slide={s} deck={deck} library={library} onDone={(next) => { change(cleanSlides(slides.map((x) => (x.id === s.id ? next : x)), deck.audience)); setOpen(null); }} />}
              </li>
            );
          })}
        </ol>
        <p className="rc-note">หน้าที่มีตัวเลขรายได้และหน้าใบอนุญาตแก้คำไม่ได้ แต่ซ่อนได้</p>
        {sure
          ? <p className="rc-alert"><Icon name="trash" size={20} />ลบแล้วเอากลับไม่ได้<button type="button" onClick={async () => { await removeDeck(deck.id); router.push("/recruit/decks"); }}>ลบชุดนี้</button><button type="button" onClick={() => setSure(false)}>เก็บไว้</button></p>
          : <button type="button" className="rc-quiet" onClick={() => setSure(true)}><Icon name="trash" size={18} />ลบชุดนี้</button>}
      </section>
    </div>
  );
}

function Words({ slide, deck, library, onDone }: { slide: DeckSlide; deck: Deck; library: Pickable[]; onDone: (s: DeckSlide) => void }) {
  const own = ownPoints(slide.id, deck.audience);
  const shown = shownSlide(slide, deck.audience);
  const [title, setTitle] = useState(shown.title);
  const [points, setPoints] = useState(shown.points.join("\n"));
  const [put, setPut] = useState(0);
  const lines = points.split("\n").map((p) => p.trim()).filter(Boolean);
  return (
    <form className="rc-words" onSubmit={(e) => { e.preventDefault(); onDone({ ...slide, title, points: own ? points.split("\n") : undefined }); }}>
      <label className="rc-label" htmlFor={`t-${slide.id}`}>หัวข้อ</label>
      <input id={`t-${slide.id}`} className="rc-input" maxLength={TITLE_MAX} value={title} onChange={(e) => setTitle(e.target.value)} />
      {own && <>
        <label className="rc-label" htmlFor={`p-${slide.id}`}>เนื้อหา บรรทัดละข้อ ไม่เกิน {POINTS_MAX} ข้อ</label>
        <textarea id={`p-${slide.id}`} className="rc-input" rows={5} maxLength={(POINT_MAX + 1) * POINTS_MAX} value={points} onChange={(e) => { setPoints(e.target.value); setPut(0); }} />
        <LibraryPicker items={library} have={lines} onPut={(picked) => { setPoints([...lines, ...picked].join("\n")); setPut(picked.length); }} />
        {put > 0 && <p className="rc-tip" role="status"><Icon name="check" size={20} />ใส่จากคลังแล้ว {put} ข้อ กดบันทึกคำเพื่อเก็บ</p>}
      </>}
      <div className="rc-words-do">
        <button type="submit" className="rc-btn rc-btn-main">บันทึกคำ</button>
        <button type="button" className="rc-btn" onClick={() => onDone({ id: slide.id, ...(slide.hidden ? { hidden: true } : {}) })}>ใช้คำเดิมของระบบ</button>
      </div>
    </form>
  );
}
