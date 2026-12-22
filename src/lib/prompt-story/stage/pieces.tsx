import type { JSX, ReactNode } from "react";
import type { StageHelp, StageTrouble } from "../types";
import { clamp, ease, r2 } from "../motion/ease";
import { fitSize, letters } from "../motion/fit";
import { scatter, SHEET, type StageBand } from "./sheet";
import { GOLD_ID, type StagePalette } from "./palette";
import { DEPTH_HEAD, DepthHead, DepthLight } from "./depth";

/**
 * ละครตัวเส้น's pieces (owner, 2026-11-29, mockup v2's `figure`, `cone`, `rain`, `cloud`, `umbrella`, `bills`, `shop`,
 * `tick`, `pill`): SVG on the 540 × 600 sheet (sheet.ts), each a pure function of its props, the scene's time `t` among
 * them; nothing here keeps a clock. Every colour comes from the look's palette, the `pal` each piece is handed
 * (palette.ts says how it is passed): in the dark look white and cream strokes glow and the lights are cones; in the
 * white look the lines are crisp black and a light is a soft shadow on the ground. Helps are gold (the accent); a trouble
 * reads as danger.
 *
 * An svg drawing these carries `<StageDefs pal />` once: the gold words' gradient and the one glow filter the pieces
 * name, as the look has them.
 */

export const KANIT = "Kanit";
/** Kanit's letters run about 0.6 of the type size */
export const KANIT_LETTER = 0.6;

const GLOW_ID = "stGlow";
/** the glow filter a drawing names (StageDefs defines it when the look glows); the rig names it too */
export const GLOW = `url(#${GLOW_ID})`;

/** the gold words' fill: the palette's goldTop at a word's top to its goldBottom at its foot (the dark look's goldFill names it) */
export const GoldWords = ({ pal }: { pal: StagePalette }) => (
  <linearGradient id={GOLD_ID} x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stopColor={pal.goldTop} />
    <stop offset="1" stopColor={pal.goldBottom} />
  </linearGradient>
);
/** the one glow: a blurred copy laid under a crisp stroke. Its region is the sheet and more, in user units, so a flat line glows too */
export const Glow = () => (
  <filter id={GLOW_ID} filterUnits="userSpaceOnUse" x="-200" y="-200" width="940" height="1000">
    <feGaussianBlur stdDeviation="6" />
  </filter>
);
/** the defs a look's drawing names: the gold gradient when its gold words are one, the glow when it glows; none in white */
export function StageDefs({ pal }: { pal: StagePalette }) {
  const gradient = pal.goldFill === `url(#${GOLD_ID})`;
  if (!gradient && !pal.glow && !pal.depth) return null;
  return (
    <defs>
      {gradient ? <GoldWords pal={pal} /> : null}
      {pal.glow ? <Glow /> : null}
      {pal.depth ? <DepthHead lit={pal.ink} shade={pal.depth.figureShade} /> : null}
      {pal.reflectiveFloor ? (
        <>
          <linearGradient id="stReflectionFade" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="21">
            <stop offset="0" stopColor="white" stopOpacity="0.62" />
            <stop offset="0.45" stopColor="white" stopOpacity="0.28" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <mask id="stReflectionMask" maskUnits="userSpaceOnUse" x="-150" y="0" width="300" height="21">
            <rect x="-150" y="0" width="300" height="21" fill="url(#stReflectionFade)" />
          </mask>
        </>
      ) : null}
    </defs>
  );
}

/** "#rrggbb" a share `k` of the way from `a` to `b` */
export function mix(a: string, b: string, k: number): string {
  const at = (c: string, i: number) => parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16);
  const q = clamp(k);
  return `#${[0, 1, 2].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * q).toString(16).padStart(2, "0")).join("")}`;
}

type WordsProps = { text: string; x: number; y: number; size: number; width: number; fill: string; bold?: boolean; anchor?: "middle" | "start"; opacity?: number };
/**
 * one line of Kanit, never wrapped: set smaller until it fits across `width` (fit.ts), and a centred line kept inside the
 * sheet's width
 */
export function Words({ text, x, y, size, width, fill, bold = false, anchor = "middle", opacity }: WordsProps) {
  const fs = fitSize(text, width, size, KANIT_LETTER);
  const half = (letters(text) * KANIT_LETTER * fs) / 2;
  const at = anchor === "middle" ? clamp(x, half + 4, SHEET.w - half - 4) : x;
  return (
    <text x={r2(at)} y={r2(y)} fontSize={fs} fontFamily={KANIT} fontWeight={bold ? 800 : 500} fill={fill} textAnchor={anchor} dominantBaseline="central" opacity={opacity === undefined ? undefined : r2(clamp(opacity))}>
      {text}
    </text>
  );
}

/** stroked lines that glow: a blurred copy in `glow` under the crisp ones in `stroke` (no glow: the crisp ones alone) */
export function GlowLines({ d, stroke, width, glow }: { d: string[]; stroke: string; width: number; glow?: string }) {
  return (
    <>
      {glow ? (
        <g filter={GLOW} stroke={glow} strokeWidth={width + 3} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {d.map((p, i) => <path key={i} d={p} />)}
        </g>
      ) : null}
      <g stroke={stroke} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round">
        {d.map((p, i) => <path key={i} d={p} />)}
      </g>
    </>
  );
}
/** a filled shape that glows: its blurred copy in `glow`, then the shape (no glow: the shape alone) */
export const GlowFill = ({ d, glow, children }: { d: string; glow?: string; children: ReactNode }) => (
  <>
    {glow ? <path d={d} fill={glow} filter={GLOW} /> : null}
    {children}
  </>
);

const pt = (x: number, y: number) => `${r2(x)} ${r2(y)}`;

/* ---------------------------------------------------------------- the figure */

