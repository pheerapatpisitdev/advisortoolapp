import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { STORY_CLIP_COLORS as C } from "@/lib/card-theme";
import { HELP_NAMES, STAGE_HELPS, STAGE_TROUBLES, TROUBLE_NAMES } from "@/lib/prompt-story/types";
import { LOWER, pillTop, SHEET, sheetBox, STAGE_BEATS, subBox, UPPER, WHOLE } from "@/lib/prompt-story/stage/sheet";
import { BEAM, Cone, Figure, GoldWords, Help, Pill, Rain, StageDefs, Tick, Trouble, umbrellaShelter } from "@/lib/prompt-story/stage/pieces";
import { letters } from "@/lib/prompt-story/motion/fit";
import { STAGE_PALETTES } from "@/lib/prompt-story/stage/palette";
import { SIZES, type VideoSize } from "@/lib/quote-video/timeline";

/** ละครตัวเส้น's pieces (owner, 2026-11-29, mockup v2): pure SVG on the 540 × 600 sheet, in round 1's dark look */
const D = STAGE_PALETTES.dark;
const svg = (el: ReactElement) => renderToStaticMarkup(<svg>{el}</svg>);
const SIZE_LIST: VideoSize[] = ["portrait", "square", "landscape"];
const pure = (html: string) => {
  expect(html).not.toContain("NaN");
  expect(html).not.toContain("Infinity");
  expect(html).not.toMatch(/animation|transition/);
};

describe("stage colours", () => {
  it("the st* keys hold the spec's values", () => {
    expect(C).toMatchObject({
      stGround: "#05070b", stRed: "214,54,46", stGold: "240,176,40", stWhite: "235,235,240", stGoldTop: "#ffd36b", stGoldBottom: "#e79b16",
      stFigure: "#f4efe2", stWet: "#96c4f5", stRedPill: "#e0574c", stRedWords: "#ffb4ab", stGoldPill: "#e5aa2e", stGoldWords: "#ffe2a3",
      stCloud: "#2b3343", stCloudEdge: "#5a6680", stRain: "rgba(210,220,235,0.5)", stLine: "#7d8696", stTick: "#6fd39d", stContact: "#e8d6a8",
    });
  });
});

describe("the sheet", () => {
  it("has the spec's bands", () => {
    expect(SHEET).toEqual({ w: 540, h: 600 });
    expect(UPPER).toEqual({ y0: 115, y1: 350, ground: 328 });
    expect(LOWER).toEqual({ y0: 354, y1: 600, ground: 574 });
    expect(WHOLE).toEqual({ y0: 115, y1: 600, ground: 550 });
  });
  it("portrait is scale 2 at top 160; square and landscape 1.367 at top 20, centred", () => {
    expect(sheetBox("portrait")).toEqual({ x: 0, y: 160, scale: 2 });
    for (const size of ["square", "landscape"] as const) {
      const b = sheetBox(size);
      expect(b.scale).toBe(1.367);
      expect(b.y).toBe(20);
      expect(Math.abs(b.x * 2 + SHEET.w * b.scale - SIZES[size].w)).toBeLessThan(0.05);
    }
  });
  it("the subtitle and the pill sit where the spec puts them", () => {
    expect(subBox("portrait")).toEqual({ top: 1440, fs: 54 });
    expect(subBox("square")).toEqual({ top: 900, fs: 44 });
    expect(subBox("landscape")).toEqual({ top: 900, fs: 44 });
    expect([pillTop("portrait"), pillTop("square"), pillTop("landscape")]).toEqual([1760, 1030, 1030]);
  });
  it.each(SIZE_LIST)("the scaled sheet fits the %s frame above the subtitle", (size) => {
    const b = sheetBox(size);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + SHEET.w * b.scale).toBeLessThanOrEqual(SIZES[size].w);
    expect(b.y + SHEET.h * b.scale).toBeLessThanOrEqual(subBox(size).top);
    expect(subBox(size).top).toBeLessThan(pillTop(size));
    expect(pillTop(size)).toBeLessThan(SIZES[size].h);
  });
});

describe("STAGE_BEATS, the one clock of a stage scene", () => {
  it("holds the spec's Motion fractions (and seconds where named Sec)", () => {
    expect(STAGE_BEATS).toEqual({
      split: { dimLower: 0.12, troubleIn: [0.2, 0.33], strike: [0.38, 0.48], swap: 0.58, helpIn: [0.62, 0.72] },
      alone: { troubleIn: [0.25, 0.4], strike: [0.45, 0.55] },
      rescue: { lightUp: [0.12, 0.25], tick1: 0.3, tick2: 0.45 },
      number: { countFrom: 0.1, countMaxSec: 1.5, countMaxFrac: 0.35 },
      end: { small: 0.1, big: 0.2, bottom: 0.35 },
      hook: { figureSec: [0, 0.7], linesSec: [0.4, 1.1] },
    });
  });
});

