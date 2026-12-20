import type { ReactNode } from "react";
import { STICK_COLORS as S } from "@/lib/card-theme";

/**
 * แอนิเมชันแบบใหม่'s figure and props (owner, 2026-12-17: "ใช้แนวนี้ต่อ" on the บำนาญ 95 sample): a figure of thick
 * rounded strokes with a filled head and a soft glow, posed by the angle of each limb, and the few things it meets —
 * coins, a shield, boxes, a bed, a jar, a bulb. Pure SVG in a 1080×1920 frame; stick.tsx says what is drawn when.
 */

export const W = 1080;
export const H = 1920;
/** the floor the figure stands on, and the road of age under it */
export const GROUND = 1250;

const rad = (d: number) => (d * Math.PI) / 180;
export type P2 = [number, number];
const seg = ([x, y]: P2, len: number, deg: number): P2 => [x + Math.sin(rad(deg)) * len, y + Math.cos(rad(deg)) * len];
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** 0 → 1 between a and b, eased in and out */
export const ramp = (t: number, a: number, b: number) => { const q = clamp01((t - a) / Math.max(1e-6, b - a)); return q * q * (3 - 2 * q); };
export const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);

/** each limb's angle from straight down, in degrees: [upper, lower] */
export interface Pose { lean: number; hl: P2; hr: P2; al: P2; ar: P2; seat?: number; cane?: number }
const L = { thigh: 118, shin: 112, torso: 142, neck: 16, head: 47, upper: 92, fore: 86 };
/** the figure's height standing, feet to the top of the head */
export const TALL = L.thigh + L.shin + L.torso + L.neck + L.head * 2;

export const POSES = {
  stand: { lean: 0, hl: [7, 3], hr: [-7, -3], al: [12, 6], ar: [-12, -6] },
  think: { lean: -2, hl: [6, 2], hr: [-6, -2], al: [24, 166], ar: [-8, -4] },
  open: { lean: -2, hl: [10, 4], hr: [-10, -4], al: [118, 132], ar: [-118, -132] },
  cheer: { lean: -3, hl: [9, 3], hr: [-9, -3], al: [150, 170], ar: [-150, -170] },
  sit: { lean: -4, hl: [90, 2], hr: [84, -2], al: [40, 78], ar: [30, 70], seat: 1 },
  point: { lean: 2, hl: [8, 3], hr: [-8, -3], al: [78, 72], ar: [-10, -6] },
  pointUp: { lean: 0, hl: [8, 3], hr: [-8, -3], al: [128, 150], ar: [-10, -6] },
  carry: { lean: 10, hl: [26, -18], hr: [-14, -38], al: [158, 205], ar: [-158, -205] },
  bowed: { lean: 22, hl: [44, -30], hr: [-4, -60], al: [158, 205], ar: [-158, -205] },
  hold: { lean: 0, hl: [8, 3], hr: [-8, -3], al: [70, 100], ar: [-20, 40] },
  old: { lean: 14, hl: [8, 2], hr: [-8, -6], al: [34, 20], ar: [-6, -2], cane: 1 },
} satisfies Record<string, Pose>;
export type PoseName = keyof typeof POSES;

/** a step of the walk at phase p (radians) */
export function walkPose(p: number, old = false): Pose {
  const a = old ? 12 : 24;
  const bend = old ? 18 : 38;
  const leg = (q: number): P2 => { const t = a * Math.sin(q); return [t, t - bend * Math.max(0, Math.cos(q))]; };
  const arm = (q: number): P2 => { const u = -(old ? 8 : 24) * Math.sin(q); return [u, u + 22]; };
  return old ? { ...POSES.old, hl: leg(p), hr: leg(p + Math.PI) } : { lean: 5, hl: leg(p), hr: leg(p + Math.PI), al: arm(p), ar: arm(p + Math.PI) };
}
/** a wave of the right hand, at scene time t */
export function wavePose(t: number): Pose {
  const s = Math.sin(t * 7) * 16;
  return { lean: -2, hl: [8, 3], hr: [-8, -3], al: [150 + s, 190 + s], ar: [-12, -6] };
}

const mixP = (a: P2, b: P2, k: number): P2 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
export const mix = (a: Pose, b: Pose, k: number): Pose => ({
  lean: lerp(a.lean, b.lean, k), hl: mixP(a.hl, b.hl, k), hr: mixP(a.hr, b.hr, k), al: mixP(a.al, b.al, k), ar: mixP(a.ar, b.ar, k),
  seat: lerp(a.seat ?? 0, b.seat ?? 0, k), cane: lerp(a.cane ?? 0, b.cane ?? 0, k),
});