export type FigurePose = "stand" | "hurt" | "hold" | "cheer";
type FigureProps = { pal: StagePalette; x: number; ground: number; s: number; pose: FigurePose; wet: number; glow: "warm" | "cold"; opacity: number };

/** A short reflection in the actor's coordinates, rooted on the same floor as its feet. */
export function FloorReflection({ paths, ink, width, head, radius }: { paths: string; ink: string; width: number; head: [number, number]; radius: number }) {
  return (
    <g mask="url(#stReflectionMask)" aria-hidden="true">
      <g transform="translate(0 1) scale(1 -0.3)" stroke={ink} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
        <path d={paths} fill="none" />
        <circle cx={head[0]} cy={head[1]} r={radius} fill={ink} />
      </g>
    </g>
  );
}

/**
 * the stick figure, feet at (x, ground), 162 units tall at s 1. hurt: bent, an arm over the head; hold: one hand out
 * to a help; cheer: both arms up. `wet` 0→1 turns the ink to the look's wet ink (the dark's wet blue; the white keeps its
 * black and sweats from the brow) and pools a puddle at its feet.
 */
export function Figure({ pal, x, ground, s, pose, wet, glow, opacity }: FigureProps) {
  if (opacity <= 0) return null;
  const w = clamp(wet);
  const bend = pose === "hurt" ? 14 : 0;
  const neck = [bend * 0.6, -118];
  const head: [number, number] = [bend, -142 + bend * 0.4];
  const sh = pt(neck[0], neck[1] + 6);
  const arms: Record<FigurePose, string[]> = {
    hurt: [`M${sh} L${pt(neck[0] + 26, neck[1] - 18)} L${pt(head[0] + 8, head[1] - 22)}`, `M${sh} L${pt(neck[0] - 20, neck[1] + 44)}`],
    hold: [`M${sh} L-22 -74`, `M${sh} L24 -90`],
    cheer: [`M-26 -160 L${sh} L26 -160`],
    stand: [`M-24 -74 L${sh} L24 -74`],
  };
  const d = ["M-18 0 L0 -62 L18 0", `M0 -62 L${pt(neck[0], neck[1])}`, ...arms[pose]];
  const ink = mix(pal.ink, pal.wet, w);
  const halo = pal.glow ? (glow === "warm" ? pal.glow.warm : pal.glow.cold) : undefined;
  // the sweat: two drops off the brow, away from the raised arm, as the soaking sets in
  const sweat = pal.sweat && w > 0.3 ? [[head[0] - 30, head[1] - 4], [head[0] - 38, head[1] + 14]] : [];
  return (
    <g opacity={r2(clamp(opacity))} transform={`translate(${pt(x, ground)}) scale(${r2(s)})`}>
      {pal.reflectiveFloor ? <FloorReflection paths={d.join(" ")} ink={ink} width={7} head={head} radius={20} /> : null}
      {w > 0 && <ellipse cx="0" cy="4" rx={r2(70 * w)} ry="9" fill={pal.puddle} opacity={r2(0.6 * w)} />}
      <GlowLines d={d} stroke={ink} width={7} glow={halo} />
      {halo ? <circle cx={r2(head[0])} cy={r2(head[1])} r="20" fill="none" stroke={halo} strokeWidth="10" filter={GLOW} /> : null}
      <circle cx={r2(head[0])} cy={r2(head[1])} r="20" fill={pal.depth ? DEPTH_HEAD : pal.reflectiveFloor ? ink : "none"} stroke={ink} strokeWidth={pal.depth ? "1.5" : "7"} />
      {sweat.map(([sx, sy], i) => (
        <path key={i} data-sweat="1" d={`M${pt(sx, sy - 7)} Q${pt(sx + 5, sy + 1)} ${pt(sx, sy + 4)} Q${pt(sx - 5, sy + 1)} ${pt(sx, sy - 7)} Z`} fill={pal.sweat ?? undefined} opacity={r2(clamp((w - 0.3) / 0.4))} />
      ))}
    </g>
  );
}

/* ---------------------------------------------------------------- light, rain, pill, tick */

/** what a light means: danger (red), help (gold) or plain (white) */
export type ConeTone = "red" | "gold" | "white";

/**
 * a spotlight from the band's top down to its ground in the palette's `tone` (its cones' rgb triples); in a look with no
 * cones, a soft shadow on the ground under the light's middle, as dark as the light is lit
 */
export function Cone({ pal, stage, tone, x, spread, opacity }: { pal: StagePalette; stage: StageBand; tone: ConeTone; x: number; spread: number; opacity: number }) {
  if (opacity <= 0) return null;
  if (!pal.cones) {
    return <ellipse data-shadow="1" cx={r2(x)} cy={r2(stage.ground + 3)} rx={r2(spread * 0.62)} ry="8" fill={pal.shadow} opacity={r2(0.45 + 0.55 * clamp(opacity))} />;
  }
  const rgb = pal.cones[tone];
  if (pal.depth) return <DepthLight depth={pal.depth} stage={stage} rgb={rgb} tone={tone} x={x} spread={spread} opacity={opacity} />;
  if (pal.reflectiveFloor) {
    const id = `stPool-${tone}`;
    return (
      <g opacity={r2(clamp(opacity))}>
        <radialGradient id={id}>
          <stop offset="0" stopColor={`rgb(${rgb})`} stopOpacity="0.36" />
          <stop offset="1" stopColor={`rgb(${rgb})`} stopOpacity="0" />
        </radialGradient>
        <ellipse cx={r2(x)} cy={r2(stage.ground - 20)} rx={r2(spread * 1.45)} ry="110" fill={`url(#${id})`} />
        <ellipse cx={r2(x)} cy={stage.ground} rx={r2(spread * 1.2)} ry="3" fill={`url(#${id})`} />
      </g>
    );
  }
  const id = `stCone${rgb.replace(/\D+/g, "-")}`;
  const foot = stage.ground + 18;
  return (
    <g opacity={r2(clamp(opacity))}>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={`rgb(${rgb})`} stopOpacity="0.75" />
        <stop offset="0.7" stopColor={`rgb(${rgb})`} stopOpacity="0.22" />
        <stop offset="1" stopColor={`rgb(${rgb})`} stopOpacity="0" />
      </linearGradient>
      <path d={`M${pt(x - 26, stage.y0)} L${pt(x + 26, stage.y0)} L${pt(x + spread, foot)} L${pt(x - spread, foot)} Z`} fill={`url(#${id})`} />
      <ellipse cx={r2(x)} cy={r2(stage.ground + 4)} rx={r2(spread * 0.85)} ry="9" fill={`rgb(${rgb})`} opacity="0.22" />
    </g>
  );
}

