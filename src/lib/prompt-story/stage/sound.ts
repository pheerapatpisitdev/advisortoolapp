import { musicVolume } from "@/lib/quote-video/fx";
import { LEAD, XFADE } from "@/lib/quote-video/timeline";
import type { PromptStoryInput, StageTrouble } from "../types";
import { STAGE_BEATS } from "./sheet";

/**
 * ละครตัวเส้น's ambience (owner, 2026-11-29, spec "Sound"): no music. A soft rain bed under the whole clip; a loop for the
 * trouble of each scene that has one, over that scene; thunder when a storm strikes and a chime when a help arrives, at
 * the beats the drawing moves by (sheet.ts STAGE_BEATS), after the scene's LEAD. The bed and the loops duck under the
 * voice as the music does. Each name is a file in remotion/sounds (made by scripts/stage-sounds.sh), served as fx/<name>.mp3.
 */

export const TROUBLE_LOOP: Record<StageTrouble, string> = {
  storm: "st-storm", hospital: "st-monitor", fire: "st-fire", bills: "st-paper", closed: "st-wind", cane: "st-clock",
};

export const STAGE_BED = "st-rain";
const THUNDER = { file: "st-thunder", volume: 0.6 };
const CHIME = { file: "st-chime", volume: 0.5 };

export type StageSoundPlan = {
  bed: string;
  loops: { file: string; from: number; to: number }[];
  cues: { file: string; at: number; volume: number }[];
};

const r3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * the clip's sounds: `scenes` are the clip's planned scenes in order (the input's, then the agent's card, which has no
 * stage), each with its start and length in seconds; `total` the clip's length
 */
export function stageSounds(input: PromptStoryInput, scenes: { start: number; dur: number; voiceSec: number }[], total: number): StageSoundPlan {
  const loops: StageSoundPlan["loops"] = [];
  const cues: StageSoundPlan["cues"] = [];
  scenes.forEach(({ start, dur }, s) => {
    const m = input.scenes[s]?.stage;
    if (!m) return;
    const at = (share: number) => r3(start + LEAD + share * dur);
    if (m.kind === "split" || m.kind === "number" || m.kind === "alone") loops.push({ file: TROUBLE_LOOP[m.trouble], from: start, to: r3(start + dur) });
    // the number's storm is drawn already struck: only split and alone strike on the beat
    if (m.kind === "split" && m.trouble === "storm") cues.push({ ...THUNDER, at: at(STAGE_BEATS.split.strike[0]) });
    if (m.kind === "alone" && m.trouble === "storm") cues.push({ ...THUNDER, at: at(STAGE_BEATS.alone.strike[0]) });
    if (m.kind === "split") cues.push({ ...CHIME, at: at(STAGE_BEATS.split.helpIn[0]) });
    if (m.kind === "rescue") cues.push({ ...CHIME, at: at(STAGE_BEATS.rescue.lightUp[0]) });
  });
  return { bed: STAGE_BED, loops, cues: cues.filter((c) => c.at < total).sort((a, b) => a.at - b.at) };
}

/** musicVolume peaks at 0.3; the bed at 0.12 and a loop at 0.18 */
const PEAK = { bed: 0.12, loop: 0.18 } as const;
const MUSIC_PEAK = 0.3;

/** how loud the bed or a loop is at clip time T: musicVolume's shape (in over the first second, down under the voice, out over the end), scaled */
export function stageVolume(kind: "bed" | "loop", T: number, scenes: { start: number; voiceSec: number }[], total: number): number {
  return (musicVolume(T, scenes, total) * PEAK[kind]) / MUSIC_PEAK;
}

const ramp = (x: number) => Math.max(0, Math.min(1, x));

/**
 * a trouble's loop at clip time T: stageVolume's, faded with its scene through the black of the joins (clip.tsx
 * stageJoin) — in over the join's length from the scene's start, out over the first half of the join that ends it,
 * as the outgoing scene goes dark
 */
export function loopVolume(T: number, loop: { from: number; to: number }, scenes: { start: number; voiceSec: number }[], total: number): number {
  const half = XFADE / 2;
  const edge = Math.min(ramp((T - loop.from) / XFADE), ramp((loop.to - half - T) / half));
  return edge * stageVolume("loop", T, scenes, total);
}