/** where a posed figure's parts stand, its feet on `ground` (or its hip on `seatY` when seated) */
export function bodyOf(x: number, pose: Pose, ground = GROUND, seatY = ground - 126, scale = 1) {
  const k = scale;
  const legs = [pose.hl, pose.hr].map(([t, s]) => { const knee = seg([0, 0], L.thigh * k, t); return [[0, 0] as P2, knee, seg(knee, L.shin * k, s)]; });
  const low = Math.max(...legs.map((l) => l[2][1]));
  const hipY = lerp(ground - low - 7 * k, seatY, pose.seat ?? 0);
  const hip: P2 = [x, hipY];
  const at = (p: P2): P2 => [p[0] + x, p[1] + hipY];
  const chest = seg(hip, -L.torso * k, -pose.lean);
  const neck = seg(chest, -L.neck * k, -pose.lean * 1.4);
  const head = seg(neck, -L.head * k, -pose.lean * 1.4);
  const arms = [pose.al, pose.ar].map(([u, f]) => { const e = seg(chest, L.upper * k, u); return [chest, e, seg(e, L.fore * k, f)]; });
  return { hip, chest, neck, head, legs: legs.map((l) => l.map(at)), arms, headR: L.head * k };
}

const pl = (pts: P2[]) => `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" L")}`;

/** the figure itself */
export function Figure({ x, pose, ground = GROUND, seatY, scale = 1, opacity = 1, tone = S.ink }: { x: number; pose: Pose; ground?: number; seatY?: number; scale?: number; opacity?: number; tone?: string }) {
  if (opacity <= 0.01) return null;
  const b = bodyOf(x, pose, ground, seatY, scale);
  const torso = `M${b.hip[0]} ${b.hip[1]} Q${(b.hip[0] + b.chest[0]) / 2 + 6 * scale} ${(b.hip[1] + b.chest[1]) / 2} ${b.chest[0]} ${b.chest[1]} L${b.neck[0]} ${b.neck[1]}`;
  const hand = b.arms[0][2];
  return (
    <g filter="url(#st-glow)" opacity={opacity}>
      <g stroke={tone} strokeWidth={19 * scale} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d={torso} />
        {b.legs.map((l, i) => <path key={`l${i}`} d={pl(l)} />)}
        {b.arms.map((a, i) => <path key={`a${i}`} d={pl(a)} />)}
      </g>
      {(pose.cane ?? 0) > 0.01 ? <path d={`M${hand[0]} ${hand[1]} L${hand[0] + 22} ${ground - 4}`} stroke={tone} strokeWidth={11} strokeLinecap="round" opacity={pose.cane} /> : null}
      <circle cx={b.head[0]} cy={b.head[1]} r={b.headR} fill={tone} />
    </g>
  );
}

/** the stage's shared definitions: the glow, the soft glow, the spotlight's cone and pool, the dark around it */
export function StageDefs() {
  return (
    <defs>
      <radialGradient id="st-bg" cx="50%" cy="56%" r="75%"><stop offset="0" stopColor={S.stageTop} /><stop offset="1" stopColor={S.stageEdge} /></radialGradient>
      <linearGradient id="st-cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={S.cone} stopOpacity="0.02" /><stop offset="1" stopColor={S.cone} stopOpacity="0.16" /></linearGradient>
      <radialGradient id="st-pool"><stop offset="0" stopColor={S.pool} stopOpacity="0.30" /><stop offset="1" stopColor={S.pool} stopOpacity="0" /></radialGradient>
      <filter id="st-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9" result="b" /><feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.55 0" result="g" /><feMerge><feMergeNode in="g" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      <filter id="st-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
    </defs>
  );
}

/** the spotlight from above on x: its cone and the pool of light on the floor */
export function Spot({ x, opacity = 1 }: { x: number; opacity?: number }) {
  return (
    <g opacity={opacity}>
      <polygon points={`${x - 60},120 ${x + 60},120 ${x + 340},${GROUND} ${x - 340},${GROUND}`} fill="url(#st-cone)" opacity={0.55} />
      <ellipse cx={x} cy={GROUND + 6} rx={270} ry={46} fill="url(#st-pool)" />
    </g>
  );
}

