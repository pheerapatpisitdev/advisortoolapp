import type { CSSProperties, ReactNode } from "react";
import { STICK_COLORS as S } from "@/lib/card-theme";
import { figureText, type SpokenFigure } from "./classic-fill";
import type { QuoteVideoFacts } from "./script";
import { bahtOf, isAmount, type StickPlan, type StickScene, type StickShot } from "./stick-plan";
import { CastRow, moreArt } from "./stick-more";
import { TABLE_SHAPES, tableArt, type TableShape } from "./stick-table";
import {
  Bed, Box, Bubble, Bulb, Coin, CoinPile, Dome, easeOut, Figure, GROUND, H, Jar, lerp, mix, Paper, POSES, ramp, Shield, Spot,
  StageDefs, W, walkPose, wavePose, clamp01,
} from "./stick-rig";

/**
 * แอนิเมชันแบบใหม่, one frame (owner, 2026-12-17; stick-plan.ts says which picture tells which scene): a dark stage,
 * the plan's name at the top, the figure said last large in gold, the scene's picture on the floor, the road of
 * age under it, the words being said, and the agent's name at the foot. Drawn at clip time T; nothing is kept.
 */

const XFADE = 0.5;
/** the road of age, across the floor */
const R0 = 150;
const R1 = 880;
const box = (s: CSSProperties = {}): CSSProperties => ({ display: "flex", ...s });

export interface StickContact { name: string; phone: string; line?: string }

/** when figure k of a scene is said, in scene time */
const saidAt = (sc: StickScene, k: number) => sc.starts[k] ?? Infinity;
/** the scene's figures said by t, with when */
const saidBy = (sc: StickScene, list: SpokenFigure[], t: number) => list.map((f) => ({ f, at: saidAt(sc, f.k) })).filter((x) => x.at <= t);
/** when the shot's first figure is said, or a beat in when it says none */
const firstAt = (sc: StickScene, sh: StickShot) => Math.min(sh.figures.length ? saidAt(sc, sh.figures[0].k) : Infinity, sh.at + Math.max(0.8, (sh.end - sh.at) * 0.35));
/** the moment the plan gives: when the shot's largest amount is said, or a little past its middle when it says none */
function giveAt(sc: StickScene, sh: StickShot) {
  const big = sh.figures.filter(isAmount).reduce<SpokenFigure | undefined>((m, f) => (!m || bahtOf(f) > bahtOf(m) ? f : m), undefined);
  const at = big ? saidAt(sc, big.k) : Infinity;
  return Number.isFinite(at) ? at : sh.at + Math.max(1, (sh.end - sh.at) * 0.55);
}
/** what a figure is: the word the voice puts before it, when that is not a figure itself */
function labelOf(sc: StickScene, f: SpokenFigure): string {
  if (f.label) return f.label;
  const w = (sc.words[f.k - 1] ?? "").replace(/(ค่ะ|คะ|ครับ|นะคะ|นะครับ)$/, "");
  return w && !/\d/.test(w) && w.length <= 24 ? w : "";
}
const hookEnd = (sc: StickScene) => (sc.hookWords ? sc.starts[sc.hookWords] ?? Infinity : 0);
const unitWord = (f: SpokenFigure) => f.unit ?? "";
const short = (f: SpokenFigure) => `${figureText(f.value, f.decimals)}${f.unit ? ` ${f.unit}` : ""}`;

function ageX(plan: StickPlan, age: number) {
  const r = plan.road;
  if (!r) return W / 2;
  return R0 + ((age - r.from) / Math.max(1, r.to - r.from)) * (R1 - R0);
}
/** when a scene walks the road: in its shot on the road, else the whole scene */
function roadWindow(sc: StickScene): [number, number] {
  const on = sc.shots.find((x) => x.shape === "savings" || x.shape === "road" || x.shape === "bench");
  return on && sc.shots.length > 1 ? [on.at + 0.3, Math.max(on.at + 0.9, on.end - 0.4)] : [0.3, Math.max(0.9, sc.dur - 0.9)];
}
/** how far along the road a scene stands at t: the age it has reached */
function ageAt(sc: StickScene, t: number) {
  if (!sc.road) return 0;
  const [a, b] = roadWindow(sc);
  return lerp(sc.road[0], sc.road[1], ramp(t, a, b));
}

