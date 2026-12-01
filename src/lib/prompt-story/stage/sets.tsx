import type { JSX } from "react";
import type { StagePlace, StageProp, StagePropKind } from "../types";
import { clamp, ease, inout, r2 } from "../motion/ease";
import { letters } from "../motion/fit";
import { GlowFill, GlowLines, Help, KANIT_LETTER, Trouble, umbrellaShelter, Words, type Shelter } from "./pieces";
import type { StagePalette } from "./palette";
import { countShown, type StageBand } from "./sheet";

/**
 * ละครตัวเส้น round 2's places and props (owner, 2026-11-30, spec "Library — places and props"; the storyboard mockup's
 * `groundLine`, `shop`, `bed`, `monitor`, `box`, `bill`, `umbrella` and `heart`): minimal line drawings on the 540 × 600
 * sheet, every colour from the look's palette (`pal`, palette.ts), each a pure function of its props and the shot's
 * time `t` in seconds; nothing keeps a clock.
 *
 * A place stands on a band's ground (sheet.ts): its ground line, and the set at the stage's right (shop, home, office,
 * street lamp) or across it (the hospital's monitor and bed), never more than about 200 above the ground, so it fits a
 * split's upper band too. Everything is drawn at the figure's scale 1 (the rig is about 160 tall); a camera zooms the
 * whole sheet.
 *
 * For the shot that composes them (Task 7):
 * - `PLACE_MARKS` are where actors stand: one actor at `one`, two at `two` (left, right), clear of the set;
 * - `placeSpots` says where a figure sits or lies: the office chair's `seat` (hand `Rig` the band's ground, the sit
 *   pose's hip lands on it), the hospital bed's `bed` (hand `Rig` `ground: bed.top` and `x: bed.x`, the lie pose's head
 *   lands on the pillow), and in a shop the `sign` spot where a closed sign hangs (its window). A sit with no seat
 *   needs `<Seat />` under it;
 * - a prop is drawn about its middle `at`; `PROP_SPOTS` gives each its default middle in a band, `propArrival` its
 *   arrival `p` at the shot's share `u` (a number counts up over the shot's first 45%), and a phone or a box in a hand
 *   takes the hand's point (rig.tsx `rigPoints`) as `at`.
 */

type P2 = [number, number];
const pt = (x: number, y: number) => `${r2(x)} ${r2(y)}`;

/* ---------------------------------------------------------------- places */

type PlaceProps = {
  kind: StagePlace;
  band: StageBand;
  pal: StagePalette;
  t: number;
  /** 0–1, 1 when absent: how lit a shop's or a home's window is, and the street lamp */
  lit?: number;
  /** 0–1, 0 when absent: a shop shut, its window dark with ปิด in it and its sign gone */
  closed?: number;
  /** false: a shut shop's window stays dark without its ปิด plate (a closed sign prop hangs there and says it) */
  plate?: boolean;
};
type PlaceDraw = (o: { pal: StagePalette; g: number; t: number; lit: number; closed: number; plate: boolean }) => JSX.Element;

/** the shop: its left wall, width and wall height, and the window inside it (the mockup's `shop`, a little lower) */
const SHOP = { x: 300, w: 180, h: 132 };
const SHOP_WINDOW = { x0: SHOP.x + 24, x1: SHOP.x + SHOP.w - 24, top: SHOP.h - 26, bottom: SHOP.h - 90 };
/** the hospital bed: from its headboard to its foot, the mattress top over the ground, the pillow's middle */
const BED = { x0: 134, x1: 334, up: 62, pillow: 166 };
/** the office chair's middle and the desk's two ends; the chair's seat is where the sit pose's hip rests */
const CHAIR = { x: 285 };
const DESK = { x0: 330, x1: 490, up: 70 };
/** a seat's top over the ground: the sit pose's hip (rig.tsx, s 1) is 36.4 above its feet, the thigh's line 3 thick */
export const SEAT_UP = 33;

/** a window's light, as lit as `k` */
const light = (pal: StagePalette, k: number) => `rgba(${pal.shopLight},${r2(clamp(k))})`;

