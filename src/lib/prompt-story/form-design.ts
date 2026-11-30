import type { PromptDesign, PromptFormat, SceneCount, StageLook } from "./types";

/** the form's look choice: ละครตัวเส้น (ใหม่) is the default, โมชันกราฟิก another, หน้าตาเดิม is what every clip had before */
export type FormDesign = PromptDesign | "classic";

/** the remembered choice: "classic" and "motion" are kept, anything else stored is stage */
export function readDesign(stored: unknown): FormDesign {
  return stored === "classic" ? "classic" : stored === "motion" ? "motion" : "stage";
}

/** what the server is told: หน้าตาเดิม is an absent design */
export function designArg(d: FormDesign): PromptDesign | undefined {
  return d === "motion" || d === "stage" ? d : undefined;
}

/** the arguments of writePromptStory; stageLook is drawing-only (the script reads the same in both looks) and is not stored on the draft */
export function writeArgs(v: { brief: string; scenes: SceneCount; format: PromptFormat; figure: unknown; design: FormDesign; stageLook?: StageLook }) {
  const design = designArg(v.design);
  return {
    brief: v.brief, scenes: v.scenes, format: v.format, ...(v.figure ? { figure: v.figure } : {}), ...(design ? { design } : {}),
    ...(design === "stage" ? { stageLook: v.stageLook ?? "white" } : {}),
  };
}

/** the design's part of makePromptStory's arguments; the look of ละครตัวเส้น goes with stage only (it is drawing, not script) */
export function makeArgs(d: FormDesign, stageLook: StageLook = "white"): { design?: PromptDesign; stageLook?: StageLook } {
  const design = designArg(d);
  return design === "stage" ? { design, stageLook } : design ? { design } : {};
}

/** what a script was written from: the look of ละครตัวเส้น is not part of it, changing it needs no rewrite */
export interface WrittenFrom { brief: string; scenes: SceneCount; format: PromptFormat; design: FormDesign; figure: unknown }

/** the form changed since the script was written (the notice's test) */
export function isStale(written: WrittenFrom, now: WrittenFrom): boolean {
  return written.brief !== now.brief || written.scenes !== now.scenes || written.format !== now.format || written.design !== now.design
    || JSON.stringify(written.figure) !== JSON.stringify(now.figure);
}

/** the looks as the notices name them */
const LOOK_NAME: Record<FormDesign, string> = { stage: "ละครตัวเส้น", motion: "โมชันกราฟิก", classic: "หน้าตาเดิม" };

/**
 * the notice when the form changed after the script was written: the clip is made from the script, so a design
 * changed since names the look the clip will still be made in, and the one a rewrite would give
 */
export function staleWords(written: FormDesign, now: FormDesign): string {
  if (written !== now) return `บทนี้เขียนสำหรับ${LOOK_NAME[written]} คลิปจะทำเป็น${LOOK_NAME[written]} กด “เขียนใหม่” ถ้าจะใช้${LOOK_NAME[now]}`;
  return "แก้โจทย์หรือตัวเลือกหลังเขียนบทแล้ว คลิปจะทำจากบทนี้ กด “เขียนใหม่” ถ้าอยากให้เขียนตามที่แก้";
}
