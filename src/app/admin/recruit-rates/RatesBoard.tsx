"use client";
import { useEffect, useRef, useState } from "react";
import { PAY_MODES, type PayMode } from "@/lib/recruit/figures";
import { baht } from "@/lib/recruit/income";
import {
  BASES, blankForm, cleanForm, differences, gaps, gapsLeft, KINDS, MONTHS, RULES_MAX, ruleGap, ruleTarget, SECTIONS, tierGaps, TIERS_MAX, tidyNumber, tryRates,
  type RatesForm, type RatesYear, type RuleForm, type RuleKind, type SectionId, type TierForm, type Trying,
} from "@/lib/recruit/rates-form";
import { Icon } from "../library/icons";
import { putInUse, saveDraft, throwDraft, type Done } from "./actions";

const CUT_OFF: Done = { ok: false, error: "ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง" };
type Change = (patch: Partial<RatesForm>) => void;
/** the form on the screen, and whether it is a change nobody has kept yet */
interface Work { form: RatesForm; touched: boolean }

export function RatesBoard({ years, thisYear, first }: { years: RatesYear[]; thisYear: number; first: number }) {
  const [year, setYear] = useState(first);
  const [lives, setLives] = useState<Record<number, RatesForm | null>>(() => Object.fromEntries(years.map((y) => [y.year, y.live])));
  // a year with nothing in use is always being filled in; one in use only once แก้อัตรา is pressed
  const [works, setWorks] = useState<Record<number, Work | null>>(() => Object.fromEntries(years.map((y) => [y.year, y.draft || !y.live ? { form: y.draft ?? blankForm(), touched: false } : null])));
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [trying, setTrying] = useState<Trying>({ cases: "2", premium: "20,000", rate: "30", mode: "annual" });
  const top = useRef<HTMLDivElement>(null);
  useKeepOnLeave(works, busy);

  const live = lives[year] ?? null;
  const work = works[year] ?? null;
  const form = work?.form ?? live ?? blankForm();
  const left = gapsLeft(form);
  const before = lives[year - 1] ?? null;
  const next = year > thisYear;

  const setWork = (w: Work | null) => setWorks((all) => ({ ...all, [year]: w }));
  const change: Change = (patch) => { setNote(""); setWorks((all) => { const w = all[year]; return w ? { ...all, [year]: { form: { ...w.form, ...patch }, touched: true } } : all; }); };
  const say = (words: string) => { setNote(words); setError(""); top.current?.scrollIntoView({ block: "start" }); };

  const send = async (go: () => Promise<Done>, then: () => void) => {
    setBusy(true);
    setError("");
    const done = await go().catch(() => CUT_OFF);
    setBusy(false);
    if (done.ok) then();
    else setError(done.error);
  };
  const save = () => send(() => saveDraft(year, form), () => { setWork({ form, touched: false }); say("เก็บร่างแล้ว ยังไม่ถูกนำไปใช้"); });
  const undo = () => send(() => throwDraft(year), () => { setWork(null); say("กลับไปใช้อัตราเดิมแล้ว"); });
  const open = () => send(() => putInUse(year, form, true), () => {
    setLives((all) => ({ ...all, [year]: form }));
    setWork(null);
    setAsking(false);
    say(next ? `พร้อมใช้แล้ว ระบบจะเริ่มใช้อัตรานี้ 1 ม.ค. ${year}` : `เปิดใช้อัตราปี ${year} แล้ว`);
  });

  const stateOf = (y: number) => (lives[y] ? (works[y] ? "กำลังแก้" : y > thisYear ? "เริ่มใช้ 1 ม.ค." : "ใช้อยู่") : JSON.stringify(works[y]?.form) === JSON.stringify(blankForm()) ? "ยังไม่กรอก" : "ร่าง");

  return (
    <div className="lb rt" ref={top}>
      <header className="lb-head"><h1>อัตรา Advisor Recruit</h1><p>อัตราและเกณฑ์ของแต่ละปี ตัวแทนเห็นแค่ยอดที่คิดแล้ว ไม่เห็นอัตรา</p></header>
      <div className="rt-years" role="group" aria-label="ปี">
        {[thisYear, thisYear + 1].map((y) => (
          <button key={y} type="button" disabled={busy} aria-pressed={y === year} onClick={() => { setYear(y); setNote(""); setError(""); }}>ปี {y}<small>{stateOf(y)}</small></button>
        ))}
      </div>
      {!live && <p className="lb-alert lb-warn"><Icon name="alert" size={20} />{next ? `เปิดใช้ก่อน 1 ม.ค. ${year} ไม่อย่างนั้นหน้ารายได้และเส้นทางเติบโตจะปิดเอง` : "หน้ารายได้และเส้นทางเติบโตปิดอยู่ จนกว่าจะเปิดใช้อัตราของปีนี้"}</p>}
      {live && work && <p className="lb-alert lb-warn"><Icon name="alert" size={20} />{next ? "ระบบจะใช้อัตราเดิมที่เปิดไว้ จนกว่าจะกดเปิดใช้อัตราที่แก้" : "ตัวแทนยังใช้อัตราเดิม จนกว่าจะกดเปิดใช้อัตราที่แก้"}</p>}
      {note && <p className="lb-tip" role="status"><Icon name="check" size={20} />{note}</p>}
      {!live && before && JSON.stringify(form) === JSON.stringify(blankForm()) && (
        <div className="lb-card rt-copy">
          <p><strong>เริ่มจากอัตราปี {year - 1}</strong><small>คัดลอกมาเป็นร่างแล้วแก้ทีละช่อง ยังไม่ถูกนำไปใช้</small></p>
          <button type="button" className="lb-btn" onClick={() => { setWork({ form: { ...before, source: "" }, touched: true }); say(`คัดลอกอัตราปี ${year - 1} มาแล้ว แก้ให้ตรงกับปี ${year}`); }}>คัดลอก</button>
        </div>
      )}
      <div className="rt-two">
        <fieldset className="rt-form" key={year} disabled={!work || busy}><Sections form={form} change={change} editing={!!work} /></fieldset>
        <div className="rt-side">
          {work && <Checklist form={form} left={left} />}
          <TryOut form={form} trying={trying} setTrying={setTrying} />
          <div className="rt-acts">
            {error && !asking && <p className="lb-alert" role="alert"><Icon name="alert" size={20} />{error}</p>}
            {work ? (
              <>
                <button type="button" className="lb-btn lb-btn-main" disabled={busy || left > 0} onClick={() => { setError(""); setAsking(true); }}>เปิดใช้อัตราปี {year}</button>
                <button type="button" className="lb-btn" disabled={busy} onClick={save}>เก็บร่าง</button>
                {live && <button type="button" className="lb-quiet" disabled={busy} onClick={undo}>ทิ้งที่แก้ ใช้อัตราเดิม</button>}
              </>
            ) : <button type="button" className="lb-btn" onClick={() => { setNote(""); setWork({ form, touched: false }); }}><Icon name="pen" size={20} />แก้อัตรา</button>}
          </div>
        </div>
      </div>
      {asking && <Ask year={year} next={next} was={live} form={form} busy={busy} error={error} onUse={open} onClose={() => setAsking(false)} />}
    </div>
  );
}

