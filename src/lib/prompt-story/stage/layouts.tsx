import {Acting} from "./Acting";
import { FamilyArt } from "./FamilyArt";
import type { JSX } from "react";
import { SIZES, type VideoSize } from "@/lib/quote-video/timeline";
import { plainStage, type PromptScene, type StageHelp, type StageLayout, type StageLook } from "../types";
import { clamp, ease, r2 } from "../motion/ease";
import { fitSize } from "../motion/fit";
import { Cone, Dust, Figure, Help, KANIT, KANIT_LETTER, Pill, Rain, StageDefs, Tick, Trouble, umbrellaShelter, Words, type Light, type Shelter } from "./pieces";
import { drawsDust, type StageAir } from "./air";
import { sceneShotAt, shotDrawn } from "./shots";
import { stagePalette, type StagePalette } from "./palette";
import { DepthRoom } from "./depth";
import { countShown, LOWER, SHEET, sheetBox, STAGE_BEATS, UPPER, WHOLE, type StageBand } from "./sheet";

/**
 * ละครตัวเส้น's scenes (owner, 2026-11-29, mockup v2's DRAW.hook/split/number/rescue/end; spec "Motion"): each kind
 * drawn on the 540 × 600 sheet (sheet.ts) as a pure function of the scene's time `t`, its beats from STAGE_BEATS, and
 * the look's air over the whole frame behind it: light rain, or dust motes in the spotlights (air.ts; the white look has
 * no dust). A `showFigure` scene with the plan's figure card shows the card's lines in ตัวเลขใหญ่'s look in place of
 * its layout. Every scene but the ones that write their own top lines (hook, end) carries the clip's opening question as
 * its heading, as the mockup's split does. Every colour is the look's palette (palette.ts): stageBody reads `ctx.look`
 * once and hands the palette to all it draws.
 */

/**
 * what a scene is drawn with: the frame's size, the scene's length, the figure card's lines (frames.tsx figureLines),
 * the clip's opening hook lines for the heading, the clip's time, which the rain falls and the dust drifts by so they run
 * on across joins, the scene's air (air.ts sceneAir; none = rain) and the clip's look (none = white, as readStageLook)
 */
export type StageCtx = { size: VideoSize; dur: number; figure: { text: string; big?: boolean }[] | null; heading?: [string, string]; clipT?: number; air?: StageAir; look?: StageLook };

/** 0 before a, 1 after b, a straight line between */
const ramp = (t: number, a: number, b: number) => (b > a ? clamp((t - a) / (b - a)) : t >= b ? 1 : 0);
/** how long a light takes to dim or come up */
const DIM_SEC = 0.5;

/**
 * where the figure stands. Its props stand to its right (pieces.tsx), and a 16-letter pill reaches x 268 at the top
 * left of a stage, so the tall helps (the umbrella's canopy, the pillar's roof) push the lower figure right of it.
 */
const SPLIT_X = 300;
const HELP_X: Partial<Record<StageHelp, number>> = { umbrella: 350, pillar: 395 };
const ALONE_X = 250;
/** ตัวเลขใหญ่ and ของมาช่วย: the figure on the left, the number or the ticks to its right */
const SIDE_X = 150;
const PILL_X = 46;
/** a pill sits this far under its stage's top */
const PILL_DY = 33;
/** the split's divider, across the frame */
const DIVIDER_Y = 351;

/** the rain's tiles across the frame: drops slant left as they fall, so one more tile to the right fills the corner */
const SLANT_ROOM = 130;

/** what a scene draws across the whole frame behind the sheet, in the sheet's units, given the frame's left and right edges */
type FrameExtra = (x0: number, x1: number) => JSX.Element | null;

/**
 * the look's light rain over the whole frame (spec "Sheet and sizes"), behind the sheet: drawn in the sheet's units on
 * a view that lines up with it, so a help's shelter on the sheet keeps the frame's rain off what it covers. `extra`
 * is what else a scene spans the frame with (the split's divider, a storm's flash beside the sheet).
 */
