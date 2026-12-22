"use server";
import {designStory,writingDirection} from "@/lib/prompt-story/stage/design";
import { direct, familyWriting, initialBoard, matchesApproval, mergeDirection, updateBoard } from "@/lib/prompt-story/stage/family-production";
import type { Board } from "@/lib/prompt-story/stage/family";
import { runLater } from "@/lib/later";
import { clipProduce, clipRedraw } from "@/lib/quote-video/jobs";
import { requireMember } from "@/lib/auth/viewer";
import { getContact } from "@/lib/quote-video/contact";
import { createPromptStory, redrawPicture } from "@/lib/quote-video/make";
import { cleanCustomerName } from "@/lib/quote-video/script";
import { storyFigure, type StoryFigure } from "@/lib/quote-video/story";
import { hiddenFor } from "@/lib/pay-prefs-store";

/**
 * ตั้งค่าส่วนตัว (owner, 2026-11-14): an agent who hid the monthly instalment gets the figure without it —
 * the writer is never told a monthly premium (it reads monthly 0 as "do not mention one"), the script
 * check never allows it, and the clip keeps `hide` so a re-render says the same.
 */
const withoutMonthly = (f: StoryFigure, hide: readonly string[]): StoryFigure => (hide.includes("monthly") ? { ...f, monthly: 0 } : f);
import { voiceRefusal } from "@/lib/quote-video/voice-check";
import { pickedVoice } from "@/lib/voice/picked";
import { mayPromptStory, PROMPT_STORY_CLOSED } from "@/lib/prompt-story/access";
import { BRIEF_MAX, checkedPromptStory, HOURLY_LIMIT, REWRITES_PER_DRAFT, SCENE_COUNTS } from "@/lib/prompt-story/checked";
import { isPromptFormat, isSceneCount, type SceneCount } from "@/lib/prompt-story/types";
import { familyDraft, replaceFamily, draftsUpTo, dropDraft, keepRewrite, saveDraft, takeRewrite, writeDraft } from "@/lib/prompt-story/drafts";
import { defaultAsk, rewriteScene, writeStory } from "@/lib/prompt-story/writer";
import type { PromptScene } from "@/lib/prompt-story/types";
import type { Made } from "@/app/studio/quote-video/actions";
import { closedFor } from "@/lib/switches/store";
import { okUploads } from "@/lib/scene-library/uploads";
import { memberAccess, PASS_EXPIRED, PASS_UNREADABLE, passOpen } from "@/lib/members/access";
import type { Viewer } from "@/lib/auth/access";

/**
 * a member whose pass has lapsed is refused the AI steps too, as createVideo refuses the clip (owner
 * chose ก, 2026-11-18); an agent, the owner and the demo are never gated (memberAccess). null = go on.
 */
async function passRefusal(viewer: Viewer): Promise<string | null> {
  const access = await memberAccess(viewer).catch((e) => {
    console.error("prompt story refused, pass unreadable:", e instanceof Error ? e.message : "unknown error");
    return null;
  });
  if (!access) return PASS_UNREADABLE;
  return passOpen(access) ? null : PASS_EXPIRED;
}

/**
 * คลิปตามโจทย์: the agent's brief written into a script and kept as a draft, the clip made from
 * it, one scene written again, and one scene's picture drawn again. (A "use server" file exports async functions only: the
 * limits live in prompt-story/checked.ts.)
 */

/** the plan's figures a device may show, as the server works them out (storyFigure): the page checks devices with these */
export type FigureNums = { age: number; sumAssured: number; annual: number; monthly: number };

export type WrittenPromptStory =
  | { ok: true; id: string; title: string; caption: string; scenes: PromptScene[]; notes: number[]; figureNums: FigureNums | null; board?:Board }
  | { ok: false; error: string };

