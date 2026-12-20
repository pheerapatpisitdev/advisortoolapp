"use server";
import { revalidatePath } from "next/cache";
import { audit, requireStaff } from "@/lib/auth/viewer";
import { drawImage } from "@/lib/ai/client";
import { STYLE } from "@/lib/quote-video/whiteboard-library";
import { deleteArt, saveArt, updateArt } from "@/lib/quote-video/whiteboard-store";
import type { Stroke } from "@/lib/quote-video/whiteboard-trace";

/** Returned rather than thrown: Next hides a thrown message in production (see src/app/admin/ai/actions.ts). */
export type ArtResult<T = undefined> = { ok: true; value?: T } | { ok: false; error: string };

const fail = (e: unknown, what: string): ArtResult<never> => {
  console.error(`whiteboard library: ${what}:`, e instanceof Error ? e.message : e);
  return { ok: false, error: e instanceof Error ? e.message : `${what}ไม่สำเร็จ ลองใหม่อีกครั้ง` };
};

/** the words an owner types become a list: comma or new line apart, each trimmed, none empty, none twice */
const listOf = (v: unknown, max = 20) => [...new Set(String(v ?? "").split(/[,\n]/).map((s) => s.trim()).filter(Boolean))].slice(0, max);
const idOf = (label: string) => `own-${Date.now().toString(36)}-${label.replace(/[^a-z0-9]+/gi, "").slice(0, 12).toLowerCase() || "art"}`;

/** a picture already 1 MB-ish at most, its strokes traced in the owner's browser (whiteboard-trace.ts) */
const MAX_PNG = 4 * 1024 * 1024;

export interface ArtForm { label: string; kind: "person" | "prop"; fits: string; plans: string; tags: string }

/** เพิ่มรูปเอง, or keep the one the AI just drew: the picture, what it is and its strokes */
export async function addArt(form: ArtForm, pngBase64: string, traced: { w: number; h: number; strokes: Stroke[] }, from: "upload" | "ai", prompt?: string): Promise<ArtResult> {
  await requireStaff("backoffice");
  const label = String(form.label ?? "").trim().slice(0, 80);
  if (!label) return { ok: false, error: "ตั้งชื่อรูปก่อนบันทึก" };
  if (form.kind !== "person" && form.kind !== "prop") return { ok: false, error: "เลือกว่าเป็นรูปคนหรือสิ่งของ" };
  const png = Buffer.from(pngBase64.replace(/^data:image\/png;base64,/, ""), "base64");
  if (!png.length || png.length > MAX_PNG) return { ok: false, error: "รูปใหญ่เกิน 4 MB หรือว่างเปล่า" };
  if (!Array.isArray(traced?.strokes) || !traced.strokes.length) return { ok: false, error: "หาเส้นปากกาในรูปไม่เจอ ลองรูปลายเส้นสีดำบนพื้นขาว" };
  const id = idOf(label);
  try {
    await saveArt({ id, kind: form.kind, label_th: label, fits: listOf(form.fits), plans: listOf(form.plans), tags: listOf(form.tags), w: traced.w, h: traced.h, strokes: traced.strokes, source: from, prompt: prompt ?? null }, png);
    await audit("wb-art-add", id, { label, from });
  } catch (e) { return fail(e, "บันทึกรูป"); }
  revalidatePath("/admin/whiteboard");
  return { ok: true };
}

/** สั่ง AI วาด: one picture in the library's look, not yet kept; the page shows it and its cost before the owner keeps it */
export async function drawArt(what: string): Promise<ArtResult<{ png: string; costThb: number }>> {
  await requireStaff("backoffice");
  const ask = String(what ?? "").trim().slice(0, 400);
  if (!ask) return { ok: false, error: "พิมพ์ว่าอยากได้รูปอะไร" };
  try {
    const got = await drawImage({ task: "whiteboard-library", prompt: STYLE + ask, aspect: "9:16" });
    await audit("wb-art-draw", null, { ask, model: got.model, costThb: got.costThb });
    return { ok: true, value: { png: `data:${got.mimeType};base64,${got.bytes.toString("base64")}`, costThb: got.costThb } };
  } catch (e) { return fail(e, "วาดรูป"); }
}

/** จัดหมวด and what a picture tells, or ปิดใช้ชั่วคราว */
export async function editArt(id: string, form: Partial<ArtForm> & { enabled?: boolean }): Promise<ArtResult> {
  await requireStaff("backoffice");
  try {
    await updateArt(id, {
      ...(form.label !== undefined ? { label_th: String(form.label).trim().slice(0, 80) } : {}),
      ...(form.fits !== undefined ? { fits: listOf(form.fits) } : {}),
      ...(form.plans !== undefined ? { plans: listOf(form.plans) } : {}),
      ...(form.tags !== undefined ? { tags: listOf(form.tags) } : {}),
      ...(typeof form.enabled === "boolean" ? { enabled: form.enabled } : {}),
    });
    await audit("wb-art-edit", id, form);
  } catch (e) { return fail(e, "แก้รูป"); }
  revalidatePath("/admin/whiteboard");
  return { ok: true };
}

/** ลบ: the row and its file */
export async function removeArt(id: string): Promise<ArtResult> {
  await requireStaff("backoffice");
  try {
    await deleteArt(id);
    await audit("wb-art-delete", id, {});
  } catch (e) { return fail(e, "ลบรูป"); }
  revalidatePath("/admin/whiteboard");
  return { ok: true };
}
