import type { StageAction } from "../types";
import { clamp, inout, r2 } from "../motion/ease";
import { FloorReflection, GLOW } from "./pieces";
import { DEPTH_HEAD } from "./depth";
import type { StagePalette } from "./palette";

/**
 * ละครตัวเส้น round 2's jointed stick figure (owner, 2026-11-30, spec "Library — actions"; the storyboard mockup's `P`
 * table, `mix`, `walk()`, `v()` and `figure()`, ported to SVG). A story shot's actor acts by joint angles: a pose is a
 * set of angles, two poses mix, walk and run cycle with time, and an actor's `then` blends in from 40% of the shot.
 * Everything here is a pure function of the shot's share `u` and its time `t` in seconds; nothing keeps a clock.
 *
 * Angles are degrees: 0 points straight down, + turns toward the way the figure faces (90 straight ahead, 180 straight
 * up, − behind). A limb's two numbers are its upper part (thigh, upper arm) and its lower part (shin, forearm), each
 * measured on its own, not from the joint above. `tilt` leans the torso (+ forward), `head` nods the head on top of it
 * (+ forward, down). `la`/`ll` are the far arm and leg, `ra`/`rl` the near ones, drawn over the head.
 *
 * The figure stands on its lowest point: the rig finds the lowest foot, knee, hand or head and sets it on the ground,
 * so a kneel kneels and a sit's feet stay down whatever the angles; `drop` then moves it down (+) or lifts it (−, a hop,
 * a run's stride in the air). The library's drops are 0 or less. `rot` turns the whole figure (−90: lying on its back,
 * head behind, centred on its x), and it rests on its lowest point the same way.
 *
 * The mockup leaned its torso back for a + tilt; the poses below lean forward (a clutch bends over, sad hangs its head),
 * and the hands that must reach a place (the chest, the face, an ear, the chin, a lap, a box) are set by reach (IK), so
 * they land there in every look and size.
 */

export type Pose = {
  tilt: number;
  head: number;
  la: [number, number];
  ra: [number, number];
  ll: [number, number];
  rl: [number, number];
  drop: number;
  rot: number;
};

/* ---------------------------------------------------------------- the body's lengths, at s 1 */

const THIGH = 34;
const SHIN = 34;
const TORSO = 56;
const UPPER = 28;
const FORE = 26;
/** from the neck to the head's middle */
const NECK = 20;
const HEAD_R = 15;
/** the shoulders sit this far down the torso from the neck */
const SHOULDER = 6;
/** the line width at s 1 (round 1's Figure draws 7 on a fixed pose; this figure is thinner, as the mockup's) */
const LINE = 6;

type P2 = [number, number];
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
/** the mockup's v(): `len` along angle `d` (0 down, + forward) */
const v = (d: number, len: number): P2 => [Math.sin(rad(d)) * len, Math.cos(rad(d)) * len];
const add = (a: P2, b: P2): P2 => [a[0] + b[0], a[1] + b[1]];
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** the torso's points for a lean and a nod, the hip at 0 0: neck, shoulders, the head's middle, the chest; `fwd` the torso's forward */
function trunk(tilt: number, head: number) {
  const up = v(180 - tilt, 1);
  const fwd: P2 = [-up[1], up[0]];
  const neck: P2 = [up[0] * TORSO, up[1] * TORSO];
  const sh: P2 = [up[0] * (TORSO - SHOULDER), up[1] * (TORSO - SHOULDER)];
  const headC = add(neck, v(180 - tilt - head, NECK));
  const hup = v(180 - tilt - head, 1);
  const hfwd: P2 = [-hup[1], hup[0]];
  /** on the torso 16 below the shoulders, just in front of it: where a clutching hand goes */
  const chest: P2 = [sh[0] - up[0] * 16 + fwd[0] * 5, sh[1] - up[1] * 16 + fwd[1] * 5];
  return { up, fwd, neck, sh, headC, hup, hfwd, chest };
}