// stageLook rides along with the page's write call but is drawing-only: the script is the same in both looks, so it is
// neither read here nor stored on the draft (makePromptStory carries it to the clip)
export async function writePromptStory(v: { creative?: boolean; brief: string; scenes: SceneCount; figure?: unknown; format?: unknown; design?: unknown; stageLook?: unknown; family?:boolean; dynamic?:boolean }): Promise<WrittenPromptStory> {
  const viewer = await requireMember();
  if (!mayPromptStory(viewer)) return { ok: false, error: PROMPT_STORY_CLOSED };
  const closed = await closedFor(viewer, "prompt-story");
  if (closed) return { ok: false, error: closed };
  const lapsed = await passRefusal(viewer);
  if (lapsed) return { ok: false, error: lapsed };
  const brief = typeof v?.brief === "string" ? v.brief.trim() : "";
  if (!brief) return { ok: false, error: "พิมพ์โจทย์ก่อนนะครับ" };
  if (brief.length > BRIEF_MAX) return { ok: false, error: `โจทย์ยาวเกินไป ใส่ได้ไม่เกิน ${BRIEF_MAX} ตัวอักษร` };
  if (!isSceneCount(v.scenes)) return { ok: false, error: `เลือกจำนวนฉาก ${SCENE_COUNTS.join(", ")}` };

  const mode = v.creative === true ? { creative: true } : {};
  if (mode.creative && (v.figure || v.format === "claimreview")) {
    return { ok: false, error: "เลือก Insurance Story เพื่อรีวิวเคสเคลมหรือใส่เบี้ยจริง" };
  }
  let figure: StoryFigure | undefined;
  if (v.figure) {
    const f = storyFigure(v.figure as Parameters<typeof storyFigure>[0]);
    if (typeof f === "string") return { ok: false, error: f };
    figure = withoutMonthly(f, await hiddenFor(viewer.agentId));
  }

  // ตามโจทย์ · ละครสั้น 3 ฉาก · รีวิวเคสเคลม; anything else is written as ตามโจทย์
  const format = isPromptFormat(v.format) ? v.format : undefined;
  // โมชันกราฟิก and ละครตัวเส้น only as the exact words; anything else is หน้าตาเดิม and nothing is kept
  const design = v.design === "motion" || v.design === "stage" ? v.design : undefined;
  const family = design==="stage" && v.family===true;
  const dynamic=family && v.dynamic===true;
  const asked = { ...mode, ...(dynamic?{dynamic:true}:{}), ...(family?{family:true}:{}), brief, scenes: v.scenes, figure: figure ?? null, ...(format ? { format } : {}), ...(design ? { design } : {}) };
  // the draft's row is taken first and then counted, so presses at once each see the others
  // and the hour's cap holds (owner, 2026-10-18); one over the cap gives its row back
  const id = await saveDraft(viewer.agentId, asked, { pending: true });
  if ((await draftsUpTo(viewer.agentId, id)) > HOURLY_LIMIT) {
    await dropDraft(id).catch(() => undefined);
    return { ok: false, error: `เขียนบทครบ ${HOURLY_LIMIT} ครั้งในชั่วโมงนี้แล้ว รอสักครู่แล้วลองใหม่นะครับ` };
  }

  const w = await writeStory({ ...mode, ...(family?{direction:dynamic?writingDirection:familyWriting}:{}), brief, scenes: v.scenes, figure, format, ...(design ? { design } : {}) });
  // a refused brief cost a model call too: kept, marked refused, so the hour counts it
  if (!w.ok) {
    await writeDraft(id, { refused: true, refusal: w.refusal });
    return { ok: false, error: w.refusal };
  }
  const board=family?initialBoard(w,crypto.randomUUID()):undefined;
  if(board&&dynamic)board.dynamic=true;
  await writeDraft(id, board ?? { title: w.title, caption: w.caption, scenes: w.scenes, notes: w.notes });
  const figureNums = figure ? { age: figure.age, sumAssured: figure.sumAssured, annual: figure.annual, monthly: figure.monthly } : null;
  return { ok: true, id, title: w.title, caption: w.caption, scenes: board?.scenes ?? w.scenes, notes: w.notes, figureNums, ...(board?{board}:{}) };
}

/**
 * สร้างคลิป: the script as the agent left it, checked and paid for (createPromptStory), then
 * made after the answer, as every clip is. The agent's name and phone go on the closing card.
 */