export function frameRain({ pal, size, t, amount, shelter, extra }: { pal: StagePalette; size: VideoSize; t: number; amount: number; shelter?: Shelter; extra?: FrameExtra }): JSX.Element {
  const { w, h } = SIZES[size];
  const b = sheetBox(size);
  const x0 = -b.x / b.scale;
  const y0 = -b.y / b.scale;
  const vw = w / b.scale;
  const vh = h / b.scale;
  // the ground just under the frame: drops fall the whole height and their rings stay out of sight (under the pill)
  const band: StageBand = { y0, y1: y0 + vh, ground: y0 + vh + 12 };
  const first = Math.floor(x0 / SHEET.w);
  const last = Math.ceil((x0 + vw + SLANT_ROOM) / SHEET.w) - 1;
  const tiles = Array.from({ length: last - first + 1 }, (_, i) => (first + i) * SHEET.w);
  return (
    <svg width={w} height={h} viewBox={`${r2(x0)} ${r2(y0)} ${r2(vw)} ${r2(vh)}`} style={{ position: "absolute", left: 0, top: 0 }}>
      {tiles.map((dx) => (
        <g key={dx} transform={`translate(${dx} 0)`}>
          <Rain pal={pal} stage={band} t={t} amount={amount} shelter={shelter ? (x, y) => shelter(x + dx, y) : undefined} />
        </g>
      ))}
      {extra ? extra(x0, x0 + vw) : null}
    </svg>
  );
}

/** a view over the whole frame in the sheet's units, lined up with the sheet, and its edges */
function frameView(size: VideoSize, children: (x0: number, y0: number, vw: number, vh: number) => JSX.Element | (JSX.Element | null)[] | null): JSX.Element {
  const { w, h } = SIZES[size];
  const b = sheetBox(size);
  const x0 = -b.x / b.scale;
  const y0 = -b.y / b.scale;
  const vw = w / b.scale;
  const vh = h / b.scale;
  return (
    <svg width={w} height={h} viewBox={`${r2(x0)} ${r2(y0)} ${r2(vw)} ${r2(vh)}`} style={{ position: "absolute", left: 0, top: 0 }}>
      {children(x0, y0, vw, vh)}
    </svg>
  );
}

export function frameRoom(pal: StagePalette, size: VideoSize, split = false, shift = 0): JSX.Element | null {
  const depth = pal.depth;
  if (!depth) return null;
  return frameView(size, (x0, y0, w, h) => <DepthRoom depth={depth} seam={pal.soft} x0={x0} y0={y0} w={w} h={h} split={split} shift={shift} />);
}

/**
 * the look's dust over the whole frame (owner chose ข, 2026-11-30): slow motes drifting up and swaying by the clip's
 * time, bright in a spotlight's cone (`lights`, in the sheet's units) and faint outside it. Laid over the sheet, so the
 * cones' light does not hide the motes that shine in it (frameAir draws what lies behind the sheet). Only a look with dust
 * draws it (air.ts drawsDust).
 */
export function frameDust({ pal, size, t, lights }: { pal: StagePalette; size: VideoSize; t: number; lights: Light[] }): JSX.Element {
  return frameView(size, (x0, y0, vw, vh) => <Dust pal={pal} x0={x0} y0={y0} w={vw} h={vh} t={t} lights={lights} />);
}

/** behind the sheet: the scene's rain (frameRain), or in dust only its frame extras (the dust itself is frameDust, over the sheet) */
export function frameAir(p: { pal: StagePalette; size: VideoSize; t: number; air: StageAir; amount: number; shelter?: Shelter; extra?: FrameExtra }): JSX.Element {
  if (p.air === "rain") return frameRain(p);
  const extra = p.extra;
  return frameView(p.size, (x0, _y0, vw) => (extra ? extra(x0, x0 + vw) : null));
}

/**
 * the sheet placed in the frame: its svg, scaled by sheetBox, with the pieces' defs as the look has them. `open`: what it
 * draws past its edges shows (the frame clips it) — a story shot's walker comes in from the frame's side, its camera
 * bounding the action itself
 */