/** the rain's 90 drops: where each falls across the sheet, how far down it starts, how fast it falls (units a second) */
const DROPS = Array.from({ length: 90 }, (_, i) => ({ x: scatter(i + 1) * SHEET.w, o: scatter(i + 50) * 500, sp: 520 + scatter(i + 90) * 260 }));

/** is (x, y) under cover? a help's shelter, so the rain falls round it */
export type Shelter = (x: number, y: number) => boolean;

/**
 * light rain over a band: 90 seeded drops slanting left as they fall, kept inside the band, and rings where they land.
 * `amount` 1 is the look's air; above 1 the drops are heavier. A shelter (umbrellaShelter) keeps drops off what it covers.
 */
export function Rain({ pal, stage, t, amount, shelter }: { pal: StagePalette; stage: StageBand; t: number; amount: number; shelter?: Shelter }) {
  if (amount <= 0) return null;
  const h = stage.ground - stage.y0 + 30;
  const drops: JSX.Element[] = [];
  DROPS.forEach((d, i) => {
    const y = stage.y0 - 20 + ((((d.o + t * d.sp) % h) + h) % h);
    const x = d.x - (y - stage.y0) * 0.12;
    if (y < stage.y0 || y + 18 > stage.y1 || (shelter && shelter(x, y))) return;
    drops.push(<line key={i} x1={r2(x)} y1={r2(y)} x2={r2(x - 3)} y2={r2(y + 18)} />);
  });
  return (
    <g opacity={r2(clamp(amount))} stroke={pal.rain} strokeWidth={r2(2 * Math.max(1, amount))} strokeLinecap="round" fill="none">
      {drops}
      <g opacity="0.5">
        {Array.from({ length: 14 }, (_, i) => <ellipse key={i} cx={r2(20 + i * 38 + Math.sin(t * 3 + i) * 4)} cy={r2(stage.ground + 2)} rx="9" ry="2.5" />)}
      </g>
    </g>
  );
}

/** a spotlight as the dust sees it: Cone's band, middle, spread and how lit it is */
export type Light = { stage: StageBand; x: number; spread: number; opacity: number };

/** how far (x, y) is inside a light's cone, 0–1: its opacity, softened over the cone's last 14 units to its edge */
function inLight(l: Light, x: number, y: number): number {
  const foot = l.stage.ground + 18;
  if (l.opacity <= 0 || y < l.stage.y0 || y > foot) return 0;
  const half = 26 + ((l.spread - 26) * (y - l.stage.y0)) / (foot - l.stage.y0);
  return clamp(l.opacity) * clamp((half - Math.abs(x - l.x)) / 14);
}

/** the dust's motes in one 540-wide tile: where each starts, how fast it rises (units a second), how far it sways, its size */
const MOTES = Array.from({ length: 48 }, (_, i) => ({
  x: scatter(i + 200) * SHEET.w, o: scatter(i + 250), sp: 6 + scatter(i + 300) * 10, sway: 8 + scatter(i + 350) * 14,
  ph: scatter(i + 400) * Math.PI * 2, r: 1.3 + scatter(i + 450) * 1.7,
}));
/** the motes that float in each light: across its cone (-1 left edge to 1 right), up it, rising, swaying, their size */
const CONE_MOTES = Array.from({ length: 18 }, (_, i) => ({
  u: scatter(i + 500) * 2 - 1, o: scatter(i + 540), sp: 0.05 + scatter(i + 580) * 0.08, sway: 4 + scatter(i + 620) * 8,
  ph: scatter(i + 660) * Math.PI * 2, r: 1.6 + scatter(i + 700) * 1.8,
}));

const mote = (rgb: string, key: string, x: number, y: number, r: number, opacity: number) => (
  <circle key={key} data-mote="1" cx={r2(x)} cy={r2(y)} r={r2(r)} fill={`rgb(${rgb})`} opacity={r2(opacity)} />
);

/**
 * the look's dust (owner chose ข, 2026-11-30): slow warm-white motes over the area (x0, y0, w, h), rising and swaying
 * by `t` and wrapping top to bottom, tiled every 540 across, faint in the dark and bright in a light's cone; and in
 * each light, motes that float up its cone, as bright as the light is, fading in at its foot and out at its top. A look
 * with no dust (white) draws none.
 */
