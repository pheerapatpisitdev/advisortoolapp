"use client";
import { useState, useTransition, type FormEvent } from "react";
import { Field, FormError } from "@/components/auth/fields";
import { INPUT, MUTE, PRIMARY } from "@/components/auth/styles";
import { CREDIT_MAX } from "@/lib/quote-video/credit";
import { saveMyCredit, type Result } from "./actions";

const CARD = "space-y-4 rounded-xl border border-[var(--ct-hair)] bg-[var(--ct-panel)] p-5";

/**
 * ลายน้ำในคลิป (owner, 2026-12-21): the agent's own line at the foot of every Studio clip, in place of the site's.
 * Empty leaves the foot bare.
 */
export function CreditForm({ credit }: { credit: string }) {
  const [typed, setTyped] = useState(credit);
  const [result, setResult] = useState<Result>();
  const [pending, start] = useTransition();
  return (
    <form method="post" className={CARD} onSubmit={(e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      start(async () => setResult(await saveMyCredit(typed)));
    }}>
      <div>
        <h2 className="font-semibold">🏷️ ลายน้ำในคลิป</h2>
        <p className={`mt-1 text-sm ${MUTE}`}>ข้อความเล็ก ๆ ที่ขอบล่างของทุกคลิปจาก Studio เว้นว่างไว้ = ไม่มีลายน้ำ</p>
      </div>
      <Field id="credit" label="ข้อความลายน้ำ (ไม่บังคับ)" hint={`เช่น ชื่อ เบอร์โทร เลขที่ใบอนุญาต หรือชื่อเพจ · บรรทัดเดียว · ${[...typed].length}/${CREDIT_MAX}`}>
        <input id="credit" name="credit" value={typed} maxLength={CREDIT_MAX} placeholder="ศิริพร ใจดี · ตัวแทนประกันชีวิต · 081-234-5678" className={INPUT}
          onChange={(e) => { setTyped(e.target.value); setResult(undefined); }} />
      </Field>
      {typed.trim() && (
        <div className="rounded-lg bg-[var(--bot-navy-deep)] px-3 py-6 text-center">
          <span className="text-xs text-white/60">{typed.trim()}</span>
        </div>
      )}
      {result && (result.ok ? <p role="status" className="text-sm text-[var(--bot-ok)]">บันทึกแล้ว · คลิปที่สร้างหลังจากนี้ใช้ลายน้ำนี้</p> : <FormError>{result.error}</FormError>)}
      <button disabled={pending} className={PRIMARY}>บันทึกลายน้ำ</button>
    </form>
  );
}