export async function makePromptStory(v: Record<string, unknown>, customer: string): Promise<Made> {
  const viewer = await requireMember();
  if (!mayPromptStory(viewer)) return { ok: false, error: PROMPT_STORY_CLOSED };
  const closed = await closedFor(viewer, "prompt-story");
  if (closed) return { ok: false, error: closed };
  const voice = pickedVoice(v);
  const asked = checkedPromptStory(v ?? {}, voice.narrator, voice.voice);
  if (typeof asked === "string") return { ok: false, error: asked };
  const gone = await withdrawnPart(asked.scenes);
  if (gone !== null) return { ok: false, error: `ภาพจากคลังของฉากที่ ${gone + 1} ใช้ไม่ได้แล้ว เลือกภาพใหม่` };
  if (asked.styleRef && !(await styleStillOk(asked.styleRef))) return { ok: false, error: "ภาพสไตล์ที่เลือกใช้ไม่ได้แล้ว เลือกใหม่หรือเอาออก" };
  const hide = await hiddenFor(viewer.agentId);
  const kept = { ...asked, ...(asked.figure ? { figure: withoutMonthly(asked.figure, hide) } : {}), ...(hide.length ? { hide } : {}) };
  const input = { ...kept, ...voice };
  if(input.familyRevision){
    const row=await familyDraft(viewer.agentId,input.draftId!);
    if(!row || !matchesApproval(row.script,row.brief,input))return {ok:false,error:"สตอรีบอร์ดไม่ตรงกับฉบับอนุมัติ เปิดฉบับล่าสุดก่อนสร้างคลิป"};
  }
  const contact = await getContact(viewer.agentId);
  if (!(contact.name || viewer.name).trim() || !contact.phone) {
    return { ok: false, needContact: true, error: "ใส่ชื่อและเบอร์ในบัญชีของฉันก่อน ลูกค้าจะเห็นตอนท้ายวิดีโอนะครับ" };
  }
  const full = await voiceRefusal(voice);
  if (full) return { ok: false, error: full };
  try {
    const made = await createPromptStory(viewer, input, cleanCustomerName(typeof customer === "string" ? customer : ""));
    if ("refusal" in made) return { ok: false, error: made.refusal };
    const { id } = made;
    runLater(clipProduce, { id, agentName: viewer.name.trim() }, { agentId: viewer.agentId });
    return { ok: true, id };
  } catch (e) {
    console.error("prompt story not started:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, error: "เริ่มทำวิดีโอไม่สำเร็จ ลองใหม่อีกครั้งนะครับ" };
  }
}

/**
 * The first scene (from 0) whose library part is no longer an approved part, before anything is held (spec
 * 2026-11-14-library-uploads); null when every part is. A store that cannot be read has none usable.
 */
async function withdrawnPart(scenes: PromptScene[]): Promise<number | null> {
  const ids = [...new Set(scenes.flatMap((s) => (s.asset ? [s.asset] : [])))];
  if (!ids.length) return null;
  const ok = new Set((await okUploads(ids, "part").catch((e) => {
    console.error("library parts not read:", e instanceof Error ? e.message : "unknown error");
    return [];
  })).map((r) => r.id));
  const i = scenes.findIndex((s) => s.asset && !ok.has(s.asset));
  return i < 0 ? null : i;
}

/** whether the ภาพสไตล์ is still an approved style, before anything is held; a store that cannot be read says no */
async function styleStillOk(id: string): Promise<boolean> {
  const rows = await okUploads([id], "style").catch((e) => {
    console.error("library style not read:", e instanceof Error ? e.message : "unknown error");
    return [];
  });
  return rows.some((r) => r.id === id);
}

/**
 * เขียนฉากนี้ใหม่: `scene` from 0 of the agent's own written draft, free, REWRITES_PER_DRAFT times a
 * draft (the count taken before the AI is asked, kept in the draft: prompt-story/drafts.ts). `left` is
 * how many are left after this one; a failed AI rewrite used one too, and says what is left.
 */
export async function rewritePromptScene(draftId: string, scene: number): Promise<{ ok: true; scene: PromptScene; left: number } | { ok: false; error: string; left?: number }> {
  const viewer = await requireMember();
  if (!mayPromptStory(viewer)) return { ok: false, error: PROMPT_STORY_CLOSED };
  const closed = await closedFor(viewer, "prompt-story");
  if (closed) return { ok: false, error: closed };
  const lapsed = await passRefusal(viewer);
  if (lapsed) return { ok: false, error: lapsed };
  if (typeof draftId !== "string" || !/^[0-9a-f-]{36}$/i.test(draftId) || !Number.isInteger(scene) || scene < 0) return { ok: false, error: "ไม่พบฉากนี้" };
  // once one is taken, every answer says what is left, a throw too
  let left: number | undefined;
  try {
    const taken = await takeRewrite(viewer.agentId, draftId, scene);
    if (!taken.ok) return taken;
    left = REWRITES_PER_DRAFT - taken.n;
    const a = taken.asked;
    const f = a.figure && typeof a.figure === "object" ? storyFigure(a.figure as Parameters<typeof storyFigure>[0]) : undefined;
    const r = await rewriteScene({
      ...(a.creative === true ? { creative: true } : {}),
      brief: typeof a.brief === "string" ? a.brief : "",
      scenes: taken.scenes,
      scene,
      figure: typeof f === "object" ? withoutMonthly(f, await hiddenFor(viewer.agentId)) : undefined,
      format: isPromptFormat(a.format) ? a.format : undefined,
      ...(a.design === "motion" || a.design === "stage" ? { design: a.design } : {}),
    });
    if (!r.ok) return { ...r, left };
    await keepRewrite(viewer.agentId, draftId, taken.n, scene, r.scene).catch((e) =>
      console.error("rewritten scene not kept:", e instanceof Error ? e.message : "unknown error"));
    return { ok: true, scene: r.scene, left: REWRITES_PER_DRAFT - taken.n };
  } catch (e) {
    console.error("prompt scene rewrite failed:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, error: "เขียนฉากใหม่ไม่สำเร็จ ลองใหม่อีกครั้งนะครับ", ...(left === undefined ? {} : { left }) };
  }
}

/** วาดภาพฉากนี้ใหม่: `scene` from 0; the drawing and the cut run after the answer */
export async function redrawPromptPicture(id: string, scene: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const viewer = await requireMember();
  if (!mayPromptStory(viewer)) return { ok: false, error: PROMPT_STORY_CLOSED };
  const closed = await closedFor(viewer, "prompt-story");
  if (closed) return { ok: false, error: closed };
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id) || typeof scene !== "number") return { ok: false, error: "ไม่พบวิดีโอนี้" };
  try {
    return await redrawPicture(viewer, id, scene, (job) => runLater(clipRedraw, job, { agentId: viewer.agentId }));
  } catch (e) {
    console.error("prompt story redraw not started:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, error: "วาดภาพใหม่ไม่สำเร็จ ลองใหม่อีกครั้งนะครับ" };
  }
}

export async function openFamily(id: string) {
  const viewer = await requireMember();
  if (!mayPromptStory(viewer) || typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id)) return null;
  return familyDraft(viewer.agentId, id);
}