export function Dust({ pal, x0, y0, w, h, t, lights }: { pal: StagePalette; x0: number; y0: number; w: number; h: number; t: number; lights: Light[] }) {
  const rgb = pal.dust;
  if (!rgb) return null;
  const first = Math.floor(x0 / SHEET.w) - 1;
  const last = Math.ceil((x0 + w) / SHEET.w);
  const motes: JSX.Element[] = [];
  for (let tile = first; tile <= last; tile++) {
    MOTES.forEach((m, i) => {
      const y = y0 + ((((m.o * h - t * m.sp) % h) + h) % h);
      const x = tile * SHEET.w + m.x + Math.sin(t * 0.35 + m.ph) * m.sway;
      if (x < x0 - 6 || x > x0 + w + 6) return;
      const lit = Math.max(0, ...lights.map((l) => inLight(l, x, y)));
      const twinkle = 0.75 + 0.25 * Math.sin(t * 1.3 + m.ph * 3);
      motes.push(mote(rgb, `${tile}-${i}`, x, y, m.r * (1 + 0.4 * lit), (0.1 + 0.75 * lit) * twinkle));
    });
  }
  lights.forEach((l, k) => {
    if (l.opacity <= 0) return;
    const foot = l.stage.ground + 18;
    const tall = foot - l.stage.y0;
    CONE_MOTES.forEach((m, i) => {
      const up = (((m.o - t * m.sp) % 1) + 1) % 1;
      const y = l.stage.y0 + up * tall;
      const half = 26 + ((l.spread - 26) * up);
      const x = l.x + m.u * half * 0.85 + Math.sin(t * 0.4 + m.ph) * m.sway;
      const ends = clamp(up / 0.15) * clamp((1 - up) / 0.15);
      const twinkle = 0.75 + 0.25 * Math.sin(t * 1.1 + m.ph * 2);
      const o = (0.2 + 0.65 * clamp(l.opacity)) * ends * twinkle;
      if (o >= 0.01) motes.push(mote(rgb, `l${k}-${i}`, x, y, m.r, o));
    });
  });
  return <g>{motes}</g>;
}

/** a who's-who pill: left at `x`, its middle at `y`; red for the one who did not prepare, gold for the one who did */
export function Pill({ pal, text, x, y, red, opacity }: { pal: StagePalette; text: string; x: number; y: number; red: boolean; opacity: number }) {
  if (opacity <= 0) return null;
  const fs = 20;
  const w = Math.ceil(letters(text) * KANIT_LETTER * fs) + 30;
  return (
    <g opacity={r2(clamp(opacity))}>
      <rect x={r2(x)} y={r2(y - 17)} width={w} height="34" rx="17" fill={pal.pillBack} stroke={red ? pal.redEdge : pal.goldEdge} strokeWidth="2" />
      <Words text={text} x={x + w / 2} y={y + 1} size={fs} width={w - 20} fill={red ? pal.redWords : pal.goldWords} />
    </g>
  );
}

/** a green tick drawn in at (x, y) with its words to the right; `p` 0→1 */
export function Tick({ pal, text, x, y, p }: { pal: StagePalette; text: string; x: number; y: number; p: number }) {
  if (p <= 0) return null;
  return (
    <g>
      <path d={`M${pt(x, y)} L${pt(x + 9, y + 10)} L${pt(x + 26, y - 12)}`} fill="none" stroke={pal.tick} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" pathLength="1" strokeDasharray="1" strokeDashoffset={r2(1 - ease(p * 1.4))} />
      <Words text={text} x={x + 40} y={y} size={28} width={Math.min(380, SHEET.w - x - 44)} fill={pal.words} anchor="start" opacity={p} />
    </g>
  );
}

/* ---------------------------------------------------------------- troubles */

/** `sky` false: the storm's flash lights no sky of its own (the scene lights the sky across the whole frame) */
type TroubleProps = { pal: StagePalette; kind: StageTrouble; stage: StageBand; x: number; p: number; strike: number; word: string; t: number; sky?: boolean };
/** a trouble's drawing: k = ease(p) its arrival; hit = the strike so far (it stays once struck), flash its bump at the strike's middle */
type TroubleDraw = (o: TroubleProps & { k: number; hit: number; flash: number }) => JSX.Element;

/** the storm cloud's puffs [dx, dy, r] on its flat foot */
const PUFFS = [[-58, 14, 26], [-26, -4, 34], [14, -12, 38], [52, 4, 30], [74, 18, 22]];

