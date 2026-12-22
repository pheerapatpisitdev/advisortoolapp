import type { JSX } from "react";
import { shotTimes, type ActShot, type PromptScene, type StageAction, type StageActor, type StageProp, type StagePropKind } from "../types";
import { clamp, ease, inout, r2 } from "../motion/ease";
import { fitSize, letters } from "../motion/fit";
import { Cone, KANIT_LETTER, Pill, Rain, Words, type ConeTone, type Light, type Shelter } from "./pieces";
import { actionPose, mixPose, POSES, Rig, rigPoints, walkPose, type Pose } from "./rig";
import { Place, placeBlocks, PLACE_MARKS, placeSpots, placeWords, Prop, propArrival, propShelter, Seat } from "./sets";
import { LOWER, SHEET, SHOT_BEATS, UPPER, WHOLE, type StageBand } from "./sheet";
import { shotAir, type StageAir } from "./air";
import { stagePalette, type StagePalette } from "./palette";
import type { StageCtx } from "./layouts";

/**
 * ละครตัวเส้น round 2's story shot (owner, 2026-11-30, spec "Model"; the storyboard mockup's five SHOTS): a place, one
 * or two acting figures at its marks, up to two props, a camera and a heading, drawn on the 540 × 600 sheet as a pure
 * function of the shot's share `u` (0 → 1) and its time `t` in seconds. A scene of story shots splits its length
 * equally among its 1–3 shots (types.ts shotTimes) and fades through the ground for SHOT_BEATS.fadeSec either side of
 * each cut (sceneShotAt). The system composes every shot; the writer only names its parts.
 *
 * How a shot is laid out (shotPlan, the geometry the drawing and the tests read):
 * - the bands: one whole stage, or for `split` the upper and lower stages (sheet.ts UPPER, LOWER), the place drawn in
 *   each, actor 1 and props[0] above, actor 2 (or actor 1 again) and props[1] below. A split band's content is drawn
 *   SPLIT_K the size about the middle of its ground, so a figure, its prop and its pill fit the short band;
 * - actors stand at the place's marks (sets.tsx PLACE_MARKS), facing each other when two; a walker or runner comes in
 *   from the sheet's edge behind it and reaches its mark at SHOT_BEATS.walkIn (in a look with spotlights the light waits
 *   at the mark and the walker walks into it; the white look's shadow keeps under its feet); a sitter takes the office chair or a
 *   stool, a lier the hospital bed; two actors are pushed apart until their boxes clear;
 * - props: a box in a carrier's hands (carry, or a walker with no other pose to take), a phone in a caller's hand, a
 *   heart by the hurting actor's head, an umbrella over a figure (or open beside one who points at it), a closed sign
 *   in a shop's window (the shop drawn shut without its own ปิด); every other prop takes the first of its spots that
 *   clears the heading, the pills, the set's words, the actors and the other prop inside its band, and keeps off the
 *   set's furniture where it can (the best spot when none is clear);
 * - the words: the heading [small, big] at the sheet's top, never zoomed, and each actor's label in a pill at its band's
 *   top (left for the left one, right for the right one; a split band's on whichever side its prop leaves free);
 * - the camera over the action (never the heading or the pills): `wide` holds; `zoomIn` grows 1 → 1.35 about the first
 *   actor's feet; `zoomOut` settles 1.25 → 1 about the cast's middle; `follow` holds 1.15 and pans with a walking first
 *   actor; `split` holds. A camera zooms no further than keeps every prop's and set's word inside the sheet and the
 *   whole action under the heading and the pills, and slides (never jumps) to keep them there; under a moving camera
 *   the action is clipped below the heading, so nothing it carries (a falling bill, the rain) crosses it.
 */

type P2 = [number, number];
export type Box = { x0: number; y0: number; x1: number; y1: number };
const bx = (x0: number, y0: number, x1: number, y1: number): Box => ({ x0, y0, x1, y1 });
const moved = (b: Box, [x, y]: P2): Box => bx(b.x0 + x, b.y0 + y, b.x1 + x, b.y1 + y);
const grow = (b: Box, d: number): Box => bx(b.x0 - d, b.y0 - d, b.x1 + d, b.y1 + d);
const union = (bs: Box[]): Box => bx(Math.min(...bs.map((b) => b.x0)), Math.min(...bs.map((b) => b.y0)), Math.max(...bs.map((b) => b.x1)), Math.max(...bs.map((b) => b.y1)));
const meet = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const ramp = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
/** a zoom to the ten-thousandth, so the camera glides rather than steps */
const r4 = (n: number) => Math.round(n * 10000) / 10000;

const W = SHEET.w;
const H = SHEET.h;
const MID = W / 2;
/** how near the sheet's edge a word may come (Words keeps a line 4 inside) */
const EDGE = 3;
/** a split band's content scale */
export const SPLIT_K = 0.8;
/** the cameras' furthest zooms */
export const ZOOM = { in: 1.35, out: 1.25, follow: 1.15 } as const;

/* ---------------------------------------------------------------- the clock of a scene of shots */

/**
 * which of a scene's shots shows at scene time `t`, its share `u`, its start `at` and length `dur`, and `fade`: 0 at a
 * cut between two of them, back to 1 SHOT_BEATS.fadeSec either side, or half the shorter shot beside it when that is
 * less (a scene of one shot never fades)
 */
export function sceneShotAt(scene: PromptScene, dur: number, t: number): { index: number; u: number; fade: number; at: number; dur: number } {
  const n = Math.max(1, scene.shots?.length ?? 1);
  const times = shotTimes(n, dur, scene.shots);
  let index = 0;
  for (let i = 1; i < n; i++) if (t >= times[i].at) index = i;
  const { at, dur: d } = times[index];
  let fade = 1;
  // each cut's fade is at most half the shorter shot beside it, so a short shot still comes up to full between its cuts
  for (let i = 1; i < n; i++) fade = Math.min(fade, clamp(Math.abs(t - times[i].at) / Math.min(SHOT_BEATS.fadeSec, times[i - 1].dur / 2, times[i].dur / 2)));
  return { index, u: d > 0 ? clamp((t - at) / d) : 1, fade, at, dur: d };
}

/* ---------------------------------------------------------------- the heading and the pills */