export function SheetSvg({ pal, size, children, open = false }: { pal: StagePalette; size: VideoSize; children: JSX.Element | (JSX.Element | null)[] | null; open?: boolean }) {
  const b = sheetBox(size);
  return (
    <svg width={r2(SHEET.w * b.scale)} height={r2(SHEET.h * b.scale)} viewBox={`0 0 ${SHEET.w} ${SHEET.h}`} style={{ position: "absolute", left: b.x, top: b.y, ...(open ? { overflow: "visible" } : {}) }}>
      <StageDefs pal={pal} />
      {children}
    </svg>
  );
}

/** the heading at the sheet's top: a small line (y 30) over a big gold one (y 72), risen in by `k` 0→1 */
function Heading({ pal, small, big, k = 1 }: { pal: StagePalette; small: string; big: string; k?: number }) {
  if (k <= 0) return null;
  return (
    <g opacity={r2(k)} transform={`translate(0 ${r2((1 - k) * 18)})`}>
      {small ? <Words text={small} x={SHEET.w / 2} y={30} size={26} width={440} fill={pal.words} /> : null}
      <Words text={big} x={SHEET.w / 2} y={72} size={44} width={490} fill={pal.goldFill} bold />
    </g>
  );
}

/** a pill at the top left of a stage: red for the one who did not prepare, gold for the one who did */
const StagePill = ({ pal, text, stage, red, opacity = 1 }: { pal: StagePalette; text: string; stage: StageBand; red: boolean; opacity?: number }) => (
  <Pill pal={pal} text={text} x={PILL_X} y={stage.y0 + PILL_DY} red={red} opacity={opacity} />
);

/** a stage's struck figure: hunched and soaked (the look's wet ink) as the strike lands */
const struck = (pal: StagePalette, stage: StageBand, x: number, hit: number, opacity: number) => (
  <Figure pal={pal} x={x} ground={stage.ground} s={1} pose={hit > 0.3 ? "hurt" : "stand"} wet={ease(hit)} glow={hit > 0 ? "cold" : "warm"} opacity={opacity} />
);

/**
 * a storm's flash lighting the sky over its band from edge to edge of the frame (square and landscape are wider than
 * the sheet); the trouble on the sheet then lights no sky of its own (Trouble's `sky`), so there is no seam at the
 * sheet's edges
 */
function frameFlash(pal: StagePalette, stage: StageBand, flash: number, x0: number, x1: number) {
  if (flash <= 0.05) return null;
  return <rect data-flash="frame" x={r2(x0)} y={stage.y0} width={r2(x1 - x0)} height={stage.y1 - stage.y0} fill={pal.flashSky} opacity={r2(flash)} />;
}
const flashOf = (hit: number) => Math.sin(Math.PI * clamp(hit));

/**
 * a drawn scene: the sheet's drawing, the frame's rain amount and shelter, its spotlights (the dust shines in them),
 * whether it takes the heading, and its frame extras
 */
type Drawn = { sheet: JSX.Element; rain: number; shelter?: Shelter; lights: Light[]; heading: boolean; frame?: FrameExtra };
type Kind<K extends StageLayout["kind"]> = (m: Extract<StageLayout, { kind: K }>, ctx: StageCtx, t: number, pal: StagePalette) => Drawn;

/** เปิดคำถาม: the figure under a white light, the question over it */
const hook: Kind<"hook"> = (m, _ctx, t, pal) => {
  const B = STAGE_BEATS.hook;
  const i = ease(ramp(t, B.figureSec[0], B.figureSec[1]));
  const L: Light = { stage: WHOLE, x: SHEET.w / 2, spread: 130, opacity: 0.55 * i };
  return {
    rain: 0.5,
    heading: false,
    lights: [L],
    sheet: (
      <>
        <Cone pal={pal} {...L} tone="white" />
        <Figure pal={pal} x={SHEET.w / 2} ground={WHOLE.ground} s={1.25} pose="stand" wet={0} glow="warm" opacity={i} />
        <Heading pal={pal} small={m.lines[0]} big={m.lines[1]} k={ease(ramp(t, B.linesSec[0], B.linesSec[1]))} />
      </>
    ),
  };
};

