"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { PAY_MODES } from "@/lib/recruit/figures";
import { LIMITS, type IncomeInput, type IncomeView } from "@/lib/recruit/income";
import { calcGoal, makeDeck, saveDeck } from "../../actions";
import { Icon } from "../../ui/icons";
import { Pick, Stepper } from "../../ui/Stepper";
import { useIncome, type Income } from "../../ui/use-income";
import { IncomeCard } from "./IncomeCard";

const WAYS = [{ id: "sell", label: "ขายเท่านี้ได้เท่าไร" }, { id: "goal", label: "อยากได้เท่านี้" }] as const;

/** how the premium is paid and how much of it stays: set once and left, so folded away */
export function MoreInputs({ income }: { income: Pick2 }) {
  return (
    <details className="rc-more">
      <summary>งวดชำระและความยั่งยืน</summary>
      <Pick label="งวดชำระเบี้ย" value={income.input.mode} onChange={(mode) => income.set({ mode })} options={PAY_MODES} />
      <Stepper label="ความยั่งยืน" value={income.input.persistencyPct} suffix="%" limits={LIMITS.persistencyPct} onChange={(persistencyPct) => income.set({ persistencyPct })} />
    </details>
  );
}
type Pick2 = { input: IncomeInput; set: Income["set"] };

export function IncomeTool({ first, decks }: { first: IncomeView; decks: { id: string; name: string }[] }) {
  const [way, setWay] = useState<"sell" | "goal">("sell");
  const income = useIncome(first);
  return (
    <div className="rc-tool">
      <div>
        <Pick wide label="คิดจากอะไร" value={way} onChange={setWay} options={WAYS} />
        {way === "sell" ? (
          <div className="rc-card rc-inputs">
            <Stepper label="เคสต่อเดือน" value={income.input.cases} limits={LIMITS.cases} onChange={(cases) => income.set({ cases })} />
            <Stepper label="เบี้ยเฉลี่ยต่อเคส" value={income.input.premium} limits={LIMITS.premium} onChange={(premium) => income.set({ premium })} />
            <Stepper label="ค่าคอมปีแรก" value={income.input.ratePct} suffix="%" limits={LIMITS.ratePct} onChange={(ratePct) => income.set({ ratePct })} />
            <MoreInputs income={income} />
          </div>
        ) : <Goal income={income} onUse={() => setWay("sell")} />}
      </div>
      {way === "sell" && (
        <div>
          <IncomeCard view={income.view} stale={income.stale} />
          {income.failed && <Failed retry={income.retry} />}
          {!income.stale && income.view.stepUp && <p className="rc-tip"><Icon name="trend" size={20} />ขาย {income.view.stepUp.cases} เคสต่อเดือน โบนัสไตรมาสจะขยับขึ้นอีกขั้น</p>}
          <PutInDeck input={income.input} decks={decks} />
        </div>
      )}
    </div>
  );
}

export function Failed({ retry }: { retry: () => void }) {
  return <p className="rc-alert" role="alert"><Icon name="alert" size={20} />ยังคิดตัวเลขใหม่ไม่ได้ เช็กอินเทอร์เน็ตแล้ว<button type="button" onClick={retry}>ลองอีกครั้ง</button></p>;
}