/**
 * the arm's two angles that put the hand at `to` from the shoulder `sh` (both in the hip's frame); `elbow` +1 swings the
 * elbow forward of the straight line, −1 back and down. Out of reach, the arm points at `to` as far as it goes.
 */
function reach(sh: P2, to: P2, elbow: 1 | -1): [number, number] {
  const dx = to[0] - sh[0];
  const dy = to[1] - sh[1];
  const d = clamp(Math.hypot(dx, dy), Math.abs(UPPER - FORE) + 0.01, UPPER + FORE - 0.01);
  const aim = deg(Math.atan2(dx, dy));
  const bend = deg(Math.acos((UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d)));
  const a0 = aim + elbow * bend;
  const e = v(a0, UPPER);
  const a1 = deg(Math.atan2(dx - e[0], dy - e[1]));
  return [Math.round(a0 * 10) / 10, Math.round(a1 * 10) / 10];
}

/** a pose whose arms reach the places `arms` names, in the frame of its own lean and nod */
function posed(base: Omit<Pose, "la" | "ra"> & Partial<Pick<Pose, "la" | "ra">>, arms: (b: ReturnType<typeof trunk>, legs: { knee: P2; kneeFar: P2 }) => Partial<Pick<Pose, "la" | "ra">>): Pose {
  const b = trunk(base.tilt, base.head);
  const legs = { knee: v(base.rl[0], THIGH), kneeFar: v(base.ll[0], THIGH) };
  const got = arms(b, legs);
  return { la: [-8, -4], ra: [8, 4], ...base, ...got } as Pose;
}
const along = (b: ReturnType<typeof trunk>, down: number, ahead: number): P2 => [b.sh[0] - b.up[0] * down + b.fwd[0] * ahead, b.sh[1] - b.up[1] * down + b.fwd[1] * ahead];
const byHead = (b: ReturnType<typeof trunk>, ahead: number, down: number): P2 => [b.headC[0] + b.hfwd[0] * ahead - b.hup[0] * down, b.headC[1] + b.hfwd[1] * ahead - b.hup[1] * down];