/**
 * เทียบสองคน: two stages. The lower one dims; the trouble comes to the upper one and strikes; the stages swap their
 * light and the help comes to the lower one.
 */
const split: Kind<"split"> = (m, { dur: d }, t, pal) => {
  const B = STAGE_BEATS.split;
  const swap = ramp(t, B.swap * d, B.swap * d + DIM_SEC);
  const topOn = 1 - 0.65 * swap;
  const botOn = 1 - 0.65 * ramp(t, B.dimLower * d, B.dimLower * d + DIM_SEC) + 0.65 * swap;
  const tp = ramp(t, B.troubleIn[0] * d, B.troubleIn[1] * d);
  const hit = ramp(t, B.strike[0] * d, B.strike[1] * d);
  const hp = ramp(t, B.helpIn[0] * d, B.helpIn[1] * d);
  const hx = HELP_X[m.help] ?? SPLIT_X;
  const top: Light = { stage: UPPER, x: SPLIT_X, spread: 100, opacity: topOn };
  const bottom: Light = { stage: LOWER, x: hx, spread: 100, opacity: botOn };
  return {
    rain: 1,
    heading: true,
    lights: [top, bottom],
    shelter: m.help === "umbrella" ? umbrellaShelter(LOWER, hx, hp) : undefined,
    // the divider across the frame (the sheet is narrower in square and landscape), and the storm's flash out to its edges
    frame: (x0, x1) => (
      <>
        <rect x={r2(x0)} y={DIVIDER_Y} width={r2(x1 - x0)} height="2" fill={pal.soft} />
        {m.trouble === "storm" ? frameFlash(pal, UPPER, flashOf(hit) * topOn, x0, x1) : null}
      </>
    ),
    sheet: (
      <>
        <Cone pal={pal} {...top} tone="red" />
        {m.trouble === "storm" ? <Rain pal={pal} stage={UPPER} t={t} amount={0.6 * hit} /> : null}
        <g opacity={r2(topOn)}>
          <Trouble pal={pal} kind={m.trouble} stage={UPPER} x={SPLIT_X} p={tp} strike={hit} word={m.troubleWord} t={t} sky={false} />
        </g>
        {struck(pal, UPPER, SPLIT_X, hit, topOn)}
        <StagePill pal={pal} text={m.bad} stage={UPPER} red opacity={0.45 + 0.55 * topOn} />
        <Cone pal={pal} {...bottom} tone="gold" />
        <Figure pal={pal} x={hx} ground={LOWER.ground} s={1} pose={hp > 0.2 ? "hold" : "stand"} wet={0} glow="warm" opacity={botOn} />
        <g opacity={r2(botOn)}>
          <Help pal={pal} kind={m.help} stage={LOWER} x={hx} p={hp} word={m.helpWord} t={t} />
        </g>
        <StagePill pal={pal} text={m.good} stage={LOWER} red={false} opacity={0.45 + 0.55 * botOn} />
      </>
    ),
  };
};

/** ตัวเลขใหญ่'s column right of the figure: its lines faded in by `k` */
const COLUMN_X = 380;

/**
 * where ตัวเลขใหญ่ puts its trouble, which has no word here: the prop at NUMBER_PROP the size about the figure's feet,
 * under the number's column and the who-pill; the storm cloud whole, hung over the figure's head between the pill and
 * the column (Trouble's x and band placed so the cloud lands there: its middle at x + 124, its middle 56 under y0)
 */
const NUMBER_PROP = 0.75;
const NUMBER_CLOUD = { x: 115 - 124, stage: { y0: 245 - 56, y1: WHOLE.y1, ground: WHOLE.ground } as StageBand };

