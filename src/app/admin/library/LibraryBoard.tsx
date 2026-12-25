"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CATEGORIES, INCOME_REFUSAL, POINT_MAX, siteOf, thaiDay, TITLE_MAX, usedIn, type ItemDraft, type LibraryItem } from "@/lib/web-library/item";
import { checkAgain, decideChanges, keepItem, pullPage, removeItem, savePoints, saveUse, type Done, type Pulled } from "./actions";
import { Icon, type LibraryIcon } from "./icons";

const PAGE = "/admin/library";
const CATEGORY_ICON: LibraryIcon[] = ["badge", "users", "doc"];
const CUT_OFF = { ok: false as const, error: "ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง" };

type Use = Pick<LibraryItem, "recruit" | "ai">;
type Read = Extract<Pulled, { ok: true }>;
/** what a pull has come to so far; none of it is kept, so none of it has an address */
type Pull = { url: string } & ({ step: "reading" } | { step: "read"; page: Read } | { step: "failed"; error: string });

/** The library, one item, and the ways into it. An item and the typing form have addresses, so the browser's back button works. */
export function LibraryBoard({ items }: { items: LibraryItem[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const [pull, setPull] = useState<Pull | null>(null);
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState(-1);
  const asked = useRef(0);

  const id = params.get("item");
  const item = items.find((i) => i.id === id);
  const view = params.get("view");

  const go = (to: string, say = "") => {
    asked.current++;
    setPull(null);
    setError("");
    setNote(say);
    router.push(`${PAGE}${to}`);
  };
  const back = () => go("");

  const read = async (raw: string) => {
    const mine = ++asked.current;
    setNote("");
    setError("");
    setPull({ step: "reading", url: raw });
    const page = await pullPage(raw).catch((): Pulled => ({ ...CUT_OFF, unreadable: false }));
    // left the page, or asked for another one, while this was being read
    if (mine !== asked.current) return;
    if (page.ok) return setPull({ step: "read", url: raw, page });
    if (page.unreadable) return setPull({ step: "failed", url: raw, error: page.error });
    setPull(null);
    setError(page.error);
  };
  const kept = (title: string) => { setQ(""); setCategory(-1); setUrl(""); go("", `เก็บ “${title}” แล้ว`); };

  if (pull?.step === "reading") {
    return <Shell title="ดึงข้อมูล" back={back}><div className="lb-wait" role="status"><h2>กำลังอ่านหน้าเว็บ</h2><i /><p className="lb-src">{pull.url}</p></div></Shell>;
  }
  if (pull?.step === "read") return <Shell title="ตรวจก่อนเก็บ" back={back}><Review page={pull.page} onKept={kept} onLeave={back} /></Shell>;
  if (pull?.step === "failed") {
    return (
      <Shell title="ดึงข้อมูล" back={back}>
        <div className="lb-narrow">
          <p className="lb-alert" role="alert"><Icon name="alert" size={20} />{pull.error}</p>
          <p className="lb-src">{pull.url}</p>
          <Typed onKept={kept} onLeave={back} />
        </div>
      </Shell>
    );
  }
  if (view === "own") return <Shell title="พิมพ์ข้อมูลเอง" back={back}><div className="lb-narrow"><Typed onKept={kept} onLeave={back} /></div></Shell>;
  if (item && view === "changes" && item.changes.length) {
    return <Shell title="ข้อมูลที่เปลี่ยน" back={back}><Changed item={item} onDone={(say, open) => go(open ? `?item=${item.id}` : "", say)} /></Shell>;
  }
  if (item) return <Shell title="ข้อมูลในคลัง" back={back}><Item key={item.id} item={item} note={note} go={go} /></Shell>;

  const shown = items.filter((i) => (category < 0 || i.category === category) && `${i.title} ${siteOf(i.url)} ${i.points.join(" ")}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Shell title="คลังข้อมูล" hint="ดึงข้อมูลจากเว็บไซต์มาเก็บไว้ที่เดียว แล้วเลือกว่าให้ส่วนไหนของระบบใช้">
      <form className="lb-card lb-add" onSubmit={(e) => { e.preventDefault(); if (url.trim()) void read(url.trim()); }}>
        <label htmlFor="lb-url">ดึงข้อมูลจากเว็บไซต์</label>
        <div className="lb-url">
          <input id="lb-url" className="lb-input" inputMode="url" autoComplete="off" autoCapitalize="none" placeholder="วางลิงก์หน้าเว็บ" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button type="submit" className="lb-btn lb-btn-main"><Icon name="link" size={20} />ดึงข้อมูล</button>
        </div>
        <button type="button" className="lb-text" onClick={() => go("?view=own")}>พิมพ์ข้อมูลเอง</button>
      </form>
      <Say ok={note} error={error || (id ? "ไม่พบข้อมูลนี้แล้ว อาจถูกลบไป" : "")} />
      <div className="lb-find">
        <input className="lb-input" type="search" placeholder="ค้นหาในคลัง" aria-label="ค้นหาในคลัง" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="lb-cats">
          {["ทั้งหมด", ...CATEGORIES].map((c, i) => <button key={c} type="button" aria-pressed={category === i - 1} onClick={() => setCategory(i - 1)}>{c}</button>)}
        </div>
      </div>
      <div className="lb-list">
        {shown.map((i) => (
          <button key={i.id} type="button" className="lb-row" onClick={() => go(`?item=${i.id}`)}>
            <span className="lb-tile"><Icon name={CATEGORY_ICON[i.category]} /></span>
            <span>
              <strong>{i.title}</strong>
              <small>{siteOf(i.url) || "พิมพ์เอง"} · {i.points.length} ข้อ · {thaiDay(i.readAt)}</small>
              <small>{usedIn(i)}</small>
              {i.changes.length > 0 && <small className="lb-new">เว็บมีข้อมูลใหม่</small>}
            </span>
            <Icon name="next" size={20} />
          </button>
        ))}
        {!shown.length && <p className="lb-note">{items.length ? "ไม่พบข้อมูลที่ค้นหา ลองคำอื่นหรือเลือกทั้งหมด" : "ยังไม่มีข้อมูลในคลัง วางลิงก์ด้านบนเพื่อเริ่ม"}</p>}
      </div>
    </Shell>
  );
}

function Shell({ title, hint, back, children }: { title: string; hint?: string; back?: () => void; children: React.ReactNode }) {
  return (
    <div className="lb">
      <header className="lb-head">
        {back && <button type="button" className="lb-text" onClick={back}>กลับไปที่คลังข้อมูล</button>}
        <h1>{title}</h1>
        {hint && <p>{hint}</p>}
      </header>
      {children}
    </div>
  );
}

function Say({ ok, error }: { ok?: string; error?: string }) {
  if (error) return <p className="lb-alert" role="alert"><Icon name="alert" size={20} />{error}</p>;
  return ok ? <p className="lb-tip" role="status"><Icon name="check" size={20} />{ok}</p> : null;
}

function Category({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label className="lb-label" htmlFor="lb-cat">หมวด</label>
      <select id="lb-cat" className="lb-input" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {CATEGORIES.map((c, i) => <option key={c} value={i}>{c}</option>)}
      </select>
    </div>
  );
}

function Uses({ use, busy, onChange }: { use: Use; busy?: boolean; onChange: (u: Use) => void }) {
  return (
    <div className="lb-card lb-use">
      <h2>ใช้ข้อมูลนี้ที่ไหน</h2>
      <label htmlFor="lb-ur">Advisor Recruit<small>ตัวแทนเลือกใส่ในพรีเซนต์ได้</small></label>
      <input id="lb-ur" type="checkbox" role="switch" className="lb-switch" disabled={busy} checked={use.recruit} onChange={(e) => onChange({ ...use, recruit: e.target.checked })} />
      <label htmlFor="lb-ub">ถาม AI และแชตบอต<small>AI ใช้ตอบตัวแทนและลูกค้าทันที</small></label>
      <input id="lb-ub" type="checkbox" role="switch" className="lb-switch" disabled={busy} checked={use.ai} onChange={(e) => onChange({ ...use, ai: e.target.checked })} />
    </div>
  );
}

/** keeps one draft, once: the button waits for the answer */
function useKeep(onKept: (title: string) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const keep = async (draft: ItemDraft, from: { url: string; hash: string } | null) => {
    if (busy) return;
    setBusy(true);
    setError("");
    const done = await keepItem(draft, from).catch((): Done => CUT_OFF);
    setBusy(false);
    if (done.ok) onKept(draft.title.trim());
    else setError(done.error);
  };
  return { busy, error, keep };
}

function Review({ page, onKept, onLeave }: { page: Read; onKept: (title: string) => void; onLeave: () => void }) {
  const [title, setTitle] = useState(page.found.title);
  const [category, setCategory] = useState(page.found.category);
  const [use, setUse] = useState<Use>({ recruit: true, ai: false });
  const [on, setOn] = useState(() => page.found.points.map((p) => !p.income));
  const { busy, error, keep } = useKeep(onKept);
  const points = page.found.points.filter((p, i) => on[i] && !p.income).map((p) => p.text);
  return (
    <form className="lb-two" onSubmit={(e) => { e.preventDefault(); void keep({ title, category, points, ...use }, { url: page.url, hash: page.hash }); }}>
      <div>
        <label className="lb-label" htmlFor="lb-title">ชื่อ</label>
        <input id="lb-title" className="lb-input" required maxLength={TITLE_MAX} value={title} onChange={(e) => setTitle(e.target.value)} />
        <p className="lb-src">จาก <a href={page.url} target="_blank" rel="noreferrer noopener">{page.url}</a></p>
        <h2 className="lb-sub">เลือกข้อที่จะเก็บ</h2>
        <ul className="lb-card lb-pts">
          {page.found.points.map((p, i) => (
            <li key={p.text}>
              <input type="checkbox" id={`lb-p${i}`} disabled={p.income} checked={on[i]} onChange={(e) => setOn(on.map((x, j) => (j === i ? e.target.checked : x)))} />
              <label htmlFor={`lb-p${i}`}>{p.text}{p.income && <small>{INCOME_REFUSAL}</small>}</label>
            </li>
          ))}
        </ul>
        <p className="lb-note">AI สรุปจากหน้าเว็บ อ่านเทียบกับต้นฉบับก่อนใช้</p>
      </div>
      <div className="lb-do">
        <Category value={category} onChange={setCategory} />
        <Uses use={use} onChange={setUse} />
        <Say error={error} />
        <button type="submit" className="lb-btn lb-btn-main" disabled={busy || !points.length}>{busy ? "กำลังเก็บ" : "เก็บเข้าคลัง"}</button>
        <button type="button" className="lb-btn" onClick={onLeave}>ไม่เก็บ</button>
      </div>
    </form>
  );
}

function Typed({ onKept, onLeave }: { onKept: (title: string) => void; onLeave: () => void }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [category, setCategory] = useState<number>(CATEGORIES.length - 1);
  const [use, setUse] = useState<Use>({ recruit: true, ai: false });
  const { busy, error, keep } = useKeep(onKept);
  return (
    <form onSubmit={(e) => { e.preventDefault(); void keep({ title, category, points: text.split("\n"), ...use }, null); }}>
      <label className="lb-label" htmlFor="lb-title">ชื่อ</label>
      <input id="lb-title" className="lb-input" required maxLength={TITLE_MAX} value={title} onChange={(e) => setTitle(e.target.value)} />
      <label className="lb-label" htmlFor="lb-words">เนื้อหา บรรทัดละข้อ</label>
      <textarea id="lb-words" className="lb-input" rows={6} required placeholder="คัดลอกข้อความจากหน้าเว็บมาวางได้" value={text} onChange={(e) => setText(e.target.value)} />
      <Category value={category} onChange={setCategory} />
      <div className="lb-do lb-do-below">
        <Uses use={use} onChange={setUse} />
        <Say error={error} />
        <button type="submit" className="lb-btn lb-btn-main" disabled={busy}>{busy ? "กำลังเก็บ" : "เก็บเข้าคลัง"}</button>
        <button type="button" className="lb-btn" onClick={onLeave}>กลับไปที่คลัง</button>
      </div>
    </form>
  );
}

function Item({ item, note, go }: { item: LibraryItem; note: string; go: (to: string, say?: string) => void }) {
  const [busy, setBusy] = useState<"" | "use" | "points" | "check" | "delete">("");
  const [use, setUse] = useState<Use>({ recruit: item.recruit, ai: item.ai });
  const [say, setSay] = useState<{ ok?: string; error?: string }>({ ok: note });
  const [sure, setSure] = useState(false);

  const run = async <T extends object>(what: typeof busy, work: () => Promise<Done<T>>) => {
    setBusy(what);
    setSay({});
    const done = await work().catch((): Done<T> => CUT_OFF);
    setBusy("");
    if (!done.ok) setSay({ error: done.error });
    return done;
  };
  const change = async (next: Use) => {
    const was = use;
    setUse(next);
    if ((await run("use", () => saveUse(item.id, next))).ok) setSay({ ok: "บันทึกแล้ว" });
    else setUse(was);
  };
  /** a point emptied is a point taken out */
  const rewrite = async (n: number, text: string) => {
    const done = await run("points", () => savePoints(item.id, item.points.map((p, i) => (i === n ? text : p))));
    if (done.ok) setSay({ ok: "บันทึกแล้ว" });
    return done.ok;
  };
  const again = async () => {
    const done = await run("check", () => checkAgain(item.id));
    if (!done.ok) return;
    if (done.changed) go(`?item=${item.id}&view=changes`);
    else setSay({ ok: "ตรวจแล้ว ข้อมูลยังตรงกับหน้าเว็บ" });
  };

  return (
    <div className="lb-two">
      <div>
        <h2 className="lb-title">{item.title}</h2>
        <p className="lb-src">{item.url ? <>จาก <a href={item.url} target="_blank" rel="noreferrer noopener">{siteOf(item.url)}</a> · ดึงเมื่อ</> : "พิมพ์เองเมื่อ"} {thaiDay(item.readAt)}</p>
        {item.changes.length > 0 && <p className="lb-alert lb-warn"><Icon name="again" size={20} />หน้าเว็บนี้มีข้อมูลใหม่<button type="button" onClick={() => go(`?item=${item.id}&view=changes`)}>ดูที่เปลี่ยน</button></p>}
        <Say {...say} />
        <ul className="lb-card lb-pts">
          {item.points.map((p, n) => <Point key={`${n} ${p}`} n={n} text={p} busy={busy !== ""} onSave={(t) => rewrite(n, t)} />)}
        </ul>
        <p className="lb-note">กดที่ข้อความเพื่อแก้</p>
      </div>
      <div className="lb-do">
        <Uses use={use} busy={busy !== ""} onChange={(u) => void change(u)} />
        {item.url && <button type="button" className="lb-btn" disabled={busy !== ""} onClick={() => void again()}><Icon name="again" size={20} />{busy === "check" ? "กำลังอ่านหน้าเว็บ" : "ดึงใหม่จากเว็บ"}</button>}
        {sure
          ? <p className="lb-alert"><Icon name="trash" size={20} />ลบแล้วเอากลับไม่ได้
              <button type="button" disabled={busy !== ""} onClick={async () => { if ((await run("delete", () => removeItem(item.id))).ok) go("", `ลบ “${item.title}” แล้ว`); }}>ลบ</button>
              <button type="button" onClick={() => setSure(false)}>เก็บไว้</button></p>
          : <button type="button" className="lb-quiet" onClick={() => setSure(true)}><Icon name="trash" size={18} />ลบจากคลัง</button>}
      </div>
    </div>
  );
}

function Point({ n, text, busy, onSave }: { n: number; text: string; busy: boolean; onSave: (text: string) => Promise<boolean> }) {
  const [words, setWords] = useState(text);
  const box = useRef<HTMLTextAreaElement>(null);
  // as tall as its words, whatever the width: the row reads as text, not as a form
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => { el.style.height = "0"; el.style.height = `${el.scrollHeight}px`; };
    fit();
    let width = el.clientWidth;
    const watch = new ResizeObserver(() => { if (el.clientWidth !== width) { width = el.clientWidth; fit(); } });
    watch.observe(el);
    return () => watch.disconnect();
  }, [words]);
  const save = async () => {
    const next = words.replace(/\s+/g, " ").trim();
    if (next === text) return setWords(text);
    if (!(await onSave(next))) setWords(text);
  };
  return (
    <li>
      <textarea
        ref={box} rows={1} aria-label={`ข้อ ${n + 1}`} maxLength={POINT_MAX} readOnly={busy} value={words}
        onChange={(e) => setWords(e.target.value)} onBlur={() => void save()}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
        }}
      />
      <button type="button" aria-label={`แก้ข้อ ${n + 1}`} onClick={() => box.current?.focus()}><Icon name="pen" size={18} /></button>
    </li>
  );
}

function Changed({ item, onDone }: { item: LibraryItem; onDone: (say: string, open: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const decide = async (take: boolean) => {
    setBusy(true);
    setError("");
    const done = await decideChanges(item.id, take).catch((): Done => CUT_OFF);
    setBusy(false);
    if (!done.ok) return setError(done.error);
    onDone(take ? "ใช้ข้อมูลใหม่แล้ว" : "เก็บของเดิมไว้แล้ว", take);
  };
  return (
    <div className="lb-narrow">
      <h2 className="lb-title">หน้าเว็บเปลี่ยน {item.changes.length} ข้อ</h2>
      <p className="lb-src">{item.title}</p>
      {item.changes.map((c) => (
        <div key={c.was} className="lb-pair">
          <div className="lb-card lb-was"><p>ที่เก็บไว้</p><del>{c.was}</del></div>
          <div className="lb-card lb-was"><p>บนเว็บตอนนี้</p>{c.now ? <ins>{c.now}</ins> : <span>ไม่มีข้อนี้แล้ว</span>}</div>
        </div>
      ))}
      <Say error={error} />
      <div className="lb-do lb-do-below">
        <button type="button" className="lb-btn lb-btn-main" disabled={busy} onClick={() => void decide(true)}>ใช้ข้อมูลใหม่</button>
        <button type="button" className="lb-btn" disabled={busy} onClick={() => void decide(false)}>เก็บของเดิม</button>
      </div>
      <p className="lb-note">พรีเซนต์ที่ใส่ข้อมูลนี้ไปแล้วจะไม่เปลี่ยนเอง</p>
    </div>
  );
}
