import {transfers} from "./relay";
import {keyTime} from "./performance";
import { musicVolume } from "@/lib/quote-video/fx";
import { XFADE } from "@/lib/quote-video/timeline";
import { shotTimes, type ActShot, type PromptStoryInput, type StageTrouble } from "../types";
import { aboutRain, clipRainy, sceneAir, sceneShots } from "./air";
import { PROP_IN } from "./sets";
import { SHOT_BEATS, STAGE_BEATS } from "./sheet";

/**
 * ละครตัวเส้น's ambience (owner, 2026-11-29, spec "Sound"; rain only under the rain scenes, owner chose ข 2026-11-30): no
 * music. A soft rain bed under the scenes whose air is rain (air.ts), one span over each run of them; a loop for the
 * trouble of each scene that has one, over that scene; thunder at a storm's flash and a chime as a help arrives, on the
 * picture's clock (sheet.ts STAGE_BEATS, the beats the drawing moves by). The bed and the loops duck under the voice as
 * the music does, and come and go with their scenes through the joins. Each name is a file in remotion/sounds (made by
 * scripts/stage-sounds.sh), served as fx/<name>.mp3.
 *
 * Story shots (round 2, spec "Sound") sound on their own clock, each shot a share of its scene (types.ts shotTimes): the
 * hospital place plays the monitor's loop, a cloud the storm's with thunder at its strike, bills the paper's, the closed
 * sign the wind's, over their shot; an umbrella or a shield chimes as it starts to arrive; the rain bed lies under the
 * shots about rain. A span that starts or ends at a cut inside a scene comes and goes with the cut's fade.
 */

export const TROUBLE_LOOP: Record<StageTrouble, string> = {
  storm: "st-storm", hospital: "st-monitor", fire: "st-fire", bills: "st-paper", closed: "st-wind", cane: "st-clock",
};

export const RAIN = "st-rain";
export const THUNDER = { file: "st-thunder", volume: 0.6 } as const;
export const CHIME = { file: "st-chime", volume: 0.5 } as const;
/** every file the ambience can name */
export const STAGE_SOUND_FILES: string[] = [RAIN, THUNDER.file, CHIME.file, ...Object.values(TROUBLE_LOOP)];

/**
 * a sound under part of the clip, from and to in clip seconds; `cutFrom` / `cutTo` when that end is a cut between two
 * shots of one scene: the seconds its picture fades through the ground over either side of it, not through a join
 * (SHOT_BEATS.fadeSec, or half the shots beside the cut when that is less, as shots.tsx sceneShotAt fades it)
 */
export type StageSpan = { file: string; from: number; to: number; cutFrom?: number; cutTo?: number };
export type StageSoundPlan = {
  rain: StageSpan[];
  loops: StageSpan[];
  cues: { file: string; at: number; volume: number }[];
};

const r3 = (v: number) => Math.round(v * 1000) / 1000;
/** a cut's fade either side, between shots of `a` and `b` seconds: SHOT_BEATS.fadeSec, or half the shorter shot (shots.tsx sceneShotAt) */
const cutFade = (a: number, b: number) => Math.min(SHOT_BEATS.fadeSec, a / 2, b / 2);
const mid = ([a, b]: readonly [number, number]) => (a + b) / 2;

/** the loop each kind of story shot plays: the hospital place, and the props that are round 1's troubles */
function shotLoops(shot: ActShot): string[] {
  const out: string[] = [];
  if (shot.place === "hospital") out.push(TROUBLE_LOOP.hospital);
  for (const p of shot.props) {
    if (p.kind === "cloud") out.push(TROUBLE_LOOP.storm);
    if (p.kind === "bill") out.push(TROUBLE_LOOP.bills);
    if (p.kind === "closed") out.push(TROUBLE_LOOP.closed);
  }
  return [...new Set(out)];
}

/** a stretch of the clip that sounds one way: a whole scene, or one story shot of it; `cutFrom` / `cutTo` its cut's fade seconds when its end is a shot cut */
type Part = { from: number; to: number; cutFrom?: number; cutTo?: number; rain: boolean; loops: string[] };