/** ตัวเลขใหญ่: the struck figure with its trouble on the left, the value counting up on the right */
const number: Kind<"number"> = (m, { dur: d }, t, pal) => {
  const B = STAGE_BEATS.number;
  const run = Math.min(B.countMaxSec, B.countMaxFrac * d);
  const e = ease(ramp(t, B.countFrom * d, B.countFrom * d + run));
  const shown = countShown(m.value, e);
  // sized for the whole value, so the count does not grow as it runs
  const fs = fitSize(m.value.toLocaleString("en-US"), 300, 84, KANIT_LETTER);
  const k = ease(ramp(t, 0, B.countFrom * d));
  const g = WHOLE.ground;
  const L: Light = { stage: WHOLE, x: SIDE_X, spread: 90, opacity: 0.8 };
  return {
    rain: 0.6,
    heading: true,
    lights: [L],
    sheet: (
      <>
        <Cone pal={pal} {...L} tone="red" />
        {m.trouble === "storm" ? (
          <Trouble pal={pal} kind="storm" stage={NUMBER_CLOUD.stage} x={NUMBER_CLOUD.x} p={1} strike={1} word="" t={t} />
        ) : (
          <g transform={`translate(${SIDE_X} ${g}) scale(${NUMBER_PROP}) translate(${-SIDE_X} ${-g})`}>
            <Trouble pal={pal} kind={m.trouble} stage={WHOLE} x={SIDE_X} p={1} strike={1} word="" t={t} />
          </g>
        )}
        <Figure pal={pal} x={SIDE_X} ground={g} s={0.95} pose="hurt" wet={1} glow="cold" opacity={1} />
        <StagePill pal={pal} text={m.who} stage={WHOLE} red />
        <g opacity={r2(k)}>
          <Words text={m.tag} x={COLUMN_X} y={240} size={30} width={280} fill={pal.words} />
          <text x={COLUMN_X} y={320} fontSize={fs} fontFamily={KANIT} fontWeight={800} fill={pal.goldFill} textAnchor="middle" dominantBaseline="central">
            {shown.toLocaleString("en-US")}
          </text>
          <Words text={m.unit} x={COLUMN_X} y={386} size={34} width={280} fill={pal.goldTop} bold />
        </g>
      </>
    ),
  };
};

/** ของมาช่วย: the help already there, its light coming up, then the two ticks */
const rescue: Kind<"rescue"> = (m, { dur: d }, t, pal) => {
  const B = STAGE_BEATS.rescue;
  const light = ease(ramp(t, B.lightUp[0] * d, B.lightUp[1] * d));
  // the shop's window lights with the light; every other help stands whole
  const p = m.help === "shop" ? 0.25 + 0.75 * light : 1;
  const tick = (at: number) => ease(ramp(t, at * d, at * d + DIM_SEC));
  const L: Light = { stage: WHOLE, x: SIDE_X, spread: 100, opacity: 0.25 + 0.65 * light };
  return {
    rain: 0.55,
    heading: true,
    lights: [L],
    shelter: m.help === "umbrella" ? umbrellaShelter(WHOLE, SIDE_X, 1) : undefined,
    sheet: (
      <>
        <Cone pal={pal} {...L} tone="gold" />
        <Figure pal={pal} x={SIDE_X} ground={WHOLE.ground} s={1} pose="hold" wet={0} glow="warm" opacity={1} />
        <Help pal={pal} kind={m.help} stage={WHOLE} x={SIDE_X} p={p} word={m.helpWord} t={t} />
        <StagePill pal={pal} text={m.who} stage={WHOLE} red={false} />
        <Tick pal={pal} text={m.ticks[0]} x={70} y={210} p={tick(B.tick1)} />
        <Tick pal={pal} text={m.ticks[1]} x={70} y={260} p={tick(B.tick2)} />
      </>
    ),
  };
};

/**
 * คนเดียวเจอเรื่อง: one figure under a red light, the trouble coming and striking. The figure and its prop are drawn
 * ALONE_SCALE the size, about the figure's feet, to fill the whole stage; inside that the band is the one that lands
 * on WHOLE once scaled, so the storm cloud still hangs at the stage's top.
 */