export function Coin({ x, y, r = 22, op = 1 }: { x: number; y: number; r?: number; op?: number }) {
  if (op <= 0.01) return null;
  return (
    <g opacity={op}>
      <ellipse cx={x} cy={y} rx={r} ry={r * 0.42} fill={S.gold} />
      <ellipse cx={x} cy={y - 3} rx={r * 0.7} ry={r * 0.26} fill="none" stroke={S.goldDeep} strokeWidth={2} />
    </g>
  );
}

/** a coin seen face on, its ฿ on it, popping up as op goes 0 → 1 */
export function CoinFace({ x, y, r = 36, op = 1 }: { x: number; y: number; r?: number; op?: number }) {
  if (op <= 0.01) return null;
  return (
    <g transform={`translate(${x} ${y}) scale(${0.5 + 0.5 * easeOut(op)})`} opacity={op}>
      <circle r={r} fill={S.gold} />
      <circle r={r * 0.8} fill="none" stroke={S.goldDeep} strokeWidth={3} />
      <text y={r * 0.37} textAnchor="middle" fontFamily="Prompt" fontWeight={800} fontSize={r * 1.05} fill={S.goldDeep}>฿</text>
    </g>
  );
}

/** a pile of n coins on the floor at x, the last `grow` of them still dropping in */
export function CoinPile({ x, n, y = GROUND, r = 24, op = 1 }: { x: number; n: number; y?: number; r?: number; op?: number }) {
  const whole = Math.floor(n);
  const part = n - whole;
  return (
    <g>
      {Array.from({ length: whole }, (_, j) => <Coin key={j} x={x} y={y - 14 - j * 13} r={r} op={op} />)}
      {part > 0.02 ? <Coin x={x} y={y - 14 - whole * 13 - (1 - part) * 220} r={r} op={op * part} /> : null}
    </g>
  );
}

/** a shield with a tick, its middle at (x, y), `size` its half width, drawn in as `k` goes 0 → 1 */
export function Shield({ x, y, size, k, label }: { x: number; y: number; size: number; k: number; label?: ReactNode }) {
  if (k <= 0.01) return null;
  const w = size;
  const h = size * 1.2;
  const d = `M${-w} ${-h * 0.55} Q0 ${-h * 0.8} ${w} ${-h * 0.55} L${w * 0.92} ${h * 0.05} Q${w * 0.7} ${h * 0.6} 0 ${h * 0.82} Q${-w * 0.7} ${h * 0.6} ${-w * 0.92} ${h * 0.05} Z`;
  const s = 0.7 + 0.3 * easeOut(k);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={clamp01(k * 1.6)} filter="url(#st-soft)">
      <path d={d} fill={S.gold} fillOpacity={0.14} stroke={S.gold} strokeWidth={10} strokeLinejoin="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - easeOut(k)} />
      <path d={`M${-w * 0.36} ${h * 0.02} L${-w * 0.08} ${h * 0.28} L${w * 0.4} ${-h * 0.22}`} fill="none" stroke={S.gold} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" opacity={ramp(k, 0.55, 1)} />
      {label}
    </g>
  );
}

/** a dome of light over a stretch of floor, drawn up from both ends as k goes 0 → 1 */
export function Dome({ x0, x1, h, k }: { x0: number; x1: number; h: number; k: number }) {
  if (k <= 0.01) return null;
  const rx = (x1 - x0) / 2;
  return (
    <g opacity={clamp01(k * 1.5)} filter="url(#st-soft)">
      <path d={`M${x0} ${GROUND} A${rx} ${h} 0 0 1 ${x1} ${GROUND}`} fill={S.gold} fillOpacity={0.07 * easeOut(k)} stroke={S.gold} strokeWidth={8} strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - easeOut(k)} />
    </g>
  );
}

/** a box carried, its middle at (x, y) */
export function Box({ x, y, w = 150, h = 96, op = 1, word }: { x: number; y: number; w?: number; h?: number; op?: number; word?: string }) {
  if (op <= 0.01) return null;
  return (
    <g opacity={op}>
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={14} fill={S.stageTop} stroke={S.ink} strokeWidth={8} filter="url(#st-glow)" />
      <line x1={x - w / 2 + 14} y1={y - h / 2 + (h < 72 ? 12 : 26)} x2={x + w / 2 - 14} y2={y - h / 2 + (h < 72 ? 12 : 26)} stroke={S.dim} strokeWidth={5} />
      {word ? <text x={x} y={y + Math.min(24, h / 3)} fontFamily="Prompt" fontWeight={600} fontSize={Math.min(30, h * 0.48)} fill={S.ink} textAnchor="middle">{word}</text> : null}
    </g>
  );
}