const PLACES: Record<StagePlace, PlaceDraw> = {
  /** the mockup's shop: walls, a striped awning with ร้าน over it, a lit window; shut, the window goes dark with ปิด in it */
  shop: ({ pal, g, lit, closed, plate }) => {
    const { x, w, h } = SHOP;
    const roof = g - h;
    const stripe = (w + 12) / 6;
    const win = SHOP_WINDOW;
    const open = 1 - clamp(closed);
    return (
      <g>
        {pal.depth ? (
          <g data-stage-depth="shop">
            <rect x={x} y={roof} width={w} height={h} fill={pal.depth.setFront} />
            <path d={`M${pt(x + w, roof - 24)} l22 -15 v${h + 24} l-22 15 Z`} fill={pal.depth.setSide} />
            <path d={`M${pt(x - 6, roof - 24)} l22 -15 h${w + 12} l-22 15 Z`} fill={pal.depth.setTop} />
          </g>
        ) : null}
        <GlowLines d={[`M${pt(x, g)} L${pt(x, roof)} L${pt(x + w, roof)} L${pt(x + w, g)}`]} stroke={pal.ink} width={4} glow={pal.glow?.warm} />
        <rect x={r2(x - 6)} y={r2(roof - 24)} width={w + 12} height="24" fill={pal.soft} />
        <g opacity={r2(0.25 + 0.75 * open)}>
          {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={r2(x - 6 + i * stripe)} y={r2(roof - 24)} width={r2(stripe)} height="24" fill={i % 2 ? pal.goldSolid : pal.ground} />)}
        </g>
        <rect x={r2(x - 6)} y={r2(roof - 24)} width={w + 12} height="24" fill="none" stroke={pal.ink} strokeWidth="3" strokeLinejoin="round" />
        <rect x={r2(win.x0)} y={r2(g - win.top)} width={win.x1 - win.x0} height={win.top - win.bottom} fill={light(pal, (0.1 + 0.3 * clamp(lit)) * open)} />
        {closed > 0 ? <rect x={r2(win.x0)} y={r2(g - win.top)} width={win.x1 - win.x0} height={win.top - win.bottom} fill={pal.soft} opacity={r2(clamp(closed))} /> : null}
        <rect x={r2(win.x0)} y={r2(g - win.top)} width={win.x1 - win.x0} height={win.top - win.bottom} fill="none" stroke={pal.ink} strokeWidth="3" />
        {closed > 0 && plate ? (
          <g opacity={r2(clamp(closed))}>
            <rect x={r2(x + 52)} y={r2(g - win.top + 15)} width={w - 104} height="34" rx="4" fill={pal.redEdge} />
            <Words text="ปิด" x={x + w / 2} y={g - win.top + 32} size={22} width={w - 120} fill={pal.onRed} bold />
          </g>
        ) : null}
        {open > 0 ? <Words text="ร้าน" x={x + w / 2} y={roof - 42} size={24} width={120} fill={pal.words} bold opacity={open} /> : null}
      </g>
    );
  },
  /**
   * the bedside monitor (its heart-line's blip running across its screen, the mockup's `monitor`) and the bed seen
   * from its side: headboard at the left, a pillow, the mattress under its blanket, the rail, legs and wheels
   */
  hospital: ({ pal, g, t }) => {
    const mx = 70;
    const top = g - 196;
    const sw = 88;
    const sh = 58;
    const ph = (t * 1.2) % 1;
    const beat = Array.from({ length: 25 }, (_, i) => {
      const u = i / 24;
      const d = Math.abs(u - ph);
      const dy = d < 0.06 ? (0.06 - d) * 380 * (u < ph ? 1 : -0.6) : 0;
      return pt(mx - 38 + u * 76, top + sh / 2 - dy);
    });
    const { x0, x1, up, pillow } = BED;
    const mt = g - up;
    return (
      <g>
        <rect x={r2(mx - sw / 2)} y={r2(top)} width={sw} height={sh} rx="5" fill={pal.screen} />
        <GlowLines
          d={[`M${pt(mx, g)} L${pt(mx, top + sh)}`, `M${pt(mx - 22, g)} L${pt(mx + 22, g)}`, `M${pt(mx - sw / 2 + 5, top)} L${pt(mx + sw / 2 - 5, top)} Q${pt(mx + sw / 2, top)} ${pt(mx + sw / 2, top + 5)} L${pt(mx + sw / 2, top + sh - 5)} Q${pt(mx + sw / 2, top + sh)} ${pt(mx + sw / 2 - 5, top + sh)} L${pt(mx - sw / 2 + 5, top + sh)} Q${pt(mx - sw / 2, top + sh)} ${pt(mx - sw / 2, top + sh - 5)} L${pt(mx - sw / 2, top + 5)} Q${pt(mx - sw / 2, top)} ${pt(mx - sw / 2 + 5, top)} Z`]}
          stroke={pal.ink} width={3} glow={pal.glow?.cold}
        />
        <path d={`M${beat.join(" L")}`} fill="none" stroke={pal.redEdge} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        <rect x={r2(x0 + 4)} y={r2(mt)} width={x1 - x0 - 8} height="16" rx="5" fill={pal.solid} />
        <rect x={r2(x0 + 60)} y={r2(mt)} width={x1 - x0 - 64} height="16" rx="5" fill={pal.blanket} />
        <ellipse cx={r2(pillow)} cy={r2(mt - 3)} rx="27" ry="9" fill={pal.paper} stroke={pal.soft} strokeWidth="2.5" />
        <GlowLines
          d={[`M${pt(x0, g - 8)} L${pt(x0, g - 118)}`, `M${pt(x1, g - 8)} L${pt(x1, g - 84)}`, `M${pt(x0, mt + 16)} L${pt(x1, mt + 16)}`, `M${pt(x0, g - 34)} L${pt(x1, g - 34)}`]}
          stroke={pal.ink} width={4} glow={pal.glow?.warm}
        />
        <circle cx={r2(x0)} cy={r2(g - 4)} r="4" fill={pal.ink} />
        <circle cx={r2(x1)} cy={r2(g - 4)} r="4" fill={pal.ink} />
      </g>
    );
  },
  /** a house at the stage's right: walls under a pitched roof with a chimney, a door with its knob, a lit window with its cross */
  home: ({ pal, g, lit }) => {
    const x0 = 320;
    const x1 = 480;
    const eave = g - 108;
    const apex = g - 182;
    const mid = (x0 + x1) / 2;
    /** the roof's right slope at x */
    const slope = (x: number) => apex + ((eave + 8 - apex) * (x - mid)) / (x1 + 12 - mid);
    return (
      <g>
        {pal.depth ? (
          <g data-stage-depth="house">
            <path d={`M${pt(x0, g)} V${eave} L${pt(mid, apex)} L${pt(x1, eave)} V${g} Z`} fill={pal.depth.setFront} />
            <path d={`M${pt(x1, eave)} l20 -14 v108 l-20 14 Z`} fill={pal.depth.setSide} />
            <path d={`M${pt(mid, apex)} l20 -14 L${pt(x1 + 32, eave - 6)} l-20 14 Z`} fill={pal.depth.setTop} />
          </g>
        ) : null}
        <rect x="412" y={r2(g - 90)} width="50" height="38" fill={light(pal, 0.1 + 0.3 * clamp(lit))} />
        <GlowLines
          d={[
            `M${pt(x0, g)} L${pt(x0, eave)} M${pt(x1, eave)} L${pt(x1, g)}`,
            `M${pt(x0 - 12, eave + 8)} L${pt(mid, apex)} L${pt(x1 + 12, eave + 8)}`,
            `M${pt(448, slope(448))} L448 ${r2(apex + 4)} L466 ${r2(apex + 4)} L${pt(466, slope(466))}`,
            `M${pt(342, g)} L${pt(342, g - 66)} L${pt(382, g - 66)} L${pt(382, g)}`,
            `M${pt(412, g - 90)} L${pt(462, g - 90)} L${pt(462, g - 52)} L${pt(412, g - 52)} Z M${pt(437, g - 90)} L${pt(437, g - 52)} M${pt(412, g - 71)} L${pt(462, g - 71)}`,
          ]}
          stroke={pal.ink} width={4} glow={pal.glow?.warm}
        />
        <circle cx="373" cy={r2(g - 33)} r="3.5" fill={pal.ink} />
      </g>
    );
  },
  /** the office: a desk at the right with a computer on it and a drawer, an office chair before it facing the desk */
  office: ({ pal, g }) => {
    const { x0, x1, up } = DESK;
    const top = g - up;
    const cx = CHAIR.x;
    const seat = g - SEAT_UP;
    const sx0 = 336;
    const sw = 84;
    const sTop = top - 64;
    return (
      <g>
        {pal.depth ? (
          <g data-stage-depth="desk">
            <path d={`M${pt(x0, top)} l18 -13 h${x1 - x0} l-18 13 Z`} fill={pal.depth.setTop} />
            <path d={`M${pt(x0, top)} H${x1} v9 H${x0} Z`} fill={pal.depth.setFront} />
            <path d={`M${pt(x1 - 58, top + 5)} H${x1 - 8} v31 h-50 Z`} fill={pal.depth.setSide} />
          </g>
        ) : null}
        <rect x={r2(sx0)} y={r2(sTop)} width={sw} height="50" rx="4" fill={pal.screen} />
        <g fill={pal.soft}>
          {[18, 30, 24].map((h, i) => <rect key={i} x={r2(sx0 + 22 + i * 16)} y={r2(sTop + 42 - h)} width="10" height={h} />)}
        </g>
        <GlowLines
          d={[
            `M${pt(x0, top)} L${pt(x1, top)}`,
            `M${pt(x0 + 8, top)} L${pt(x0 + 8, g)}`,
            `M${pt(x1 - 8, top)} L${pt(x1 - 8, g)}`,
            `M${pt(x1 - 8, top + 36)} L${pt(x1 - 58, top + 36)} L${pt(x1 - 58, top)}`,
            `M${pt(sx0, sTop)} L${pt(sx0 + sw, sTop)} L${pt(sx0 + sw, sTop + 50)} L${pt(sx0, sTop + 50)} Z`,
            `M${pt(sx0 + sw / 2, sTop + 50)} L${pt(sx0 + sw / 2, top)} M${pt(sx0 + sw / 2 - 16, top)} L${pt(sx0 + sw / 2 + 16, top)}`,
          ]}
          stroke={pal.ink} width={4} glow={pal.glow?.warm}
        />
        <path d={`M${pt(x1 - 40, top + 18)} L${pt(x1 - 26, top + 18)}`} stroke={pal.ink} strokeWidth="3" strokeLinecap="round" />
        <GlowLines
          d={[
            `M${pt(cx - 26, seat)} L${pt(cx + 22, seat)}`,
            `M${pt(cx - 26, seat)} L${pt(cx - 32, seat - 62)}`,
            `M${pt(cx - 2, seat)} L${pt(cx - 2, g - 9)}`,
            `M${pt(cx - 24, g - 5)} L${pt(cx - 2, g - 11)} L${pt(cx + 20, g - 5)}`,
          ]}
          stroke={pal.ink} width={5} glow={pal.glow?.warm}
        />
        <circle cx={r2(cx - 24)} cy={r2(g - 3)} r="3" fill={pal.ink} />
        <circle cx={r2(cx + 20)} cy={r2(g - 3)} r="3" fill={pal.ink} />
      </g>
    );
  },
  /** a street: a lamp post at the right, its light pooled on the pavement, and the road's dashes along the ground */
  street: ({ pal, g, lit }) => {
    const px = 470;
    const top = g - 196;
    const lx = 432;
    const k = clamp(lit);
    return (
      <g>
        <ellipse cx={lx} cy={r2(g + 2)} rx="62" ry="8" fill={light(pal, 0.28 * k)} />
        <g stroke={pal.soft} strokeWidth="3" strokeLinecap="round">
          {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${pt(36 + i * 62, g + 12)} L${pt(66 + i * 62, g + 12)}`} />)}
        </g>
        <GlowFill d={`M${pt(lx - 8, top + 10)} A8 8 0 1 0 ${pt(lx + 8, top + 10)} A8 8 0 1 0 ${pt(lx - 8, top + 10)}`} glow={k > 0 ? pal.glow?.gold : undefined}>
          <circle cx={lx} cy={r2(top + 10)} r="7" fill={pal.goldSolid} opacity={r2(0.2 + 0.8 * k)} />
        </GlowFill>
        <GlowLines
          d={[
            `M${pt(px, g)} L${pt(px, top - 6)} Q${pt(px, top - 18)} ${pt(px - 12, top - 18)} L${pt(lx, top - 18)}`,
            `M${pt(lx - 20, top + 4)} L${pt(lx - 12, top - 8)} L${pt(lx + 12, top - 8)} L${pt(lx + 20, top + 4)} Z`,
            `M${pt(px - 14, g)} L${pt(px + 14, g)}`,
          ]}
          stroke={pal.ink} width={4} glow={pal.glow?.warm}
        />
      </g>
    );
  },
  /** the empty stage: the ground line alone */
  empty: () => <g />,
};

/** a place on a band: its ground line (the mockup's `groundLine`), then its set */
export function Place({ kind, band, pal, t, lit = 1, closed = 0, plate = true }: PlaceProps) {
  const g = band.ground;
  return (
    <g>
      {pal.depth ? null : <path d={`M${pt(30, g)} L${pt(510, g)}`} stroke={pal.soft} strokeWidth="3" strokeLinecap="round" />}
      {PLACES[kind]({ pal, g, t, lit, closed, plate })}
    </g>
  );
}

/** where one actor stands in each place, and two (left, right): sheet x at the band's ground, clear of the set */
export const PLACE_MARKS: Record<StagePlace, { one: number; two: [number, number] }> = {
  shop: { one: 210, two: [115, 225] },
  hospital: { one: 420, two: [380, 470] },
  home: { one: 210, two: [125, 240] },
  office: { one: 185, two: [100, 200] },
  street: { one: 230, two: [170, 300] },
  empty: { one: 200, two: [170, 370] },
};

export type PlaceSpots = {
  /** a seat's point: x is where a sitting figure's x goes, y the seat's top (a sit pose's hip rests just above it) */
  seat?: P2;
  /** a bed: the lying figure's x, the mattress top (its ground) and the bed's two ends */
  bed?: { x: number; top: number; x0: number; x1: number };
  /** where a closed sign hangs (its middle) */
  sign?: P2;
};
/** where a figure sits or lies in a place, on a band, and where a shop's closed sign hangs */
export function placeSpots(kind: StagePlace, band: StageBand): PlaceSpots {
  const g = band.ground;
  if (kind === "office") return { seat: [CHAIR.x, g - SEAT_UP] };
  if (kind === "hospital") return { bed: { x: BED.pillow + 64, top: g - BED.up, x0: BED.x0, x1: BED.x1 } };
  if (kind === "shop") return { sign: [SHOP.x + SHOP.w / 2, g - (SHOP_WINDOW.top + SHOP_WINDOW.bottom) / 2] };
  return {};
}

/** the words a place writes on its set, each its middle and type size: the shop's ร้าน over its awning (it fades as the shop shuts) */
export function placeWords(kind: StagePlace, band: StageBand): { text: string; at: P2; size: number }[] {
  if (kind !== "shop") return [];
  return [{ text: "ร้าน", at: [SHOP.x + SHOP.w / 2, band.ground - SHOP.h - 42], size: 24 }];
}

/**
 * what a place's set covers (its furniture, as boxes [x0, y0, x1, y1] on the band), which a story shot keeps its props
 * off where it can: the shop, the house, the desk and chair, the bed and monitor, the lamp
 */
export function placeBlocks(kind: StagePlace, band: StageBand): [number, number, number, number][] {
  const g = band.ground;
  switch (kind) {
    case "shop": return [[SHOP.x - 6, g - SHOP.h - 24, SHOP.x + SHOP.w + 6, g]];
    case "hospital": return [[26, g - 196, 114, g], [BED.x0, g - 118, BED.x1, g]];
    case "home": return [[308, g - 182, 492, g]];
    case "office": return [[DESK.x0, g - DESK.up - 64, DESK.x1, g], [CHAIR.x - 32, g - SEAT_UP - 62, CHAIR.x + 22, g]];
    case "street": return [[412, g - 214, 484, g]];
    case "empty": return [];
  }
}

/** a plain stool for a figure that sits where the place has no chair: its top at the seat (SEAT_UP over the ground) under x */
export function Seat({ x, band, pal }: { x: number; band: StageBand; pal: StagePalette }) {
  const g = band.ground;
  const top = g - SEAT_UP;
  return <GlowLines d={[`M${pt(x - 22, top)} L${pt(x + 22, top)}`, `M${pt(x - 16, top)} L${pt(x - 20, g)}`, `M${pt(x + 16, top)} L${pt(x + 20, g)}`]} stroke={pal.ink} width={5} glow={pal.glow?.warm} />;
}

/* ---------------------------------------------------------------- props */

type PropProps = {
  prop: StageProp;
  /** the prop's middle on the sheet */
  at: P2;
  band: StageBand;
  pal: StagePalette;
  t: number;
  /** its arrival, 0 → 1 (propArrival); nothing before it comes */
  p: number;
  /** false: the prop alone, without the word written on it (true when absent) */
  words?: boolean;
  /** a cloud's strike so far, 0 → 1 (0 when absent): its flash and bolt as round 1's storm strikes */
  strike?: number;
  /** false: a striking cloud lights no sky of its own (the shot lights the sky across the frame) */
  sky?: boolean;
  /** bills: a stretch of the band [top, foot] the falling papers keep out of (the big number's, when a shot has both) */
  keepOff?: [number, number];
};

/** how far a falling paper (36 × 22, turned up to 34°) reaches above and below its middle, and a little air */
const PAPER_REACH = 22;
/** air kept round the big number besides the paper's reach, so a falling paper never touches its digits */
const NUMBER_MARGIN = 10;

/**
 * the band the falling bills fall down: the whole of it, or, kept off a stretch [top, foot], the larger of the gaps above
 * and below it (none when neither has room for a paper). pieces.tsx Trouble "bills" lets its papers fall from the
 * band's y0 to 10 above its ground.
 */
export function billFall(band: StageBand, keepOff?: [number, number]): StageBand | null {
  if (!keepOff) return band;
  const above: [number, number] = [band.y0, keepOff[0] - PAPER_REACH - NUMBER_MARGIN];
  const below: [number, number] = [keepOff[1] + PAPER_REACH + NUMBER_MARGIN, band.ground - 10];
  const [lo, hi] = above[1] - above[0] >= below[1] - below[0] ? above : below;
  if (hi - lo < 2 * PAPER_REACH) return null;
  return { ...band, y0: lo, ground: hi + 10 };
}
type PropDraw = (o: { prop: StageProp; at: P2; band: StageBand; pal: StagePalette; t: number; p: number; k: number; word: string; strike: number; sky: boolean; keepOff?: [number, number] }) => JSX.Element;

/** how wide a word may run on the four props that carry one: a 12-letter word is set to fit inside */
export const PROP_WORD_BOX = { umbrella: 144, shield: 132, closed: 146, cloud: 150 } as const;
/** the closed sign's board: its height, and the widths it grows between with its word */
const SIGN = { h: 46, min: 96, max: 170, size: 24 };

/** the mockup's heart (two curves from its point), about 50 wide at `s` 1.4 */
const HEART = "M0 8 C-18 -6 -10 -20 0 -10 C10 -20 18 -6 0 8 Z";

/** the shown count: the value eased in and out by `p`, counted as round 1's ตัวเลขใหญ่ counts (sheet.ts countShown); the value exactly at the end */
export function countAt(value: number, p: number): number {
  const v = Number.isFinite(value) ? Math.max(0, value) : 0;
  return countShown(v, inout(p));
}

const PROPS: Record<StagePropKind, PropDraw> = {
  /** the mockup's parcel: cardboard, ink edges and its tape down the middle; dropped in */
  box: ({ at, pal, p, k }) => {
    const [x, y] = [at[0], at[1] - (1 - k) * 24];
    if (pal.depth) {
      return (
        <g opacity={r2(clamp(p * 3))} data-stage-depth="box" stroke={pal.goldDeep} strokeWidth="1.5" strokeLinejoin="round">
          <path d={`M${pt(x - 22, y - 11)} l9 -7 h35 l-9 7 Z`} fill={pal.goldTop} />
          <path d={`M${pt(x + 13, y - 11)} l9 -7 v29 l-9 7 Z`} fill={pal.goldDeep} />
          <path d={`M${pt(x - 22, y - 11)} h35 v29 h-35 Z`} fill={pal.goldSolid} />
          <path d={`M${pt(x - 1, y - 18)} l-9 7 v16`} fill="none" stroke={pal.goldTop} strokeWidth="4" />
        </g>
      );
    }
    return (
      <g opacity={r2(clamp(p * 3))}>
        <rect x={r2(x - 22)} y={r2(y - 18)} width="44" height="36" fill={pal.box} stroke={pal.ink} strokeWidth="3" strokeLinejoin="round" />
        <path d={`M${pt(x, y - 18)} L${pt(x, y + 18)} M${pt(x - 22, y - 9)} L${pt(x - 10, y - 9)}`} stroke={pal.ink} strokeWidth="2" />
      </g>
    );
  },
  /**
   * round 1's bills fluttering down the band round the spot (pieces.tsx Trouble "bills", no word), kept off the big
   * number's stretch when the shot has one (billFall), and, at the spot, a hospital bill swaying: a red head, printed
   * lines, ฿ and its total underlined
   */
  bill: ({ at, band, pal, t, p, k, keepOff }) => {
    const [x, y] = [at[0], at[1] + (1 - k) * 30];
    const sway = -5 + Math.sin(t * 2) * 3;
    const edge = pal.paperEdge ?? undefined;
    const fall = billFall(band, keepOff);
    return (
      <g>
        {fall ? <Trouble pal={pal} kind="bills" stage={fall} x={at[0] + 20} p={p} strike={0} word="" t={t} /> : null}
        <g opacity={r2(clamp(p * 3))} transform={`rotate(${r2(sway)} ${pt(x, y)})`}>
          <rect x={r2(x - 34)} y={r2(y - 44)} width="68" height="88" rx="3" fill={pal.paper} stroke={edge} strokeWidth={edge ? 2 : undefined} />
          <rect x={r2(x - 34)} y={r2(y - 44)} width="68" height="12" fill={pal.redEdge} />
          <path d={`M${pt(x - 24, y - 20)} L${pt(x + 24, y - 20)} M${pt(x - 24, y - 10)} L${pt(x + 14, y - 10)} M${pt(x - 24, y)} L${pt(x + 20, y)}`} stroke={pal.paperLine} strokeWidth="2" strokeLinecap="round" />
          <Words text="฿" x={x - 16} y={y + 22} size={22} width={30} fill={pal.redEdge} bold />
          <path d={`M${pt(x - 2, y + 30)} L${pt(x + 24, y + 30)}`} stroke={pal.redEdge} strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
    );
  },
  /** the mockup's big number: the value counting up from 0 by `p`, comma-grouped, gold, its unit under it */
  number: ({ prop, at, pal, p, word }) => {
    const n = countAt(prop.value ?? 0, p).toLocaleString("en-US");
    return (
      <g opacity={r2(clamp(p * 6))}>
        <Words text={n} x={at[0]} y={at[1]} size={72} width={460} fill={pal.goldFill} bold />
        {word ? <Words text={word} x={at[0]} y={at[1] + 52} size={28} width={300} fill={pal.words} /> : null}
      </g>
    );
  },
  /** a phone: its screen in an ink edge, the speaker and a button, two rings pulsing at its side */
  phone: ({ at, pal, t, p, k }) => {
    const [x, y] = [at[0], at[1] + (1 - k) * 12];
    const ring = clamp(0.5 + 0.5 * Math.sin(t * 9));
    return (
      <g opacity={r2(clamp(p * 3))}>
        <rect x={r2(x - 15)} y={r2(y - 26)} width="30" height="52" rx="6" fill={pal.screen} stroke={pal.ink} strokeWidth="3.5" />
        <path d={`M${pt(x - 5, y - 19)} L${pt(x + 5, y - 19)}`} stroke={pal.ink} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx={r2(x)} cy={r2(y + 19)} r="2.5" fill={pal.ink} />
        <g fill="none" stroke={pal.goldSolid} strokeWidth="3" strokeLinecap="round" opacity={r2(ring * clamp(p * 2))}>
          <path d={`M${pt(x + 22, y - 11)} Q${pt(x + 28, y)} ${pt(x + 22, y + 11)}`} />
          <path d={`M${pt(x + 30, y - 18)} Q${pt(x + 40, y)} ${pt(x + 30, y + 18)}`} />
        </g>
      </g>
    );
  },
  /** round 1's umbrella (pieces.tsx Help "umbrella"), its canopy opening about the spot, the word on it once open */
  umbrella: ({ at, band, pal, t, p, word }) => <Help pal={pal} kind="umbrella" stage={umbrellaBand(at, band)} x={at[0] - 24} p={p} word={word} t={t} />,
  /** round 1's gold shield (Help "shield") rising to the spot, the word on its ribbon */
  shield: ({ at, band, pal, t, p, word }) => <Help pal={pal} kind="shield" stage={{ ...band, ground: at[1] + 107 }} x={at[0] - 108} p={p} word={word} t={t} />,
  /** a pile of money: banknotes stacking up one by one, ฿ on the top one, and a stack of gold coins beside them (1.35 its drawn size) */
  money: ({ at, pal, p, k }) => {
    const [x, y] = at;
    const edge = pal.paperEdge ?? pal.ink;
    const notes = [0, 1, 2, 3].filter((i) => k > i * 0.2);
    return (
      <g opacity={r2(clamp(p * 3))} transform={`translate(${pt(x, y)}) scale(1.35) translate(${pt(-x, -y)})`}>
        {notes.map((i) => {
          const fall = (1 - clamp((k - i * 0.2) / 0.3)) * 26;
          const nx = x - 14 + (i % 2 ? 5 : -3);
          const ny = y + 16 - i * 11 - fall;
          return (
            <g key={i}>
              <rect x={r2(nx - 34)} y={r2(ny - 9)} width="68" height="18" rx="2" fill={pal.paper} stroke={edge} strokeWidth="2" />
              <ellipse cx={r2(nx)} cy={r2(ny)} rx="9" ry="5" fill="none" stroke={pal.goldDeep} strokeWidth="1.5" />
            </g>
          );
        })}
        {notes.length === 4 ? <Words text="฿" x={x - 9} y={y - 17} size={16} width={20} fill={pal.goldWords} bold /> : null}
        {[0, 1, 2].filter((i) => k > 0.3 + i * 0.2).map((i) => (
          <g key={i}>
            <ellipse cx={r2(x + 42)} cy={r2(y + 20 - i * 9)} rx="16" ry="6" fill={pal.goldSolid} stroke={pal.goldDeep} strokeWidth="2" />
          </g>
        ))}
      </g>
    );
  },
  /** a red sign hung by two strings from a nail, swinging, its word (ปิด when none) on it; it swings in from above */
  closed: ({ at, pal, t, p, k, word }) => {
    const text = word || "ปิด";
    const bw = clamp(Math.ceil(letters(text) * KANIT_LETTER * SIGN.size) + 32, SIGN.min, SIGN.max);
    const [x, y] = [at[0], at[1] - (1 - k) * 22];
    const nail: P2 = [x, y - SIGN.h / 2 - 22];
    const swing = Math.sin(t * 2.2) * 5 + (1 - k) * 14;
    return (
      <g opacity={r2(clamp(p * 3))} transform={`rotate(${r2(swing)} ${pt(nail[0], nail[1])})`}>
        <path d={`M${pt(x - bw * 0.32, y - SIGN.h / 2)} L${pt(nail[0], nail[1])} L${pt(x + bw * 0.32, y - SIGN.h / 2)}`} fill="none" stroke={pal.ink} strokeWidth="2" strokeLinejoin="round" />
        <circle cx={r2(nail[0])} cy={r2(nail[1])} r="3.5" fill={pal.ink} />
        <rect x={r2(x - bw / 2)} y={r2(y - SIGN.h / 2)} width={bw} height={SIGN.h} rx="5" fill={pal.redEdge} />
        <Words text={text} x={x} y={y + 1} size={SIGN.size} width={bw - 24} fill={pal.onRed} bold />
      </g>
    );
  },
  /** round 1's storm cloud (Trouble "storm") drifting in to the spot, its word on it; it flashes and bolts as it strikes */
  cloud: ({ at, band, pal, t, p, word, strike, sky }) => <Trouble pal={pal} kind="storm" stage={{ ...band, y0: at[1] - 56 }} x={at[0] - 124} p={p} strike={strike} word={word} t={t} sky={sky} />,
  /** the mockup's red heart, beating, three ache lines pulsing off its shoulder */
  heart: ({ at, pal, t, p, k }) => {
    const [x, y] = at;
    const beat = Math.sin(t * 14);
    const s = (2.1 + 0.25 * beat) * (0.6 + 0.4 * k);
    const ache = clamp(0.4 + 0.6 * beat);
    return (
      <g opacity={r2(clamp(p * 2))}>
        <g transform={`translate(${pt(x, y)}) scale(${r2(s)})`}>
          <GlowFill d={HEART} glow={pal.glow?.fire}>
            <path d={HEART} fill={pal.redEdge} />
          </GlowFill>
        </g>
        <g stroke={pal.redEdge} strokeWidth="3.5" strokeLinecap="round" opacity={r2(ache * clamp(p * 2))}>
          <path d={`M${pt(x + 34, y - 34)} L${pt(x + 44, y - 44)}`} />
          <path d={`M${pt(x + 42, y - 15)} L${pt(x + 56, y - 17)}`} />
          <path d={`M${pt(x + 17, y - 44)} L${pt(x + 19, y - 58)}`} />
        </g>
      </g>
    );
  },
};

/** the band round 1's umbrella is drawn on so its canopy's middle lands at `at` (pieces.tsx umbrellaGeo: the canopy from 228 to 158 over the band's ground) */
const umbrellaBand = (at: P2, band: StageBand): StageBand => ({ ...band, ground: at[1] + 193 });

/** what an umbrella prop at `at`, arrived `p`, keeps dry (Rain's shelter); a prop that is not an umbrella shelters nothing */
export function propShelter(kind: StagePropKind, at: P2, band: StageBand, p: number): Shelter | undefined {
  if (kind !== "umbrella" || p <= 0) return undefined;
  return umbrellaShelter(umbrellaBand(at, band), at[0] - 24, clamp(p));
}

/**
 * a prop about its middle `at`: nothing before it comes (p ≤ 0). `word` on the umbrella, shield, closed sign and cloud;
 * `value` and `unit` on the number, which counts up by `p`.
 */
export function Prop({ prop, at, band, pal, t, p, words = true, strike = 0, sky = true, keepOff }: PropProps) {
  if (!(p > 0)) return null;
  const q = clamp(p);
  const word = !words ? "" : prop.kind === "number" ? prop.unit ?? "" : prop.word ?? "";
  return PROPS[prop.kind]({ prop, at, band, pal, t, p: q, k: ease(q), word, strike: clamp(strike), sky, ...(keepOff ? { keepOff } : {}) });
}

/** each prop's default middle in a band: ground props by the actor's right, held ones at hand height, the rest over the heads */
export const PROP_SPOTS: Record<StagePropKind, (band: StageBand) => P2> = {
  box: (b) => [340, b.ground - 18],
  bill: (b) => [390, b.ground - 128],
  number: (b) => [270, b.y0 + 62],
  phone: (b) => [340, b.ground - 120],
  umbrella: (b) => [360, b.ground - 190],
  shield: (b) => [380, b.ground - 108],
  money: (b) => [350, b.ground - 24],
  closed: (b) => placeSpots("shop", b).sign!,
  cloud: (b) => [330, b.y0 + 58],
  heart: (b) => [320, b.ground - 150],
};

/**
 * when each prop comes, as shares of its shot [from, to]: a number counts up over the shot's first 45%; a box or a
 * phone in hand is there from the start; the umbrella opens as the mockup's does
 */
export const PROP_IN: Record<StagePropKind, [number, number]> = {
  box: [0, 0],
  bill: [0, 0.2],
  number: [0, 0.45],
  phone: [0, 0],
  umbrella: [0.1, 0.4],
  shield: [0.1, 0.35],
  money: [0.05, 0.35],
  closed: [0.1, 0.3],
  cloud: [0, 0.3],
  heart: [0.1, 0.35],
};
/** a prop's arrival `p` at share `u` of its shot */
export function propArrival(kind: StagePropKind, u: number): number {
  const [a, b] = PROP_IN[kind];
  if (b <= a) return u >= a ? 1 : 0;
  return clamp((u - a) / (b - a));
}
