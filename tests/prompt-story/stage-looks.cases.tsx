import { createHash } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { StageSubtitle, stageContact, stagePill } from "@/lib/prompt-story/stage/chrome";
import { stageLayer } from "@/lib/prompt-story/stage/clip";
import { stageBody, type StageCtx } from "@/lib/prompt-story/stage/layouts";
import { HELP_NAMES, STAGE_HELPS, STAGE_TROUBLES, TROUBLE_NAMES, type PromptScene, type StageLayout, type StageLook } from "@/lib/prompt-story/types";
import type { StoryContext } from "@/lib/quote-video/story-motion";
import type { VideoSize } from "@/lib/quote-video/timeline";

/**
 * ละครตัวเส้น drawn with fixed inputs, one case a markup: every special kind in every size at four times in both airs,
 * every trouble and help in the kinds that draw them, the figure card, a plain scene, the agent's card, the pill, the
 * subtitle and whole layers. `look` is handed to every entry point when given; the round-1 markup of these cases
 * (taken before the looks existed, with no look) is fixtures/stage-dark-round1.json, and the dark look must match it.
 */

export const SIZE_LIST: VideoSize[] = ["portrait", "square", "landscape"];
export const DUR = 6;
export const HEADING: [string, string] = ["ป่วยเหมือนกัน", "ทำไมร้านไปต่อไม่เท่ากัน?"];
export const CONTACT = { name: "ภีรพัฒน์ ตัวอย่าง", phone: "081-234-5678", line: "@unitclub", more: "ตัวแทนประกันชีวิต\nใบอนุญาต 123456" };

/** one of each special kind, as round 1's tests draw them */
export const KINDS: Record<StageLayout["kind"], StageLayout> = {
  hook: { kind: "hook", lines: HEADING },
  split: { kind: "split", bad: "ไม่มีประกันสุขภาพ", good: "มีประกันสุขภาพ", trouble: "storm", troubleWord: "ป่วยหนัก", help: "umbrella", helpWord: "ประกันสุขภาพ" },
  number: { kind: "number", value: 500000, unit: "บาท", tag: "ค่าผ่าตัดหัวใจ", who: "ไม่มีประกันสุขภาพ", trouble: "bills" },
  rescue: { kind: "rescue", who: "มีประกันสุขภาพ", help: "shop", helpWord: "ร้านยังเปิด", ticks: ["ค่ารักษา ประกันจ่าย", "ร้านเปิดต่อได้"] },
  alone: { kind: "alone", who: "คนหาเงินคนเดียว", trouble: "hospital", troubleWord: "นอนโรงพยาบาล" },
  end: { kind: "end", lines: ["เพราะ", "ร่ม", "ต้องกาง ก่อนป่วย"] },
};

export const scene = (m: StageLayout | undefined, extra: Partial<PromptScene> = {}): PromptScene => ({ voice: "ทดสอบ เสียง", screen: "คำบนจอ", picture: "", ...(m ? { stage: m } : {}), ...extra });
const withLook = (look?: StageLook) => (look ? { look } : {});
const md = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

export const contextFor = (size: VideoSize, words = ["ถ้ามี", "ประกันสุขภาพ", "ค่ารักษา", "ประกันจ่าย"]): StoryContext => ({
  input: {} as StoryContext["input"], size, customer: "", narrator: "F", contact: CONTACT, crowd: [], faces: {}, words, voiceSec: 4,
});