const TROUBLES: Record<StageTrouble, TroubleDraw> = {
  /**
   * the mockup's cloud drifting in to the figure's upper right with its word (its highest puff 6 under the band's top,
   * its foot clear of a hurt figure's raised arm); a white flash and a bolt at the strike
   */
  storm: ({ pal, stage, x, p, k, flash, word, sky = true }) => {
    const cx = x - 160 + 284 * k;
    const cy = stage.y0 + 56;
    const shapes = (fill: string, edge?: string) => (
      <g fill={fill} stroke={edge} strokeWidth={edge ? 4 : undefined}>
        {PUFFS.map(([dx, dy, r], i) => <circle key={i} cx={r2(cx + dx)} cy={r2(cy + dy)} r={r} />)}
        <rect x={r2(cx - 84)} y={r2(cy + 14)} width="180" height="26" />
      </g>
    );
    return (
      <g opacity={r2(clamp(p * 2.5))}>
        {sky && flash > 0.05 && <rect data-flash="1" x="0" y={stage.y0} width={SHEET.w} height={stage.y1 - stage.y0} fill={pal.flashSky} opacity={r2(flash)} />}
        {flash > 0.05 && <GlowLines d={[`M${pt(cx - 10, cy + 40)} L${pt(cx - 30, cy + 78)} L${pt(cx - 12, cy + 78)} L${pt(cx - 34, cy + 124)}`]} stroke={pal.bolt} width={4} glow={pal.glow?.cold} />}
        {shapes(pal.cloudEdge, pal.cloudEdge)}
        {shapes(mix(pal.cloud, pal.flash, flash))}
        {word ? <Words text={word} x={cx + 6} y={cy + 18} size={24} width={150} fill={pal.words} /> : null}
      </g>
    );
  },
  /**
   * a hospital bed seen from its foot: the headboard with a small heart-line drawn in (red at the strike) and the word,
   * a pillow, the mattress under a blue blanket, the rail, legs and wheels
   */
  hospital: ({ pal, stage, x, p, k, hit, word }) => {
    const g = stage.ground;
    const bx = x + 44;
    const top = g - 142;
    const line = top + 16;
    const beat = `M${pt(bx + 14, line)} L${pt(bx + 56, line)} L${pt(bx + 63, line - 8)} L${pt(bx + 72, line + 8)} L${pt(bx + 80, line - 5)} L${pt(bx + 86, line)} L${pt(bx + 146, line)}`;
    return (
      <g opacity={r2(clamp(p * 2.5))} transform={`translate(0 ${r2((1 - k) * 24)})`}>
        <GlowLines
          d={[`M${pt(bx, g - 58)} L${pt(bx, top + 8)} Q${pt(bx, top)} ${pt(bx + 8, top)} L${pt(bx + 152, top)} Q${pt(bx + 160, top)} ${pt(bx + 160, top + 8)} L${pt(bx + 160, g - 58)}`,
            `M${pt(bx + 4, g - 30)} L${pt(bx + 4, g - 8)}`, `M${pt(bx + 156, g - 30)} L${pt(bx + 156, g - 8)}`]}
          stroke={pal.ink} width={4} glow={pal.glow?.warm}
        />
        <path d={beat} fill="none" stroke={mix(pal.tick, pal.redEdge, hit)} strokeWidth="2.5" strokeLinejoin="round" pathLength="1" strokeDasharray="1" strokeDashoffset={r2(1 - k)} />
        {word ? <Words text={word} x={bx + 80} y={top + 42} size={22} width={140} fill={hit > 0.5 ? pal.redWords : pal.words} /> : null}
        <rect x={r2(bx + 34)} y={r2(g - 80)} width="92" height="22" rx="11" fill={pal.solid} />
        <rect x={r2(bx - 8)} y={r2(g - 60)} width="176" height="26" rx="6" fill={pal.solid} />
        <rect x={r2(bx - 8)} y={r2(g - 52)} width="176" height="18" rx="4" fill={pal.blanket} />
        <rect x={r2(bx - 8)} y={r2(g - 34)} width="176" height="5" fill={pal.soft} />
        <circle cx={r2(bx + 4)} cy={r2(g - 4)} r="4" fill={pal.ink} />
        <circle cx={r2(bx + 156)} cy={r2(g - 4)} r="4" fill={pal.ink} />
      </g>
    );
  },
  /** three flames rising at the figure's side, flickering; taller at the strike */
  fire: ({ pal, stage, x, p, k, hit, word, t }) => {
    const g = stage.ground;
    const flame = (cx: number, w: number, h: number) => `M${pt(cx, g)} C${pt(cx - w, g)} ${pt(cx - w * 0.9, g - h * 0.45)} ${pt(cx - w * 0.2, g - h * 0.7)} Q${pt(cx - w * 0.1, g - h * 0.85)} ${pt(cx + w * 0.15, g - h)} Q${pt(cx + w * 0.5, g - h * 0.6)} ${pt(cx + w * 0.8, g - h * 0.45)} C${pt(cx + w, g - h * 0.2)} ${pt(cx + w * 0.7, g)} ${pt(cx, g)} Z`;
    const tall = [70, 104, 62];
    const fx = [x + 60, x + 96, x + 132];
    return (
      <g opacity={r2(clamp(p * 3))}>
        {fx.map((cx, i) => {
          const h = tall[i] * k * (1 + 0.3 * hit) * (1 + 0.08 * Math.sin(t * 11 + i * 2.1));
          return (
            <g key={i}>
              <GlowFill d={flame(cx, 22, h)} glow={pal.glow?.fire}>
                <path d={flame(cx, 22, h)} fill={pal.flame[0]} />
              </GlowFill>
              <path d={flame(cx, 13, h * 0.68)} fill={pal.flame[1]} />
              <path d={flame(cx, 6, h * 0.36)} fill={pal.flame[2]} />
            </g>
          );
        })}
        {word ? <Words text={word} x={x + 96} y={g - 156} size={24} width={170} fill={pal.redWords} bold opacity={clamp((p - 0.4) * 2.5)} /> : null}
      </g>
    );
  },
  /** the mockup's bills fluttering down round the figure, and the big one at its hand with the word (with no word, the papers alone) */
  bills: ({ pal, stage, x, p, k, hit, word, t }) => {
    const g = stage.ground;
    const span = g - stage.y0 - 10;
    const fall = t * 150 * (1 + hit);
    const papers = Array.from({ length: 9 }, (_, i) => {
      const y = stage.y0 + ((i * span * 0.19 + fall) % span);
      const px = x - 100 + scatter(i + 7) * 160 + Math.sin(t * 2 + i) * 14;
      const rot = Math.sin(t * 3 + i) * 34;
      return (
        <g key={i} transform={`translate(${pt(px, y)}) rotate(${r2(rot)})`}>
          <rect x="-18" y="-11" width="36" height="22" fill={pal.paper} stroke={pal.paperEdge ?? undefined} strokeWidth={pal.paperEdge ? 2 : undefined} />
          <path d="M-12 -4 L10 -4 M-12 1 L10 1 M-12 6 L10 6" stroke={pal.paperLine} strokeWidth="1.5" />
        </g>
      );
    });
    const sway = -6 + Math.sin(t * 2) * 3 * (1 + hit);
    /** the big bill's middle (Words keeps a line inside the sheet, so the bill turns about a sheet point, not a shifted origin) */
    const bx = x + 122;
    const by = g - 128 + (1 - k) * 30;
    return (
      <g opacity={r2(clamp(p * 2.5))}>
        {papers}
        {word ? (
          <g transform={`rotate(${r2(sway)} ${pt(bx, by)})`}>
            <rect x={r2(bx - 78)} y={r2(by - 26)} width="156" height="52" rx="3" fill={pal.paper} stroke={pal.paperEdge ?? undefined} strokeWidth={pal.paperEdge ? 2 : undefined} />
            <rect x={r2(bx - 78)} y={r2(by - 26)} width="156" height="7" fill={pal.redEdge} />
            <Words text={word} x={bx} y={by + 6} size={22} width={140} fill={pal.redEdge} bold />
          </g>
        ) : null}
      </g>
    );
  },
  /** the mockup's shop with a red ปิด sign swinging on its door; its window goes dark at the strike */
  closed: ({ pal, stage, x, p, k, hit, word, t }) => {
    const g = stage.ground;
    const sx = x + 50;
    const y = g - 150;
    const swing = Math.sin(t * 2.2) * 7 * (1 - 0.6 * hit);
    return (
      <g opacity={r2(clamp(p * 2.5))} transform={`translate(0 ${r2((1 - k) * 20)})`}>
        <GlowLines d={[`M${pt(sx, y + 30)} L${pt(sx + 170, y + 30)} L${pt(sx + 170, g)} L${pt(sx, g)} Z`]} stroke={pal.ink} width={4} glow={pal.glow?.cold} />
        {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={r2(sx - 8 + i * 37.2)} y={r2(y + 12)} width="37.2" height="18" fill={i % 2 ? pal.ink : pal.soft} />)}
        <rect x={r2(sx + 22)} y={r2(y + 56)} width="126" height="54" fill={`rgba(${pal.shopLight},${r2(0.18 * (1 - hit))})`} stroke={pal.soft} strokeWidth="2" />
        <g transform={`rotate(${r2(swing)} ${pt(sx + 85, y + 40)})`}>
          <path d={`M${pt(sx + 85, y + 40)} L${pt(sx + 62, y + 66)} M${pt(sx + 85, y + 40)} L${pt(sx + 108, y + 66)}`} stroke={pal.ink} strokeWidth="2" />
          <rect x={r2(sx + 50)} y={r2(y + 66)} width="70" height="34" rx="4" fill={pal.redEdge} />
          <Words text="ปิด" x={sx + 85} y={y + 83} size={22} width={60} fill={pal.onRed} bold />
        </g>
        {word ? <Words text={word} x={sx + 85} y={y - 6} size={26} width={170} fill={pal.redWords} bold /> : null}
      </g>
    );
  },
  /** a cane at the hand, and a clock whose hands race at the strike */
  cane: ({ pal, stage, x, p, k, hit, word, t }) => {
    const g = stage.ground;
    const cx = x + 112;
    const cy = g - 160;
    const turn = t * 90 * (1 + 5 * hit);
    const face = mix(pal.ink, pal.redEdge, hit);
    return (
      <g opacity={r2(clamp(p * 2.5))}>
        <g transform={`translate(0 ${r2(-(1 - k) * 30)})`}>
          <GlowLines d={[`M${pt(x - 18, g - 76)} C${pt(x - 18, g - 94)} ${pt(x + 2, g - 94)} ${pt(x + 2, g - 80)}`, `M${pt(x - 18, g - 76)} L${pt(x - 32, g)}`]} stroke={pal.ink} width={5} glow={pal.glow?.warm} />
        </g>
        <GlowLines d={[`M${pt(cx + 30, cy)} A30 30 0 1 1 ${pt(cx - 30, cy)} A30 30 0 1 1 ${pt(cx + 30, cy)}`]} stroke={face} width={4} glow={pal.glow?.cold} />
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i * Math.PI) / 6;
          return <line key={i} x1={r2(cx + Math.sin(a) * 24)} y1={r2(cy - Math.cos(a) * 24)} x2={r2(cx + Math.sin(a) * 27)} y2={r2(cy - Math.cos(a) * 27)} stroke={face} strokeWidth="2" />;
        })}
        <path d={`M${pt(cx, cy)} L${pt(cx, cy - 20)}`} stroke={face} strokeWidth="3" strokeLinecap="round" transform={`rotate(${r2(turn % 360)} ${pt(cx, cy)})`} />
        <path d={`M${pt(cx, cy)} L${pt(cx, cy - 13)}`} stroke={face} strokeWidth="4" strokeLinecap="round" transform={`rotate(${r2((turn / 12) % 360)} ${pt(cx, cy)})`} />
        {word ? <Words text={word} x={cx} y={cy + 52} size={24} width={170} fill={pal.redWords} bold opacity={clamp((p - 0.3) * 2)} /> : null}
      </g>
    );
  },
};