describe("the figure", () => {
  const strokes = (html: string) => [...html.matchAll(/stroke="(#[0-9a-f]{6})"/g)].map((m) => m[1]);
  it("hurt and soaked is drawn in the wet blue", () => {
    const html = svg(<Figure pal={D} x={270} ground={328} s={1} pose="hurt" wet={1} glow="cold" opacity={1} />);
    pure(html);
    expect(strokes(html)).toContain(C.stWet);
    expect(strokes(html)).not.toContain(C.stFigure);
  });
  it("dry it is the cream figure", () => {
    const html = svg(<Figure pal={D} x={270} ground={328} s={1} pose="stand" wet={0} glow="warm" opacity={1} />);
    pure(html);
    expect(strokes(html)).toContain(C.stFigure);
    expect(strokes(html)).not.toContain(C.stWet);
  });
  it("half wet is between the two", () => {
    const html = svg(<Figure pal={D} x={270} ground={328} s={1} pose="hurt" wet={0.5} glow="cold" opacity={1} />);
    const s = strokes(html).filter((c) => c !== C.stFigure && c !== C.stWet);
    expect(s.length).toBeGreaterThan(0);
  });
  it.each(["stand", "hurt", "hold", "cheer"] as const)("pose %s draws a head, a body and arms", (pose) => {
    const html = svg(<Figure pal={D} x={150} ground={550} s={1.25} pose={pose} wet={0} glow="warm" opacity={0.8} />);
    pure(html);
    expect(html).toContain("<circle");
    expect((html.match(/<path/g) ?? []).length).toBeGreaterThanOrEqual(6);
  });
  it("the poses differ", () => {
    const of = (pose: "stand" | "hurt" | "hold" | "cheer") => svg(<Figure pal={D} x={270} ground={328} s={1} pose={pose} wet={0} glow="warm" opacity={1} />);
    expect(new Set([of("stand"), of("hurt"), of("hold"), of("cheer")]).size).toBe(4);
  });
  it("at opacity 0 nothing shows", () => {
    expect(svg(<Figure pal={D} x={270} ground={328} s={1} pose="stand" wet={0} glow="warm" opacity={0} />)).toBe("<svg></svg>");
  });
});