/** the other way round: an income a month, and the cases it takes */
function Goal({ income, onUse }: { income: Income; onUse: () => void }) {
  const [goal, setGoal] = useState(30_000);
  const [answer, setAnswer] = useState<{ goal: number; key: string; cases: number | null; view: IncomeView } | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const { premium, ratePct, mode, persistencyPct } = income.input;
  const key = [goal, premium, ratePct, mode, persistencyPct].join();
  const turn = useRef(0);
  useEffect(() => {
    const mine = ++turn.current;
    const wait = setTimeout(async () => {
      const got = await calcGoal(goal, { premium, ratePct, mode, persistencyPct }).catch(() => null);
      if (mine !== turn.current) return;
      setFailed(!got);
      if (got) setAnswer({ goal, key: [goal, premium, ratePct, mode, persistencyPct].join(), ...got });
    }, 120);
    return () => clearTimeout(wait);
  }, [goal, premium, ratePct, mode, persistencyPct, tries]);
  const stale = answer?.key !== key;
  return (
    <>
      <div className="rc-card rc-inputs">
        <Stepper label="อยากได้ต่อเดือน" value={goal} limits={LIMITS.goal} onChange={setGoal} />
        <Stepper label="เบี้ยเฉลี่ยต่อเคส" value={premium} limits={LIMITS.premium} onChange={(v) => income.set({ premium: v })} />
        <Stepper label="ค่าคอมปีแรก" value={ratePct} suffix="%" limits={LIMITS.ratePct} onChange={(v) => income.set({ ratePct: v })} />
        <MoreInputs income={income} />
      </div>
      {failed && <Failed retry={() => setTries((t) => t + 1)} />}
      {answer && (
        <div className="rc-goal" data-stale={stale || undefined}>
          {answer.cases === null
            ? <p className="rc-goal-answer">ตัวเลขชุดนี้ยังไปไม่ถึงเป้า แม้ขาย {LIMITS.cases.max} เคสต่อเดือน ลองเพิ่มเบี้ยต่อเคส</p>
            : <>
              <p className="rc-goal-answer">ต้องขายอย่างน้อย <strong>{answer.cases} เคสต่อเดือน</strong></p>
              <IncomeCard view={answer.view} stale={stale} />
              <button type="button" className="rc-btn" disabled={stale} onClick={() => { income.set({ cases: answer.cases! }); onUse(); }}>ใช้ {answer.cases} เคสคิดต่อ</button>
            </>}
        </div>
      )}
    </>
  );
}

function PutInDeck({ input, decks }: { input: IncomeInput; decks: { id: string; name: string }[] }) {
  const box = useRef<HTMLDialogElement>(null);
  const [busy, start] = useTransition();
  const [put, setPut] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState("");
  const into = (deck: { id: string; name: string } | null) => start(async () => {
    setError("");
    try {
      if (deck) {
        if (!(await saveDeck(deck.id, { income: input }))) throw new Error();
        setPut(deck);
      } else {
        const made = await makeDeck("zero", input);
        if (!made.ok) { setError(made.error); return; }
        setPut({ id: made.id, name: "เริ่มจากศูนย์" });
      }
      box.current?.close();
    } catch { setError("ใส่ในพรีเซนต์ไม่สำเร็จ ลองอีกครั้ง"); }
  });
  return (
    <>
      <button type="button" className="rc-btn" onClick={() => { setPut(null); setError(""); box.current?.showModal(); }}>ใส่ในพรีเซนต์</button>
      {put && <p className="rc-tip" role="status"><Icon name="check" size={20} />ใส่ใน “{put.name}” แล้ว <Link href={`/recruit/decks/${put.id}`}>เปิดดู</Link></p>}
      <dialog ref={box} className="rc-sheet" aria-label="ใส่ตัวเลขในพรีเซนต์" onClick={(e) => { if (e.target === box.current) box.current?.close(); }}>
        <div className="rc-sheet-in">
          <div className="rc-sheet-top"><h2>ใส่ในชุดไหน</h2><button type="button" className="rc-round" aria-label="ปิด" onClick={() => box.current?.close()}><Icon name="close" /></button></div>
          <div className="rc-list">
            {decks.map((d) => <button key={d.id} type="button" className="rc-row" disabled={busy} onClick={() => into(d)}><span className="rc-tile"><Icon name="doc" /></span><strong>{d.name}</strong></button>)}
            <button type="button" className="rc-row" disabled={busy} onClick={() => into(null)}><span className="rc-tile"><Icon name="plus" /></span><strong>ทำชุดใหม่</strong></button>
          </div>
          {error && <p className="rc-alert" role="alert"><Icon name="alert" size={20} />{error}</p>}
        </div>
      </dialog>
    </>
  );
}