/** the road of age under the floor: the ages the plan marks, lit in gold up to `age` */
function AgeRoad({ plan, age }: { plan: StickPlan; age: number }) {
  const r = plan.road;
  if (!r) return <line x1={R0 - 50} y1={GROUND} x2={R1 + 50} y2={GROUND} stroke={S.dim} strokeWidth={4} strokeLinecap="round" />;
  const ticks: number[] = [];
  for (let a = Math.ceil(r.from / 5) * 5; a <= r.to; a += 5) ticks.push(a);
  // the plan's own marks, none crowding the next
  const marks = r.marks.filter((m, i, all) => i === 0 || i === all.length - 1 || (Math.abs(ageX(plan, m.age) - ageX(plan, all[0].age)) >= 190 && all.slice(i + 1).every((n) => Math.abs(ageX(plan, n.age) - ageX(plan, m.age)) >= 190)));
  return (
    <g>
      <line x1={R0 - 50} y1={GROUND} x2={R1 + 50} y2={GROUND} stroke={S.dim} strokeWidth={4} strokeLinecap="round" />
      {age > r.from ? <line x1={ageX(plan, r.from)} y1={GROUND} x2={ageX(plan, Math.min(age, r.to))} y2={GROUND} stroke={S.gold} strokeWidth={6} strokeLinecap="round" filter="url(#st-soft)" /> : null}
      {ticks.map((a) => <line key={a} x1={ageX(plan, a)} y1={GROUND + 18} x2={ageX(plan, a)} y2={GROUND + 28} stroke={a <= age ? S.gold : S.dim} strokeWidth={3} strokeLinecap="round" />)}
      {marks.map((m) => {
        const on = Math.abs(age - m.age) < 0.6;
        const past = m.age <= age + 0.01;
        const x = ageX(plan, m.age);
        return (
          <g key={`${m.age}-${m.word}`}>
            <rect x={x - 62} y={GROUND + 50} width={124} height={52} rx={26} fill={on ? S.gold : "none"} stroke={on || past ? S.gold : S.dim} strokeWidth={2.5} />
            <text x={x} y={GROUND + 86} fontFamily="Prompt" fontWeight={on ? 600 : 400} fontSize={30} fill={on ? S.onGold : past ? S.gold : S.mute} textAnchor="middle">{`อายุ ${m.age}`}</text>
            <text x={x} y={GROUND + 140} fontFamily="Prompt" fontWeight={400} fontSize={26} fill={past ? S.soft : S.faint} textAnchor="middle">{m.word}</text>
          </g>
        );
      })}
    </g>
  );
}

/** a question mark over a head, pulsing */
const Ask = ({ x, y, k, t }: { x: number; y: number; k: number; t: number }) => (k > 0.01 ? (
  <text x={x} y={y + Math.sin(t * 3) * 8} fontFamily="Prompt" fontWeight={800} fontSize={120} fill={S.gold} filter="url(#st-soft)" opacity={k}>?</text>
) : null);