/** every case's name and its markup, drawn in `look` (none: no look handed in) */
export function stageCases(look?: StageLook): [string, () => string][] {
  const L = withLook(look);
  const ctx = (size: VideoSize, extra: Partial<StageCtx> = {}): StageCtx => ({ size, dur: DUR, figure: null, heading: HEADING, ...L, ...extra });
  const out: [string, () => string][] = [];
  for (const [kind, m] of Object.entries(KINDS)) {
    for (const size of SIZE_LIST) {
      for (const t of [0.5, 2.6, 4.4, 5.8]) {
        for (const air of ["rain", "dust"] as const) out.push([`${kind} ${size} ${t} ${air}`, () => md(stageBody(scene(m), ctx(size, { clipT: t + 11, air }), t))]);
      }
    }
  }
  STAGE_TROUBLES.forEach((trouble, i) => {
    const help = STAGE_HELPS[i];
    const variants: StageLayout[] = [
      { kind: "split", bad: "ไม่มีประกัน", good: "มีประกัน", trouble, troubleWord: TROUBLE_NAMES[trouble].slice(0, 12), help, helpWord: HELP_NAMES[help] },
      { kind: "alone", who: "คนหาเงินคนเดียว", trouble, troubleWord: TROUBLE_NAMES[trouble].slice(0, 12) },
      { kind: "number", value: 1200 + i * 98000, unit: "บาท", tag: "ค่ารักษา", who: "ไม่มีประกัน", trouble },
      { kind: "rescue", who: "มีประกัน", help, helpWord: HELP_NAMES[help], ticks: ["ประกันจ่าย", "ครอบครัวสบาย"] },
    ];
    for (const m of variants) {
      for (const t of [2.6, 4.4]) out.push([`${m.kind} ${trouble}/${help} portrait ${t}`, () => md(stageBody(scene(m), ctx("portrait", { clipT: t, air: "rain" }), t))]);
    }
  });
  const lines = [{ text: "หญิง 35 ปี · ทุน 1 ล้าน", big: true }, { text: "เบี้ยปีละ 25,000 บาท" }, { text: "Life Protect ชำระเบี้ย 20 ปี" }];
  for (const size of ["portrait", "landscape"] as const) {
    for (const t of [0.5, 5.8]) out.push([`figure card ${size} ${t}`, () => md(stageBody(scene(KINDS.alone, { showFigure: true }), ctx(size, { figure: lines, air: "dust" }), t))]);
  }
  out.push(["plain scene portrait", () => md(stageBody(scene(undefined, { screen: "ป่วยหนักครั้งเดียว ร้านไปต่อได้ไหม" }), ctx("portrait", { air: "dust" }), 3))]);
  for (const size of SIZE_LIST) {
    for (const air of ["rain", "dust"] as const) {
      for (const t of [0.3, 3]) out.push([`contact ${size} ${air} ${t}`, () => md(stageContact({ contact: CONTACT, customer: "", narrator: "F", size, t, clipT: t + 30, air, ...L }))]);
    }
    out.push([`pill ${size}`, () => md(stagePill({ contact: CONTACT, size, ...L }))]);
    out.push([`pill ${size} no line`, () => md(stagePill({ contact: { name: "ก", phone: "081" }, size, ...L }))]);
    for (const t of [0.2, 1.6, 3.9]) out.push([`subtitle ${size} ${t}`, () => md(<StageSubtitle words={contextFor(size).words} voiceSec={4} size={size} t={t} {...L} />)]);
  }
  out.push(["contact customer photo", () => md(stageContact({ contact: { name: "ก", phone: "081", photo: "data:image/png;base64,AA" }, customer: "สมชาย", narrator: "M", size: "square", t: 3, ...L }))]);
  for (const rainy of [true, false]) {
    out.push([`layer end portrait ${rainy}`, () => md(stageLayer({ scene: scene(KINDS.end), c: contextFor("portrait"), t: 4.5, dur: 5, figure: null, heading: HEADING, rainy, clipT: 20, ...L }))]);
    out.push([`layer card landscape ${rainy}`, () => md(stageLayer({ scene: null, c: contextFor("landscape"), t: 3, dur: 5, figure: null, heading: HEADING, rainy, clipT: 40, ...L }))]);
    out.push([`layer split square ${rainy}`, () => md(stageLayer({ scene: scene(KINDS.split), c: contextFor("square"), t: 4, dur: 6, figure: null, heading: HEADING, rainy, clipT: 9, ...L }))]);
  }
  return out;
}

export const hashOf = (html: string) => createHash("sha256").update(html).digest("hex");
