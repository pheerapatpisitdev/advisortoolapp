/**
 * วิดีโอนำเสนอ's clip started for an agent: checked, priced, paid for and handed to the queue — the
 * steps the form's makeVideo ran, moved here (2026-11-27) so a clip ordered in the LINE chat
 * (src/lib/line/clip-order-run.ts) is started by the very same ones. A "use server" file exports
 * async actions only, so this lives outside it.
 */
import type { Viewer } from "@/lib/auth/access";
import { runLater, runLaterNow } from "@/lib/later";
import { closedFor } from "@/lib/switches/store";
import { checked, payAndPen, presentationLook } from "./check-input";
import { getContact } from "./contact";
import { clipProduce } from "./jobs";
import { createVideo, langOfInput, pressId } from "./make";
import { bucket, setRow } from "./rows";
import { CUSTOMER_PHOTO } from "./customer-photo";
import { cleanCustomerName, quoteVideoFacts, type VideoInput } from "./script";
import { voiceRefusal } from "./voice-check";

export const NOT_PRICED = "แผนนี้คิดราคาไม่ได้ในอายุนี้ ลองเปลี่ยนอายุ ทุน หรือแผน";
export const NEED_CONTACT = "ใส่ชื่อและเบอร์ในบัญชีของฉันก่อน ลูกค้าจะเห็นตอนท้ายวิดีโอนะครับ";
export const NOT_STARTED = "เริ่มทำวิดีโอไม่สำเร็จ ลองใหม่อีกครั้งนะครับ";

export type Started = { ok: true; id: string } | { ok: false; error: string; needContact?: boolean; duplicate?: true };

/**
 * `lineOrder`: ordered in the agent's LINE chat — the row says so (the clip goes back there whatever
 * the "คลิปทำเสร็จ" switch says), and the job is queued now, from the LINE answer's own tail.
 * `press` / `ask`: the form's กันกดซ้ำ (createVideo) — the press's own id, and the same-clip question.
 * `photo`: รูปลูกค้า (customer-photo.ts), read and its consent checked by the form's action; a แบบปกติ card clip only.
 * `photoAi`: the agent ticked ให้ AI ตัดพื้นหลังและเกลี่ยหน้า; the photo is redrawn when the clip is made (make.ts customerPhotoFor).
 */
export async function startQuoteClip(viewer: Viewer, v: VideoInput, customer: string, opts: { lineOrder?: boolean; press?: unknown; ask?: { dupOk?: boolean }; photo?: Buffer; photoAi?: boolean } = {}): Promise<Started> {
  const closed = await closedFor(viewer, "quote-video");
  if (closed) return { ok: false, error: closed };
  // Motion Graphic is off วิดีโอนำเสนอ (owner, 2026-12-17): asked for, it is made แบบปกติ (presentationLook)
  const asked = checked(presentationLook(v), ...(await payAndPen(viewer.agentId)));
  if (typeof asked === "string") return { ok: false, error: asked };
  // the customer's photo goes in the card's portrait only: แอนิเมชันแบบใหม่ and Motion draw no photo, so it is not kept for them
  const photo = opts.photo && asked.style !== "motion" && asked.art !== "stick" && asked.art !== "whiteboard" && asked.art !== "ipad" ? opts.photo : undefined;
  const c: VideoInput = photo ? { ...asked, customerPhoto: true, ...(opts.photoAi ? { customerPhotoAi: true as const } : {}) } : asked;
  if (!quoteVideoFacts(c)) return { ok: false, error: NOT_PRICED };
  const contact = await getContact(viewer.agentId);
  if (!(contact.name || viewer.name).trim() || !contact.phone) return { ok: false, needContact: true, error: NEED_CONTACT };
  const full = await voiceRefusal(c, langOfInput(c));
  if (full) return { ok: false, error: full };
  try {
    const made = await createVideo(viewer, c, c.length === "short" ? "" : cleanCustomerName(customer), pressId(opts.press), opts.ask);
    if ("refusal" in made) return { ok: false, error: made.refusal, ...(made.duplicate ? { duplicate: true as const } : {}) };
    const { id } = made;
    // the same press arrived twice: its clip is queued already
    if (made.again) return { ok: true, id };
    // filed under the clip's own folder, which is emptied when the clip is done (rows.ts clearInputs); not filed, the
    // clip is made with the age-group portrait (make.ts customerPhotoLink)
    if (photo) {
      const { error: up } = await bucket().upload(`${id}/${CUSTOMER_PHOTO}`, photo, { contentType: "image/jpeg", upsert: true });
      if (up) console.error(`quote video ${id}: customer photo not filed:`, up.message);
    }
    const job = { id, agentName: viewer.name.trim() };
    if (opts.lineOrder) {
      await setRow(id, { line_order: true });
      await runLaterNow(clipProduce, job, { agentId: viewer.agentId });
    } else {
      // the making outlives this answer: the board polls the row
      runLater(clipProduce, job, { agentId: viewer.agentId });
    }
    return { ok: true, id };
  } catch (e) {
    console.error("quote video not started:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, error: NOT_STARTED };
  }
}