const ALONE_SCALE = 1.25;
const alone: Kind<"alone"> = (m, { dur: d }, t, pal) => {
  const B = STAGE_BEATS.alone;
  const tp = ramp(t, B.troubleIn[0] * d, B.troubleIn[1] * d);
  const hit = ramp(t, B.strike[0] * d, B.strike[1] * d);
  const g = WHOLE.ground;
  const inner: StageBand = { y0: g - (g - WHOLE.y0) / ALONE_SCALE, y1: g + (WHOLE.y1 - g) / ALONE_SCALE, ground: g };
  const L: Light = { stage: WHOLE, x: ALONE_X, spread: 120, opacity: 0.85 };
  return {
    rain: 0.8,
    heading: true,
    lights: [L],
    frame: m.trouble === "storm" ? (x0, x1) => frameFlash(pal, WHOLE, flashOf(hit), x0, x1) : undefined,
    sheet: (
      <>
        <Cone pal={pal} {...L} tone="red" />
        {m.trouble === "storm" ? <Rain pal={pal} stage={WHOLE} t={t} amount={0.6 * hit} /> : null}
        <g transform={`translate(${ALONE_X} ${g}) scale(${ALONE_SCALE}) translate(${-ALONE_X} ${-g})`}>
          <Trouble pal={pal} kind={m.trouble} stage={inner} x={ALONE_X} p={tp} strike={hit} word={m.troubleWord} t={t} sky={false} />
          {struck(pal, inner, ALONE_X, hit, 1)}
        </g>
        <StagePill pal={pal} text={m.who} stage={WHOLE} red />
      </>
    ),
  };
};

/** คำปิดท้าย: three lines over the dark stage, the big one growing into place */
const end: Kind<"end"> = (m, { dur: d }, t, pal) => {
  const B = STAGE_BEATS.end;
  const at = (share: number) => ease(ramp(t, share * d, share * d + DIM_SEC));
  const k = at(B.big);
  const mid = SHEET.w / 2;
  return {
    rain: 0.3,
    heading: false,
    // no spotlight: the dust hangs faint over the dark stage
    lights: [],
    sheet: (
      <>
        {at(B.small) > 0 ? <Words text={m.lines[0]} x={mid} y={250} size={34} width={470} fill={pal.words} opacity={at(B.small)} /> : null}
        {k > 0 ? (
          <g opacity={r2(k)} transform={`translate(${mid} 340) scale(${r2(0.8 + 0.2 * k)}) translate(${-mid} -340)`}>
            <Words text={m.lines[1]} x={mid} y={340} size={120} width={440} fill={pal.goldFill} bold />
          </g>
        ) : null}
        {at(B.bottom) > 0 ? <Words text={m.lines[2]} x={mid} y={435} size={36} width={470} fill={pal.words} opacity={at(B.bottom)} /> : null}
      </>
    ),
  };
};

/** the plan's figure card (frames.tsx figureLines) in ตัวเลขใหญ่'s look: the figure under a gold light, the lines to its right */
function figureCard(lines: { text: string; big?: boolean }[], t: number, pal: StagePalette): Drawn {
  const k = ease(ramp(t, 0.2, 0.7));
  const steps = lines.map((l) => (l.big ? 64 : 48));
  const total = steps.reduce((a, b) => a + b, 0);
  let y = 320 - total / 2;
  const L: Light = { stage: WHOLE, x: 110, spread: 90, opacity: 0.85 };
  return {
    rain: 0.5,
    heading: true,
    lights: [L],
    sheet: (
      <>
        <Cone pal={pal} {...L} tone="gold" />
        <Figure pal={pal} x={110} ground={WHOLE.ground} s={0.95} pose="stand" wet={0} glow="warm" opacity={1} />
        <g opacity={r2(k)} transform={`translate(0 ${r2((1 - k) * 18)})`}>
          {lines.map((l, i) => {
            const at = y + steps[i] / 2;
            y += steps[i];
            return l.big
              ? <Words key={i} text={l.text} x={355} y={at} size={40} width={330} fill={pal.goldFill} bold />
              : <Words key={i} text={l.text} x={355} y={at} size={28} width={330} fill={pal.words} />;
          })}
        </g>
      </>
    ),
  };
}