/** the twelve still actions; walk and run come from walkPose */
export const POSES: Record<Exclude<StageAction, "walk" | "run">, Pose> = {
  stand: { tilt: 0, head: 0, la: [-16, -9], ra: [16, 9], ll: [-6, -6], rl: [6, 6], drop: 0, rot: 0 },
  // bent over, both hands pressed to the chest
  clutch: posed({ tilt: 16, head: 14, ll: [-6, -12], rl: [14, 0], drop: 0, rot: 0 }, (b) => ({ ra: reach(b.sh, b.chest, 1), la: reach(b.sh, along(b, 24, 6), 1) })),
  // down on one knee, the near hand still on the chest, the far hand on the raised knee
  kneel: posed({ tilt: 12, head: 22, ll: [88, -2], rl: [-6, -92], drop: 0, rot: 0 }, (b, l) => ({ ra: reach(b.sh, b.chest, 1), la: reach(b.sh, add(l.kneeFar, [-2, -4]), 1) })),
  // on its back, arms along its sides, the near knee up (a raised hand read as a second knee)
  lie: { tilt: 0, head: -8, la: [-4, -3], ra: [5, 3], ll: [-3, -3], rl: [35, -35], drop: 0, rot: -90 },
  // arms up in a wide V (upper arms ±140°), leaning back, looking up
  cheer: { tilt: -5, head: -10, la: [-140, -150], ra: [140, 150], ll: [-7, -7], rl: [7, 7], drop: 0, rot: 0 },
  // hunched, the head bowed into both hands
  cry: posed({ tilt: 18, head: 26, ll: [-4, -4], rl: [6, 6], drop: 0, rot: 0 }, (b) => ({ ra: reach(b.sh, byHead(b, 11, 4), -1), la: reach(b.sh, byHead(b, 10, -3), -1) })),
  // the near hand at the cheek, as on a phone
  phone: posed({ tilt: 0, head: 6, la: [-8, -4], ll: [-4, -4], rl: [6, 6], drop: 0, rot: 0 }, (b) => ({ ra: reach(b.sh, byHead(b, 5, 6), -1) })),
  // chin up on the near hand, the far arm across the belly under that elbow
  think: posed({ tilt: 2, head: -8, ll: [-4, -4], rl: [6, 6], drop: 0, rot: 0 }, (b) => ({ ra: reach(b.sh, byHead(b, 9, 14), -1), la: reach(b.sh, along(b, 30, 14), -1) })),
  // the near arm straight out ahead, a little up
  point: { tilt: 2, head: -4, la: [-8, -4], ra: [82, 82], ll: [-6, -6], rl: [6, 6], drop: 0, rot: 0 },
  // leaning back under the load, both hands out in front of the belly, a box's width apart (near low and ahead, far higher and nearer)
  carry: posed({ tilt: -5, head: 6, ll: [-6, -6], rl: [6, 6], drop: 0, rot: 0 }, (b) => ({ ra: reach(b.sh, along(b, 26, 36), -1), la: reach(b.sh, along(b, 14, 26), -1) })),
  // on a seat, thighs ahead, shins down, hands on the lap
  sit: posed({ tilt: -3, head: 0, ll: [86, 0], rl: [92, 4], drop: 0, rot: 0 }, (b, l) => ({ ra: reach(b.sh, add(l.knee, [-12, -4]), -1), la: reach(b.sh, add(l.kneeFar, [-16, -4]), -1) })),
  // head hung, shoulders slumped, arms hanging
  sad: { tilt: 14, head: 42, la: [8, 4], ra: [12, 8], ll: [-3, -3], rl: [4, 4], drop: 0, rot: 0 },
};

/** a share `k` of the way from pose `a` to pose `b`, every angle and the drop and turn */
export function mixPose(a: Pose, b: Pose, k: number): Pose {
  const two = (p: [number, number], q: [number, number]): [number, number] => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
  return {
    tilt: lerp(a.tilt, b.tilt, k),
    head: lerp(a.head, b.head, k),
    drop: lerp(a.drop, b.drop, k),
    rot: lerp(a.rot, b.rot, k),
    la: two(a.la, b.la),
    ra: two(a.ra, b.ra),
    ll: two(a.ll, b.ll),
    rl: two(a.rl, b.rl),
  };
}

/**
 * the walk (1.6 strides a second) or run (2.4, wider, leaning in, arms bent) at time `t`: thighs swing opposite, each
 * knee folds as its leg swings through, the arms swing against the legs; the rig keeps the stance foot on the ground,
 * and a run lifts off between strides
 */
export function walkPose(t: number, run: boolean): Pose {
  const ph = t * Math.PI * 2 * (run ? 2.4 : 1.6);
  const s = Math.sin(ph);
  const c = Math.cos(ph);
  const A = run ? 36 : 24;
  const K = run ? 80 : 36;
  const arm = run ? 42 : 22;
  const fold = run ? 80 : 16;
  /** a run's stance knee never locks straight */
  const give = run ? 12 : 0;
  const near = A * s;
  const far = -A * s;
  return {
    tilt: run ? 16 : 3,
    head: run ? -4 : 0,
    drop: run ? -6 * Math.abs(c) : 0,
    rot: 0,
    rl: [near, near - K * Math.max(0, c) - give],
    ll: [far, far - K * Math.max(0, -c) - give],
    ra: [-arm * s, -arm * s + fold],
    la: [arm * s, arm * s + fold],
  };
}