export async function editFamily(
  id: string,
  revision: string,
  scenes: PromptScene[],
  advance: boolean,
): Promise<{ board: Board } | { error: string }> {
  const viewer = await requireMember();
  if (!mayPromptStory(viewer)) return { error: PROMPT_STORY_CLOSED };
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id)) return { error: "ไม่พบร่าง" };
  const conflict = { error: "ฉบับนี้เปลี่ยนไปแล้ว กรุณาเปิดฉบับล่าสุด" };
  const row = await familyDraft(viewer.agentId, id);
  if (!row || row.script.revision !== revision) return conflict;
  const next = updateBoard(row.script, row.brief, scenes, advance === true);
  if (typeof next === "string") return { error: next };
  next.revision = crypto.randomUUID();
  const creating=next.dynamic&&advance===true&&next.approved===1;
  if(creating&&(next.runs??0)>=3)return {error:"ออกแบบครบสามครั้งแล้ว กรุณาเขียนบทใหม่"};
  const directing = creating || (!next.dynamic && advance === true && next.approved === 2 && (next.runs ?? 0) < 2);
  if (directing) {
    const unavailable = (await closedFor(viewer, "prompt-story")) || (await passRefusal(viewer));
    if (unavailable) return { error: unavailable };
    next.runs = (next.runs ?? 0) + 1;
    if(creating)next.approved=0;
    next.warning = creating ? "กำลังออกแบบตัวละครและท่าทาง หากไม่ได้รับผลให้ลองอนุมัติบทอีกครั้ง" : "กำลังจัดช็อต หากยังไม่ได้รับผล สามารถจัดช็อตเองได้";
  } else if (!next.dynamic && advance === true && next.approved === 2) {
    next.warning = "จัดช็อตอัตโนมัติครบสองครั้งแล้ว ตรวจและปรับช็อตด้วยตนเอง";
  }
  // Reserve this revision before calling the director. A second tab cannot spend the same turn.
  if (!(await replaceFamily(viewer.agentId, id, revision, next))) return conflict;
  if (!directing) return { board: next };
  const result = { ...next, revision: crypto.randomUUID() };
  try {
    const ask=defaultAsk(next.scenes.length,"stage");
    if(creating){
      const scenes=await designStory(row.brief.brief,next.scenes,ask);
      Object.assign(result,{scenes,original:scenes,approved:1});
    }else{
      const directed=await direct(next.scenes,ask);
      Object.assign(result,mergeDirection(next,directed));
    }
    delete result.warning;
  } catch {
    result.warning = creating?"AI ส่งข้อมูลตัวละครหรือท่าทางไม่ครบ กดอนุมัติบทเพื่อลองอีกครั้ง":"ผู้กำกับจัดช็อตไม่สำเร็จ จึงคงช็อตสำรองไว้ กรุณาตรวจท่าทางและเวลาก่อนอนุมัติ";
  }
  if (!(await replaceFamily(viewer.agentId, id, next.revision, result))) return conflict;
  return { board: result };
}