/** one scene's picture on the floor at scene time t; `spot` is where the light falls */
function stageOf(plan: StickPlan, sc0: StickScene, sh: StickShot, t: number, contact: StickContact, v: number): { art: ReactNode; spot: number; html?: ReactNode } {
  // the shot's own picture and what it draws, over the scene's words and times
  const sc: StickScene = { ...sc0, shape: sh.shape, items: sh.items };
  const first = firstAt(sc, sh);
  const give = giveAt(sc, sh);
  const giveK = ramp(t, give, give + 0.9);
  const u = t - sh.at;
  const intro = ramp(u, 0, 0.5);
  const said = saidBy(sc, sc.items, t);
  const enter = ramp(u, 0, 0.45);
  const len = Math.max(0.6, sh.end - sh.at);
  if (TABLE_SHAPES.includes(sh.shape as TableShape) && plan.table) {
    const drawn = tableArt(sh.shape as TableShape, { t, u, len, enter, table: plan.table });
    if (drawn) return drawn;
  }
  const more = moreArt(sh.shape, { t, u, len, enter, giveK, items: sh.items, saidAt: (f) => saidAt(sc, f.k), cast: plan.cast ?? "family", v });
  if (more) return more;
  switch (sc.shape) {
    case "family": {
      const x = 360;
      return {
        spot: 520,
        art: (
          <>
            <Dome x0={190} x1={850} h={600} k={giveK} />
            <Figure x={x} pose={mix(POSES.stand, POSES.open, ramp(t, first, first + 0.6))} opacity={enter} />
            {plan.cast ? <CastRow cast={plan.cast} x={plan.cast === "team" ? 520 : 560} k={ramp(t, first, first + 0.8)} t={u} /> : (
              <>
                <Figure x={560} pose={mix(POSES.stand, POSES.hold, ramp(t, first + 0.2, first + 0.8))} scale={0.84} opacity={ramp(u, 0.15, 0.6)} />
                <Figure x={700} pose={mix(POSES.stand, POSES.cheer, ramp(t, first + 0.4, first + 1))} scale={0.6} opacity={ramp(u, 0.3, 0.75)} />
              </>
            )}
          </>
        ),
      };
    }
    case "burden": {
      const x = 470;
      const words = ["ค่าบ้าน", "ค่าเรียนลูก", "ค่าใช้จ่าย"];
      // a box a second from the start, each pressing the figure lower, till the plan takes them
      const room = Math.max(1.5, Math.min(3.2, give - sh.at - 0.4));
      const n = Math.min(3, Math.floor(clamp01((u - 0.3) / room) * 3.999));
      const weight = n / 3;
      const pose = mix(mix(POSES.stand, mix(POSES.carry, POSES.bowed, weight), ramp(u, 0.1, 0.5)), POSES.open, giveK);
      const hands = GROUND - 505 + weight * 30;
      return {
        spot: x,
        art: (
          <>
            <Figure x={x} pose={pose} opacity={enter} />
            {words.map((w, i) => {
              const drop = clamp01((u - 0.3 - (i * room) / 3) / 0.35);
              const lift = giveK * (20 + i * 10);
              return <Box key={w} x={x} y={hands - 26 - i * 60 - lift - (1 - easeOut(drop)) * 60} w={170} h={54} word={w} op={(i < n ? 1 : drop) * enter * (1 - ramp(giveK, 0, 0.6))} />;
            })}
            <Shield x={x + 250} y={GROUND - 560} size={120} k={giveK} />
          </>
        ),
      };
    }
    case "hospital": {
      const top = GROUND - 190;
      return {
        spot: 520,
        art: (
          <>
            <Bed x0={240} x1={790} top={top} op={enter} />
            <g transform={`translate(770 ${top - 22}) rotate(-90)`} opacity={enter}><Figure x={0} ground={0} pose={POSES.stand} /></g>
            <g opacity={enter}>
              <rect x={110} y={top - 380} width={200} height={140} rx={18} fill="none" stroke={S.ink} strokeWidth={7} filter="url(#st-glow)" />
              <path d={`M210 ${top - 240} L210 ${GROUND}`} stroke={S.ink} strokeWidth={7} strokeLinecap="round" opacity={0.7} />
              <path d={`M130 ${top - 310} l40 0 l16 -36 l24 72 l18 -36 l42 0`} stroke={S.gold} strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.5 + 0.5 * Math.abs(Math.sin(t * 2.4))} filter="url(#st-soft)" />
            </g>
            <Paper x={900} y={GROUND - 470} k={ramp(u, 0.3, Math.max(1, first))} op={enter * (1 - giveK * 0.6)} />
            <Shield x={560} y={top - 330} size={110} k={giveK} />
          </>
        ),
      };
    }
    case "shield": {
      const x = 340;
      const drops = Array.from({ length: 9 }, (_, i) => {
        const dx = 520 + i * 52;
        const fall = ((t * 1.1 + i * 0.37) % 1);
        const y = lerp(GROUND - 640, GROUND - 40, fall);
        return <line key={i} x1={dx} y1={y} x2={dx - 10} y2={y + 46} stroke={S.mute} strokeWidth={5} strokeLinecap="round" opacity={0.55 * (1 - fall * 0.4) * (dx > 540 && dx < 860 ? 1 - giveK : 1)} />;
      });
      return {
        spot: 520,
        art: (
          <>
            {drops}
            <Figure x={x} pose={mix(POSES.stand, POSES.hold, ramp(t, first, first + 0.5))} opacity={enter} />
            <Figure x={720} pose={mix(POSES.stand, POSES.cheer, giveK)} scale={0.72} opacity={enter} />
            <Shield x={700} y={GROUND - 505} size={120} k={giveK} />
          </>
        ),
      };
    }
    case "savings":
    case "road": {
      const age = ageAt(sc, t);
      const x = ageX(plan, age);
      const [wa, wb] = roadWindow(sc);
      const moving = Math.abs(ramp(t, wa, wb) - ramp(t + 0.05, wa, wb)) > 1e-5;
      const old = age >= 70;
      const pose = moving ? walkPose(x * Math.PI / (old ? 70 : 95), old) : old ? POSES.old : POSES.point;
      const r = plan.road;
      const stacks: ReactNode[] = [];
      if (sc.shape === "savings" && r && sc.road) {
        for (let a = Math.ceil((r.from + 2) / 5) * 5, i = 0; a <= sc.road[1]; a += 5, i++) {
          const shown = clamp01((age - a + 1) / 1.5);
          if (shown > 0) stacks.push(<CoinPile key={a} x={ageX(plan, a)} n={(3 + i * 1.5) * shown} r={28} />);
        }
      }
      return { spot: x, art: <>{stacks}<Figure x={x} pose={pose} opacity={enter} /></> };
    }
    case "bench": {
      const age = ageAt(sc, t);
      const [wa, wb] = roadWindow(sc);
      const walkEnd = wa + (wb - wa) * 0.6;
      const k = ramp(t, wa, walkEnd);
      const atAge = sc.road ? lerp(sc.road[0], sc.road[1], k) : age;
      const bx = Math.min(R1 - 60, ageX(plan, sc.road?.[1] ?? age) + 10);
      const x = sc.road ? Math.min(ageX(plan, atAge), bx) : 400;
      const sit = ramp(t, walkEnd, walkEnd + 0.6);
      const pose = sit > 0 ? mix(POSES.stand, POSES.sit, sit) : walkPose(x * Math.PI / 95);
      const coins = [0, 1, 2, 3, 4].map((i) => {
        const c0 = walkEnd + 0.8 + i * 0.55;
        if (t < c0) return null;
        const q = ramp(t, c0, c0 + 0.6);
        return <Coin key={i} x={bx + 150} y={lerp(700, GROUND - 26 - i * 13, q)} r={30} />;
      });
      return {
        spot: bx,
        art: (
          <>
            <g stroke={S.ink} strokeWidth={10} strokeLinecap="round" filter="url(#st-glow)" opacity={0.85 * ramp(t, walkEnd - 0.6, walkEnd)}>
              <path d={`M${bx - 90} ${GROUND - 120} L${bx + 90} ${GROUND - 120}`} />
              <path d={`M${bx - 80} ${GROUND - 120} L${bx - 100} ${GROUND}`} /><path d={`M${bx + 80} ${GROUND - 120} L${bx + 100} ${GROUND}`} />
              <path d={`M${bx - 90} ${GROUND - 120} L${bx - 90} ${GROUND - 220}`} strokeWidth={8} />
            </g>
            {coins}
            <Figure x={sit > 0 ? bx : x} pose={pose} opacity={enter} />
          </>
        ),
      };
    }
    case "jar": {
      const x = 330;
      const jx = 700;
      const n = Math.floor(Math.max(0, u - 0.5) / 0.7);
      const drop = (Math.max(0, u - 0.5) % 0.7) / 0.7;
      return {
        spot: 520,
        art: (
          <>
            <Jar x={jx} fill={clamp01(n / 9) * 0.85} />
            {u > 0.5 ? <Coin x={lerp(x + 130, jx, drop)} y={lerp(GROUND - 470, GROUND - 260, drop * drop) - Math.sin(drop * Math.PI) * 90} r={28} op={drop < 0.9 ? 1 : (1 - drop) * 10} /> : null}
            <Figure x={x} pose={mix(POSES.stand, POSES.point, ramp(u, 0.1, 0.5))} opacity={enter} />
          </>
        ),
      };
    }
    case "bars": {
      const x = 190;
      const max = Math.max(...sc.items.map(bahtOf));
      const n = sc.items.length;
      const x0 = 330;
      const x1 = 1000;
      const gap = 26;
      const bw = (x1 - x0 - gap * (n - 1)) / n;
      return {
        spot: 600,
        art: (
          <>
            {sc.items.map((f, i) => {
              const at = saidAt(sc, f.k);
              const k = easeOut((t - at) / 0.7);
              if (t < at) return <rect key={i} x={x0 + i * (bw + gap)} y={GROUND - 6} width={bw} height={6} rx={3} fill={S.dim} />;
              const h = (80 + (bahtOf(f) / max) * 380) * k;
              const bx = x0 + i * (bw + gap);
              const last = said.length && said[said.length - 1].f === f;
              return (
                <g key={i}>
                  <rect x={bx} y={GROUND - h} width={bw} height={h} rx={12} fill={S.gold} opacity={last ? 0.5 : 0.22} />
                  <line x1={bx} y1={GROUND - h} x2={bx + bw} y2={GROUND - h} stroke={S.gold} strokeWidth={6} strokeLinecap="round" filter="url(#st-soft)" />
                  <text x={bx + bw / 2} y={GROUND - h - 24} fontFamily="Prompt" fontWeight={600} fontSize={n > 3 ? 26 : 32} fill={S.gold} textAnchor="middle" opacity={k}>{`${figureText(f.value, f.decimals)}${f.unit?.startsWith("ล้าน") ? " ล้าน" : ""}`}</text>
                </g>
              );
            })}
            <Figure x={x} pose={mix(POSES.stand, POSES.pointUp, ramp(u, 0.2, 0.7))} opacity={enter} />
          </>
        ),
      };
    }
    case "stairs":
    case "steps": {
      const n = sc.items.length;
      const stairs = sc.shape === "stairs";
      const x0 = 330;
      const x1 = 1010;
      const sw = (x1 - x0) / n;
      const rise = stairs ? Math.min(60, 190 / n) : 0;
      // the stone of what was said last (a choice said again is stepped back onto), and the one before it
      const heard = saidBy(sc, sc.figures, t).filter(({ f }) => sc.items.some((x) => x.value === f.value));
      const idx = (f: SpokenFigure) => sc.items.findIndex((x) => x.value === f.value);
      const on = said.length;
      const at = heard.length ? heard[heard.length - 1].at : 0;
      const hop = ramp(t, at, at + 0.4);
      const to = heard.length ? idx(heard[heard.length - 1].f) : -1;
      const from = heard.length > 1 ? idx(heard[heard.length - 2].f) : -1;
      const xOf = (i: number) => (i < 0 ? 200 : x0 + sw * i + sw / 2);
      const yOf = (i: number) => (i < 0 ? GROUND : GROUND - rise * (i + 1));
      const fx = lerp(xOf(from), xOf(to), hop);
      const fy = lerp(yOf(from), yOf(to), hop) - Math.sin(hop * Math.PI) * 70;
      const pose = hop > 0 && hop < 1 ? POSES.cheer : on === n && to === n - 1 ? mix(POSES.stand, POSES.cheer, ramp(t, at + 0.4, at + 0.9)) : POSES.stand;
      return {
        spot: fx,
        art: (
          <>
            {sc.items.map((f, i) => {
              const lit = stairs ? i < on : i === to;
              const y = stairs ? GROUND - rise * (i + 1) : GROUND - 30;
              const sx = x0 + sw * i + 8;
              return (
                <g key={i} opacity={enter}>
                  {stairs
                    ? <rect x={sx} y={y} width={sw - 16} height={GROUND - y} rx={10} fill={lit ? S.gold : S.stageTop} fillOpacity={lit ? 0.3 : 1} stroke={lit ? S.gold : S.dim} strokeWidth={4} />
                    : <ellipse cx={sx + (sw - 16) / 2} cy={GROUND - 10} rx={(sw - 30) / 2} ry={26} fill={lit ? S.gold : S.stageTop} fillOpacity={lit ? 0.45 : 1} stroke={lit ? S.gold : S.dim} strokeWidth={4} />}
                  <text x={sx + (sw - 16) / 2} y={stairs ? y - 20 : GROUND - 70} fontFamily="Prompt" fontWeight={600} fontSize={stairs ? (n > 3 ? 26 : 32) : 40} fill={lit || (!stairs && i < on) ? S.gold : S.mute} textAnchor="middle" opacity={stairs ? (i === to ? 1 - hop : i === from ? hop : 1) : i < on ? 1 : 0.5}>{short(f)}</text>
                </g>
              );
            })}
            <Figure x={fx} ground={fy} pose={pose} opacity={enter} scale={stairs ? 0.72 : 0.9} />
          </>
        ),
      };
    }
    case "list": {
      const x = 240;
      const rows = sc.items;
      return {
        spot: 400,
        art: (
          <>
            <rect x={430} y={GROUND - 600} width={590} height={560} rx={32} fill={S.stageTop} stroke={S.dim} strokeWidth={4} opacity={enter} />
            <Figure x={x} pose={mix(POSES.stand, POSES.point, ramp(u, 0.2, 0.7))} opacity={enter} />
          </>
        ),
        html: (
          <div style={box({ position: "absolute", left: 470, top: GROUND - 570, width: 510, height: 500, flexDirection: "column", justifyContent: "center", opacity: enter })}>
            {rows.map((f, i) => {
              const at = saidAt(sc, f.k);
              const k = clamp01((t - at) / 0.35);
              return (
                <div key={i} style={box({ flexDirection: "column", marginBottom: 18, opacity: t < at ? 0.25 : 1, transform: `translateX(${(1 - easeOut(k)) * 30}px)` })}>
                  <div style={box({ fontFamily: "Prompt", fontSize: 28, color: S.mute, minHeight: 34 })}>{labelOf(sc, f)}</div>
                  <div style={box({ fontFamily: "Prompt", fontWeight: 600, fontSize: 50, color: t < at ? S.mute : S.gold })}>{short(f)}</div>
                </div>
              );
            })}
          </div>
        ),
      };
    }
    case "team": {
      const xs = [170, 345, 540, 735, 910];
      const sc0 = [0.66, 0.78, 0.92, 0.78, 0.66];
      return {
        spot: 540,
        art: (
          <>
            <Dome x0={80} x1={1000} h={640} k={giveK} />
            {xs.map((x, i) => <Figure key={i} x={x} scale={sc0[i]} pose={mix(POSES.stand, i === 2 ? POSES.open : POSES.cheer, ramp(t, first + i * 0.1, first + 0.6 + i * 0.1))} opacity={ramp(u, i * 0.08, 0.4 + i * 0.08)} />)}
          </>
        ),
      };
    }
    case "qa": {
      const x = 400;
      const mid = sh.at + Math.max(1, len * 0.45);
      const k = ramp(t, mid, mid + 0.5);
      return { spot: x, art: <><Figure x={x} pose={mix(POSES.think, POSES.cheer, k)} opacity={enter} /><Ask x={x + 60} y={GROUND - 545} k={1 - k} t={t} /><Bulb x={x + 120} y={GROUND - 680} k={k} /></> };
    }
    case "contact": {
      const x = 250;
      return {
        spot: 400,
        art: <Figure x={x} pose={mix(POSES.stand, wavePose(t), ramp(u, 0.3, 0.8))} opacity={intro} />,
        html: (
          <div style={box({ position: "absolute", left: 430, top: GROUND - 560, width: 590, height: 420, borderRadius: 36, border: `4px solid ${S.gold}`, flexDirection: "column", justifyContent: "center", padding: "0 44px", opacity: ramp(u, 0.4, 0.9), transform: `translateY(${(1 - easeOut((u - 0.4) / 0.6)) * 40}px)` })}>
            <div style={box({ fontFamily: "Prompt", fontSize: 30, color: S.mute })}>สนใจ ทักมาคุยกันได้</div>
            <div style={box({ fontFamily: "Prompt", fontWeight: 600, fontSize: 52, color: S.ink, marginTop: 8 })}>{contact.name}</div>
            <div style={box({ fontFamily: "Prompt", fontSize: 40, color: S.gold, marginTop: 18 })}>{contact.phone}</div>
            {contact.line ? <div style={box({ fontFamily: "Prompt", fontSize: 40, color: S.gold, marginTop: 6 })}>{`LINE ${contact.line}`}</div> : null}
          </div>
        ),
      };
    }
    case "think": {
      const x = 470;
      return { spot: x, art: <><Figure x={x} pose={mix(POSES.stand, POSES.think, ramp(u, 0.3, 1.1))} opacity={intro} /><Ask x={x + 60} y={GROUND - 545} k={ramp(u, 1, 1.6)} t={t} /></> };
    }
    default: {
      const x = 380;
      return { spot: x, art: <><Figure x={x} pose={mix(POSES.stand, POSES.point, ramp(u, 0.2, 0.6))} opacity={enter} /><Bubble x={x + 70} y={GROUND - 655} t={t} op={ramp(u, 0.4, 0.8)} /></> };
    }
  }
}