/** one action's pose at time `t`: walk and run cycle; a cheer pumps and hops; a cry sobs; the rest hold their pose with a breath of life */
function still(a: StageAction, t: number): Pose {
  if (a === "walk" || a === "run") return walkPose(t, a === "run");
  const p = POSES[a];
  const w = (hz: number) => Math.sin(t * Math.PI * 2 * hz);
  switch (a) {
    case "cheer": {
      const pump = w(1.5);
      return { ...p, la: [p.la[0] - 10 * pump, p.la[1] - 6 * pump], ra: [p.ra[0] + 10 * pump, p.ra[1] + 6 * pump], drop: -8 * Math.max(0, pump) };
    }
    case "cry": {
      const sob = Math.abs(w(1.6));
      return { ...p, tilt: p.tilt + 3 * sob, head: p.head + 3 * sob };
    }
    case "clutch":
      return { ...p, tilt: p.tilt + 2 * w(0.8) };
    case "sad":
      return { ...p, head: p.head + 2 * w(0.4) };
    case "think":
      return { ...p, head: p.head + 3 * w(0.3) };
    case "phone":
      return { ...p, head: p.head + 3 * w(0.9) };
    default:
      return p;
  }
}

/** when `then` starts, as a share of the shot, and how long its blend takes */
export const THEN_AT = 0.4;
export const THEN_BLEND = 0.35;

/**
 * an actor's pose at share `u` of its shot and time `t`: `a` until 40% of the shot, then an eased blend over the next
 * 35% into `then` (if any), held from 75%
 */
export function actionPose(a: StageAction, then: StageAction | undefined, u: number, t: number): Pose {
  const first = still(a, t);
  if (!then) return first;
  const k = inout(clamp((u - THEN_AT) / THEN_BLEND));
  if (k <= 0) return first;
  return mixPose(first, still(then, t), k);
}

/* ---------------------------------------------------------------- where the parts are */

type Joints = { hip: P2; neck: P2; sh: P2; head: P2; chest: P2; elbow: P2; hand: P2; elbow2: P2; hand2: P2; knee: P2; foot: P2; knee2: P2; foot2: P2 };

/**
 * every joint at s 1 facing right, the figure's x at 0 and the ground at 0: built from the hip, turned by `rot`, set on
 * its lowest point (a turned figure centred on its x), then moved by `drop`
 */
function joints(p: Pose): Joints {
  const b = trunk(p.tilt, p.head);
  const limb = (from: P2, a: [number, number], l1: number, l2: number): [P2, P2] => {
    const j = add(from, v(a[0], l1));
    return [j, add(j, v(a[1], l2))];
  };
  const [elbow, hand] = limb(b.sh, p.ra, UPPER, FORE);
  const [elbow2, hand2] = limb(b.sh, p.la, UPPER, FORE);
  const [knee, foot] = limb([0, 0], p.rl, THIGH, SHIN);
  const [knee2, foot2] = limb([0, 0], p.ll, THIGH, SHIN);
  const raw: Joints = { hip: [0, 0], neck: b.neck, sh: b.sh, head: b.headC, chest: b.chest, elbow, hand, elbow2, hand2, knee, foot, knee2, foot2 };
  // turn about the hip (the mockup's canvas rotate: − turns the head back and down)
  const cr = Math.cos(rad(p.rot));
  const sr = Math.sin(rad(p.rot));
  const keys = Object.keys(raw) as (keyof Joints)[];
  const turned = {} as Joints;
  for (const k of keys) {
    const [x, y] = raw[k];
    turned[k] = [x * cr - y * sr, x * sr + y * cr];
  }
  const lows = [turned.foot, turned.foot2, turned.knee, turned.knee2, turned.hand, turned.hand2, turned.elbow, turned.elbow2];
  const lowest = Math.max(...lows.map((q) => q[1]), turned.head[1] + HEAD_R);
  const k = clamp(Math.abs(p.rot) / 90);
  let dx = 0;
  if (k > 0) {
    const xs = [...lows.map((q) => q[0]), turned.hip[0], turned.head[0] - HEAD_R, turned.head[0] + HEAD_R];
    dx = -k * ((Math.min(...xs) + Math.max(...xs)) / 2);
  }
  const dy = -lowest + p.drop;
  const out = {} as Joints;
  for (const key of keys) out[key] = [turned[key][0] + dx, turned[key][1] + dy];
  return out;
}

