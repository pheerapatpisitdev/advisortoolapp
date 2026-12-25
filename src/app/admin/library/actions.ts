"use server";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/auth/viewer";
import { recruitTest } from "@/lib/recruit/test-mode";
import { cleanUrl, readPage, Unreadable } from "@/lib/web-library/fetch-page";
import { requireLibrary } from "@/lib/web-library/gate";
import { checkDraft, checkPoints, INCOME_REFUSAL, saysIncome, takeChanges, type ItemDraft } from "@/lib/web-library/item";
import { summarise, type Found } from "@/lib/web-library/read-with-ai";
import { lookAgain } from "@/lib/web-library/recheck";
import { addItem, changeItem, countItems, dropItem, ITEMS_MAX, readItem } from "@/lib/web-library/store";

/** Returned rather than thrown: Next hides a thrown message in production. */
export type Done<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const GONE = { ok: false as const, error: "ไม่พบข้อมูลนี้แล้ว อาจถูกลบไป" };
const AI_DOWN = "AI อ่านหน้านี้ไม่สำเร็จ ลองใหม่อีกครั้ง หรือพิมพ์ข้อมูลเอง";

async function write<T extends object>(work: () => Promise<Done<T>>, note?: [action: string, target: string | null, detail?: Record<string, unknown>]): Promise<Done<T>> {
  try {
    const done = await work();
    if (done.ok) {
      if (note && !recruitTest()) await audit(...note);
      revalidatePath("/admin/library");
      revalidatePath("/recruit", "layout");
    }
    return done;
  } catch (e) {
    console.error("library not changed:", e instanceof Error ? e.message : e);
    return { ok: false, error: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง" };
  }
}

export type Pulled = { ok: true; url: string; hash: string; found: Found } | { ok: false; unreadable: boolean; error: string };

/** a page read and summed up; nothing is kept until the owner has looked */
export async function pullPage(raw: string): Promise<Pulled> {
  await requireLibrary();
  if (!cleanUrl(raw)) return { ok: false, unreadable: false, error: "ลิงก์นี้ใช้ไม่ได้ ใส่ลิงก์หน้าเว็บทั่วไป เช่น https://www.example.com" };
  try {
    const page = await readPage(raw);
    const found = await summarise(page);
    if (!found.points.length) return { ok: false, unreadable: true, error: "อ่านหน้านี้ได้ แต่ไม่พบเนื้อหาให้สรุป" };
    return { ok: true, url: page.url, hash: page.hash, found };
  } catch (e) {
    console.error("page not read for the library:", e instanceof Error ? e.message : e);
    return e instanceof Unreadable
      ? { ok: false, unreadable: true, error: "อ่านหน้านี้ไม่ได้ เว็บอาจต้องล็อกอินหรือไม่ให้ระบบอ่าน" }
      : { ok: false, unreadable: false, error: AI_DOWN };
  }
}

export async function keepItem(raw: ItemDraft, from: { url: string; hash: string } | null): Promise<Done> {
  await requireLibrary();
  const draft = checkDraft(raw);
  if (!draft.ok) return draft;
  const url = from ? cleanUrl(from.url) : null;
  if (from && (!url || !/^[0-9a-f]{64}$/.test(String(from.hash)))) return { ok: false, error: "ข้อมูลจากเว็บไม่ครบ ลองดึงใหม่อีกครั้ง" };
  return write(async () => {
    if ((await countItems()) >= ITEMS_MAX) return { ok: false, error: `คลังเก็บได้ ${ITEMS_MAX} เรื่อง ลบเรื่องที่ไม่ใช้ก่อน` };
    await addItem(draft.value, from && url ? { url, hash: from.hash } : null);
    return { ok: true };
  }, ["library-keep", url, { title: draft.value.title, recruit: draft.value.recruit, ai: draft.value.ai }]);
}

export async function savePoints(id: string, raw: string[]): Promise<Done> {
  await requireLibrary();
  const points = checkPoints(raw);
  if (!points.ok) return points;
  return write(async () => {
    if (!(await readItem(String(id)))) return GONE;
    await changeItem(id, { points: points.value });
    return { ok: true };
  }, ["library-edit", String(id), { points: points.value }]);
}

export async function saveUse(id: string, use: { recruit: boolean; ai: boolean }): Promise<Done> {
  await requireLibrary();
  const patch = { use_recruit: use?.recruit === true, use_ai: use?.ai === true };
  return write(async () => {
    if (!(await readItem(String(id)))) return GONE;
    await changeItem(id, patch);
    return { ok: true };
  }, ["library-use", String(id), patch]);
}

export async function removeItem(id: string): Promise<Done> {
  await requireLibrary();
  const item = await readItem(String(id)).catch(() => null);
  return write(async () => {
    await dropItem(String(id));
    return { ok: true };
  }, ["library-delete", String(id), { title: item?.title }]);
}

/** ดึงใหม่จากเว็บ */
export async function checkAgain(id: string): Promise<Done<{ changed: boolean }>> {
  await requireLibrary();
  const item = await readItem(String(id)).catch(() => null);
  if (!item?.url) return GONE;
  try {
    const changed = (await lookAgain(item, true)) === "changed";
    revalidatePath("/admin/library");
    return { ok: true, changed };
  } catch (e) {
    console.error("library page not read again:", e instanceof Error ? e.message : e);
    return { ok: false, error: e instanceof Unreadable ? "อ่านหน้าเว็บนี้ไม่ได้ในตอนนี้ ข้อมูลที่เก็บไว้ยังอยู่เหมือนเดิม" : "AI เทียบข้อมูลไม่สำเร็จ ลองใหม่อีกครั้ง ข้อมูลที่เก็บไว้ยังอยู่เหมือนเดิม" };
  }
}

/** ใช้ข้อมูลใหม่, or เก็บของเดิม: then the weekly look does not raise the same points again */
export async function decideChanges(id: string, take: boolean): Promise<Done> {
  await requireLibrary();
  return write(async () => {
    const item = await readItem(String(id));
    if (!item) return GONE;
    if (!take) {
      await changeItem(id, { changes: [], settled: [...new Set([...item.settled.filter((s) => item.points.includes(s)), ...item.changes.map((c) => c.was)])] });
      return { ok: true };
    }
    if (item.changes.some((c) => c.now && saysIncome(c.now))) return { ok: false, error: `ข้อมูลใหม่${INCOME_REFUSAL}` };
    const points = takeChanges(item.points, item.changes);
    if (!points.length) return { ok: false, error: "หน้าเว็บไม่มีข้อมูลเดิมเหลือแล้ว กดเก็บของเดิม หรือลบเรื่องนี้ออกจากคลัง" };
    await changeItem(id, { points, changes: [], read_at: new Date().toISOString() });
    return { ok: true };
  }, [take ? "library-take" : "library-leave", String(id)]);
}
