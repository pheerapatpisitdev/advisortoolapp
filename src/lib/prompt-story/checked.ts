import { animate, isBeat } from "./stage/family";
import { isUploadId } from "@/lib/scene-library/upload-rules";
import { storyFigure, type StoryFigure } from "@/lib/quote-video/story";
import { sizeOf } from "@/lib/quote-video/timeline";
import { DEFAULT_NARRATOR_FACE, FACES } from "@/lib/story/faces";
import { allowedFor, briefTax, checkDevice, checkMotion, checkShots, checkStage, deviceAllowed } from "./check";
import { motionReasons, shotReason, stageReason } from "./motion-words";
import { BRIEF_MAX, isPromptFormat, MOTION_KINDS, paints, REWRITES_DONE, readStageLook, REWRITES_PER_DRAFT, SCENE_COUNTS, SCREEN_MAX, TITLE_MAX, type PictureStyle, type PromptScene, type PromptStoryInput } from "./types";

/**
 * คลิปตามโจทย์'s form, checked on the server before anything is held: the brief and the script as
 * the agent may have edited them, the picture style and painter, the clip's shape. The rules of
 * what may be said are checkScript's (createPromptStory); this is only the form's shape.
 */

/** scripts per agent per rolling hour, to cap the owner's model spend (spec, Money) */
export const HOURLY_LIMIT = 20;
export { BRIEF_MAX, SCENE_COUNTS, REWRITES_DONE, REWRITES_PER_DRAFT };
// "cartoon", "flat" and "real" left the form 2026-11-13; a page left open from before may still send one
const STYLES: PictureStyle[] = [
  "paper", "warm", "plot", "line", "board", "neon", "blueprint",
  "cartoon3d", "clay", "anime", "watercolor", "isometric", "collage", "pixel", "real", "cartoon", "flat",
];
const PAINTER_IDS: PromptStoryInput["painter"][] = ["standard", "sharp", "gemini"];
const VOICE_MAX = 400;
const PICTURE_MAX = 300;
const CAPTION_MAX = 400;
const DRAFT_ID = /^[0-9a-f-]{36}$/i;

const text = (x: unknown) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim() : "");
const len = (s: string) => [...s].length;