/** what was typed and not kept is put away as a draft when the page is left by a link; closing the tab asks first */
function useKeepOnLeave(works: Record<number, Work | null>, busy: boolean) {
  const now = useRef({ works, busy });
  useEffect(() => { now.current = { works, busy }; }, [works, busy]);
  useEffect(() => {
    const unkept = () => Object.entries(now.current.works).filter(([, w]) => w?.touched);
    const ask = (e: BeforeUnloadEvent) => { if (unkept().length) e.preventDefault(); };
    addEventListener("beforeunload", ask);
    return () => {
      removeEventListener("beforeunload", ask);
      // what is on its way to the server already must not come back as a draft behind it
      if (!now.current.busy) for (const [year, w] of unkept()) void saveDraft(Number(year), w!.form).catch(() => null);
    };
  }, []);
}

/** a typed number with its unit inside the box; commas go in on leaving it */
function Num({ id, label, value, unit, set, wrong, placeholder }: { id?: string; label?: string; value: string; unit: string; set: (v: string) => void; wrong?: boolean; placeholder?: string }) {
  return (
    <span className="rt-box">
      <input id={id} aria-label={label} className="lb-input" inputMode="decimal" autoComplete="off" maxLength={20} placeholder={placeholder} aria-invalid={wrong || undefined} value={value}
        onChange={(e) => set(e.target.value)} onBlur={() => { const v = tidyNumber(value); if (v !== value) set(v); }} />
      {unit && <i>{unit}</i>}
    </span>
  );
}