/**
 * a trouble by the figure standing at x (its prop at the figure's right; the cane at its hand); nothing before it comes.
 * With `word` "" it draws no word, and the bills no big bill to write it on.
 */
export function Trouble(props: TroubleProps) {
  if (props.p <= 0) return null;
  const hit = clamp(props.strike);
  return TROUBLES[props.kind]({ ...props, k: ease(props.p), hit, flash: Math.sin(Math.PI * hit) });
}

/* ---------------------------------------------------------------- helps */

type HelpProps = { pal: StagePalette; kind: StageHelp; stage: StageBand; x: number; p: number; word: string; t: number };
type HelpDraw = (o: HelpProps & { k: number }) => JSX.Element;

/** the mockup's umbrella over a figure at x: open 0→1 spreads its canopy */
function umbrellaGeo(stage: StageBand, x: number, open: number) {
  const g = stage.ground;
  const top = g - 228;
  return { g, cx: x + 24, top, half: 96 * (0.18 + 0.82 * open), rim: top + 70 * (0.75 + 0.25 * open) };
}
/** what an umbrella at x, `open` 0→1, keeps dry: Rain's shelter */
export function umbrellaShelter(stage: StageBand, x: number, open: number): Shelter {
  if (open <= 0) return () => false;
  const { g, cx, top, half } = umbrellaGeo(stage, x, open);
  return (px, py) => Math.abs(px - cx) < half + 4 && py > top - 10 && py < g + 10;
}

