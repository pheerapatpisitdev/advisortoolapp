import type { ReactNode } from "react";
import { STICK_COLORS as S } from "@/lib/card-theme";
import { figureText, type SpokenFigure } from "./classic-fill";
import { bahtOf, type Shape } from "./stick-plan";
import type { Cast, Place } from "./stick-story";
import {
  bodyOf, clamp01, Coin, CoinPile, Dome, easeOut, Figure, GROUND, lerp, mix, POSES, ramp, Shield, W, walkPose, type Pose,
} from "./stick-rig";

/**
 * แอนิเมชันแบบใหม่'s story pictures (owner, 2026-12-18: "อยากได้แอนิเมชันแบบหลากหลายแต่ยังอยู่ในคอนเซปต์เดิมธีมเดิม แต่อยาก
 * ให้มีการใส่ซีนมากกว่านี้", "ให้ดูเป็น Story"): the places a story happens in, drawn faint behind the stage; the people
 * the figure lives with; and the pictures a storyboard may add beside the plan's own (stick-story.ts). The same
 * figure, stage, light and colours as stick.tsx; every figure written is one the voice says in that shot.
 */

/** a shot's moment, as stick.tsx hands it over: shot time u of a shot `len` long, the plan's giving `giveK` */
export interface ShotCtx {
  t: number;
  u: number;
  len: number;
  enter: number;
  giveK: number;
  items: SpokenFigure[];
  /** when each item is said, in scene time */
  saidAt: (f: SpokenFigure) => number;
  cast: Cast;
  /** a number that varies a picture from shot to shot */
  v: number;
}

const short = (f: SpokenFigure) => `${figureText(f.value, f.decimals)}${f.unit ? ` ${f.unit}` : ""}`;
const line = { stroke: S.ink, strokeWidth: 10, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };

/** the people the figure lives with, standing from x rightwards, cheering as k goes 0 → 1 */
export function CastRow({ cast, x, k = 0, op = 1, t = 0 }: { cast: Cast; x: number; k?: number; op?: number; t?: number }) {
  const who: { dx: number; s: number; old?: boolean }[] = cast === "family" ? [{ dx: 0, s: 0.86 }, { dx: 150, s: 0.58 }]
    : cast === "partner" ? [{ dx: 0, s: 0.88 }]
    : cast === "kid" ? [{ dx: 0, s: 0.58 }]
    : cast === "parents" ? [{ dx: 0, s: 0.8, old: true }, { dx: 150, s: 0.8, old: true }]
    : [{ dx: 0, s: 0.72 }, { dx: 140, s: 0.66 }, { dx: 270, s: 0.72 }];
  return (
    <>
      {who.map((p, i) => {
        const base = p.old ? POSES.old : POSES.stand;
        const joy = p.old ? mix(POSES.old, POSES.open, 0.4) : i % 2 ? POSES.cheer : POSES.open;
        return <Figure key={i} x={x + p.dx} scale={p.s} pose={mix(base, joy, ramp(k, i * 0.12, 0.6 + i * 0.12))} opacity={op * ramp(t, i * 0.12, 0.4 + i * 0.12 + 0.01)} />;
      })}
    </>
  );
}

/** rain falling over [x0, x1], stopping at `stop(x)` when given */
function Rain({ x0, x1, t, stop, op = 1, from = 660 }: { x0: number; x1: number; t: number; stop?: (x: number) => number | null; op?: number; from?: number }) {
  const n = Math.max(6, Math.round((x1 - x0) / 46));
  return (
    <g opacity={op}>
      {Array.from({ length: n }, (_, i) => {
        const x = x0 + ((i * 97) % (x1 - x0));
        const fall = (t * 1.25 + i * 0.37) % 1;
        const floor = stop?.(x) ?? GROUND - 30;
        const y = lerp(from, floor, fall);
        return <line key={i} x1={x} y1={y} x2={x - 9} y2={y + 42} stroke={S.mute} strokeWidth={5} strokeLinecap="round" opacity={0.5 * (1 - fall * 0.4)} />;
      })}
    </g>
  );
}