/** the heading's two lines as round 1's Heading sets them: the small one at y 30, the big gold one at y 72 */
const HEAD = { small: { y: 30, size: 26, width: 440 }, big: { y: 72, size: 44, width: 490 } } as const;
type Line = { text: string; y: number; fs: number; width: number; big: boolean };
function headLines(words?: [string, string]): Line[] {
  if (!words) return [];
  const out: Line[] = [];
  if (words[0]) out.push({ text: words[0], y: HEAD.small.y, fs: fitSize(words[0], HEAD.small.width, HEAD.small.size, KANIT_LETTER), width: HEAD.small.width, big: false });
  if (words[1]) out.push({ text: words[1], y: HEAD.big.y, fs: fitSize(words[1], HEAD.big.width, HEAD.big.size, KANIT_LETTER), width: HEAD.big.width, big: true });
  return out;
}
const lineBox = (l: Line): Box => {
  const half = (letters(l.text) * KANIT_LETTER * l.fs) / 2;
  return bx(MID - half, l.y - l.fs / 2, MID + half, l.y + l.fs / 2);
};

/** a label's pill (pieces.tsx Pill): its type size, height, and how far in from the sheet's edge it sits */
const PILL = { fs: 20, h: 34, edge: 46 };
const pillWidth = (text: string) => Math.ceil(letters(text) * KANIT_LETTER * PILL.fs) + 30;
/** a pill's middle: a whole stage's sits as round 1's do; a split band's just under its top */
const pillY = (band: StageBand, split: boolean) => band.y0 + (split ? 20 : 33);

/* ---------------------------------------------------------------- the actors */

const HURT: ReadonlySet<StageAction> = new Set(["clutch", "kneel", "lie", "cry", "sad"]);
/** what an actor ends the shot doing */
const lastAct = (a: StageActor) => a.then ?? a.action;
const hurts = (a: StageActor) => HURT.has(lastAct(a));
const moves = (x: StageAction) => x === "walk" || x === "run";
const does = (a: StageActor, x: StageAction) => a.action === x || a.then === x;
/** a light's meaning for an actor: danger for one who hurts, gold for one who cheers */
const toneOf = (a: StageActor): ConeTone => (hurts(a) ? "red" : lastAct(a) === "cheer" ? "gold" : "white");

type ActorSpot = {
  actor: StageActor;
  /** where it stands once there, in its band's units */
  mark: number;
  ground: number;
  face: 1 | -1;
  /** a walker's start, off the sheet's edge behind it */
  from: number | null;
  /** fixed to the office chair or the hospital bed (never pushed aside) */
  fixed: boolean;
  stool: boolean;
  carrier: boolean;
  caller: boolean;
};

/** an actor's pose at share u, time t: a walker cycles until its mark, then settles into its `then` (or carry, or stand) */
function poseAt(a: ActorSpot, u: number, t: number): Pose {
  const { actor } = a;
  if (!moves(actor.action)) return actionPose(actor.action, actor.then, u, t);
  let p = walkPose(t, actor.action === "run");
  // walking while carrying: the legs walk, the arms hold the box
  if (a.carrier) p = { ...p, tilt: POSES.carry.tilt, head: POSES.carry.head, la: POSES.carry.la, ra: POSES.carry.ra };
  const k = inout(clamp((u - SHOT_BEATS.walkIn) / SHOT_BEATS.settle));
  if (k <= 0) return p;
  return mixPose(p, actionPose(actor.then ?? (a.carrier ? "carry" : "stand"), undefined, u, t), k);
}
const xAt = (a: ActorSpot, u: number) => (a.from === null ? a.mark : a.from + (a.mark - a.from) * clamp(u / SHOT_BEATS.walkIn));

const SAMPLE_T = [0, 0.11, 0.23, 0.34, 0.46, 0.57, 0.69, 0.8];
/** the shares an actor's box is sampled at: a walker's once it is at its mark (and one stride on the way) */
const samplesU = (a: ActorSpot) => (a.from === null ? [0, 0.2, 0.4, 0.55, 0.7, 0.85, 1] : [0.5, 0.75, 0.8, 0.85, 0.9, 1]);
/** the line's half width and a little: what a box keeps round the joints */
const LINE_PAD = 4;

/** what actorExtent and headOf found, by what they depend on (never the time): a shot's frames ask the same every frame */
const EXTENTS = new Map<string, { box: Box; heldBox: Box | null }>();
const HEADS = new Map<string, P2>();
const extentKey = (a: ActorSpot) => JSON.stringify([a.actor.action, a.actor.then ?? "", a.face, a.from !== null, a.carrier, a.caller]);
/** a cache that never grows past a few shots' worth */
function remember<T>(m: Map<string, T>, key: string, make: () => T): T {
  const hit = m.get(key);
  if (hit) return hit;
  if (m.size > 400) m.clear();
  const v = make();
  m.set(key, v);
  return v;
}

/** an actor's box about its mark and ground (x 0, ground 0) over the whole shot, and its held prop's middle at each sample */
function actorExtent(a: ActorSpot): { box: Box; heldBox: Box | null } {
  return remember(EXTENTS, extentKey(a), () => measureActor(a));
}
function measureActor(a: ActorSpot): { box: Box; heldBox: Box | null } {
  const pts: P2[] = [];
  const held: Box[] = [];
  for (const u of samplesU(a)) {
    for (const t of SAMPLE_T) {
      const p = rigPoints({ x: 0, ground: 0, s: 1, face: a.face, pose: poseAt(a, u, t) });
      const r = p.headR + LINE_PAD;
      pts.push([p.head[0] - r, p.head[1] - r], [p.head[0] + r, p.head[1] + r]);
      for (const q of [p.hand, p.hand2, p.hip, p.chest, ...p.low]) pts.push([q[0] - LINE_PAD, q[1] - LINE_PAD], [q[0] + LINE_PAD, q[1] + LINE_PAD]);
      if (a.carrier) held.push(moved(PROP_BOX.box, boxAt(p.hand, p.hand2)));
      if (a.caller) held.push(moved(PROP_BOX.phone, phoneAt(p.hand, a.face)));
    }
  }
  const box = bx(Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1])));
  return { box, heldBox: held.length ? union(held) : null };
}
/** a carried box between the hands, a little up; a phone at the hand by the ear, a little ahead */
const boxAt = (h: P2, h2: P2): P2 => [(h[0] + h2[0]) / 2, (h[1] + h2[1]) / 2 - 8];
const phoneAt = (h: P2, face: number): P2 => [h[0] + 6 * face, h[1] - 4];

