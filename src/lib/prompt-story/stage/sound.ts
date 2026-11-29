import { musicVolume } from "@/lib/quote-video/fx";
import { XFADE } from "@/lib/quote-video/timeline";
import type { PromptStoryInput, StageTrouble } from "../types";
import { clipRainy, sceneAir } from "./air";
import { STAGE_BEATS } from "./sheet";

/**
 * ละครตัวเส้น's ambience (owner, 2026-11-29, spec "Sound"; rain only under the rain scenes, owner chose ข 2026-11-30): no
 * music. A soft rain bed under the scenes whose air is rain (air.ts), one span over each run of them; a loop for the
 * trouble of each scene that has one, over that scene; thunder at a storm's flash and a chime as a help arrives, on the
 * picture's clock (sheet.ts STAGE_BEATS, the beats the drawing moves by). The bed and the loops duck under the voice as
 * the music does, and come and go with their scenes through the joins. Each name is a file in remotion/sounds (made by
 * scripts/stage-sounds.sh), served as fx/<name>.mp3.
 */

export const TROUBLE_LOOP: Record<StageTrouble, string> = {
  storm: "st-storm", hospital: "st-monitor", fire: "st-fire", bills: "st-paper", closed: "st-wind", cane: "st-clock",
};

export const RAIN = "st-rain";
export const THUNDER = { file: "st-thunder", volume: 0.6 } as const;
export const CHIME = { file: "st-chime", volume: 0.5 } as const;
/** every file the ambience can name */
export const STAGE_SOUND_FILES: string[] = [RAIN, THUNDER.file, CHIME.file, ...Object.values(TROUBLE_LOOP)];

/** a sound under part of the clip, from and to in clip seconds */
export type StageSpan = { file: string; from: number; to: number };
export type StageSoundPlan = {
  rain: StageSpan[];
  loops: StageSpan[];
  cues: { file: string; at: number; volume: number }[];
};

const r3 = (v: number) => Math.round(v * 1000) / 1000;
const mid = ([a, b]: readonly [number, number]) => (a + b) / 2;

/**
 * the clip's sounds: `scenes` are the clip's planned scenes in order (the input's, then the agent's card, which has no
 * stage), each with its start and length in seconds; `total` the clip's length
 */
export function stageSounds(input: PromptStoryInput, scenes: { start: number; dur: number; voiceSec: number }[], total: number): StageSoundPlan {
  const figured = Boolean(input.figure);
  const rainy = clipRainy(input.scenes, figured);
  const rain: StageSpan[] = [];
  const loops: StageSpan[] = [];
  const cues: StageSoundPlan["cues"] = [];
  scenes.forEach(({ start, dur }, s) => {
    const scene = input.scenes[s] ?? null;
    const end = r3(start + dur);
    if (sceneAir(scene, rainy, figured) === "rain") {
      // one span over consecutive rain scenes, so the bed does not dip at their joins
      const last = rain[rain.length - 1];
      if (last && s > 0 && sceneAir(input.scenes[s - 1] ?? null, rainy, figured) === "rain") last.to = end;
      else rain.push({ file: RAIN, from: start, to: end });
    }
    // under the premium card the layout is not drawn: no loop, no cues
    const m = scene?.showFigure && figured ? undefined : scene?.stage;
    if (!m) return;
    const at = (share: number) => r3(start + share * dur);
    if (m.kind === "split" || m.kind === "number" || m.kind === "alone") loops.push({ file: TROUBLE_LOOP[m.trouble], from: start, to: end });
    // thunder at the flash's peak, the middle of the strike; the number's storm is drawn already struck, so it has none
    if (m.kind === "split" && m.trouble === "storm") cues.push({ ...THUNDER, at: at(mid(STAGE_BEATS.split.strike)) });
    if (m.kind === "alone" && m.trouble === "storm") cues.push({ ...THUNDER, at: at(mid(STAGE_BEATS.alone.strike)) });
    // the chime as the help starts to arrive
    if (m.kind === "split") cues.push({ ...CHIME, at: at(STAGE_BEATS.split.helpIn[0]) });
    if (m.kind === "rescue") cues.push({ ...CHIME, at: at(STAGE_BEATS.rescue.lightUp[0]) });
  });
  return { rain, loops, cues: cues.filter((c) => c.at < total).sort((a, b) => a.at - b.at) };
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
 * the rain bed over a span, or a trouble's loop, at clip time T: stageVolume's, coming and going with its scenes as their
 * pictures do through the black of the joins (clip.tsx stageJoin) — rising from HALF into the join that opens it, as the
 * incoming picture starts to show, and gone by the middle of the join that ends it, as the outgoing one goes dark. A span
 * from the clip's start or to its end has no join there: the clip's own fades (musicVolume's) carry it.
 */
export function spanVolume(kind: "bed" | "loop", T: number, span: { from: number; to: number }, scenes: { start: number; voiceSec: number }[], total: number): number {
  const half = XFADE / 2;
  const rise = span.from <= 0 ? 1 : ramp((T - span.from - half) / half);
  const fall = span.to >= total ? 1 : ramp((span.to - half - T) / half);
  return Math.min(rise, fall) * stageVolume(kind, T, scenes, total);
}