function Section({ id, title, help, children }: { id: SectionId; title: string; help: string; children: React.ReactNode }) {
  return <section className="lb-card rt-sec" id={`rt-${id}`}><h2>{title}</h2><p className="rt-help">{help}</p>{children}</section>;
}

function Sections({ form, change, editing }: { form: RatesForm; change: Change; editing: boolean }) {
  return (
    <>
      <Section id="mode" title="ผลงานตามงวดชำระ" help="ค่าคอมของแต่ละงวดนับเป็นผลงานกี่เปอร์เซ็นต์ ใช้คิดโบนัสไตรมาส">
        <div className="rt-three">
          {PAY_MODES.map((m) => (
            <div key={m.id}><label className="lb-label" htmlFor={`rt-mode-${m.id}`}>{m.label}</label><Num id={`rt-mode-${m.id}`} value={form.mode[m.id]} unit="%" set={(v) => change({ mode: { ...form.mode, [m.id]: v } })} /></div>
          ))}
        </div>
      </Section>
      <Section id="quarter" title="โบนัสไตรมาส" help="ดูจากผลงาน 3 เดือน ถึงขั้นไหนใช้ % ของขั้นนั้นกับผลงานทั้งหมดของไตรมาส">
        <Tiers name="โบนัสไตรมาส" rows={form.quarter} set={(quarter) => change({ quarter })} editing={editing} />
      </Section>
      <Section id="year" title="โบนัสสิ้นปี" help="ดูจากยอดทั้งปี">
        <div className="rt-base" role="radiogroup" aria-labelledby="rt-base">
          <p className="lb-label" id="rt-base">คิดจาก</p>
          {BASES.map((b) => <label key={b.id}><input type="radio" name="rt-base" checked={form.base === b.id} onChange={() => change({ base: b.id })} />{b.label}</label>)}
        </div>
        <Tiers name="โบนัสสิ้นปี" rows={form.year} set={(year) => change({ year })} editing={editing} />
      </Section>
      <Section id="keep" title="ความยั่งยืน" help="โบนัสทั้งสองแบบคูณด้วยความยั่งยืนของกรมธรรม์ ใส่ค่าสูงสุดที่นำมาคูณได้">
        <div className="rt-one"><Num label="ความยั่งยืนสูงสุดที่นำมาคูณ" value={form.cap} unit="%" set={(cap) => change({ cap })} /></div>
      </Section>
      <Section id="promotion" title="เกณฑ์เลื่อนตำแหน่ง" help="ใช้ในหน้าเส้นทางเติบโต">
        <label className="lb-label" htmlFor="rt-title">ตำแหน่งถัดไป</label>
        <input id="rt-title" className="lb-input" maxLength={40} value={form.title} onChange={(e) => change({ title: e.target.value })} />
        <p className="lb-label">รอบเลื่อนตำแหน่ง มีผลวันที่ 1 ของเดือน</p>
        <div className="rt-months">
          {MONTHS.map((m, i) => {
            const on = form.rounds.includes(i + 1);
            return <button key={m} type="button" aria-pressed={on} onClick={() => change({ rounds: on ? form.rounds.filter((r) => r !== i + 1) : [...form.rounds, i + 1].sort((a, b) => a - b) })}>{m}</button>;
          })}
        </div>
        <Rules form={form} change={change} editing={editing} />
      </Section>
      <Section id="source" title="ที่มาของอัตรา" help="จดไว้ให้กลับมาตรวจได้ เช่น ชื่อประกาศและวันที่ เห็นเฉพาะ Super Admin">
        <input aria-label="ที่มาของอัตรา" className="lb-input rt-gap" maxLength={200} value={form.source} onChange={(e) => change({ source: e.target.value })} />
      </Section>
    </>
  );
}