/* ---------------------------------------------------------------- the props */

/** each prop's drawing about its middle (sets.tsx), arrival moves included: what it covers */
const PROP_BOX: Record<Exclude<StagePropKind, "number" | "closed">, Box> = {
  box: bx(-24, -44, 24, 20),
  bill: bx(-44, -50, 44, 82),
  phone: bx(-17, -28, 42, 40),
  umbrella: bx(-96, -45, 96, 122),
  shield: bx(-72, -65, 72, 135),
  money: bx(-72, -38, 80, 36),
  cloud: bx(-86, -52, 98, 42),
  heart: bx(-34, -62, 60, 22),
};
/** the closed sign's board width for its word (sets.tsx SIGN) */
const signWidth = (word: string) => clamp(Math.ceil(letters(word) * KANIT_LETTER * 24) + 32, 96, 170);
/** the big number's half width and its line, and its unit's under it (sets.tsx PROPS.number) */
function numberHalf(prop: StageProp): number {
  const n = (prop.value ?? 0).toLocaleString("en-US");
  const fs = fitSize(n, 460, 72, KANIT_LETTER);
  const unit = prop.unit ? (letters(prop.unit) * KANIT_LETTER * fitSize(prop.unit, 300, 28, KANIT_LETTER)) / 2 : 0;
  return Math.max((letters(n) * KANIT_LETTER * fs) / 2, unit);
}
function propBox(prop: StageProp): Box {
  if (prop.kind === "number") {
    const h = numberHalf(prop);
    return bx(-h - 2, -38, h + 2, 68);
  }
  if (prop.kind === "closed") {
    const w = signWidth(prop.word || "ปิด") / 2 + 18;
    return bx(-w, -52, w, 30);
  }
  return PROP_BOX[prop.kind];
}
/** where a prop's words are about its middle, once it has come (null: it writes none) */
function wordBox(prop: StageProp, p: number): Box | null {
  const k = ease(clamp(p));
  switch (prop.kind) {
    case "number": {
      const h = numberHalf(prop);
      return bx(-h, -36, h, prop.unit ? 66 : 36);
    }
    case "umbrella": {
      if (!prop.word || p <= 0.7) return null;
      const fs = fitSize(prop.word, 144, 20, KANIT_LETTER);
      const h = (letters(prop.word) * KANIT_LETTER * fs) / 2;
      return bx(-h, 13 - fs / 2, h, 13 + fs / 2);
    }
    case "shield":
      return prop.word ? moved(bx(-66, -12, 66, 12), [0, -1 + 70 * (1 - k)]) : null;
    case "closed": {
      // the board swings about its nail: its word reaches a little either way
      const w = signWidth(prop.word || "ปิด") / 2 + 16;
      return moved(bx(-w, -16, w, 18), [0, -22 * (1 - k)]);
    }
    case "cloud":
      return prop.word ? bx(-70, 4, 82, 32) : null;
    case "bill":
      return moved(bx(-36, 6, 6, 40), [0, 30 * (1 - k)]);
    case "money":
      return bx(-30, -36, 6, -8);
    default:
      return null;
  }
}

type PropSpot = {
  prop: StageProp;
  /** its middle as placed, in its band's units */
  at: P2;
  /** in hands (box), at the hand (phone), by the head (heart) of `owner`, which then moves it */
  held: "hands" | "hand" | "head" | null;
  owner: number | null;
  /** where it sits by its owner's head */
  off: P2;
  /** what it covers, in its band's units, and what it must not cover (an umbrella over a figure: its canopy) */
  rel: Box;
  hit: Box;
};

/* ---------------------------------------------------------------- the bands */

type Slot = { band: StageBand; k: number; split: boolean; cast: StageActor[]; props: StageProp[] };
function slotsOf(shot: ActShot): Slot[] {
  const cast = shot.cast.slice(0, 2);
  const props = shot.props.slice(0, 2);
  if (shot.camera !== "split") return [{ band: WHOLE, k: 1, split: false, cast, props }];
  return [
    { band: UPPER, k: SPLIT_K, split: true, cast: [cast[0]], props: props.slice(0, 1) },
    { band: LOWER, k: SPLIT_K, split: true, cast: [cast[1] ?? cast[0]], props: props.slice(1, 2) },
  ];
}
/** a band's units on the sheet: scaled k about the middle of its ground */
const toSheet = (s: Slot, [x, y]: P2): P2 => [MID + (x - MID) * s.k, s.band.ground + (y - s.band.ground) * s.k];
const toBand = (s: Slot, [x, y]: P2): P2 => [MID + (x - MID) / s.k, s.band.ground + (y - s.band.ground) / s.k];
const boxOnSheet = (s: Slot, b: Box): Box => {
  const [x0, y0] = toSheet(s, [b.x0, b.y0]);
  const [x1, y1] = toSheet(s, [b.x1, b.y1]);
  return bx(x0, y0, x1, y1);
};
/** the band in its own units, its ground where it is */
const localBand = (s: Slot): StageBand => ({ y0: toBand(s, [0, s.band.y0])[1], y1: toBand(s, [0, s.band.y1])[1], ground: s.band.ground });

/** the actors of a band at their marks, seated or abed, facing, carrying and calling as the props ask */
function placeActors(shot: ActShot, s: Slot): ActorSpot[] {
  const g = s.band.ground;
  const n = s.cast.length;
  const marks = n === 1 ? [PLACE_MARKS[shot.place].one] : [...PLACE_MARKS[shot.place].two];
  const spots = placeSpots(shot.place, s.band);
  let bed = false;
  let chair = false;
  const out: ActorSpot[] = s.cast.map((actor, i) => {
    const a: ActorSpot = { actor, mark: marks[i], ground: g, face: n === 2 ? (i === 0 ? 1 : -1) : shot.place === "hospital" ? -1 : 1, from: null, fixed: false, stool: false, carrier: false, caller: false };
    if (spots.bed && actor.action === "lie" && !bed) {
      bed = a.fixed = true;
      a.mark = spots.bed.x;
      a.ground = spots.bed.top;
      a.face = 1;
    } else if (does(actor, "sit")) {
      if (spots.seat && !chair) {
        chair = a.fixed = true;
        a.mark = spots.seat[0];
        a.face = 1;
      } else a.stool = true;
    }
    return a;
  });
  // beside one in the bed or the chair, the other stands at the mark further from them, facing them
  if (n === 2) {
    const f = out.findIndex((a) => a.fixed);
    const o = out[1 - f];
    if (f >= 0 && !o.fixed) {
      const [m0, m1] = PLACE_MARKS[shot.place].two;
      o.mark = Math.abs(m0 - out[f].mark) > Math.abs(m1 - out[f].mark) ? m0 : m1;
      o.face = o.mark < out[f].mark ? 1 : -1;
    }
  }
  // a walker comes in from beyond the sheet's edge behind it
  for (const a of out) if (moves(a.actor.action)) a.from = toBand(s, [a.face > 0 ? -WALK_OFF : W + WALK_OFF, 0])[0];
  const has = (kind: StagePropKind) => s.props.some((p) => p.kind === kind);
  if (has("box")) {
    const c = out.find((a) => does(a.actor, "carry")) ?? out.find((a) => moves(a.actor.action) && (!a.actor.then || a.actor.then === "carry"));
    if (c) c.carrier = true;
  }
  if (has("phone")) {
    const c = out.find((a) => does(a.actor, "phone"));
    if (c) c.caller = true;
  }
  return out;
}