describe("rain", () => {
  const drops = (html: string) => (html.match(/<line/g) ?? []).length;
  it("90 seeded drops at most, the same every render", () => {
    const a = svg(<Rain pal={D} stage={WHOLE} t={1.3} amount={1} />);
    pure(a);
    expect(drops(a)).toBeGreaterThan(40);
    expect(drops(a)).toBeLessThanOrEqual(90);
    expect(svg(<Rain pal={D} stage={WHOLE} t={1.3} amount={1} />)).toBe(a);
    expect(svg(<Rain pal={D} stage={WHOLE} t={1.7} amount={1} />)).not.toBe(a);
  });
  it("the umbrella's shelter keeps drops off", () => {
    const shelter = umbrellaShelter(WHOLE, 270, 1);
    const open = svg(<Rain pal={D} stage={WHOLE} t={2} amount={1} />);
    const under = svg(<Rain pal={D} stage={WHOLE} t={2} amount={1} shelter={shelter} />);
    expect(drops(under)).toBeLessThan(drops(open));
  });
  it("a closed umbrella shelters nothing", () => {
    expect(umbrellaShelter(WHOLE, 270, 0)(294, 400)).toBe(false);
  });
  it("drops stay inside their band", () => {
    const html = svg(<Rain pal={D} stage={UPPER} t={0.6} amount={1} />);
    for (const m of html.matchAll(/<line x1="[^"]+" y1="([^"]+)" x2="[^"]+" y2="([^"]+)"/g)) {
      expect(Number(m[1])).toBeGreaterThanOrEqual(UPPER.y0);
      expect(Number(m[2])).toBeLessThanOrEqual(UPPER.y1);
    }
  });
  it("no rain at amount 0", () => {
    expect(svg(<Rain pal={D} stage={WHOLE} t={1} amount={0} />)).toBe("<svg></svg>");
  });
});

describe("cone, pill, tick, gold", () => {
  it("a cone in the given rgb fades down the band", () => {
    const html = svg(<Cone pal={D} stage={LOWER} tone="gold" x={270} spread={100} opacity={0.9} />);
    pure(html);
    expect(html).toContain(`rgb(${C.stGold})`);
    expect(html).toContain("linearGradient");
  });
  it("a red pill and a gold pill", () => {
    const red = svg(<Pill pal={D} text="ไม่มีประกันสุขภาพ" x={46} y={148} red opacity={1} />);
    const gold = svg(<Pill pal={D} text="มีประกันสุขภาพ" x={46} y={386} red={false} opacity={1} />);
    pure(red + gold);
    expect(red).toContain("ไม่มีประกันสุขภาพ");
    expect(red).toContain(C.stRedPill);
    expect(red).toContain(C.stRedWords);
    expect(gold).toContain(C.stGoldPill);
    expect(gold).toContain(C.stGoldWords);
  });
  it("a tick draws in with its words", () => {
    const html = svg(<Tick pal={D} text="ค่ารักษา ประกันจ่าย" x={70} y={210} p={1} />);
    pure(html);
    expect(html).toContain("ค่ารักษา ประกันจ่าย");
    expect(html).toContain(C.stTick);
    expect(svg(<Tick pal={D} text="ค่ารักษา ประกันจ่าย" x={70} y={210} p={0} />)).toBe("<svg></svg>");
  });
  it("gold words are one gradient from top to bottom; the defs carry it and the glow", () => {
    const g = svg(<GoldWords pal={D} />);
    expect(g).toContain("linearGradient");
    expect(g).toContain(C.stGoldTop);
    expect(g).toContain(C.stGoldBottom);
    const defs = svg(<StageDefs pal={D} />);
    expect(defs).toContain("feGaussianBlur");
    expect((defs.match(/<feGaussianBlur/g) ?? []).length).toBe(1);
  });
});

describe("troubles", () => {
  it.each(STAGE_TROUBLES)("%s arrived and struck shows its word", (kind) => {
    const word = TROUBLE_NAMES[kind].slice(0, 12);
    for (const stage of [UPPER, WHOLE]) {
      const html = svg(<Trouble pal={D} kind={kind} stage={stage} x={270} p={1} strike={1} word={word} t={2.4} />);
      pure(html);
      expect(html).toContain(word);
    }
  });
  it.each(STAGE_TROUBLES)("%s not yet come shows nothing", (kind) => {
    const html = svg(<Trouble pal={D} kind={kind} stage={UPPER} x={270} p={0} strike={0} word="ป่วยหนัก" t={0} />);
    expect(html === "<svg></svg>" || /^<svg><g opacity="0"/.test(html)).toBe(true);
  });
  it.each(STAGE_TROUBLES)("%s half way in is drawn with no stray numbers", (kind) => {
    pure(svg(<Trouble pal={D} kind={kind} stage={LOWER} x={150} p={0.5} strike={0.4} word="ป่วยหนัก" t={1.1} />));
  });
  it("a storm flashes white at the strike", () => {
    const before = svg(<Trouble pal={D} kind="storm" stage={UPPER} x={270} p={1} strike={0} word="ป่วยหนัก" t={2} />);
    const hit = svg(<Trouble pal={D} kind="storm" stage={UPPER} x={270} p={1} strike={0.5} word="ป่วยหนัก" t={2} />);
    expect(hit).toContain('data-flash="1"');
    expect(before).not.toContain('data-flash="1"');
  });
  it("the closed shop hangs its red ปิด", () => {
    const html = svg(<Trouble pal={D} kind="closed" stage={WHOLE} x={150} p={1} strike={1} word="ขาดรายได้" t={1} />);
    expect(html).toContain("ปิด");
    expect(html).toContain(C.stRedPill);
  });
  it("the big bill's word sits on the bill, not pushed by the sheet's edge", () => {
    const html = svg(<Trouble pal={D} kind="bills" stage={WHOLE} x={150} p={1} strike={1} word="ค่าผ่าตัด" t={1} />);
    expect(html).toMatch(/<text x="272" [^>]*>ค่าผ่าตัด</);
  });
  it("is a pure function of its props", () => {
    for (const kind of STAGE_TROUBLES) {
      const a = svg(<Trouble pal={D} kind={kind} stage={UPPER} x={270} p={0.7} strike={0.3} word="ป่วยหนัก" t={1.5} />);
      expect(svg(<Trouble pal={D} kind={kind} stage={UPPER} x={270} p={0.7} strike={0.3} word="ป่วยหนัก" t={1.5} />)).toBe(a);
    }
  });
});

describe("helps", () => {
  it.each(STAGE_HELPS)("%s arrived shows its word", (kind) => {
    const word = HELP_NAMES[kind];
    for (const stage of [LOWER, WHOLE]) {
      const html = svg(<Help pal={D} kind={kind} stage={stage} x={270} p={1} word={word} t={3} />);
      pure(html);
      expect(html).toContain(word);
    }
  });
  it.each(STAGE_HELPS)("%s not yet come shows nothing", (kind) => {
    const html = svg(<Help pal={D} kind={kind} stage={LOWER} x={270} p={0} word="ประกันสุขภาพ" t={0} />);
    expect(html === "<svg></svg>" || /^<svg><g opacity="0"/.test(html)).toBe(true);
  });
  it.each(STAGE_HELPS)("%s half way in is drawn with no stray numbers", (kind) => {
    pure(svg(<Help pal={D} kind={kind} stage={WHOLE} x={150} p={0.5} word="ประกันสุขภาพ" t={0.8} />));
  });
  it("the lit shop says เปิด", () => {
    expect(svg(<Help pal={D} kind="shop" stage={WHOLE} x={150} p={1} word="ร้านไปต่อ" t={1} />)).toContain("เปิด");
  });
});

describe("the longest words fit their props", () => {
  /** real words at the 12-character limit (STAGE_LIMITS.word) */
  const TROUBLE_WORD = "ขาดรายได้หมด";
  const HELP_WORD = "ครอบครัวสบาย";
  /**
   * where each prop's word must sit, left and right of the figure's x: the surface it is written on (cloud, headboard,
   * bill, ribbon, canopy, roof, label) or, for words with no surface, the 170 their line is fitted into
   */
  const TROUBLE_BOX: Record<(typeof STAGE_TROUBLES)[number], [number, number]> = {
    storm: [40, 220], hospital: [44, 204], fire: [11, 181], bills: [44, 200], closed: [42, 228], cane: [27, 197],
  };
  const HELP_BOX: Record<(typeof STAGE_HELPS)[number], [number, number]> = {
    umbrella: [-72, 120], shield: [36, 180], ring: [65, 235], net: [65, 235], pillar: [-86, 86], shop: [42, 228],
  };
  /** the centred line holding `word`: its middle and its type size */
  const line = (html: string, word: string) => {
    const m = [...html.matchAll(/<text x="([^"]+)"[^>]*font-size="([^"]+)"[^>]*text-anchor="middle"[^>]*>([^<]*)</g)].find((t) => t[3] === word);
    return m ? { x: Number(m[1]), fs: Number(m[2]) } : null;
  };
  const inside = (html: string, word: string, from: number, to: number) => {
    const l = line(html, word);
    expect(l).not.toBeNull();
    const half = (letters(word) * 0.6 * l!.fs) / 2;
    expect(l!.x - half).toBeGreaterThanOrEqual(from);
    expect(l!.x + half).toBeLessThanOrEqual(to);
    return true;
  };
  it("the test words are at the limit", () => {
    expect([...TROUBLE_WORD].length).toBe(12);
    expect([...HELP_WORD].length).toBe(12);
  });
  it.each(STAGE_TROUBLES)("trouble %s: on its prop, and inside the sheet", (kind) => {
    const x = 150;
    const [a, b] = TROUBLE_BOX[kind];
    const matched = inside(svg(<Trouble pal={D} kind={kind} stage={WHOLE} x={x} p={1} strike={1} word={TROUBLE_WORD} t={1} />), TROUBLE_WORD, x + a, x + b);
    expect(matched).toBe(true);
    expect(inside(svg(<Trouble pal={D} kind={kind} stage={UPPER} x={270} p={1} strike={1} word={TROUBLE_WORD} t={1} />), TROUBLE_WORD, 0, SHEET.w)).toBe(true);
  });
  it.each(STAGE_HELPS)("help %s: on its prop, and inside the sheet", (kind) => {
    const x = 150;
    const [a, b] = HELP_BOX[kind];
    const matched = inside(svg(<Help pal={D} kind={kind} stage={WHOLE} x={x} p={1} word={HELP_WORD} t={1} />), HELP_WORD, x + a, x + b);
    expect(matched).toBe(true);
    expect(inside(svg(<Help pal={D} kind={kind} stage={LOWER} x={270} p={1} word={HELP_WORD} t={1} />), HELP_WORD, 0, SHEET.w)).toBe(true);
  });
  it("the pillar's word sits on its beam, in front of every roof line, clear of the figure's head", () => {
    for (const stage of [LOWER, WHOLE]) {
      const html = svg(<Help pal={D} kind="pillar" stage={stage} x={300} p={1} word={HELP_WORD} t={1} />);
      const eave = stage.ground - 176;
      const beam = new RegExp(`<rect x="([^"]+)" y="([^"]+)" width="${BEAM.half * 2}" height="${BEAM.up + BEAM.down}"`).exec(html);
      expect(beam).not.toBeNull();
      const [bx, by] = [Number(beam![1]), Number(beam![2])];
      expect(by).toBe(eave - BEAM.up);
      // the beam is drawn after the roof's lines, so it covers them where the word is
      const roof = html.indexOf(`M${300 - 132} ${eave + 8}`);
      expect(roof).toBeGreaterThan(-1);
      expect(html.lastIndexOf(`M${300 - 132} ${eave + 8}`)).toBeLessThan(beam!.index);
      const word = new RegExp(`<text x="([^"]+)" y="([^"]+)" font-size="([^"]+)"[^>]*>${HELP_WORD}<`).exec(html)!;
      const [wx, wy, fs] = [Number(word[1]), Number(word[2]), Number(word[3])];
      expect(html.indexOf(word[0])).toBeGreaterThan(beam!.index);
      expect(fs).toBeGreaterThanOrEqual(18);
      expect(wx - (letters(HELP_WORD) * 0.6 * fs) / 2).toBeGreaterThanOrEqual(bx);
      expect(wx + (letters(HELP_WORD) * 0.6 * fs) / 2).toBeLessThanOrEqual(bx + BEAM.half * 2);
      expect(wy - fs / 2).toBeGreaterThanOrEqual(by);
      expect(wy + fs / 2).toBeLessThanOrEqual(by + BEAM.up + BEAM.down);
      // a figure's head (162 tall at s 1, its line 3.5 wide) stays under the beam
      expect(by + BEAM.up + BEAM.down).toBeLessThan(stage.ground - 162 - 3.5);
    }
  });
  it("a trouble with no word draws no label, and the bills no big bill", () => {
    for (const kind of STAGE_TROUBLES) {
      const html = svg(<Trouble pal={D} kind={kind} stage={WHOLE} x={150} p={1} strike={1} word="" t={1} />);
      expect(html, kind).not.toMatch(/<text[^>]*><\/text>/);
      if (kind === "bills") expect(html).not.toContain('width="156"');
    }
  });
  it("a tick's words stop inside the sheet", () => {
    const html = svg(<Tick pal={D} text="ค่ารักษาประกันจ่ายให้ทั้งหมดเลย" x={300} y={420} p={1} />);
    const fs = Number(/font-size="([^"]+)"/.exec(html)![1]);
    expect(340 + letters("ค่ารักษาประกันจ่ายให้ทั้งหมดเลย") * 0.6 * fs).toBeLessThanOrEqual(SHEET.w);
  });
  it("the ring's throw arc is gone once it has landed", () => {
    expect(svg(<Help pal={D} kind="ring" stage={WHOLE} x={150} p={0.5} word={HELP_WORD} t={1} />)).toContain("stroke-dasharray=\"6 5\"");
    expect(svg(<Help pal={D} kind="ring" stage={WHOLE} x={150} p={1} word={HELP_WORD} t={1} />)).not.toContain("stroke-dasharray=\"6 5\"");
  });
  it("the storm cloud's puffs stay inside its band", () => {
    for (const stage of [UPPER, LOWER, WHOLE]) {
      const html = svg(<Trouble pal={D} kind="storm" stage={stage} x={270} p={1} strike={0} word={TROUBLE_WORD} t={1} />);
      for (const m of html.matchAll(/<circle cx="[^"]+" cy="([^"]+)" r="([^"]+)"/g)) expect(Number(m[1]) - Number(m[2]) - 2).toBeGreaterThanOrEqual(stage.y0);
    }
  });
  it("the net hangs below the stage line, inside its band", () => {
    for (const stage of [UPPER, LOWER, WHOLE]) {
      const html = svg(<Help pal={D} kind="net" stage={stage} x={270} p={1} word={HELP_WORD} t={1} />);
      const ys = [...html.matchAll(/<path d="M[^"]*"/g)].flatMap((m) => [...m[0].matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((q) => Number(q[2])));
      expect(Math.max(...ys)).toBeLessThanOrEqual(stage.y1);
      const mesh = [...html.matchAll(/<g stroke="#ffe2a3"[^>]*>(.*?)<\/g>/g)][0][1];
      for (const q of mesh.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) expect(Number(q[2])).toBeGreaterThan(stage.ground);
    }
  });
});