function Tiers({ name, rows, set, editing }: { name: string; rows: TierForm[]; set: (rows: TierForm[]) => void; editing: boolean }) {
  // an empty box is counted in the list at the side; only what has been typed wrong is marked here
  const wrong = tierGaps(rows).filter((g) => rows[g.row][g.col].trim());
  const put = (row: number, col: 0 | 1, v: string) => set(rows.map((t, i): TierForm => (i !== row ? t : col ? [t[0], v] : [v, t[1]])));
  return (
    <div className="rt-tiers">
      <p className="rt-cols" aria-hidden><span>ตั้งแต่</span><span>ได้โบนัส</span></p>
      {rows.map((t, i) => {
        const mine = wrong.filter((g) => g.row === i);
        return (
          <div className="rt-tier" key={i}>
            <Num label={`${name} ขั้นที่ ${i + 1} ตั้งแต่กี่บาท`} value={t[0]} unit="บาท" set={(v) => put(i, 0, v)} wrong={mine.some((g) => g.col === 0)} />
            <Num label={`${name} ขั้นที่ ${i + 1} ได้กี่เปอร์เซ็นต์`} value={t[1]} unit="%" set={(v) => put(i, 1, v)} wrong={mine.some((g) => g.col === 1)} />
            {editing && <button type="button" aria-label={`ลบ${name} ขั้นที่ ${i + 1}`} disabled={rows.length < 2} onClick={() => set(rows.filter((_, n) => n !== i))}><Icon name="trash" size={20} /></button>}
            {mine.length > 0 && <p className="rt-err" role="status">{mine.map((g) => g.say).join(" ")}</p>}
          </div>
        );
      })}
      {editing && rows.length < TIERS_MAX && <button type="button" className="rt-add" onClick={() => set([...rows, ["", ""]])}><Icon name="add" size={20} />เพิ่มขั้น</button>}
    </div>
  );
}

