"use client";
import { useRef, useState } from "react";
import { POINT_MAX, POINTS_MAX } from "@/lib/recruit/deck";
import { Icon } from "./icons";

/** one item of คลังข้อมูล with Advisor Recruit switched on (src/lib/web-library/store.ts) */
export interface Pickable { id: string; title: string; points: string[] }

/** เลือกจากคลังข้อมูล: points put under the page's own lines, never more than the page holds */
export function LibraryPicker({ items, have, onPut }: { items: Pickable[]; /** the lines the page has now */ have: string[]; onPut: (points: string[]) => void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const total = have.length + picked.length;
  const over = total > POINTS_MAX;
  const shut = () => sheet.current?.close();
  return (
    <>
      <button type="button" className="rc-btn rc-lib-open" onClick={() => { setPicked([]); sheet.current?.showModal(); }}><Icon name="book" size={20} />เลือกจากคลังข้อมูล</button>
      {/* it sits inside the page's own form: Enter on a tick would save that form with nothing put in */}
      <dialog ref={sheet} className="rc-sheet rc-lib" aria-label="เลือกจากคลังข้อมูล" onClick={(e) => { if (e.target === sheet.current) shut(); }} onKeyDown={(e) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault(); }}>
        <div className="rc-sheet-in">
          <div className="rc-sheet-top"><h2>เลือกจากคลังข้อมูล</h2><button type="button" className="rc-round" aria-label="ปิด" onClick={shut}><Icon name="close" /></button></div>
          {items.map((item) => (
            <section key={item.id}>
              <h3 className="rc-label">{item.title}</h3>
              <ul className="rc-card">
                {item.points.map((p, n) => {
                  const there = have.includes(p);
                  const long = [...p].length > POINT_MAX;
                  const id = `pick-${item.id}-${n}`;
                  return (
                    <li key={p}>
                      <input type="checkbox" id={id} disabled={there || long} checked={picked.includes(p)} onChange={(e) => setPicked(e.target.checked ? [...picked, p] : picked.filter((x) => x !== p))} />
                      <label htmlFor={id}>{p}{there ? <small>อยู่ในหน้านี้แล้ว</small> : long ? <small>ยาวเกิน {POINT_MAX} ตัวอักษร ใส่ในพรีเซนต์ไม่ได้</small> : null}</label>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {items.length === 0 && <p className="rc-note">ยังไม่มีข้อมูลที่เปิดให้ Advisor Recruit ใช้</p>}
          <div className="rc-lib-foot">
            <p className="rc-note" role="status" data-over={over || undefined}>
              {over ? `หน้านี้มีอยู่ ${have.length} ข้อ ใส่เพิ่มได้อีก ${Math.max(0, POINTS_MAX - have.length)} ข้อ` : `หน้านี้จะมี ${total} ข้อ จากที่ใส่ได้ ${POINTS_MAX} ข้อ`}
            </p>
            <button type="button" className="rc-btn rc-btn-main" disabled={over || !picked.length} onClick={() => { onPut(picked); shut(); }}>ใส่ในหน้านี้</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