/** where the opening question sits: under the chapter line (top 200), above the stage's pictures */
const HOOK_TOP = 262;
const HOOK_H = 350;
/** the largest letters that keep a question of this many letters inside the box; Thai runs ~0.5 em a letter, and
 * whole words wrap, so a line holds a little less than it could */
export function hookSizeFor(letters: number): number {
  for (const size of [76, 68, 60, 54, 48, 44]) {
    const perLine = (W - 140) / (size * 0.5);
    const lines = Math.ceil((letters * 1.25) / perLine);
    if (lines * size * 1.3 <= HOOK_H - 10) return size;
  }
  return 40;
}

/**
 * The amounts said earlier, kept on one line above the picture (owner, 2026-12-20: a wrapped one ran under the speech
 * bubble): smaller letters for longer words, and the latest amount alone when two would be too small to read.
 */
export function oneLine(texts: string[]): { texts: string[]; size: number } {
  // Thai vowels and tone marks above or below a letter take no width
  const letters = texts.join("").replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, "").length;
  const size = Math.min(34, Math.floor((W - 140 - 36 * texts.length) / (0.6 * Math.max(1, letters))));
  return size < 27 && texts.length > 1 ? oneLine(texts.slice(-1)) : { texts, size };
}

/** the words over the stage: the question while it is asked, then the figure said last, large; before one, the scene's title */
function Hero({ sc, t }: { sc: StickScene; t: number }) {
  const wrap: CSSProperties = { position: "absolute", left: 70, top: 230, width: W - 140, height: 380, flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", fontFamily: "Prompt" };
  if (sc.hookWords && t < hookEnd(sc) + 0.3) {
    // the opening question in letters small enough to stay inside its box, under the chapter line and above the
    // picture (owner, 2026-12-18: lines and words crossed each other at the start), whatever its length
    const letters = sc.words.slice(0, sc.hookWords).join(" ").length;
    const hookSize = hookSizeFor(letters);
    return (
      <div style={box({ ...wrap, top: HOOK_TOP, height: HOOK_H, flexDirection: "row", flexWrap: "wrap", alignContent: "center", justifyContent: "center", opacity: ramp(t, 0, 0.3) })}>
        {sc.words.slice(0, sc.hookWords).map((w, k) => <span key={k} style={{ fontSize: hookSize, fontWeight: 600, lineHeight: 1.3, marginRight: 18, color: saidAt(sc, k) <= t ? S.ink : S.faint }}>{w}</span>)}
      </div>
    );
  }
  const said = saidBy(sc, sc.figures, t);
  const last = said[said.length - 1];
  if (!last) {
    if (!sc.kicker) return null;
    const k = ramp(t - (sc.hookWords ? hookEnd(sc) : 0), 0.1, 0.5);
    return <div style={box({ ...wrap, opacity: k })}><div style={box({ fontSize: 64, fontWeight: 600, color: S.ink, lineHeight: 1.25 })}>{sc.kicker}</div></div>;
  }
  const { f, at } = last;
  const q = isAmount(f) ? easeOut((t - at) / 0.75) : 1;
  const shown = f.decimals ? Math.round(f.value * q * 10 ** f.decimals) / 10 ** f.decimals : Math.round(f.value * q);
  const pop = 0.85 + 0.15 * easeOut((t - at) / 0.3);
  // the amounts said before it, smaller: an age or a year alone says nothing there
  const { texts: before, size: beforeSize } = oneLine(said.slice(0, -1).filter(({ f: b }) => isAmount(b) && labelOf(sc, b)).slice(-2).map(({ f: b }) => `${labelOf(sc, b)} ${short(b)}`));
  return (
    <div style={box(wrap)}>
      <div style={box({ fontSize: 42, color: S.mute, minHeight: 56 })}>{labelOf(sc, f)}</div>
      <div style={box({ alignItems: "baseline", transform: `scale(${pop})` })}>
        <div style={box({ fontSize: f.value >= 1_000_000 ? 120 : 136, fontWeight: 800, color: S.gold, lineHeight: 1.1 })}>{figureText(shown, f.decimals)}</div>
        {unitWord(f) ? <div style={box({ fontSize: 54, fontWeight: 600, color: S.ink, marginLeft: 18 })}>{unitWord(f)}</div> : null}
      </div>
      <div style={box({ marginTop: 14, minHeight: 50 })}>
        {before.map((text, i) => <div key={i} style={box({ fontSize: beforeSize, color: S.soft, margin: "0 18px", whiteSpace: "nowrap" })}>{text}</div>)}
      </div>
    </div>
  );
}

/** the voice's words, two lines at a time, each lit as it is said */
function Words({ sc, t }: { sc: StickScene; t: number }) {
  // the opening question is already written large above, so the line below waits until it is asked
  if (sc.hookWords && t < hookEnd(sc) + 0.3) return null;
  const lines: number[][] = [];
  let len = 0;
  sc.words.forEach((w, k) => {
    // the opening question was written large already, so the line below starts after it
    if (k < (sc.hookWords ?? 0)) return;
    if (!lines.length || len + w.length > 30) { lines.push([]); len = 0; }
    lines[lines.length - 1].push(k);
    len += w.length + 1;
  });
  let now = -1;
  sc.words.forEach((_, k) => { if (saidAt(sc, k) <= t) now = k; });
  if (now < 0) return null;
  const line = lines.findIndex((l) => l.includes(now));
  if (line < 0) return null;
  const pair = lines.slice(Math.floor(line / 2) * 2, Math.floor(line / 2) * 2 + 2);
  return (
    <div style={box({ position: "absolute", left: 60, top: 1500, width: W - 120, flexDirection: "column", alignItems: "center", fontFamily: "Prompt" })}>
      {pair.map((l, i) => (
        <div key={i} style={box({ flexWrap: "wrap", justifyContent: "center" })}>
          {l.map((k) => <span key={k} style={{ fontSize: 44, lineHeight: 1.45, marginRight: 12, color: k <= now ? S.ink : S.faint }}>{sc.words[k]}</span>)}
        </div>
      ))}
    </div>
  );
}

/** shots within a scene cross over this long */
const SHOT_X = 0.35;

/** the shots of a scene seen at scene time t, each with how much of it shows */
function shotsAt(sc: StickScene, t: number) {
  return sc.shots.map((sh, i) => {
    const next = sc.shots[i + 1];
    const op = (i > 0 ? ramp(t, sh.at, sh.at + SHOT_X) : 1) * (next ? 1 - ramp(t, sh.end, sh.end + SHOT_X) : 1);
    return { sh, i, op };
  }).filter((x) => x.op > 0.001 && t >= x.sh.at);
}

/** the camera over a shot at shot time u: a slow push in, a pull back or a pan, around where the light falls */
function cameraOf(sh: StickShot, u: number, spot: number): string {
  // a picture with words over it holds still, so the words stay on it
  if (sh.shape === "list" || sh.shape === "contact" || TABLE_SHAPES.includes(sh.shape as TableShape)) return "";
  const k = ramp(u, 0, Math.max(0.8, sh.end - sh.at + SHOT_X));
  const cy = GROUND - 320;
  switch (sh.camera) {
    case "push": { const z = 1 + 0.1 * k; return `translate(${spot} ${cy}) scale(${z}) translate(${-spot} ${-cy})`; }
    case "pull": { const z = 1 + 0.1 * (1 - k); return `translate(${spot} ${cy}) scale(${z}) translate(${-spot} ${-cy})`; }
    case "panL": return `translate(${lerp(50, -50, k)} 0)`;
    case "panR": return `translate(${lerp(-50, 50, k)} 0)`;
    default: return "";
  }
}

/** a number that varies a picture from shot to shot, the same for the same shot */
const variety = (s: number, i: number, sh: StickShot) => s * 7 + i * 3 + sh.k0;

/** the clip at time T */
export function StickFrame({ plan, facts, contact, T }: { plan: StickPlan; facts: QuoteVideoFacts; contact: StickContact; T: number }) {
  const live = plan.scenes.map((sc, s) => ({ sc, s })).filter(({ sc }) => T >= sc.start && T < sc.start + sc.dur);
  const top = live[live.length - 1] ?? { sc: plan.scenes[0], s: 0 };
  const tTop = T - top.sc.start;
  const age = top.sc.road ? ageAt(top.sc, tTop) : 0;
  const sceneOp = (sc: StickScene, s: number) => {
    const t = T - sc.start;
    const next = plan.scenes[s + 1];
    return (s > 0 ? ramp(t, 0, XFADE) : 1) * (next && T >= next.start ? 1 - ramp(T - next.start, 0, XFADE) : 1);
  };
  // the words over the stage hand over in turn, the old out before the new comes in, so two never print over each other
  const wordsOp = (sc: StickScene, s: number) => {
    const t = T - sc.start;
    const next = plan.scenes[s + 1];
    return (s > 0 ? ramp(t, XFADE * 0.5, XFADE) : 1) * (next && T >= next.start ? 1 - ramp(T - next.start, 0, XFADE * 0.5) : 1);
  };
  // every shot on screen, drawn once
  const drawn = live.flatMap(({ sc, s }) => {
    const t = T - sc.start;
    const op = sceneOp(sc, s);
    return shotsAt(sc, t).map(({ sh, i, op: o }) => ({ sc, s, sh, i, t, op: op * o, st: stageOf(plan, sc, sh, t, contact, variety(s, i, sh)) }));
  });
  // the chapter line of the shot said last
  const said = [...drawn].reverse().find((d) => d.sh.caption);
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, background: S.black, overflow: "hidden" }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", left: 0, top: 0 }}>
        <StageDefs />
        <rect width={W} height={H} fill="url(#st-bg)" />
        {drawn.map(({ s, i, sh, t, op, st }) => {
          const u = t - sh.at;
          const spot = sh.flip ? W - st.spot : st.spot;
          return (
            <g key={`${s}-${i}`} opacity={op}>
              <g transform={cameraOf(sh, u, spot)}>
                <Spot x={spot} />
                <g transform={sh.flip ? `translate(${W} 0) scale(-1 1)` : undefined}>{st.art}</g>
              </g>
            </g>
          );
        })}
        <AgeRoad plan={plan} age={age} />
      </svg>
      {live.map(({ sc, s }) => {
        const t = T - sc.start;
        return (
          <div key={s} style={{ position: "absolute", left: 0, top: 0, width: W, height: H, opacity: wordsOp(sc, s) }}>
            <Hero sc={sc} t={t} />
            {s === top.s ? <Words sc={sc} t={t} /> : null}
          </div>
        );
      })}
      {drawn.map(({ s, i, op, st }) => (st.html ? <div key={`h${s}-${i}`} style={{ position: "absolute", left: 0, top: 0, width: W, height: H, opacity: op }}>{st.html}</div> : null))}
      <div style={box({ position: "absolute", left: 0, top: 92, width: W, flexDirection: "column", alignItems: "center", fontFamily: "Prompt" })}>
        <div style={box({ fontSize: 34, fontWeight: 600, color: S.soft })}>{facts.planLine}</div>
        <div style={box({ fontSize: 26, color: S.faint, marginTop: 6 })}>{facts.insuredLine}</div>
      </div>
      {said ? (
        <div key={`c${said.s}-${said.i}`} style={box({ position: "absolute", left: 0, top: 200, width: W, justifyContent: "center", fontFamily: "Prompt", opacity: said.op * ramp(said.t - said.sh.at, 0.1, 0.5) })}>
          <div style={box({ fontSize: 30, fontWeight: 600, color: S.gold, letterSpacing: 1, padding: "2px 24px", borderTop: `2px solid ${S.goldDeep}`, borderBottom: `2px solid ${S.goldDeep}` })}>{said.sh.caption}</div>
        </div>
      ) : null}
      <div style={box({ position: "absolute", left: (W - 560) / 2, top: 1770, width: 560, height: 64, borderRadius: 32, border: `2px solid ${S.dim}`, justifyContent: "center", alignItems: "center", fontFamily: "Prompt", fontSize: 28, color: S.mute })}>
        {`${contact.name}${contact.line ? ` · LINE ${contact.line}` : contact.phone ? ` · ${contact.phone}` : ""}`}
      </div>
    </div>
  );
}