/** a help's word where it has no surface of its own: gold, to the figure's upper right */
const HelpWord = ({ pal, word, x, y, opacity }: { pal: StagePalette; word: string; x: number; y: number; opacity: number }) => (
  <Words text={word} x={x} y={y} size={26} width={170} fill={pal.smallGold} bold opacity={opacity} />
);

/** the pillar's beam over the eave: its half width, and how far it reaches above and below the eave (clear of a figure's head) */
export const BEAM = { half: 120, up: 24, down: 5 };

const HELPS: Record<StageHelp, HelpDraw> = {
  /** the mockup's canopy opening over the figure, its word written on it once open */
  umbrella: ({ pal, stage, x, p, word }) => {
    const { g, cx, top, half, rim } = umbrellaGeo(stage, x, clamp(p));
    let canopy = `M${pt(cx - half, rim)} Q${pt(cx - half, top)} ${pt(cx, top)} Q${pt(cx + half, top)} ${pt(cx + half, rim)}`;
    for (let i = 3; i >= 0; i--) {
      const xa = cx - half + ((i + 1) * half) / 2;
      const xb = cx - half + (i * half) / 2;
      canopy += ` Q${pt((xa + xb) / 2, rim - 12)} ${pt(xb, rim)}`;
    }
    canopy += " Z";
    return (
      <g opacity={r2(clamp(p * 4))}>
        <GlowFill d={canopy} glow={pal.glow?.gold}>
          <path d={canopy} fill={pal.goldSolid} />
        </GlowFill>
        <g stroke={pal.ribs} strokeWidth="2" fill="none">
          {[-0.5, 0, 0.5].map((q) => <path key={q} d={`M${pt(cx, top)} Q${pt(cx + q * half * 0.6, top + 30)} ${pt(cx + q * half, rim)}`} />)}
        </g>
        <path d={`M${pt(cx, top - 8)} L${pt(cx, g - 82)} Q${pt(cx, g - 70)} ${pt(cx - 10, g - 72)}`} fill="none" stroke={pal.goldSolid} strokeWidth="4" strokeLinecap="round" />
        {p > 0.7 && <Words text={word} x={cx} y={rim - 22} size={20} width={half * 1.5} fill={pal.onGold} bold />}
      </g>
    );
  },
  /** a gold shield rising at the figure's side (clear of its held-out hand), the word on a ribbon across it */
  shield: ({ pal, stage, x, p, k, word }) => {
    const g = stage.ground;
    const cx = x + 108;
    const top = g - 172;
    const d = `M${pt(cx - 55, top)} L${pt(cx + 55, top)} L${pt(cx + 55, top + 50)} Q${pt(cx + 55, top + 104)} ${pt(cx, top + 130)} Q${pt(cx - 55, top + 104)} ${pt(cx - 55, top + 50)} Z`;
    return (
      <g opacity={r2(clamp(p * 3))} transform={`translate(0 ${r2((1 - k) * 70)})`}>
        <GlowFill d={d} glow={pal.glow?.gold}>
          <path d={d} fill={pal.goldFill} stroke={pal.goldDeep} strokeWidth="3" />
        </GlowFill>
        <path d={`M${pt(cx - 40, top + 14)} L${pt(cx + 40, top + 14)} L${pt(cx + 40, top + 50)} Q${pt(cx + 40, top + 92)} ${pt(cx, top + 112)} Q${pt(cx - 40, top + 92)} ${pt(cx - 40, top + 50)} Z`} fill="none" stroke={pal.goldDeep} strokeWidth="2" />
        <rect x={r2(cx - 72)} y={r2(top + 46)} width="144" height="36" rx="5" fill={pal.ribbon} opacity="0.9" stroke={pal.goldEdge} strokeWidth="2" />
        <Words text={word} x={cx} y={top + 64} size={22} width={132} fill={pal.goldWords} bold />
      </g>
    );
  },
  /** a life ring thrown on an arc from the right, landing round the figure's waist; its dashed throw fades as it lands */
  ring: ({ pal, stage, x, p, k, word, t }) => {
    const g = stage.ground;
    const sx = x + 230;
    const sy = Math.max(stage.y0 + 30, g - 230);
    const ey = g - 64;
    const lift = Math.max(0, Math.min(120, (sy + ey) / 2 - stage.y0 - 30));
    const px = sx + (x - sx) * k;
    const py = sy + (ey - sy) * k - lift * Math.sin(Math.PI * k);
    const tilt = (1 - k) * 300 + (k >= 1 ? Math.sin(t * 2) * 3 : 0);
    /** the throw's dashed arc, gone once the ring has landed */
    const rope = 0.7 * clamp((1 - p) / 0.2);
    const ring = (
      <ellipse cx={r2(px)} cy={r2(py)} rx="36" ry={r2(12 + 14 * (1 - k))} transform={`rotate(${r2(tilt % 360)} ${pt(px, py)})`} fill="none" />
    );
    return (
      <g opacity={r2(clamp(p * 4))}>
        {rope > 0 && <path d={`M${pt(px + 34, py)} Q${pt((px + SHEET.w) / 2, py + 30)} ${pt(SHEET.w + 10, sy - 20)}`} fill="none" stroke={pal.ink} strokeWidth="2" strokeDasharray="6 5" opacity={r2(rope)} />}
        {pal.glow ? <g filter={GLOW} stroke={pal.glow.gold} strokeWidth="16">{ring}</g> : null}
        {pal.edge ? <g stroke={pal.edge} strokeWidth="15">{ring}</g> : null}
        <g stroke={pal.goldSolid} strokeWidth="11">{ring}</g>
        {pal.ringBand ? <g stroke={pal.ringBand} strokeWidth="11" pathLength="8" strokeDasharray="1 1">{ring}</g> : null}
        <HelpWord pal={pal} word={word} x={x + 150} y={g - 168} opacity={clamp((p - 0.6) * 3)} />
      </g>
    );
  },
  /**
   * a safety net strung between two posts under the stage line the figure stands on, sagging as deep as the band
   * allows below its ground; drawn out from its middle
   */
  net: ({ pal, stage, x, p, k, word }) => {
    const g = stage.ground;
    const half = 140;
    const deep = clamp(stage.y1 - g - 8, 10, 40);
    const lo = 0.5 - 0.5 * k;
    const hi = 0.5 + 0.5 * k;
    const n = 14;
    const ux = (u: number) => x - half + 2 * half * u;
    const top = g + 5;
    const bottom = (u: number) => top + 4 + (deep - 4) * (1 - (2 * u - 1) ** 2);
    const us = Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n);
    const mesh = us.slice(0, -1).flatMap((u, i) => {
      const v = us[i + 1];
      return [`M${pt(ux(u), top)} L${pt(ux(v), bottom(v))}`, `M${pt(ux(u), bottom(u))} L${pt(ux(v), top)}`];
    });
    const post = (px: number) => `M${pt(px, top + deep)} L${pt(px, top + deep - (deep + 44) * k)}`;
    return (
      <g opacity={r2(clamp(p * 3))}>
        <path d={`M${pt(x - half - 12, g + 1)} L${pt(x + half + 12, g + 1)}`} stroke={pal.soft} strokeWidth="3" strokeLinecap="round" />
        <GlowLines d={[post(x - half), post(x + half), `M${pt(ux(lo), top)} L${pt(ux(hi), top)}`, `M${us.map((u) => pt(ux(u), bottom(u))).join(" L")}`]} stroke={pal.goldSolid} width={3} glow={pal.glow?.gold} />
        <g stroke={pal.goldWords} strokeWidth="1.5" opacity="0.85">
          {mesh.map((d, i) => <path key={i} d={d} />)}
        </g>
        <HelpWord pal={pal} word={word} x={x + 150} y={g - 168} opacity={clamp((p - 0.5) * 2.5)} />
      </g>
    );
  },
  /**
   * a gold pillar sliding in from the right under a roof line that tilts down until it is propped level; the word on a
   * gold beam laid over the eave, in front of the roof's lines, so none of them crosses it
   */
  pillar: ({ pal, stage, x, p, k, word }) => {
    const g = stage.ground;
    /** the eave clears the figure's head (162 tall at s 1); the apex stays inside the upper stage */
    const eave = g - 176;
    const tilt = 14 * (1 - k);
    const px = x + 110 + (1 - k) * 170;
    return (
      <g opacity={r2(clamp(p * 4))}>
        <g transform={`rotate(${r2(tilt)} ${pt(x - 120, eave)})`}>
          <GlowLines d={[`M${pt(x - 132, eave + 8)} L${pt(x, eave - 38)} L${pt(x + 132, eave + 8)}`, `M${pt(x - 120, eave)} L${pt(x + 120, eave)}`]} stroke={pal.ink} width={5} glow={pal.glow?.warm} />
          <rect x={r2(x - BEAM.half)} y={r2(eave - BEAM.up)} width={BEAM.half * 2} height={BEAM.up + BEAM.down} rx="4" fill={pal.goldFill} stroke={pal.goldDeep} strokeWidth="2" />
          <Words text={word} x={x} y={eave - (BEAM.up - BEAM.down) / 2} size={20} width={BEAM.half * 2 - 24} fill={pal.onGold} bold />
        </g>
        <GlowLines d={[`M${pt(x - 110, eave)} L${pt(x - 110, g)}`]} stroke={pal.ink} width={4} glow={pal.glow?.warm} />
        <GlowFill d={`M${pt(px - 9, eave)} L${pt(px + 9, eave)} L${pt(px + 9, g)} L${pt(px - 9, g)} Z`} glow={pal.glow?.gold}>
          <rect x={r2(px - 9)} y={r2(eave)} width="18" height={r2(g - eave)} fill={pal.goldFill} stroke={pal.goldDeep} strokeWidth="2" />
        </GlowFill>
        <rect x={r2(px - 15)} y={r2(eave)} width="30" height="8" fill={pal.goldSolid} />
        <rect x={r2(px - 15)} y={r2(g - 8)} width="30" height="8" fill={pal.goldSolid} />
      </g>
    );
  },
  /** the mockup's shop, its window lighting up and เปิด in it; the word over its awning */
  shop: ({ pal, stage, x, p, k, word }) => {
    const g = stage.ground;
    const sx = x + 50;
    const y = g - 150;
    return (
      <g opacity={r2(clamp(p * 4))}>
        <GlowLines d={[`M${pt(sx, y + 30)} L${pt(sx + 170, y + 30)} L${pt(sx + 170, g)} L${pt(sx, g)} Z`]} stroke={pal.ink} width={4} glow={pal.glow ? (k > 0.5 ? pal.glow.gold : pal.glow.warm) : undefined} />
        {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={r2(sx - 8 + i * 37.2)} y={r2(y + 12)} width="37.2" height="18" fill={i % 2 ? pal.ink : pal.goldSolid} />)}
        <rect x={r2(sx + 22)} y={r2(y + 56)} width="126" height="54" fill={`rgba(${pal.shopLight},${r2(0.15 + 0.6 * k)})`} />
        {k > 0.5 && <Words text="เปิด" x={sx + 85} y={y + 83} size={24} width={110} fill={pal.windowWords} bold />}
        <Words text={word} x={sx + 85} y={y - 6} size={26} width={170} fill={pal.goldWords} bold />
      </g>
    );
  },
};

/** a help by the figure standing at x; nothing before it comes */
export function Help(props: HelpProps) {
  if (props.p <= 0) return null;
  return HELPS[props.kind]({ ...props, k: ease(props.p) });
}