const Cloud = ({ x, y, s = 1, op = 1 }: { x: number; y: number; s?: number; op?: number }) => (
  <path d={`M${x - 150 * s} ${y} q0 -70 70 -70 q20 -60 90 -50 q60 -30 100 30 q60 0 60 60 z`} fill={S.stageTop} stroke={S.mute} strokeWidth={7} strokeLinejoin="round" opacity={op} />
);

/** where the story happens, drawn faint behind the stage */
export function Backdrop({ place, t }: { place: Place; t: number }): ReactNode {
  const faint = { stroke: S.dim, strokeWidth: 6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  switch (place) {
    case "home":
      return (
        <g {...faint}>
          <rect x={150} y={GROUND - 780} width={260} height={300} rx={10} />
          <path d={`M280 ${GROUND - 780} V${GROUND - 480} M150 ${GROUND - 630} H410`} />
          <rect x={760} y={GROUND - 740} width={170} height={130} rx={8} />
          <path d={`M790 ${GROUND - 640} l40 -50 l30 30 l25 -20 l20 40`} />
          <path d={`M990 ${GROUND} V${GROUND - 420} M940 ${GROUND - 420} h100 l-20 -70 h-60 z`} />
          <circle cx={990} cy={GROUND - 395} r={22} fill={S.gold} stroke="none" opacity={0.25} />
        </g>
      );
    case "city":
      return (
        <g {...faint}>
          {[[20, 380], [150, 520], [290, 300], [430, 600], [600, 420], [740, 540], [880, 340], [980, 480]].map(([x, h], i) => (
            <g key={i}>
              <rect x={x} y={GROUND - h} width={110} height={h} />
              {Array.from({ length: Math.floor(h / 110) }, (_, j) => <rect key={j} x={x + 30 + (j % 2) * 34} y={GROUND - h + 40 + j * 90} width={18} height={26} fill={S.gold} stroke="none" opacity={(i + j) % 3 === 0 ? 0.25 + 0.2 * Math.sin(t * 2 + i + j) : 0.06} />)}
            </g>
          ))}
        </g>
      );
    case "hospital":
      return (
        <g {...faint}>
          <rect x={600} y={GROUND - 640} width={420} height={640} />
          <path d={`M810 ${GROUND - 600} v80 M770 ${GROUND - 560} h80`} stroke={S.gold} opacity={0.45} strokeWidth={12} />
          {Array.from({ length: 8 }, (_, i) => <rect key={i} x={640 + (i % 4) * 92} y={GROUND - 460 + Math.floor(i / 4) * 150} width={56} height={70} rx={6} />)}
          <path d={`M60 ${GROUND - 200} h160 v200 M100 ${GROUND - 200} v-60 h80 v60`} />
        </g>
      );
    case "office":
      return (
        <g {...faint}>
          <rect x={90} y={GROUND - 780} width={900} height={400} rx={10} />
          <path d={`M390 ${GROUND - 780} V${GROUND - 380} M690 ${GROUND - 780} V${GROUND - 380} M90 ${GROUND - 580} H990`} />
          <path d={`M960 ${GROUND} l-20 -90 h80 l-20 90 z M980 ${GROUND - 90} q-50 -80 -10 -150 M980 ${GROUND - 90} q40 -70 10 -140`} />
        </g>
      );
    case "park":
      return (
        <g {...faint}>
          <path d={`M120 ${GROUND} V${GROUND - 300}`} /><circle cx={120} cy={GROUND - 390} r={110} />
          <path d={`M990 ${GROUND} V${GROUND - 240}`} /><circle cx={990} cy={GROUND - 320} r={90} />
          <circle cx={860} cy={GROUND - 640} r={50} stroke={S.gold} opacity={0.4} />
          {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${60 + i * 100} ${GROUND - 4} l8 -22 M${74 + i * 100} ${GROUND - 4} l-4 -18`} />)}
        </g>
      );
    case "beach":
      return (
        <g {...faint}>
          <path d={`M0 ${GROUND - 280} H${W}`} />
          <path d={`M720 ${GROUND - 280} a100 100 0 0 1 200 0`} stroke={S.gold} opacity={0.45} />
          {[0, 1, 2].map((i) => <path key={i} d={`M${60 + i * 50 + Math.sin(t + i) * 20} ${GROUND - 220 + i * 60} q60 -24 120 0 t120 0 t120 0`} />)}
          <path d={`M110 ${GROUND} q-10 -260 60 -420 M170 ${GROUND - 420} q-80 -20 -130 30 M170 ${GROUND - 420} q70 -50 140 0 M170 ${GROUND - 420} q-20 -80 40 -120`} />
        </g>
      );
    case "night":
      return (
        <g>
          <path d={`M880 ${GROUND - 700} a70 70 0 1 0 60 100 a56 56 0 1 1 -60 -100 z`} fill={S.ink} opacity={0.22} />
          {Array.from({ length: 16 }, (_, i) => <circle key={i} cx={(i * 211) % W} cy={GROUND - 420 - ((i * 137) % 300)} r={4 + (i % 3)} fill={S.ink} opacity={0.15 + 0.25 * clamp01(Math.sin(t * 2 + i) * 0.5 + 0.5)} />)}
        </g>
      );
    case "rain":
      return <g><Cloud x={260} y={GROUND - 590} op={0.5} /><Cloud x={840} y={GROUND - 620} s={0.85} op={0.5} /><Rain x0={20} x1={W - 20} t={t} op={0.6} /></g>;
    // more places than a stage and a room (owner, 2026-12-18: "ไม่จำเป็นต้องต้องเป็นฉากเวทีหรือในบ้านเสมอไป")
    case "road": {
      // a road running away to the hills, its lane marks moving toward us
      const hz = GROUND - 330;
      const dash = (t * 0.6) % 1;
      return (
        <g {...faint}>
          <path d={`M0 ${hz + 20} q270 -90 540 -20 q270 -70 540 10`} />
          <path d={`M470 ${hz + 10} L60 ${GROUND} M610 ${hz + 10} L1020 ${GROUND}`} />
          {[0, 1, 2, 3].map((i) => {
            const k = (i + dash) / 4;
            const y = lerp(hz + 20, GROUND, k * k);
            return <path key={i} d={`M540 ${y} v${10 + 40 * k}`} stroke={S.gold} opacity={0.35} strokeWidth={4 + 6 * k} />;
          })}
          <path d={`M150 ${hz + 60} V${hz - 60}`} /><circle cx={150} cy={hz - 100} r={46} />
          <path d={`M930 ${hz + 50} V${hz - 40}`} /><circle cx={930} cy={hz - 76} r={38} />
        </g>
      );
    }
    case "cafe":
      return (
        <g {...faint}>
          <path d={`M110 ${GROUND - 760} h860 l-40 70 h-780 z`} />
          {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${150 + i * 130} ${GROUND - 690} q65 40 130 0`} />)}
          <rect x={150} y={GROUND - 640} width={780} height={260} rx={10} />
          <path d={`M540 ${GROUND - 640} V${GROUND - 380}`} />
          <path d={`M840 ${GROUND} V${GROUND - 170} M770 ${GROUND - 170} h140`} />
          <path d={`M800 ${GROUND - 170} v-34 h34 v34 M870 ${GROUND - 170} v-28 h28 v28`} />
          <path d={`M817 ${GROUND - 214} q8 -18 0 -30 M884 ${GROUND - 206} q8 -16 0 -26`} stroke={S.gold} opacity={0.3 + 0.2 * Math.sin(t * 3)} />
        </g>
      );
    case "school":
      return (
        <g {...faint}>
          <path d={`M560 ${GROUND - 520} L800 ${GROUND - 660} L1040 ${GROUND - 520} M590 ${GROUND - 520} V${GROUND} M1010 ${GROUND - 520} V${GROUND}`} />
          {Array.from({ length: 6 }, (_, i) => <rect key={i} x={620 + (i % 3) * 130} y={GROUND - 470 + Math.floor(i / 3) * 150} width={70} height={80} rx={6} />)}
          <path d={`M770 ${GROUND} v-110 h60 v110`} />
          <path d={`M180 ${GROUND} V${GROUND - 620}`} />
          <path d={`M180 ${GROUND - 620} q50 ${-10 + 12 * Math.sin(t * 3)} 100 0 v60 q-50 ${10 - 12 * Math.sin(t * 3)} -100 0 z`} fill={S.gold} stroke="none" opacity={0.3} />
        </g>
      );
    case "hills":
      return (
        <g {...faint}>
          <path d={`M520 ${GROUND - 330} a150 150 0 0 1 300 0`} stroke={S.gold} opacity={0.45} />
          <path d={`M0 ${GROUND - 300} q240 -160 520 -10 q260 -150 560 -40`} />
          <path d={`M0 ${GROUND - 150} q300 -110 600 -20 q240 -80 480 -10`} />
          {[0, 1, 2].map((i) => {
            const x = 220 + i * 90 + ((t * 30) % 200);
            const y = GROUND - 620 - i * 30;
            return <path key={i} d={`M${x} ${y} q14 -14 28 0 q14 -14 28 0`} strokeWidth={4} />;
          })}
        </g>
      );
    default:
      return null;
  }
}