/** how far beyond the sheet's edge a walker starts */
const WALK_OFF = 60;
/** the gap two actors keep */
const APART = 10;

/** push two actors apart until their boxes clear (a fixed one stays), each kept inside the sheet */
function separate(s: Slot, actors: ActorSpot[], rel: Box[]) {
  const lo = (i: number) => toBand(s, [EDGE + 2, 0])[0] - rel[i].x0;
  const hi = (i: number) => toBand(s, [W - EDGE - 2, 0])[0] - rel[i].x1;
  actors.forEach((a, i) => {
    if (!a.fixed) a.mark = clamp(a.mark, lo(i), Math.max(lo(i), hi(i)));
  });
  if (actors.length < 2) return;
  const [l, r] = actors[0].mark <= actors[1].mark ? [0, 1] : [1, 0];
  const need = () => actors[l].mark + rel[l].x1 + APART - (actors[r].mark + rel[r].x0);
  let d = need();
  if (d <= 0) return;
  const L = actors[l];
  const R = actors[r];
  if (!L.fixed && !R.fixed) {
    L.mark = Math.max(lo(l), L.mark - d / 2);
    d = need();
    R.mark = Math.min(hi(r), R.mark + d);
    d = need();
    if (d > 0) L.mark = Math.max(lo(l), L.mark - d);
  } else if (!R.fixed) {
    R.mark = Math.min(hi(r), R.mark + d);
    d = need();
    if (d > 0 && !L.fixed) L.mark -= d;
  } else if (!L.fixed) L.mark = Math.max(lo(l), L.mark - d);
}

type Pill = { text: string; x: number; y: number; red: boolean; box: Box };
const pillAt = (text: string, side: "left" | "right", y: number, red: boolean): Pill => {
  const w = pillWidth(text);
  const x = side === "left" ? PILL.edge : W - PILL.edge - w;
  return { text, x, y, red, box: bx(x, y - PILL.h / 2, x + w, y + PILL.h / 2) };
};

export type BandPlan = {
  /** the band on the sheet, and in its own units (its content drawn k the size about the middle of its ground) */
  band: StageBand;
  local: StageBand;
  k: number;
  /** each actor: where it is now (x), its mark, ground, facing, pose, and what it covers over the shot */
  actors: { actor: StageActor; x: number; mark: number; ground: number; face: 1 | -1; pose: Pose; stool: boolean; box: Box }[];
  /** each prop: where it is now, how far it has come, what it covers over the shot and what it keeps clear of the rest */
  props: { prop: StageProp; at: P2; p: number; held: boolean; box: Box; hit: Box }[];
  pills: Pill[];
  /** a shop shut by its closed sign: how shut, 0 → 1 */
  shut: number;
};
export type ShotPlan = {
  bands: BandPlan[];
  heading: Line[];
  /** the camera over the action: a point p of the action lands at p·s + (tx, ty) */
  camera: { s: number; tx: number; ty: number };
  /** what the action covers on the sheet once the camera has moved it, and the line it keeps under */
  action: Box[];
  ceiling: number;
};

/** how near under the heading's foot, and under the pills, the action may come */
const UNDER_HEAD = 8;
const UNDER_PILL = 6;

/**
 * the shot's geometry at share u, time t: the bands with their actors (at their places now), props (where they are now)
 * and pills, the heading, the camera, and the action's boxes on the sheet
 */
export function shotPlan(shot: ActShot, u: number, t: number): ShotPlan {
  const heading = headLines(shot.words);
  const headFoot = heading.length ? Math.max(...heading.map((l) => lineBox(l).y1)) : 0;
  const slots = slotsOf(shot);
  const split = slots.length > 1;
  const headBoxes = heading.map(lineBox);
  /** the action keeps under the heading, and on a whole stage under its pills too */
  const anyLabel = shot.cast.some((a) => a.label);
  const ceiling = Math.max(heading.length ? headFoot + UNDER_HEAD : EDGE, !split && anyLabel ? pillY(WHOLE, false) + PILL.h / 2 + UNDER_PILL : 0);

  const bands = slots.map((s) => planBand(shot, s, u, t, ceiling, headBoxes));
  const words: Box[] = [];
  const action: Box[] = [];
  const wordsFinal: Box[] = [];
  bands.forEach(({ slot, actors, props, placeWordBoxes }) => {
    for (const a of actors) action.push(a.boxSheet);
    for (const p of props) {
      action.push(p.boxSheet);
      const w = p.spot.prop.kind === "cloud" ? cloudWord(p.spot.prop, p.at, p.p) : wordBox(p.spot.prop, p.p);
      if (w && p.p > 0) words.push(boxOnSheet(slot, p.spot.prop.kind === "cloud" ? w : moved(w, p.at)));
      const wf = wordBox(p.spot.prop, 1);
      if (wf) wordsFinal.push(boxOnSheet(slot, moved(wf, p.spot.at)));
    }
    words.push(...placeWordBoxes);
    wordsFinal.push(...placeWordBoxes);
  });

  const cam = cameraAt(shot, u, bands, { words, wordsFinal, action, ceiling });
  const onCam = (b: Box): Box => bx(b.x0 * cam.s + cam.tx, b.y0 * cam.s + cam.ty, b.x1 * cam.s + cam.tx, b.y1 * cam.s + cam.ty);
  return {
    heading,
    ceiling,
    camera: cam,
    action: action.map(onCam),
    bands: bands.map(({ slot, actors, props, pills, shut }) => ({
      band: slot.band,
      local: localBand(slot),
      k: slot.k,
      shut,
      pills,
      actors: actors.map((a) => ({ actor: a.spot.actor, x: a.x, mark: a.spot.mark, ground: a.spot.ground, face: a.spot.face, pose: a.pose, stool: a.spot.stool, box: a.boxSheet })),
      props: props.map((p) => ({ prop: p.spot.prop, at: p.at, p: p.p, held: p.spot.held !== null, box: p.boxSheet, hit: p.hitSheet })),
    })),
  };
}

