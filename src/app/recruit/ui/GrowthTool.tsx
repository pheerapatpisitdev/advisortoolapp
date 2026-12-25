"use client";
import { useEffect, useRef, useState } from "react";
import { missingWords, targetWords, type GrowthLine, type GrowthValues, type GrowthView } from "@/lib/recruit/growth";
import { checkGrowth } from "../actions";
import { Icon } from "./icons";
import { Failed } from "../looks/plain/IncomeTool";

/** kept in this browser only: an agent's own progress is nobody else's */
const KEY = "recruit-growth";
const UNIT: Record<GrowthLine["kind"], string> = { baht: "บาท", sum: "บาท", people: "คน", percent: "%", months: "เดือน", done: "" };

export function GrowthTool({ first }: { first: GrowthView }) {
  const [values, setValues] = useState<GrowthValues>({});
  const [view, setView] = useState(first);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  // the numbers the answer on screen was worked out from: until they are the typed ones, it stands dimmed
  const [answered, setAnswered] = useState(values);
  const turn = useRef(0);

  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as GrowthValues | null;
      if (kept && typeof kept === "object") setValues(kept);
    } catch { /* storage unavailable: starts empty */ }
  }, []);

  useEffect(() => {
    if (Object.keys(values).length === 0) return;
    try { localStorage.setItem(KEY, JSON.stringify(values)); } catch { /* this visit only */ }
    const mine = ++turn.current;
    const wait = setTimeout(async () => {
      const next = await checkGrowth(values).catch(() => null);
      if (mine !== turn.current) return;
      setFailed(!next);
      if (next) { setView(next); setAnswered(values); }
    }, 200);
    return () => clearTimeout(wait);
  }, [values, tries]);

  const set = (id: string, n: number) => setValues((v) => ({ ...v, [id]: n }));
  const total = view.lines.length;
  const stale = answered !== values || undefined;
  return (
    <div className="rc-growth">
      <section className="rc-climb" data-stale={stale}>
        <p>ขั้นถัดไป</p>
        <h2>{view.title}</h2>
        <div className="rc-climb-bar" role="img" aria-label={`ผ่านแล้ว ${view.passed} จาก ${total} ข้อ`}>{view.lines.map((l) => <i key={l.id} data-on={l.passed || undefined} />)}</div>
        <p className="rc-climb-count"><strong>{view.passed}</strong> จาก {total} ข้อผ่านแล้ว</p>
        {view.nextRound && <p className="rc-climb-round"><Icon name="calendar" size={20} />รอบเลื่อนถัดไป {new Date(`${view.nextRound}T00:00:00+07:00`).toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Bangkok" })}</p>}
        <p className="rc-climb-year">{view.figures.sample ? `เกณฑ์สมมติ ปี ${view.figures.year}` : `เกณฑ์ปี ${view.figures.year}${view.figures.confirmed ? "" : " ยังไม่ยืนยันกับบริษัท"}`}</p>
      </section>
      <div>
        {failed && <Failed retry={() => setTries((t) => t + 1)} />}
        <ul className="rc-rules">
          {view.lines.map((l) => (
            <li key={l.id} className="rc-card" data-passed={l.passed || undefined}>
              <div className="rc-rule-head">
                <span className="rc-rule-mark">{l.passed && <Icon name="check" size={16} />}</span>
                <label htmlFor={`g-${l.id}`}><strong>{l.label}</strong><small>ต้องมี {targetWords(l)}</small>{l.hint && <small>{l.hint}</small>}</label>
                {l.kind === "done" ? (
                  <input id={`g-${l.id}`} type="checkbox" role="switch" className="rc-switch" checked={(values[l.id] ?? 0) > 0} onChange={(e) => set(l.id, e.target.checked ? 1 : 0)} />
                ) : l.kind === "sum" ? (
                  <output id={`g-${l.id}`}>{l.value.toLocaleString("en-US")}</output>
                ) : (
                  <span className="rc-field"><input id={`g-${l.id}`} inputMode="numeric" placeholder="0" value={values[l.id] ? values[l.id].toLocaleString("en-US") : ""} onChange={(e) => set(l.id, Math.min(1e9, Number(e.target.value.replace(/\D/g, "")) || 0))} /><i>{UNIT[l.kind]}</i></span>
                )}
              </div>
              {l.kind !== "done" && <div className="rc-meter" aria-hidden="true"><i style={{ width: `${l.pct}%` }} /></div>}
              <p className="rc-rule-miss" data-stale={stale}>{missingWords(l)}</p>
            </li>
          ))}
        </ul>
        <p className="rc-note">ตัวเลขที่กรอกเก็บไว้ในเครื่องนี้เท่านั้น</p>
      </div>
    </div>
  );
}