function Rules({ form, change, editing }: { form: RatesForm; change: Change; editing: boolean }) {
  const [open, setOpen] = useState("");
  const { rules } = form;
  const put = (id: string, patch: Partial<RuleForm>) => change({ rules: rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  // a line that stops being money, or goes, is let go of by the sums that counted it
  const settle = (next: RuleForm[]) => change({ rules: cleanForm({ ...form, rules: next }).rules });
  const add = () => { const id = `r${Date.now().toString(36)}`; change({ rules: [...rules, { id, label: "", kind: "baht", target: "", hint: "", of: [] }] }); setOpen(id); };
  return (
    <>
      <p className="lb-label">เกณฑ์ที่ต้องผ่าน</p>
      <ul className="rt-rules">
        {!rules.length && <li className="rt-none">ยังไม่มีเกณฑ์</li>}
        {rules.map((r, i) => {
          const gap = ruleGap(r);
          return (
            <li key={r.id}>
              <button type="button" className="rt-rule" aria-expanded={editing ? open === r.id : undefined} onClick={() => setOpen(open === r.id ? "" : r.id)}>
                <span><strong>{r.label.trim() || "เกณฑ์ใหม่"}</strong>{r.hint.trim() && <small>{r.hint}</small>}</span>
                <b data-gap={gap ? "" : undefined}>{gap || ruleTarget(r)}</b>
                {editing && <Icon name="pen" size={18} />}
              </button>
              {editing && open === r.id && (
                <RuleEdit rule={r} money={rules.slice(0, i).filter((x) => x.kind === "baht")} put={(patch) => put(r.id, patch)} onClose={() => setOpen("")}
                  onKind={(kind) => settle(rules.map((x) => (x.id === r.id ? { ...x, kind, target: "", of: [] } : x)))} onDrop={() => { setOpen(""); settle(rules.filter((x) => x.id !== r.id)); }} />
              )}
            </li>
          );
        })}
      </ul>
      {editing && rules.length < RULES_MAX && <button type="button" className="rt-add" onClick={add}><Icon name="add" size={20} />เพิ่มเกณฑ์</button>}
    </>
  );
}

function RuleEdit({ rule: r, money, put, onKind, onDrop, onClose }: { rule: RuleForm; money: RuleForm[]; put: (patch: Partial<RuleForm>) => void; onKind: (kind: RuleKind) => void; onDrop: () => void; onClose: () => void }) {
  const kinds = (Object.keys(KINDS) as RuleKind[]).filter((k) => k !== "sum" || money.length || r.kind === "sum");
  return (
    <div className="rt-edit">
      <label className="lb-label" htmlFor="rt-r-label">ชื่อเกณฑ์</label>
      <input id="rt-r-label" className="lb-input" autoFocus={!r.label} maxLength={60} value={r.label} onChange={(e) => put({ label: e.target.value })} />
      <div className="rt-pair">
        <div><label className="lb-label" htmlFor="rt-r-kind">แบบ</label>
          <select id="rt-r-kind" className="lb-input" value={r.kind} onChange={(e) => onKind(e.target.value as RuleKind)}>{kinds.map((k) => <option key={k} value={k}>{KINDS[k].label}</option>)}</select></div>
        {r.kind !== "done" && <div><label className="lb-label" htmlFor="rt-r-target">เป้า</label><Num id="rt-r-target" value={r.target} unit={KINDS[r.kind].unit} set={(target) => put({ target })} /></div>}
      </div>
      {r.kind === "sum" && (
        <>
          <p className="lb-label">รวมจาก</p>
          <ul className="rt-of">
            {money.map((m) => {
              const part = r.of.find((o) => o.id === m.id);
              return (
                <li key={m.id}>
                  <input type="checkbox" id={`rt-of-${m.id}`} checked={!!part} onChange={() => put({ of: part ? r.of.filter((o) => o !== part) : [...r.of, { id: m.id, cap: "" }] })} />
                  <label htmlFor={`rt-of-${m.id}`}>{m.label.trim() || "เกณฑ์ที่ยังไม่มีชื่อ"}</label>
                  {part && <Num label={`นับ ${m.label} ไม่เกินกี่บาท`} value={part.cap} unit="บาท" placeholder="นับทั้งหมด" set={(cap) => put({ of: r.of.map((o) => (o === part ? { ...o, cap } : o)) })} />}
                </li>
              );
            })}
          </ul>
          <p className="rt-help">ถ้านับได้ไม่หมด ใส่ยอดสูงสุดที่นับ</p>
        </>
      )}
      <label className="lb-label" htmlFor="rt-r-hint">คำอธิบายใต้ชื่อ (ไม่ใส่ก็ได้)</label>
      <input id="rt-r-hint" className="lb-input" maxLength={80} value={r.hint} onChange={(e) => put({ hint: e.target.value })} />
      <div className="rt-do"><button type="button" className="lb-btn" onClick={onClose}>เสร็จ</button><button type="button" className="lb-quiet" onClick={onDrop}><Icon name="trash" size={18} />ลบเกณฑ์นี้</button></div>
    </div>
  );
}

function Checklist({ form, left }: { form: RatesForm; left: number }) {
  const g = gaps(form);
  const show = (id: SectionId) => document.getElementById(`rt-${id}`)?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  return (
    <section className="lb-card rt-sec">
      <h2>{left ? `เหลืออีก ${left} จุด` : "กรอกครบแล้ว"}</h2>
      <ul className="rt-check">
        {SECTIONS.map((s) => <li key={s.id}><button type="button" onClick={() => show(s.id)}>{g[s.id] ? <i /> : <Icon name="check" size={18} />}<span>{s.label}</span>{g[s.id] > 0 && <small>เหลือ {g[s.id]}</small>}</button></li>)}
      </ul>
    </section>
  );
}

function TryOut({ form, trying, setTrying }: { form: RatesForm; trying: Trying; setTrying: (t: Trying) => void }) {
  const g = gaps(form);
  const ready = !(g.mode + g.quarter + g.year + g.keep);
  const got = tryRates(form, trying);
  const box = (key: "cases" | "premium" | "rate", label: string, unit: string) => (
    <><label htmlFor={`rt-t-${key}`}>{label}</label><Num id={`rt-t-${key}`} value={trying[key]} unit={unit} set={(v) => setTrying({ ...trying, [key]: v })} /></>
  );
  return (
    <section className="lb-card rt-sec">
      <h2>ลองคิดจากอัตรานี้</h2>
      <p className="rt-help">เทียบกับตัวอย่างในเอกสารบริษัทก่อนเปิดใช้</p>
      <div className="rt-try">
        {box("cases", "เคสต่อเดือน", "")}{box("premium", "เบี้ยต่อเคส", "บาท")}{box("rate", "ค่าคอมปีแรก", "%")}
        <label htmlFor="rt-t-mode">งวดชำระ</label>
        <select id="rt-t-mode" className="lb-input" value={trying.mode} onChange={(e) => setTrying({ ...trying, mode: e.target.value as PayMode })}>{PAY_MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
      </div>
      <div aria-live="polite">
        {got ? (
          <dl className="rt-sum">
            <dt>ค่าคอม</dt><dd>{baht(got.commission)}</dd><dt>โบนัสไตรมาส เฉลี่ย</dt><dd>{baht(got.quarterly)}</dd><dt>โบนัสสิ้นปี เฉลี่ย</dt><dd>{baht(got.yearEnd)}</dd>
            <dt className="rt-all">รวมต่อเดือน</dt><dd className="rt-all">{baht(got.total)} บาท</dd>
          </dl>
        ) : <p className="rt-help rt-gap">{ready ? "ใส่ตัวเลขตัวอย่างให้ครบ 3 ช่อง" : "กรอกงวดชำระ โบนัส และความยั่งยืนให้ครบ แล้วจะเห็นผลตรงนี้"}</p>}
      </div>
    </section>
  );
}

function Ask({ year, next, was, form, busy, error, onUse, onClose }: { year: number; next: boolean; was: RatesForm | null; form: RatesForm; busy: boolean; error: string; onUse: () => void; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [sure, setSure] = useState(false);
  useEffect(() => { const d = box.current; d?.showModal(); return () => d?.close(); }, []);
  const changed = was && differences(was, form);
  return (
    <dialog ref={box} className="rt-sheet" aria-labelledby="rt-ask" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }} onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div>
        <div className="rt-sheet-top"><h2 id="rt-ask">เปิดใช้อัตราปี {year}</h2><button type="button" aria-label="ปิด" disabled={busy} onClick={onClose}><Icon name="close" /></button></div>
        <p>{next ? `ตัวแทนจะเริ่มเห็นตัวเลขจากอัตรานี้ในวันที่ 1 ม.ค. ${year}` : "ตัวแทนจะเห็นตัวเลขจากอัตรานี้ทันที"}</p>
        {changed && <h3>{changed.length ? `แก้ ${changed.length} จุด` : "ยังไม่มีจุดที่แก้"}</h3>}
        {changed && changed.length > 0 && <ul className="lb-card">{changed.map((d) => <li key={d.what + d.was}><p>{d.what}</p><del>{d.was}</del><ins>{d.now}</ins></li>)}</ul>}
        <label className="rt-sure"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />ตรวจเทียบกับเอกสารบริษัทแล้ว ตรงทุกช่อง</label>
        {error && <p className="lb-alert" role="alert"><Icon name="alert" size={20} />{error}</p>}
        <button type="button" className="lb-btn lb-btn-main" disabled={!sure || busy || changed?.length === 0} onClick={onUse}>{busy ? "กำลังเปิดใช้" : "เปิดใช้"}</button>
      </div>
    </dialog>
  );
}