/** lay `file` over a part: carry on the last span of it when the part follows straight on, else a new span */
function lay(spans: StageSpan[], file: string, part: Part, follows: boolean) {
  const last = [...spans].reverse().find((sp) => sp.file === file);
  if (last && follows) {
    last.to = part.to;
    if (part.cutTo) last.cutTo = part.cutTo;
    else delete last.cutTo;
    return;
  }
  spans.push({ file, from: part.from, to: part.to, ...(part.cutFrom ? { cutFrom: part.cutFrom } : {}), ...(part.cutTo ? { cutTo: part.cutTo } : {}) });
}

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
  let prev: Part | null = null;
  scenes.forEach(({ start, dur }, s) => {
    const scene = input.scenes[s] ?? null;
    const end = r3(start + dur);
    const shots = scene ? sceneShots(scene, figured) : null;
    const parts: Part[] = shots
      ? shotTimes(shots.length, dur, shots).map(({ at, dur: d }, i, times) => ({
          from: r3(start + at), to: i === shots.length - 1 ? end : r3(start + at + d),
          ...(i > 0 ? { cutFrom: cutFade(times[i - 1].dur, d) } : {}), ...(i < shots.length - 1 ? { cutTo: cutFade(d, times[i + 1].dur) } : {}),
          rain: aboutRain(shots[i]), loops: shotLoops(shots[i]),
        }))
      : [{ from: start, to: end, rain: sceneAir(scene, rainy, figured) === "rain", loops: [] }];
    // one span over consecutive rain scenes and shots, so the bed does not dip at their joins and cuts
    for (const part of parts) {
      if (part.rain) lay(rain, RAIN, part, Boolean(prev?.rain));
      for (const file of part.loops) lay(loops, file, part, Boolean(prev?.loops.includes(file)));
      prev = part;
    }
    if (shots) {
      shotTimes(shots.length, dur, shots).forEach(({ at, dur: d }, i) => {
        const when = (share: number) => r3(start + at + share * d);
        const beat = shots[i].family;
        const pose = beat?.pose;
        if (beat?.pose === "custom") {
          const p=beat.performance;
          const tracks=p.deliveries??[{item:p.item,relay:transfers(p)}];
          const paper=new Set<number>();
          for (const track of tracks) {
            if(!["book","envelope"].includes(track.item))continue;
            for(const h of track.relay)paper.add(when(keyTime(p,h.at/100,d)));
          }
          for(const at of [...paper].sort((a,b)=>a-b))cues.push({file:"st-paper",volume:0.12,at});
        }
        if (pose === "write" || pose === "notes") cues.push({ file: "st-paper", volume: 0.12, at: when(0.1) });
        if (pose === "stroke") cues.push({ ...CHIME, volume: 0.14, at: when(3.3 / 8) });
        for (const p of shots[i].props) {
          // thunder at the cloud's flash, the middle of its strike; the chime as an umbrella or a shield starts in
          if (p.kind === "cloud") cues.push({ ...THUNDER, at: when(mid(SHOT_BEATS.strike)) });
          if (p.kind === "umbrella" || p.kind === "shield") cues.push({ ...CHIME, at: when(PROP_IN[p.kind][0]) });
        }
      });
      return;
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
export function spanVolume(kind: "bed" | "loop", T: number, span: Pick<StageSpan, "from" | "to" | "cutFrom" | "cutTo">, scenes: { start: number; voiceSec: number }[], total: number): number {
  const half = XFADE / 2;
  // at a shot cut the picture comes up over the cut's fade after it and goes down over the fade before it, each capped
  // as the picture's is (cutFade, shots.tsx sceneShotAt)
  const rise = span.cutFrom ? ramp((T - span.from) / span.cutFrom) : span.from <= 0 ? 1 : ramp((T - span.from - half) / half);
  const fall = span.cutTo ? ramp((span.to - T) / span.cutTo) : span.to >= total ? 1 : ramp((span.to - half - T) / half);
  return Math.min(rise, fall) * stageVolume(kind, T, scenes, total);
}