/** the pose of a hand held to the ear */
const PHONE: Pose = { lean: 0, hl: [7, 3], hr: [-7, -3], al: [140, 255], ar: [-12, -6] };
/** the pose of a hand held up, an umbrella in it */
const HOLD_UP: Pose = { lean: 0, hl: [7, 3], hr: [-7, -3], al: [160, 175], ar: [-30, 10] };

/** one of the story's own pictures at the shot's moment: what stick.tsx would draw for it, and where the light falls */
export function moreArt(shape: Shape, c: ShotCtx): { art: ReactNode; spot: number } | null {
  const { t, u, len, enter, giveK } = c;
  switch (shape) {
    case "walk": {
      const k = ramp(u, 0, Math.max(1, len));
      const x = lerp(170, 880, k);
      const behind = c.cast === "family" || c.cast === "kid" || c.cast === "partner";
      return {
        spot: x,
        art: (
          <>
            {behind ? <Figure x={x - 170} scale={c.cast === "partner" ? 0.88 : 0.58} pose={walkPose((x - 170) * Math.PI / 80)} opacity={enter * ramp(u, 0.2, 0.6)} /> : null}
            <Figure x={x} pose={walkPose(x * Math.PI / 95)} opacity={enter} />
          </>
        ),
      };
    }
    case "dream": {
      const x = 300;
      const k = ramp(u, 0.4, 1.2);
      const cx = 730;
      const cy = GROUND - 470;
      const what = c.v % 3;
      return {
        spot: 480,
        art: (
          <>
            <Figure x={x} pose={mix(POSES.stand, POSES.think, ramp(u, 0.1, 0.7))} opacity={enter} />
            <circle cx={400} cy={GROUND - 500} r={14} fill={S.ink} opacity={ramp(u, 0.2, 0.5)} />
            <circle cx={455} cy={GROUND - 540} r={22} fill={S.ink} opacity={ramp(u, 0.3, 0.6)} />
            <g opacity={k} transform={`translate(${cx} ${cy}) scale(${0.8 + 0.2 * easeOut(k)}) translate(${-cx} ${-cy})`}>
              <ellipse cx={cx} cy={cy} rx={235} ry={135} fill={S.stageTop} stroke={S.ink} strokeWidth={8} filter="url(#st-glow)" />
              {what === 0 ? (
                <g {...line} stroke={S.gold} strokeWidth={9}>
                  <path d={`M${cx - 110} ${cy + 80} V${cy - 10} L${cx} ${cy - 90} L${cx + 110} ${cy - 10} V${cy + 80} Z`} />
                  <rect x={cx - 30} y={cy + 10} width={60} height={70} fill={S.gold} fillOpacity={0.35 * ramp(u, 1, 1.8)} />
                </g>
              ) : what === 1 ? (
                <g>
                  {[-90, 0, 90].map((dx, i) => <Figure key={i} x={cx + dx} ground={cy + 110} scale={i === 1 ? 0.3 : 0.38} tone={S.gold} pose={mix(POSES.stand, POSES.cheer, ramp(u, 1 + i * 0.15, 1.6 + i * 0.15))} />)}
                </g>
              ) : (
                <g>{[-80, 0, 80].map((dx, i) => <CoinPile key={i} x={cx + dx} y={cy + 100} n={(2 + i * 2) * ramp(u, 0.9 + i * 0.2, 1.8 + i * 0.2)} r={30} />)}</g>
              )}
            </g>
          </>
        ),
      };
    }
    case "house": {
      const hx = 760;
      const lightK = Math.max(giveK, ramp(u, 0.8, 1.8));
      const x = lerp(160, 470, ramp(u, 0, Math.min(1.6, len * 0.5)));
      return {
        spot: 600,
        art: (
          <>
            <g {...line} filter="url(#st-glow)" opacity={enter}>
              <path d={`M${hx - 190} ${GROUND} V${GROUND - 330} H${hx + 190} V${GROUND}`} />
              <path d={`M${hx - 230} ${GROUND - 310} L${hx} ${GROUND - 520} L${hx + 230} ${GROUND - 310}`} />
              <rect x={hx - 140} y={GROUND - 260} width={110} height={100} rx={8} fill={S.gold} fillOpacity={0.55 * lightK} />
              <rect x={hx + 40} y={GROUND - 200} width={90} height={200} rx={8} />
            </g>
            <rect x={hx - 140} y={GROUND - 260} width={110} height={100} rx={8} fill={S.gold} opacity={0.35 * lightK} filter="url(#st-soft)" />
            <Figure x={x} pose={u < Math.min(1.6, len * 0.5) ? walkPose(x * Math.PI / 95) : mix(POSES.stand, POSES.open, lightK)} opacity={enter} />
          </>
        ),
      };
    }
    case "umbrella": {
      const x = 430;
      const open = ramp(u, 0.3, 1.1);
      const pose = mix(POSES.stand, HOLD_UP, ramp(u, 0, 0.5));
      const hand = bodyOf(x, pose).arms[0][2];
      const top = hand[1] - 30;
      const r = 250 * (0.3 + 0.7 * easeOut(open));
      const cx = hand[0];
      const stop = (dx: number) => (Math.abs(dx - cx) < r * 0.95 ? top - Math.sqrt(Math.max(0, r * r - (dx - cx) ** 2)) * 0.3 + 10 : null);
      return {
        spot: cx + 60,
        art: (
          <>
            <Rain x0={60} x1={W - 60} t={t} stop={open > 0.6 ? stop : undefined} />
            <CastRow cast={c.cast} x={x + 150} k={giveK} op={enter} t={u} />
            <Figure x={x} pose={pose} opacity={enter} />
            <g opacity={enter * clamp01(open * 1.5)} filter="url(#st-soft)">
              <path d={`M${cx - r} ${top} Q${cx} ${top - r * 0.62} ${cx + r} ${top} Q${cx + r * 0.5} ${top - 30} ${cx} ${top} Q${cx - r * 0.5} ${top - 30} ${cx - r} ${top} Z`} fill={S.gold} fillOpacity={0.18} stroke={S.gold} strokeWidth={9} strokeLinejoin="round" />
              <path d={`M${cx} ${top} V${hand[1] + 40}`} stroke={S.gold} strokeWidth={8} strokeLinecap="round" />
            </g>
          </>
        ),
      };
    }
    case "hug": {
      const k = ramp(u, 0.2, 1.2);
      const a = lerp(360, 470, k);
      const b = lerp(740, 600, k);
      const kid = c.cast === "kid" || c.cast === "family";
      const old = c.cast === "parents";
      return {
        spot: (a + b) / 2,
        art: (
          <>
            <Dome x0={260} x1={820} h={470} k={ramp(u, 1, 1.8)} />
            <Figure x={a} pose={mix(POSES.stand, POSES.open, k)} opacity={enter} />
            <Figure x={b} scale={kid ? 0.62 : 0.88} pose={mix(old ? POSES.old : POSES.stand, POSES.open, k)} opacity={enter} />
          </>
        ),
      };
    }
    case "phone": {
      const x = 420;
      const ring = u < 1.4 ? 1 : 1 - ramp(u, 1.4, 1.8);
      const pose = mix(POSES.stand, PHONE, ramp(u, 0.2, 0.7));
      const hand = bodyOf(x, pose).arms[0][2];
      return {
        spot: x + 80,
        art: (
          <>
            <Figure x={x} pose={pose} opacity={enter} />
            <rect x={hand[0] - 14} y={hand[1] - 40} width={30} height={60} rx={8} fill={S.ink} opacity={enter} />
            {[0, 1, 2].map((i) => {
              const q = (u * 1.6 + i / 3) % 1;
              return <path key={i} d={`M${hand[0] + 40 + q * 40} ${hand[1] - 60 - q * 30} a${50 + q * 60} ${50 + q * 60} 0 0 1 0 ${80 + q * 80}`} fill="none" stroke={S.gold} strokeWidth={6} strokeLinecap="round" opacity={ring * (1 - q) * enter} />;
            })}
            <Shield x={760} y={GROUND - 520} size={120} k={Math.max(giveK, ramp(u, Math.max(1.6, len * 0.55), Math.max(2.4, len * 0.55 + 0.8)))} />
          </>
        ),
      };
    }
    case "clock": {
      const cx = 700;
      const cy = GROUND - 430;
      const r = 190;
      const k = clamp01(u / Math.max(1, len));
      const m = u * 540;
      return {
        spot: 520,
        art: (
          <>
            <Figure x={280} pose={mix(POSES.stand, POSES.pointUp, ramp(u, 0.2, 0.7))} opacity={enter} />
            <g opacity={enter} filter="url(#st-glow)">
              <circle cx={cx} cy={cy} r={r} fill={S.stageTop} stroke={S.ink} strokeWidth={10} />
              {Array.from({ length: 12 }, (_, i) => {
                const a = (i / 12) * Math.PI * 2;
                return <line key={i} x1={cx + Math.sin(a) * (r - 26)} y1={cy - Math.cos(a) * (r - 26)} x2={cx + Math.sin(a) * (r - 46)} y2={cy - Math.cos(a) * (r - 46)} stroke={S.mute} strokeWidth={6} strokeLinecap="round" />;
              })}
              <line x1={cx} y1={cy} x2={cx + Math.sin((m * Math.PI) / 180) * (r - 60)} y2={cy - Math.cos((m * Math.PI) / 180) * (r - 60)} stroke={S.ink} strokeWidth={9} strokeLinecap="round" />
              <line x1={cx} y1={cy} x2={cx + Math.sin((m / 12 * Math.PI) / 180) * (r - 100)} y2={cy - Math.cos((m / 12 * Math.PI) / 180) * (r - 100)} stroke={S.gold} strokeWidth={12} strokeLinecap="round" />
            </g>
            <circle cx={cx} cy={cy} r={r + 26} fill="none" stroke={S.gold} strokeWidth={8} strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - k} transform={`rotate(-90 ${cx} ${cy})`} filter="url(#st-soft)" />
          </>
        ),
      };
    }
    case "rain": {
      const x = 470;
      const hunch = ramp(u, 0.3, 1);
      return {
        spot: x,
        art: (
          <>
            <Cloud x={420} y={GROUND - 560} s={1.1} op={enter} />
            <Cloud x={760} y={GROUND - 600} s={0.9} op={enter * 0.8} />
            <Rain x0={260} x1={900} t={t} op={enter} />
            <Figure x={x} pose={mix(POSES.stand, mix(POSES.stand, POSES.bowed, 0.35), hunch)} opacity={enter} />
          </>
        ),
      };
    }
    case "desk": {
      const sx = 360;
      const top = GROUND - 300;
      const type = Math.sin(t * 14) * 6;
      const pose: Pose = { ...POSES.sit, al: [70 + type, 100], ar: [60 - type, 96] };
      return {
        spot: 560,
        art: (
          <>
            <g {...line} filter="url(#st-glow)" opacity={enter}>
              <path d={`M${sx - 60} ${GROUND - 126} H${sx + 50} M${sx - 50} ${GROUND - 126} V${GROUND} M${sx + 40} ${GROUND - 126} V${GROUND} M${sx - 60} ${GROUND - 126} V${GROUND - 320}`} />
              <path d={`M480 ${top} H940 M510 ${top} V${GROUND} M910 ${top} V${GROUND}`} />
              <path d={`M560 ${top - 8} H760 M600 ${top - 8} L640 ${top - 170} H800 L760 ${top - 8}`} />
            </g>
            <path d={`M650 ${top - 150} H790 L758 ${top - 28} H620 Z`} fill={S.gold} opacity={0.25 + 0.1 * Math.sin(t * 3)} filter="url(#st-soft)" />
            <Figure x={sx} pose={pose} seatY={GROUND - 126} opacity={enter} />
          </>
        ),
      };
    }
    case "tree": {
      const tx = 700;
      const grow = easeOut(ramp(u, 0.1, Math.max(1.2, len * 0.55)));
      const trunk = 360 * grow;
      const crown = 210 * grow;
      const fruits = [[-110, -40], [60, -120], [120, 10], [-30, -150], [-140, -170], [150, -100], [0, -20]];
      const ripe = Math.max(giveK, ramp(u, len * 0.45, len * 0.9));
      return {
        spot: 600,
        art: (
          <>
            <Figure x={300} pose={mix(POSES.stand, POSES.point, ramp(u, 0.2, 0.7))} opacity={enter} />
            <g {...line} filter="url(#st-glow)">
              <path d={`M${tx} ${GROUND} V${GROUND - trunk} M${tx} ${GROUND - trunk * 0.55} l-70 -70 M${tx} ${GROUND - trunk * 0.7} l60 -60`} strokeWidth={14} />
              {crown > 5 ? <circle cx={tx} cy={GROUND - trunk - crown * 0.4} r={crown} /> : null}
            </g>
            {fruits.map(([dx, dy], i) => <Coin key={i} x={tx + dx * grow} y={GROUND - trunk - crown * 0.4 + dy * grow + 60} r={24} op={clamp01(ripe * fruits.length - i)} />)}
          </>
        ),
      };
    }
    case "mountain": {
      const p = ramp(u, 0.2, Math.max(1, len * 0.85));
      const x = lerp(340, 770, p);
      const y = GROUND - ((x - 240) / 560) * 520;
      const flag = ramp(p, 0.92, 1);
      return {
        spot: x,
        art: (
          <>
            <path d={`M240 ${GROUND} L800 ${GROUND - 520} L1080 ${GROUND - 100} L1080 ${GROUND} Z`} fill={S.stageTop} stroke={S.ink} strokeWidth={9} strokeLinejoin="round" filter="url(#st-glow)" opacity={enter} />
            <path d={`M240 ${GROUND} L${x} ${y}`} stroke={S.gold} strokeWidth={6} strokeLinecap="round" filter="url(#st-soft)" opacity={enter} />
            <g opacity={flag}>
              <path d={`M800 ${GROUND - 520} V${GROUND - 660}`} stroke={S.ink} strokeWidth={8} strokeLinecap="round" />
              <path d={`M800 ${GROUND - 660} l100 32 l-100 32 z`} fill={S.gold} filter="url(#st-soft)" />
            </g>
            <Figure x={x} ground={y} scale={0.62} pose={p < 1 ? walkPose(x * Math.PI / 60) : mix(POSES.stand, POSES.cheer, ramp(u, len * 0.85, len * 0.85 + 0.5))} opacity={enter} />
          </>
        ),
      };
    }
    case "calendar": {
      const cx = 720;
      const cy = GROUND - 520;
      const n = Math.floor(Math.max(0, u - 0.4) / 0.55);
      const flip = (Math.max(0, u - 0.4) % 0.55) / 0.55;
      return {
        spot: 520,
        art: (
          <>
            <Figure x={260} pose={mix(POSES.stand, POSES.point, ramp(u, 0.2, 0.6))} opacity={enter} />
            <CoinPile x={430} n={Math.min(9, n)} r={30} />
            <g opacity={enter} filter="url(#st-glow)">
              <rect x={cx - 170} y={cy - 150} width={340} height={340} rx={22} fill={S.stageTop} stroke={S.ink} strokeWidth={9} />
              <rect x={cx - 170} y={cy - 150} width={340} height={70} rx={22} fill={S.gold} opacity={0.75} />
              {Array.from({ length: 20 }, (_, i) => <circle key={i} cx={cx - 120 + (i % 5) * 60} cy={cy - 30 + Math.floor(i / 5) * 54} r={9} fill={i <= (n * 3) % 20 ? S.gold : S.dim} />)}
              {[-80, 80].map((dx) => <rect key={dx} x={cx + dx - 8} y={cy - 172} width={16} height={46} rx={8} fill={S.ink} />)}
            </g>
            {u > 0.4 ? <rect x={cx - 170} y={cy - 80} width={340} height={270 * (1 - flip)} fill={S.stageTop} stroke={S.mute} strokeWidth={5} opacity={0.9 * (1 - flip)} /> : null}
          </>
        ),
      };
    }
    case "scale": {
      const [a, b] = [...c.items].sort((p, q) => bahtOf(p) - bahtOf(q));
      const said = (f: SpokenFigure | undefined) => (f ? ramp(t, c.saidAt(f), c.saidAt(f) + 0.5) : 0);
      const ka = said(a);
      const kb = said(b);
      const tilt = -6 * ka + 14 * kb;
      const px = 660;
      const top = GROUND - 470;
      const arm = 260;
      const ends = [-1, 1].map((sgn) => [px + sgn * arm * Math.cos((tilt * Math.PI) / 180), top + sgn * arm * Math.sin((tilt * Math.PI) / 180)]);
      return {
        spot: px,
        art: (
          <>
            <Figure x={220} pose={mix(POSES.stand, POSES.point, ramp(u, 0.2, 0.6))} opacity={enter} />
            <g {...line} opacity={enter} filter="url(#st-glow)">
              <path d={`M${px} ${GROUND} V${top} M${px - 90} ${GROUND} H${px + 90}`} />
              <path d={`M${ends[0][0]} ${ends[0][1]} L${ends[1][0]} ${ends[1][1]}`} />
              {ends.map(([x, y], i) => <path key={i} d={`M${x} ${y} l-70 150 h140 z`} strokeWidth={7} />)}
            </g>
            <Coin x={ends[0][0]} y={ends[0][1] + 136} r={26} op={ka} />
            <CoinPile x={ends[1][0]} y={ends[1][1] + 150} n={6 * kb} r={30} />
            {[a, b].map((f, i) => (f ? <text key={i} x={ends[i][0]} y={ends[i][1] + 210} fontFamily="Prompt" fontWeight={600} fontSize={34} fill={S.gold} textAnchor="middle" opacity={i ? kb : ka}>{short(f)}</text> : null))}
          </>
        ),
      };
    }
    default:
      return null;
  }
}
