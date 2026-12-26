"use client";
import { useRef } from "react";
import { kindOf, shownSlide, visibleSlides, type Deck } from "@/lib/recruit/deck";
import type { Speaker } from "@/lib/recruit/gate";
import { LIMITS, type IncomeView } from "@/lib/recruit/income";
import type { LookId } from "@/lib/recruit/looks";
import { screensOf } from "../looks";
import { MoreInputs } from "../looks/plain/IncomeTool";
import { Icon } from "./icons";
import { Stage } from "./Stage";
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

/** The nine pages, full screen. Numbers changed while talking are for this talk only; the deck keeps its own. */
function Show({ deck, speaker, income, look }: Props & { income: ReturnType<typeof useIncome> | null }) {
  const slides = visibleSlides(deck).map((s) => shownSlide(s, deck.audience));
  const sheet = useRef<HTMLDialogElement>(null);
  const { SlideBody } = screensOf(look);
  const money = (at: number) => !!kindOf(slides[at].id).money;

  return (
    <>
      <Stage
        deckId={deck.id} pages={slides.map((s) => ({ key: s.id, title: s.title }))}
        tools={(at) => money(at) && income && <button type="button" onClick={() => sheet.current?.showModal()}><Icon name="sliders" size={22} />ปรับตัวเลข</button>}
      >
        {(at) => (
          <>
            <SlideBody slide={slides[at]} speaker={speaker} income={income} />
            {money(at) && income?.failed && <p className="rc-alert" role="alert"><Icon name="alert" size={20} />ยังคิดตัวเลขใหม่ไม่ได้<button type="button" onClick={income.retry}>ลองอีกครั้ง</button></p>}
          </>
        )}
      </Stage>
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
    </>
  );
}