export function checkedPromptStory(v: Record<string, unknown>, narrator: "F" | "M", voice?: string): PromptStoryInput | string {
  if (typeof v.draftId !== "string" || !DRAFT_ID.test(v.draftId)) return "เขียนบทก่อน แล้วค่อยกดสร้างคลิป";
  const brief = typeof v.brief === "string" ? v.brief.trim() : "";
  if (!brief) return "พิมพ์โจทย์ก่อนนะครับ";
  if (brief.length > BRIEF_MAX) return `โจทย์ยาวเกินไป ใส่ได้ไม่เกิน ${BRIEF_MAX} ตัวอักษร`;
  const title = text(v.title);
  if (!title || len(title) > TITLE_MAX) return `ใส่ชื่อคลิป ไม่เกิน ${TITLE_MAX} ตัวอักษร`;
  const caption = text(v.caption);
  if (len(caption) > CAPTION_MAX) return `ข้อความโพสต์ยาวเกินไป ใส่ได้ไม่เกิน ${CAPTION_MAX} ตัวอักษร`;
  if (!Array.isArray(v.scenes) || !(SCENE_COUNTS as readonly number[]).includes(v.scenes.length)) return `เลือกจำนวนฉาก ${SCENE_COUNTS.join(", ")}`;
  if (!STYLES.includes(v.style as PictureStyle)) return "เลือกแบบภาพ";
  if (!PAINTER_IDS.includes(v.painter as PromptStoryInput["painter"])) return "เลือกคุณภาพภาพ";

  let figure: StoryFigure | undefined;
  if (v.figure) {
    const f = storyFigure(v.figure as Parameters<typeof storyFigure>[0]);
    if (typeof f === "string") return f;
    figure = f;
  }
  const design = v.design === "motion" || v.design === "stage" ? v.design : undefined;
  const family = typeof v.familyRevision === "string" && DRAFT_ID.test(v.familyRevision);
  if (family && (design !== "stage" || v.size !== "portrait" || v.stageLook !== "cream")) return "ลายเส้นครอบครัว A ใช้แนวตั้งเท่านั้น";
  const scenes: PromptScene[] = [];
  let shown = false;
  // a device's figures as the brief and plan write them, never the spoken millions
  const allowed = deviceAllowed(brief, figure);
  // a taxback's bracket and premium from the brief alone, never the plan
  const tax = briefTax(brief);
  for (const [i, raw] of (v.scenes as unknown[]).entries()) {
    const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    // a device that fails its check is dropped: the scene is a picture scene, and is priced as one
    const device = o.device === undefined || o.device === null ? undefined : checkDevice(o.device, allowed, tax);
    // a library part (an upload's id; whether it is still approved is makePromptStory's to ask) on a scene with no device
    const asset = typeof device !== "object" && isUploadId(o.asset) ? o.asset : undefined;
    // ละครตัวเส้น is drawn by the system: no device, no library part, no picture words, whatever a draft still carries
    const sc: PromptScene = design === "stage"
      ? { voice: text(o.voice), screen: text(o.screen), picture: "" }
      : { voice: text(o.voice), screen: text(o.screen), picture: text(o.picture), ...(typeof device === "object" ? { device } : {}), ...(asset ? { asset } : {}) };
    if (!sc.voice || len(sc.voice) > VOICE_MAX) return `ฉากที่ ${i + 1}: ใส่คำพูด ไม่เกิน ${VOICE_MAX} ตัวอักษร`;
    if (!sc.screen || len(sc.screen) > SCREEN_MAX) return `ฉากที่ ${i + 1}: ใส่ข้อความบนจอ ไม่เกิน ${SCREEN_MAX} ตัวอักษร`;
    // the figure card is drawn on one scene at most, and only when a plan was priced
    if (o.showFigure === true && figure && !shown) {
      sc.showFigure = true;
      shown = true;
    }
    // a ละครตัวเส้น scene carries a layout that passes its check, or story shots: one of the two, never both
    if (design === "stage") {
      const hasStage = o.stage !== undefined && o.stage !== null;
      const hasShots = o.shots !== undefined && o.shots !== null;
      if (hasStage && hasShots) return `ฉากที่ ${i + 1}: ใส่ได้แบบฉากหรือช็อตอย่างใดอย่างหนึ่ง ไม่ใช่ทั้งสองอย่าง`;
      if (hasShots) {
        if (family) {
          if (!Array.isArray(o.shots) || o.shots.length < 1 || o.shots.length > 2 || !o.shots.every(x => isBeat(x?.family))) return "ตรวจท่าทางและเวลาอีกครั้ง";
          sc.shots = o.shots.map(x => animate(x.family));
        } else {
          const sh = checkShots(o.shots, allowedFor(brief, figure), allowed);
          if (sh.length && typeof sh[0] === "string") return `ฉากที่ ${i + 1}: ${[...new Set((sh as string[]).map(shotReason))].join(" · ")}`;
          sc.shots = sh as NonNullable<PromptScene["shots"]>;
        }
      } else {
        const st = checkStage(o.stage, allowedFor(brief, figure), allowed);
        if (Array.isArray(st)) {
          // a scene with no layout at all has no box to name
          if (!o.stage || typeof o.stage !== "object") return `ฉากที่ ${i + 1}: ยังไม่มีแบบฉาก`;
          return `ฉากที่ ${i + 1}: ${st.length ? [...new Set(st.map(stageReason))].join(" · ") : "แบบฉากใช้ไม่ได้"}`;
        }
        sc.stage = st;
      }
    }
    // a layout (โมชันกราฟิก only) that fails its check refuses the request, naming each box as the editor does; without
    // that look (motion only: ละครตัวเส้น's is checked above) it is dropped, and so it is under the premium card, which draws the figure in its place
    if (design === "motion" && !sc.showFigure && o.motion !== undefined && o.motion !== null) {
      const m = checkMotion(o.motion, allowedFor(brief, figure), allowed);
      if (Array.isArray(m)) return `ฉากที่ ${i + 1}: ${motionReasons(m, MOTION_KINDS.find((k) => k.id === (o.motion as { kind?: unknown }).kind)?.id)}`;
      sc.motion = m;
    }
    // in โมชันกราฟิก a scene that paints nothing has no picture box in the editor: words left on it are not kept
    if (design && !paints(sc, design)) sc.picture = "";
    // a picture scene needs its words for the painter; a device scene is drawn by the system, a part laid in
    if (paints(sc, design) && !sc.picture) return `ใส่คำบรรยายภาพของฉากที่ ${i + 1}`;
    if (len(sc.picture) > PICTURE_MAX) return `ฉากที่ ${i + 1}: ใส่ภาพที่อยากได้ ไม่เกิน ${PICTURE_MAX} ตัวอักษร`;
    scenes.push(sc);
  }
  const face = v.faces && typeof v.faces === "object" ? (v.faces as Record<string, unknown>).narrator : undefined;
  return {
    ...(design ? { design } : {}),
    ...(design === "stage" ? { stageLook: readStageLook(v.stageLook) } : {}),
    ...(family ? {familyRevision:v.familyRevision as string}:{}),
    product: "FREESTORY", draftId: v.draftId, brief, title, caption, scenes,
    ...(isPromptFormat(v.format) ? { format: v.format } : {}),
    style: v.style as PictureStyle, painter: v.painter as PromptStoryInput["painter"],
    // ภาพสไตล์: an upload's id; whether it is still an approved style is makePromptStory's to ask
    // (ละครตัวเส้น draws no pictures: a reference left from another look would only block the clip)
    ...(design !== "stage" && isUploadId(v.styleRef) ? { styleRef: v.styleRef } : {}),
    size: sizeOf(v), narrator, ...(voice ? { voice } : {}),
    faces: { narrator: typeof face === "string" && FACES.some((f) => f.id === face) ? face : DEFAULT_NARRATOR_FACE },
    ...(figure ? { figure } : {}),
  };
}