/**
 * a cloud's word where it is now, in its band's units: it drifts in with the cloud from 284 to the left of its spot
 * (pieces.tsx Trouble "storm") and Words keeps it on the sheet
 */
function cloudWord(prop: StageProp, at: P2, p: number): Box | null {
  if (!prop.word) return null;
  const fs = fitSize(prop.word, 150, 24, KANIT_LETTER);
  const half = (letters(prop.word) * KANIT_LETTER * fs) / 2;
  const x = clamp(at[0] - 284 * (1 - ease(clamp(p))) + 6, half + 4, W - half - 4);
  const y = at[1] + 18;
  return bx(x - half, y - fs / 2, x + half, y + fs / 2);
}

type BandWork = {
  slot: Slot;
  actors: { spot: ActorSpot; x: number; pose: Pose; boxSheet: Box }[];
  props: { spot: PropSpot; at: P2; p: number; boxSheet: Box; hitSheet: Box }[];
  pills: Pill[];
  placeWordBoxes: Box[];
  shut: number;
};

/** one band: its actors placed and apart, its pills, its props in their spots, and where each is now */
function planBand(shot: ActShot, s: Slot, u: number, t: number, ceiling: number, headBoxes: Box[]): BandWork {
  const actors = placeActors(shot, s);
  let ext = actors.map(actorExtent);
  separate(s, actors, ext.map((e) => e.box));
  ext = actors.map(actorExtent);
  const boxAtMark = (i: number) => boxOnSheet(s, moved(ext[i].box, [actors[i].mark, actors[i].ground]));
  const actorBoxes = actors.map((_, i) => boxAtMark(i));
  const placeWordBoxes = placeWords(shot.place, s.band).map((w) => {
    const half = (letters(w.text) * KANIT_LETTER * w.size) / 2 + 2;
    return boxOnSheet(s, bx(w.at[0] - half, w.at[1] - w.size / 2 - 2, w.at[0] + half, w.at[1] + w.size / 2 + 2));
  });
  const top = s.split ? Math.max(ceiling, s.band.y0 + 2) : ceiling;
  const bounds = bx(EDGE + 2, top, W - EDGE - 2, s.split ? s.band.y1 - 1 : H - EDGE);

  // the pills: the left actor's on the left, the right one's on the right; a split band's alone on either side
  const labelled = actors.map((a, i) => ({ a, i })).filter(({ a }) => a.actor.label);
  const order = [...actors.keys()].sort((p, q) => actors[p].mark - actors[q].mark);
  const sides: ("left" | "right")[][] = actors.length === 2 ? [order[0] === 0 ? ["left", "right"] : ["right", "left"]] : [["left"], ["right"]];
  let best: { pills: Pill[]; props: PropSpot[]; score: number } | null = null;
  for (const side of sides) {
    const pills = labelled.map(({ a, i }) => pillAt(a.actor.label!, side[i] ?? "left", pillY(s.band, s.split), hurts(a.actor)));
    const placed = placeProps(shot, s, actors, ext, actorBoxes, [...headBoxes, ...pills.map((p) => p.box), ...placeWordBoxes], bounds);
    if (!best || placed.score < best.score) best = { pills, props: placed.props, score: placed.score };
    if (placed.score === 0) break;
  }
  const { pills, props } = best!;

  const nowActors = actors.map((a, i) => ({ spot: a, x: xAt(a, u), pose: poseAt(a, u, t), boxSheet: actorBoxes[i] }));
  const nowProps = props.map((p) => {
    const kind = p.prop.kind;
    let at = p.at;
    if (p.owner !== null) {
      const o = nowActors[p.owner];
      const pts = rigPoints({ x: o.x, ground: o.spot.ground, s: 1, face: o.spot.face, pose: o.pose });
      if (p.held === "hands") at = boxAt(pts.hand, pts.hand2);
      else if (p.held === "hand") at = phoneAt(pts.hand, o.spot.face);
      else if (p.held === "head") at = [pts.head[0] + p.off[0], pts.head[1] + p.off[1]];
    }
    return { spot: p, at, p: propArrival(kind, u), boxSheet: boxOnSheet(s, moved(p.rel, p.held ? at : p.at)), hitSheet: boxOnSheet(s, moved(p.hit, p.held ? at : p.at)) };
  });
  // a held prop's box is where it goes over the whole shot
  nowProps.forEach((np) => {
    if (np.spot.held === "hands" || np.spot.held === "hand") {
      const e = ext[np.spot.owner!].heldBox;
      if (e) np.boxSheet = np.hitSheet = boxOnSheet(s, moved(e, [actors[np.spot.owner!].mark, actors[np.spot.owner!].ground]));
    }
  });
  const shut = shot.place === "shop" && s.props.some((p) => p.kind === "closed") ? ease(propArrival("closed", u)) : 0;
  return { slot: s, actors: nowActors, props: nowProps, pills, placeWordBoxes, shut };
}

/** how much covering the set's furniture counts against a spot, beside covering a word, a figure or the other prop */
const ON_SET = 0.2;
/** what may go wrong with a spot: how much it covers what it must not (and, less, the set), and how far it leaves its bounds */
function spotScore(hit: Box, avoid: Box[], bounds: Box, set: Box[] = []): number {
  let sc = 0;
  for (const o of avoid) sc += meet(grow(hit, 4), o);
  for (const o of set) sc += ON_SET * meet(hit, o);
  const out = Math.max(0, bounds.x0 - hit.x0) + Math.max(0, hit.x1 - bounds.x1) + Math.max(0, bounds.y0 - hit.y0) + Math.max(0, hit.y1 - bounds.y1);
  return sc + out * 1000;
}