/** a hospital bed seen from the side, its foot at x1 */
export function Bed({ x0, x1, top, op = 1 }: { x0: number; x1: number; top: number; op?: number }) {
  return (
    <g stroke={S.ink} strokeWidth={10} strokeLinecap="round" fill="none" opacity={op * 0.85} filter="url(#st-glow)">
      <path d={`M${x0} ${top - 60} L${x0} ${GROUND}`} />
      <path d={`M${x1} ${top - 20} L${x1} ${GROUND}`} />
      <path d={`M${x0} ${top} L${x1} ${top}`} />
      <path d={`M${x0 + 30} ${top + 26} L${x1 - 10} ${top + 26}`} stroke={S.dim} />
      <path d={`M${x0 + 10} ${top - 14} q 40 -36 110 -14`} strokeWidth={8} />
    </g>
  );
}

/** a sheet of paper: a bill, its lines written as k goes 0 → 1 */
export function Paper({ x, y, w = 150, h = 200, k, op = 1 }: { x: number; y: number; w?: number; h?: number; k: number; op?: number }) {
  if (op <= 0.01) return null;
  const lines = 5;
  return (
    <g opacity={op} transform={`rotate(-6 ${x} ${y})`}>
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={10} fill={S.ink} fillOpacity={0.92} filter="url(#st-glow)" />
      {Array.from({ length: lines }, (_, i) => {
        const q = clamp01(k * lines - i);
        return q > 0 ? <line key={i} x1={x - w / 2 + 20} y1={y - h / 2 + 36 + i * 30} x2={x - w / 2 + 20 + (w - 40) * q * (i === lines - 1 ? 0.5 : 1)} y2={y - h / 2 + 36 + i * 30} stroke={S.dim} strokeWidth={8} strokeLinecap="round" /> : null;
      })}
    </g>
  );
}

/** a jar, coins showing inside up to `fill` (0 → 1) */
export function Jar({ x, w = 220, h = 260, fill }: { x: number; w?: number; h?: number; fill: number }) {
  const top = GROUND - h;
  const level = GROUND - 16 - (h - 60) * clamp01(fill);
  return (
    <g>
      <clipPath id="st-jar"><rect x={x - w / 2 + 10} y={top + 40} width={w - 20} height={h - 44} rx={30} /></clipPath>
      <rect x={x - w / 2 + 10} y={level} width={w - 20} height={GROUND - level} fill={S.gold} opacity={0.85} clipPath="url(#st-jar)" />
      <g stroke={S.ink} strokeWidth={10} fill="none" strokeLinecap="round" filter="url(#st-glow)">
        <rect x={x - w / 2} y={top + 30} width={w} height={h - 30} rx={40} />
        <path d={`M${x - w / 2 + 30} ${top + 12} L${x + w / 2 - 30} ${top + 12}`} />
      </g>
    </g>
  );
}

/** a bulb lit by k */
export function Bulb({ x, y, k }: { x: number; y: number; k: number }) {
  if (k <= 0.01) return null;
  return (
    <g opacity={clamp01(k * 1.5)} filter="url(#st-soft)">
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return <line key={i} x1={x + Math.cos(a) * 70} y1={y + Math.sin(a) * 70} x2={x + Math.cos(a) * (70 + 30 * k)} y2={y + Math.sin(a) * (70 + 30 * k)} stroke={S.gold} strokeWidth={8} strokeLinecap="round" />;
      })}
      <circle cx={x} cy={y} r={48} fill={S.gold} />
      <rect x={x - 20} y={y + 44} width={40} height={30} rx={8} fill={S.ink} />
    </g>
  );
}

/** a speech bubble beside a head, its three dots pulsing */
export function Bubble({ x, y, t, op = 1 }: { x: number; y: number; t: number; op?: number }) {
  if (op <= 0.01) return null;
  return (
    <g opacity={op}>
      <path d={`M${x} ${y} h180 a40 40 0 0 1 40 40 v50 a40 40 0 0 1 -40 40 h-120 l-40 34 l6 -34 h-26 a40 40 0 0 1 -40 -40 v-50 a40 40 0 0 1 40 -40 z`} fill="none" stroke={S.ink} strokeWidth={8} strokeLinejoin="round" filter="url(#st-glow)" />
      {[0, 1, 2].map((i) => <circle key={i} cx={x + 50 + i * 60} cy={y + 65} r={12} fill={S.gold} opacity={0.35 + 0.65 * clamp01(Math.sin(t * 5 - i * 0.9) * 0.5 + 0.5)} />)}
    </g>
  );
}