export type RigPlace = { x: number; ground: number; s: number; face: 1 | -1; pose: Pose };
export type RigPoints = {
  /** the head's middle and its radius */
  head: P2;
  headR: number;
  /** the near hand (a phone's, a pointing hand) and the far one */
  hand: P2;
  hand2: P2;
  hip: P2;
  /** where a clutching hand presses */
  chest: P2;
  /** the knees and feet: what the figure stands on */
  low: P2[];
};

/** where a posed figure's head, hands, hip and chest are on the sheet: what a prop (a phone, a box) attaches to */
export function rigPoints({ x, ground, s, face, pose }: RigPlace): RigPoints {
  const j = joints(pose);
  const on = (q: P2): P2 => [x + q[0] * s * face, ground + q[1] * s];
  return { head: on(j.head), headR: HEAD_R * s, hand: on(j.hand), hand2: on(j.hand2), hip: on(j.hip), chest: on(j.chest), low: [on(j.foot), on(j.foot2), on(j.knee), on(j.knee2)] };
}

/* ---------------------------------------------------------------- the drawing */

const pt = (q: P2) => `${r2(q[0])} ${r2(q[1])}`;
const line = (...qs: P2[]) => `M${qs.map(pt).join(" L")}`;

type RigProps = RigPlace & { pal: StagePalette; cold?: boolean; opacity: number; onFloor?: boolean };

/**
 * the figure in its pose, feet (or its lowest point) at (x, ground), about 160 units tall at s 1, facing right (face 1)
 * or left (−1). Lines in the look's ink, 6 wide at s 1, round ends; a blank round head filled with the ground so what
 * passes behind it hides. The far arm is drawn first, then legs and torso, the head, and the near arm over the head (a
 * hand at the face shows). In a look that glows, a blurred copy in its warm glow (cold: its cold one) lies under it,
 * as round 1's Figure.
 */
export function Rig({ x, ground, s, face, pose, pal, cold = false, opacity, onFloor = true }: RigProps) {
  if (opacity <= 0) return null;
  const j = joints(pose);
  const far = line(j.sh, j.elbow2, j.hand2);
  const body = `${line(j.foot2, j.knee2, j.hip, j.knee, j.foot)} ${line(j.hip, j.neck)}`;
  const near = line(j.sh, j.elbow, j.hand);
  const halo = pal.glow ? (cold ? pal.glow.cold : pal.glow.warm) : undefined;
  const hx = r2(j.head[0]);
  const hy = r2(j.head[1]);
  const paths = `${far} ${body} ${near}`;
  return (
    <g opacity={r2(clamp(opacity))} transform={`translate(${r2(x)} ${r2(ground)}) scale(${r2(s * face)} ${r2(s)})`}>
      {pal.reflectiveFloor && onFloor ? <FloorReflection paths={paths} ink={pal.ink} width={LINE} head={[hx, hy]} radius={HEAD_R} /> : null}
      {halo ? (
        <g filter={GLOW} stroke={halo} strokeWidth={LINE + 3} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={paths} />
          <circle cx={hx} cy={hy} r={HEAD_R} />
        </g>
      ) : null}
      <g stroke={pal.ink} strokeWidth={LINE} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={far} stroke={pal.depth?.figureShade} />
        <path d={body} />
        <circle cx={hx} cy={hy} r={HEAD_R} fill={pal.depth ? DEPTH_HEAD : pal.reflectiveFloor ? pal.ink : pal.ground} strokeWidth={pal.depth ? 1.5 : undefined} />
        <path d={near} />
      </g>
    </g>
  );
}
