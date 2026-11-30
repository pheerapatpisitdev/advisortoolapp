import type { VideoSize } from "@/lib/quote-video/timeline";

/**
 * ละครตัวเส้น's sheet (owner, 2026-11-29, spec "Sheet and sizes"): all of a scene but the rain is drawn on a 540 × 600
 * sheet, the mockup v2's y 90–690 (its y less 90). A split scene has two stages, one above the other; every other
 * scene one whole stage. A band's `ground` is where a figure's feet stand.
 */
export const SHEET = { w: 540, h: 600 };
export type StageBand = { y0: number; y1: number; ground: number };
export const UPPER: StageBand = { y0: 115, y1: 350, ground: 328 };
export const LOWER: StageBand = { y0: 354, y1: 600, ground: 574 };
export const WHOLE: StageBand = { y0: 115, y1: 600, ground: 550 };

/** the frame scale of the sheet in square and landscape */
const SMALL = 1.367;

/** where the sheet sits in the frame: its top left in px and its scale (portrait fills the width; the others centred) */
export function sheetBox(size: VideoSize): { x: number; y: number; scale: number } {
  if (size === "portrait") return { x: 0, y: 160, scale: 2 };
  const w = size === "square" ? 1080 : 1920;
  return { x: Math.round(((w - SHEET.w * SMALL) / 2) * 100) / 100, y: 20, scale: SMALL };
}

/** the spoken line's zone under the sheet: its top in px and its type size */
export const subBox = (size: VideoSize): { top: number; fs: number } => (size === "portrait" ? { top: 1440, fs: 54 } : { top: 900, fs: 44 });

/** the top of the agent's name-and-LINE pill */
export const pillTop = (size: VideoSize) => (size === "portrait" ? 1760 : 1030);

/**
 * the one clock of a stage scene (spec "Motion"): when each beat happens, as a share of the scene's length `d`
 * (seconds where the name ends in Sec). The drawing (Task 6) moves by it and the ambience (Task 7) cues by it.
 * - split: the lower stage dims at dimLower; the trouble comes in over troubleIn and strikes over strike; at swap the
 *   upper stage dims and the lower lights; the help arrives over helpIn
 * - alone: the trouble comes in over troubleIn and strikes over strike
 * - rescue: the help's light comes up over lightUp; the ticks at tick1 and tick2
 * - number: the value counts up from countFrom, over min(countMaxSec s, countMaxFrac d)
 * - end: the small, big and bottom lines come at their shares
 * - hook: the figure and its cone over figureSec, the two lines rise over linesSec
 */
export const STAGE_BEATS = {
  split: { dimLower: 0.12, troubleIn: [0.2, 0.33], strike: [0.38, 0.48], swap: 0.58, helpIn: [0.62, 0.72] },
  alone: { troubleIn: [0.25, 0.4], strike: [0.45, 0.55] },
  rescue: { lightUp: [0.12, 0.25], tick1: 0.3, tick2: 0.45 },
  number: { countFrom: 0.1, countMaxSec: 1.5, countMaxFrac: 0.35 },
  end: { small: 0.1, big: 0.2, bottom: 0.35 },
  hook: { figureSec: [0, 0.7], linesSec: [0.4, 1.1] },
} as const;

/** a number from 0 to 1 that looks random but is the same for the same `i` every frame (story-meta-motion.tsx's `scatter`) */
export const scatter = (i: number) => {
  const v = Math.sin(i * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * a story shot's clock (round 2, spec "Model"), as shares of the shot unless the name says seconds: a cut between two
 * shots of one scene fades through the ground over `fadeSec` either side of it; a walker reaches its mark at `walkIn`
 * and settles into its next pose over `settle`; a cloud strikes (its flash, the thunder) over `strike`
 */
export const SHOT_BEATS = { fadeSec: 0.25, walkIn: 0.75, settle: 0.1, strike: [0.45, 0.55] } as const;

/** a count of ten thousand or more runs in whole thousands (the mockup's), landing on the value itself */
const THOUSANDS_FROM = 10000;
/**
 * the figure a count shows a share `k` (0→1, already eased) of the way up to `value`: whole thousands from ten
 * thousand, whole numbers under it, and the value exactly at the end. Round 1's ตัวเลขใหญ่ and the number prop count by it.
 */
export function countShown(value: number, k: number): number {
  if (k >= 1) return value;
  return value >= THOUSANDS_FROM ? Math.min(value, Math.round((value * k) / 1000) * 1000) : Math.round(value * k);
}
