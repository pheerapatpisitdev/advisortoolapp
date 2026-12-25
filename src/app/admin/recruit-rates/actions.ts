"use server";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/auth/viewer";
import { thaiYear } from "@/lib/recruit/figures";
import { requireOffice } from "@/lib/recruit/office-gate";
import { cleanForm, type RatesForm } from "@/lib/recruit/rates-form";
import { dropDraft, keepDraft, openRates } from "@/lib/recruit/rates-store";
import { recruitTest } from "@/lib/recruit/test-mode";

/** Returned rather than thrown: Next hides a thrown message in production. */
export type Done = { ok: true } | { ok: false; error: string };

/** the year now, or the one after it */
const mayChange = (year: unknown): year is number => year === thaiYear() || year === thaiYear() + 1;
const WRONG_YEAR: Done = { ok: false, error: "แก้ได้เฉพาะปีนี้และปีหน้า โหลดหน้านี้ใหม่แล้วลองอีกครั้ง" };

/** the audit says which year and what was done, never a rate: those are kept in ins_recruit_figures alone */
async function write(year: number, action: string, work: () => Promise<Done>): Promise<Done> {
  try {
    const done = await work();
    if (done.ok) {
      if (!recruitTest()) await audit(action, String(year));
      revalidatePath("/admin/recruit-rates");
      revalidatePath("/recruit", "layout");
    }
    return done;
  } catch (e) {
    console.error("recruit rates not changed:", e instanceof Error ? e.message : e);
    return { ok: false, error: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง" };
  }
}

export async function saveDraft(year: number, form: RatesForm): Promise<Done> {
  await requireOffice();
  if (!mayChange(year)) return WRONG_YEAR;
  return write(year, "recruit-rates-draft", async () => { await keepDraft(year, cleanForm(form)); return { ok: true }; });
}

export async function throwDraft(year: number): Promise<Done> {
  await requireOffice();
  if (!mayChange(year)) return WRONG_YEAR;
  return write(year, "recruit-rates-undo", async () => { await dropDraft(year); return { ok: true }; });
}

/** the Super Admin has ticked that it matches the company's paper; the form is checked once more here */
export async function putInUse(year: number, form: RatesForm, checked: boolean): Promise<Done> {
  await requireOffice();
  if (!mayChange(year)) return WRONG_YEAR;
  if (checked !== true) return { ok: false, error: "ติ๊กว่าตรวจกับเอกสารบริษัทแล้วก่อน" };
  return write(year, "recruit-rates-open", async () =>
    (await openRates(year, cleanForm(form))) ? { ok: true } : { ok: false, error: "ยังกรอกไม่ครบ หรือมีช่องที่ไม่ถูกต้อง" });
}