/** each prop of a band in the first spot that clears what it must (the best one when none does), and the score it was left with */
function placeProps(shot: ActShot, s: Slot, actors: ActorSpot[], ext: { box: Box; heldBox: Box | null }[], actorBoxes: Box[], fixed: Box[], bounds: Box): { props: PropSpot[]; score: number } {
  const g = s.band.ground;
  const topL = toBand(s, [0, bounds.y0])[1];
  const A = actors[0];
  const B = actors[1] as ActorSpot | undefined;
  const placed: PropSpot[] = [];
  let total = 0;
  const tops = actors.map((a, i) => ext[i].box.y0 + a.ground);
  const set = placeBlocks(shot.place, s.band).map(([x0, y0, x1, y1]) => boxOnSheet(s, bx(x0, y0, x1, y1)));
  // the props with a set place first (in hands, at the hand, in the shop's window), so the others keep clear of them
  const fixedFirst = (p: StageProp) => (p.kind === "box" && actors.some((a) => a.carrier)) || (p.kind === "phone" && actors.some((a) => a.caller)) || (p.kind === "closed" && shot.place === "shop") ? 0 : 1;
  const order = s.props.map((p, i) => ({ p, i })).sort((a, b) => fixedFirst(a.p) - fixedFirst(b.p) || a.i - b.i);
  const result: PropSpot[] = new Array(s.props.length);
  for (const { p: prop, i: slotIndex } of order) {
    const kind = prop.kind;
    const rel = propBox(prop);
    const avoidActors = (skip: number | null) => actorBoxes.filter((_, i) => i !== skip);
    const tryAll = (cands: { at: P2; owner: number | null; held: PropSpot["held"]; off?: P2; hit?: Box }[]) => {
      let pick: (PropSpot & { score: number }) | null = null;
      for (const c of cands) {
        const hitRel = c.hit ?? rel;
        const spotBox = boxOnSheet(s, moved(hitRel, c.at));
        const sc = spotScore(spotBox, [...fixed, ...avoidActors(c.owner), ...placed.map((p) => boxOnSheet(s, moved(p.hit, p.at)))], bounds, set);
        if (!pick || sc < pick.score) pick = { prop, at: c.at, held: c.held, owner: c.owner, off: c.off ?? [0, 0], rel, hit: hitRel, score: sc };
        if (sc === 0) break;
      }
      return pick!;
    };
    const near = (d: number, y: number) => {
      const xs: number[] = [A.mark + d * A.face, A.mark - d * A.face];
      if (B) xs.push(B.mark + d * B.face, B.mark - d * B.face);
      return xs.map((x) => ({ at: [x, y] as P2, owner: null, held: null }));
    };
    const across = (xs: number[], y: number) => xs.map((x) => ({ at: [x, y] as P2, owner: null, held: null }));
    let pick: PropSpot & { score: number };
    const carrier = actors.findIndex((a) => a.carrier);
    const caller = actors.findIndex((a) => a.caller);
    if (kind === "box" && carrier >= 0 && !placed.some((p) => p.held === "hands")) {
      pick = { prop, at: [actors[carrier].mark, g], held: "hands", owner: carrier, off: [0, 0], rel, hit: rel, score: 0 };
    } else if (kind === "phone" && caller >= 0 && !placed.some((p) => p.held === "hand")) {
      pick = { prop, at: [actors[caller].mark, g], held: "hand", owner: caller, off: [0, 0], rel, hit: rel, score: 0 };
    } else if (kind === "closed" && shot.place === "shop" && !placed.some((p) => p.prop.kind === "closed")) {
      pick = { prop, at: placeSpots("shop", s.band).sign!, held: null, owner: null, off: [0, 0], rel, hit: rel, score: 0 };
      pick.score = spotScore(boxOnSheet(s, moved(rel, pick.at)), [...fixed, ...actorBoxes], bounds);
    } else {
      const cands: { at: P2; owner: number | null; held: PropSpot["held"]; off?: P2; hit?: Box }[] = [];
      switch (kind) {
        case "box":
          cands.push(...near(62, g - 20), ...across([345, 455, 90, 200], g - 20));
          break;
        case "money":
          cands.push(...near(100, g - 30), ...across([400, 140, 270], g - 30));
          break;
        case "bill":
          cands.push(...near(118, g - 128), ...near(118, g - 170), ...across([400, 140, 270], g - 150), ...across([400, 140, 270], topL + 52));
          break;
        case "phone":
          cands.push(...near(58, g - 110), ...across([400, 140], g - 110));
          break;
        case "heart": {
          const h = Math.max(0, actors.findIndex((a) => hurts(a.actor)));
          const head = headOf(actors[h]);
          const f = actors[h].face;
          for (const off of [[50 * f, -14], [-50 * f, -14], [0, -70], [40 * f, -60]] as P2[]) cands.push({ at: [actors[h].mark + head[0] + off[0], actors[h].ground + head[1] + off[1]], owner: h, held: "head", off });
          break;
        }
        case "umbrella": {
          const over = actors.map((a, i) => ({ a, i })).sort((p, q) => Number(hurts(p.a.actor)) - Number(hurts(q.a.actor)));
          // the shaft beside the head, on its front side or its back
          // the canopy's rim (35 under its middle) just over the figure's highest reach, its hop and raised hands included
          const overs = over.flatMap(({ a, i }) => [26, -26].map((side) => ({ at: [a.mark + side * a.face, tops[i] - 10 - 35] as P2, owner: i, held: null, hit: bx(-96, -45, 96, 37) })));
          const beside = [...near(160, g - 190), ...across([380, 160], g - 190)];
          if (lastAct(A.actor) === "point") cands.push(beside[0], ...overs, ...beside.slice(1));
          else cands.push(...overs, ...beside);
          break;
        }
        case "shield":
          cands.push(...near(112, g - 108), ...near(112, g - 140), ...across([380, 160, 270], g - 120), ...near(112, g - 190), ...across([380, 160, MID], topL + 70));
          break;
        case "closed":
          cands.push(...near(130, g - 120), ...across([400, 140], g - 120), ...near(130, g - 180), ...across([140, MID, 400], topL + 60));
          break;
        case "cloud":
          for (const dy of [56, 86, 116]) cands.push(...across([A.mark + 40 * A.face, MID, A.mark + 150 * A.face, A.mark - 150 * A.face, 400, 140], topL + dy));
          break;
        case "number":
          for (const dy of [40, 70]) cands.push(...across([MID, A.mark + 175 * A.face, A.mark - 175 * A.face, 360, 180], topL + dy));
          cands.push(...near(175, g - 150), ...near(175, g - 110));
          break;
      }
      pick = tryAll(cands);
    }
    total += pick.score;
    const { score: _s, ...spot } = pick;
    void _s;
    placed.push(spot);
    result[slotIndex] = spot;
  }
  return { props: result, score: total };
}
/** an actor's head about its mark and ground, in the pose it ends the shot in */
const headOf = (a: ActorSpot): P2 => remember(HEADS, extentKey(a), () => rigPoints({ x: 0, ground: 0, s: 1, face: a.face, pose: poseAt(a, 1, 0) }).head);