function drawn(m: StageLayout, ctx: StageCtx, t: number, pal: StagePalette): Drawn {
  switch (m.kind) {
    case "hook": return hook(m, ctx, t, pal);
    case "split": return split(m, ctx, t, pal);
    case "number": return number(m, ctx, t, pal);
    case "rescue": return rescue(m, ctx, t, pal);
    case "alone": return alone(m, ctx, t, pal);
    case "end": return end(m, ctx, t, pal);
  }
}

/**
 * A stage scene at scene time t, the whole frame in the clip's look: the ground, the scene's air over it (rain or dust,
 * falling or drifting by the clip's time when given; the white look's dust air is still), and the sheet with the scene's
 * kind under the clip's heading. A scene with no layout is drawn as plainStage of its screen words.
 */
export function stageBody(scene: PromptScene, ctx: StageCtx, t: number): JSX.Element {
  const { w, h } = SIZES[ctx.size];
  const pal = stagePalette(ctx.look);
  if (scene.shots?.length && !(scene.showFigure && ctx.figure)) return shotsBody(scene, ctx, t, pal);
  const air = ctx.air ?? "rain";
  const figure = scene.showFigure ? ctx.figure : null;
  const layout = scene.stage ?? plainStage(scene.screen);
  const d = figure ? figureCard(figure, t, pal) : drawn(layout, ctx, t, pal);
  const head = d.heading && ctx.heading && ctx.heading[1] ? <Heading pal={pal} small={ctx.heading[0]} big={ctx.heading[1]} /> : null;
  return (
    <div style={{ display: "flex", position: "relative", width: w, height: h, overflow: "hidden", background: pal.backdrop ?? pal.ground, fontFamily: KANIT }}>
      {frameRoom(pal, ctx.size, !figure && layout.kind === "split")}
      {frameAir({ pal, size: ctx.size, t: ctx.clipT ?? t, air, amount: d.rain, shelter: d.shelter, extra: d.frame })}
      <SheetSvg pal={pal} size={ctx.size}>
        {d.sheet}
        {head}
      </SheetSvg>
      {drawsDust(air, pal) ? frameDust({ pal, size: ctx.size, t: ctx.clipT ?? t, lights: d.lights }) : null}
    </div>
  );
}

/**
 * a scene of story shots (round 2, shots.tsx) at scene time t: the shot showing now, its own air (rain under a shot about
 * rain, still air or the dark's dust otherwise) and its sheet, the whole fading through the ground at a cut between two
 * shots (sceneShotAt)
 */
function shotsBody(scene: PromptScene, ctx: StageCtx, t: number, pal: StagePalette): JSX.Element {
  const { w, h } = SIZES[ctx.size];
  const shots = scene.shots!;
  const at = sceneShotAt(scene, ctx.dur, t);
  const shot = shots[at.index];
  if (shot.family) return <div style={{display:"flex",width:w,height:h,opacity:at.fade}}>
    {shot.family.pose==="custom"?<Acting performance={shot.family.performance} u={at.u} seconds={at.dur}/>:<FamilyArt pose={shot.family.pose} u={at.u} seconds={at.dur} />}
  </div>;
  const d = shotDrawn(shot, ctx, at.u, t - at.at, pal);
  const clipT = ctx.clipT ?? t;
  return (
    <div style={{ display: "flex", position: "relative", width: w, height: h, overflow: "hidden", background: pal.backdrop ?? pal.ground, fontFamily: KANIT }}>
      <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: w, height: h, opacity: r2(at.fade) }}>
        {frameRoom(pal, ctx.size, shot.camera === "split", d.roomShift)}
        {frameAir({ pal, size: ctx.size, t: clipT, air: d.air, amount: d.rain, shelter: d.shelter, extra: d.frame })}
        <SheetSvg pal={pal} size={ctx.size} open>
          {d.sheet}
        </SheetSvg>
        {drawsDust(d.air, pal) ? frameDust({ pal, size: ctx.size, t: clipT, lights: d.lights }) : null}
      </div>
    </div>
  );
}