/* ---------------------------------------------------------------- the camera */

type Cam = { s: number; tx: number; ty: number };
const WIDE: Cam = { s: 1, tx: 0, ty: 0 };
const within = (v: number, [lo, hi]: [number, number]) => (lo <= hi ? clamp(v, lo, hi) : (lo + hi) / 2);
const both = (a: [number, number], b: [number, number]): [number, number] => [Math.max(a[0], b[0]), Math.min(a[1], b[1])];

/**
 * the camera at share u: its zoom as the camera's own (no further than `fit` allows), aimed as it aims, then slid so
 * every word stays on the sheet and the action under the ceiling, and (when it can) so the sheet's edge never shows
 */
function cameraAt(shot: ActShot, u: number, bands: BandWork[], { words, wordsFinal, action, ceiling }: { words: Box[]; wordsFinal: Box[]; action: Box[]; ceiling: number }): Cam {
  if (shot.camera === "wide" || shot.camera === "split") return WIDE;
  const fit = maxZoom(wordsFinal, action, ceiling);
  const first = bands[0].actors[0];
  const slot = bands[0].slot;
  const feet = toSheet(slot, [first.spot.mark, first.spot.ground]);
  const g = toSheet(slot, [0, slot.band.ground])[1];
  // the camera's own zoom at u, and where it aims at a zoom s
  let want: number;
  let aim: (s: number) => [number, number];
  if (shot.camera === "zoomIn") {
    want = 1 + (Math.min(ZOOM.in, fit) - 1) * inout(u);
    aim = (s) => [feet[0] * (1 - s), feet[1] * (1 - s)];
  } else if (shot.camera === "zoomOut") {
    const z = Math.min(ZOOM.out, fit);
    want = z - (z - 1) * inout(u);
    const xs = bands[0].actors.map((a) => toSheet(slot, [a.spot.mark, 0])[0]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    aim = (s) => [cx * (1 - s), g * (1 - s)];
  } else {
    want = Math.min(ZOOM.follow, fit);
    const walker = first.spot.from !== null;
    const q = inout(clamp(u / SHOT_BEATS.walkIn));
    aim = (s) => {
      const vmin = MID / s;
      const vmax = W - MID / s;
      const v = walker ? (first.spot.face > 0 ? vmin + (vmax - vmin) * q : vmax - (vmax - vmin) * q) : clamp(feet[0], vmin, vmax);
      return [MID - v * s, g * (1 - s)];
    };
  }
  /**
   * the slides that keep, at zoom s, every word on the sheet and the whole action (the figures' feet too) between the
   * ceiling and the sheet's foot; empty when no slide can
   */
  const room = (s: number): { xr: [number, number]; yr: [number, number] } => {
    let xr: [number, number] = [-Infinity, Infinity];
    let yr: [number, number] = [-Infinity, Infinity];
    for (const w of words) {
      xr = both(xr, [EDGE - w.x0 * s, W - EDGE - w.x1 * s]);
      yr = both(yr, [ceiling - w.y0 * s, H - EDGE - w.y1 * s]);
    }
    for (const a of action) yr = both(yr, [ceiling - a.y0 * s, H - EDGE - a.y1 * s]);
    return { xr, yr };
  };
  const fits = (s: number) => {
    const { xr, yr } = room(s);
    return xr[0] <= xr[1] && yr[0] <= yr[1];
  };
  // when a moving word asks for more room than the zoom leaves, zoom less rather than cut a word or the feet
  let s = want;
  if (!fits(s) && fits(1)) {
    let lo = 1;
    let hi = s;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    s = lo;
  }
  let [tx, ty] = aim(s);
  const { xr, yr } = room(s);
  // and, when it can, never show the sheet's edge
  const xs = both(xr, [W - W * s, 0]);
  const ys = both(yr, [H - H * s, 0]);
  tx = within(tx, xs[0] <= xs[1] ? xs : xr);
  ty = within(ty, ys[0] <= ys[1] ? ys : yr);
  return { s: r4(s), tx: r2(tx), ty: r2(ty) };
}

/** the furthest zoom that keeps every word across the sheet and the whole action, words and feet, between the ceiling and the sheet's foot */
function maxZoom(words: Box[], action: Box[], ceiling: number): number {
  let fit = Infinity;
  if (words.length) {
    const span = Math.max(...words.map((w) => w.x1)) - Math.min(...words.map((w) => w.x0));
    if (span > 0) fit = Math.min(fit, (W - 2 * EDGE) / span);
  }
  const top = Math.min(...action.map((a) => a.y0), ...words.map((w) => w.y0));
  const foot = Math.max(...action.map((a) => a.y1), ...words.map((w) => w.y1));
  if (foot > top) fit = Math.min(fit, (H - EDGE - ceiling) / (foot - top));
  // the margin a slide needs as words move a little within a shot (a sign's swing, a shield's rise)
  return Math.max(1, Math.min(fit * 0.98, 10));
}

/* ---------------------------------------------------------------- the drawing */

/** what a shot draws: its sheet, its frame's rain (amount, shelter) and frame extras, its lights and air */
export type ShotDrawn = { sheet: JSX.Element; rain: number; shelter?: Shelter; lights: Light[]; frame?: (x0: number, x1: number) => JSX.Element | null; air: StageAir; roomShift: number };

/** the split's divider, across the frame (layouts.tsx's) */
const DIVIDER_Y = 351;

/** the stretch of its band [top, foot] a shot's big number covers, headline and unit, which the bills' papers keep out of */
function numberStretch(props: BandPlan["props"]): [number, number] | undefined {
  const n = props.find((p) => p.prop.kind === "number");
  if (!n) return undefined;
  const box = propBox(n.prop);
  return [n.at[1] + box.y0, n.at[1] + box.y1];
}

/** a story shot at share u, time t (its own seconds): the sheet's drawing and what it asks of the frame */
export function shotDrawn(shot: ActShot, ctx: StageCtx, u: number, t: number, pal: StagePalette = stagePalette(ctx.look)): ShotDrawn {
  const plan = shotPlan(shot, u, t);
  const { s, tx, ty } = plan.camera;
  const still = s === 1 && tx === 0 && ty === 0;
  const hit = ramp(u, SHOT_BEATS.strike[0], SHOT_BEATS.strike[1]);
  const flash = Math.sin(Math.PI * hit);
  const cloud = shot.props.some((p) => p.kind === "cloud");
  const air = shotAir(shot);
  const onCam = ([x, y]: P2): P2 => [x * s + tx, y * s + ty];
  const lights: Light[] = [];
  const shelters: Shelter[] = [];
  const bandDraw = plan.bands.map((b, bi) => {
    const slot: Slot = { band: b.band, k: b.k, split: plan.bands.length > 1, cast: [], props: [] };
    const g = b.band.ground;
    const lightX = (a: BandPlan["actors"][number]) => pal.cones && !pal.reflectiveFloor && !pal.depth ? a.mark : a.x;
    b.actors.forEach((a) => {
      const [x, ground] = onCam(toSheet(slot, [lightX(a), g]));
      lights.push({ stage: { y0: onCam([0, b.band.y0])[1], y1: onCam([0, b.band.y1])[1], ground }, x, spread: 90 * b.k * s, opacity: 0.8 });
    });
    b.props.forEach((p) => {
      const sh = propShelter(p.prop.kind, p.at, b.local, p.p);
      if (sh) shelters.push((x, y) => sh(...toBand(slot, [(x - tx) / s, (y - ty) / s])));
    });
    const strikes = cloud && b.props.some((p) => p.prop.kind === "cloud");
    return (
      <g key={bi} transform={b.k === 1 ? undefined : `translate(${MID} ${g}) scale(${b.k}) translate(${-MID} ${-g})`}>
        {b.actors.map((a, i) => <Cone key={i} pal={pal} stage={b.local} tone={toneOf(a.actor)} x={lightX(a)} spread={90} opacity={0.8} />)}
        <Place kind={shot.place} band={b.local} pal={pal} t={t} closed={b.shut} plate={false} />
        {b.actors.map((a, i) => (a.stool ? <Seat key={i} x={a.x} band={b.local} pal={pal} /> : null))}
        {b.actors.map((a, i) => <Rig key={i} x={a.x} ground={a.ground} s={1} face={a.face} pose={a.pose} pal={pal} cold={hurts(a.actor)} opacity={1} onFloor={a.ground === g} />)}
        {/* the big number over the bills, whose papers fall clear of its headline and unit */}
        {b.props.map((p, i) => ({ p, i })).sort((x, y) => Number(x.p.prop.kind === "number") - Number(y.p.prop.kind === "number")).map(({ p, i }) => (
          <Prop key={i} prop={p.prop} at={p.at} band={b.local} pal={pal} t={t} p={p.p} strike={p.prop.kind === "cloud" ? hit : 0} sky={false} keepOff={p.prop.kind === "bill" ? numberStretch(b.props) : undefined} />
        ))}
        {strikes ? <Rain pal={pal} stage={b.local} t={t} amount={0.6 * hit} /> : null}
      </g>
    );
  });
  const clipTop = still ? 0 : Math.max(0, plan.ceiling - 4);
  const clipId = `stShotClip${Math.round(clipTop)}`;
  const action = <g transform={still ? undefined : `translate(${r2(tx)} ${r2(ty)}) scale(${r4(s)})`}>{bandDraw}</g>;
  // the sheet shows what it draws past its sides (layouts.tsx SheetSvg open): the action is bounded here, from under the
  // heading (when the camera moves) to the sheet's foot, so a zoom never spills into the subtitle's band
  const sheet = (
    <>
      <defs>
        <clipPath id={clipId}>
          <rect x={-W * 2} y={r2(clipTop)} width={W * 5} height={r2(H - clipTop)} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>{action}</g>
      {plan.bands.flatMap((b, bi) => b.pills.map((p, i) => <Pill key={`${bi}-${i}`} pal={pal} text={p.text} x={p.x} y={p.y} red={p.red} opacity={1} />))}
      {plan.heading.map((l, i) => <Words key={i} text={l.text} x={MID} y={l.y} size={l.fs} width={l.width} fill={l.big ? pal.goldFill : pal.words} bold={l.big} />)}
    </>
  );
  const struck = plan.bands.find((b) => b.props.some((p) => p.prop.kind === "cloud"));
  const frame = (x0: number, x1: number) => (
    <>
      {plan.bands.length > 1 ? <rect x={r2(x0)} y={DIVIDER_Y} width={r2(x1 - x0)} height="2" fill={pal.soft} /> : null}
      {struck && flash > 0.05 ? (
        <>
          {/* the flash lights the sky most and fades out toward the band's foot: no hard edge across the frame */}
          <defs>
            <linearGradient id="stShotFlash" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={pal.flashSky} stopOpacity="1" />
              <stop offset="0.55" stopColor={pal.flashSky} stopOpacity="0.6" />
              <stop offset="1" stopColor={pal.flashSky} stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect data-flash="frame" x={r2(x0)} y={struck.band.y0} width={r2(x1 - x0)} height={struck.band.y1 - struck.band.y0} fill="url(#stShotFlash)" opacity={r2(flash)} />
        </>
      ) : null}
    </>
  );
  return {
    sheet,
    air,
    roomShift: (tx + MID * (s - 1)) * 0.22,
    rain: air === "rain" ? (cloud ? 0.8 : 0.6) : 0,
    shelter: shelters.length ? (x, y) => shelters.some((f) => f(x, y)) : undefined,
    lights,
    frame,
  };
}

/** a story shot's drawing on the sheet at share u, time t: place, actors, props, camera and the unzoomed heading */
export function actShot(shot: ActShot, ctx: StageCtx, u: number, t: number): JSX.Element {
  return shotDrawn(shot, ctx, u, t).sheet;
}
