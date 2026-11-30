import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { STAGE_PLACES, STAGE_PROPS, type StageProp, type StagePropKind } from "@/lib/prompt-story/types";
import { STAGE_PALETTES } from "@/lib/prompt-story/stage/palette";
import { KANIT_LETTER } from "@/lib/prompt-story/stage/pieces";
import { letters } from "@/lib/prompt-story/motion/fit";
import { LOWER, SHEET, UPPER, WHOLE, type StageBand } from "@/lib/prompt-story/stage/sheet";
import { POSES, rigPoints } from "@/lib/prompt-story/stage/rig";
import { Place, PLACE_MARKS, placeSpots, Prop, PROP_IN, PROP_SPOTS, PROP_WORD_BOX, propArrival } from "@/lib/prompt-story/stage/sets";

/** ละครตัวเส้น round 2's places and props (spec "Library — places and props"): minimal line drawings in either look */
const LOOKS = [STAGE_PALETTES.white, STAGE_PALETTES.dark];
const BANDS: [string, StageBand][] = [["whole", WHOLE], ["upper", UPPER], ["lower", LOWER]];
const svg = (el: ReactElement) => renderToStaticMarkup(<svg>{el}</svg>);
const pure = (html: string, at: string) => {
  expect(html, at).not.toContain("NaN");
  expect(html, at).not.toContain("Infinity");
  expect(html, at).not.toContain("undefined");
  expect(html, at).not.toMatch(/animation|transition/);
};
/** a realistic prop for each kind: words on the four that carry one, a figure from a brief on the number */
const PROPS: Record<StagePropKind, StageProp> = {
  box: { kind: "box" },
  bill: { kind: "bill" },
  number: { kind: "number", value: 500000, unit: "บาท" },
  phone: { kind: "phone" },
  umbrella: { kind: "umbrella", word: "ประกันสุขภาพ" },
  shield: { kind: "shield", word: "คุ้มครองชีวิต" },
  money: { kind: "money" },
  closed: { kind: "closed", word: "ปิดกิจการ" },
  cloud: { kind: "cloud", word: "ป่วยหนัก" },
  heart: { kind: "heart" },
};
/** 12 letters that take room (two Thai marks take none) */
const TWELVE = "ค่ารักษาพยาบาล";

describe("the places", () => {
  it("draws every place in both looks, in every band, at any time, with no NaN", () => {
    for (const pal of LOOKS) {
      for (const kind of STAGE_PLACES) {
        for (const [name, band] of BANDS) {
          for (const t of [0, 0.37, 2.9]) {
            const html = svg(<Place kind={kind} band={band} pal={pal} t={t} />);
            const at = `${pal.look} ${kind} ${name} t${t}`;
            expect(html.length, at).toBeGreaterThan(40);
            pure(html, at);
          }
        }
      }
    }
  });
  it("a shop can be dark, half lit or shut; its look changes with each", () => {
    const pal = STAGE_PALETTES.white;
    const lit = svg(<Place kind="shop" band={WHOLE} pal={pal} t={1} lit={1} />);
    const dim = svg(<Place kind="shop" band={WHOLE} pal={pal} t={1} lit={0} />);
    const shut = svg(<Place kind="shop" band={WHOLE} pal={pal} t={1} closed={1} />);
    expect(lit).not.toBe(dim);
    expect(shut).not.toBe(lit);
    expect(shut).toContain("ปิด");
    expect(lit).not.toContain(">ปิด<");
    pure(shut, "shut");
  });
  it("the monitor's heart-line moves with time", () => {
    const pal = STAGE_PALETTES.white;
    expect(svg(<Place kind="hospital" band={WHOLE} pal={pal} t={0} />)).not.toBe(svg(<Place kind="hospital" band={WHOLE} pal={pal} t={0.4} />));
  });
  it("white draws crisp lines (no glow, no gradient); dark glows as round 1 does", () => {
    for (const kind of STAGE_PLACES) {
      const w = svg(<Place kind={kind} band={WHOLE} pal={STAGE_PALETTES.white} t={1} />);
      expect(w, kind).not.toMatch(/filter=|stGoldGrad|#05070b/);
      expect(w, kind).toContain(STAGE_PALETTES.white.soft);
    }
    expect(svg(<Place kind="shop" band={WHOLE} pal={STAGE_PALETTES.dark} t={1} />)).toContain("filter=");
  });
  it("has one and two actor marks for every place, inside the sheet, two marks far enough apart", () => {
    expect(Object.keys(PLACE_MARKS).sort()).toEqual([...STAGE_PLACES].sort());
    for (const kind of STAGE_PLACES) {
      const m = PLACE_MARKS[kind];
      expect(m.one, kind).toBeGreaterThanOrEqual(60);
      expect(m.one, kind).toBeLessThanOrEqual(SHEET.w - 60);
      expect(m.two[0], kind).toBeGreaterThanOrEqual(60);
      expect(m.two[1], kind).toBeLessThanOrEqual(SHEET.w - 60);
      expect(m.two[1] - m.two[0], kind).toBeGreaterThanOrEqual(85);
    }
  });
  it("the office chair's seat is where a sitting figure's hip rests", () => {
    for (const [name, band] of BANDS) {
      const seat = placeSpots("office", band).seat!;
      expect(seat, name).toBeDefined();
      const hip = rigPoints({ x: seat[0], ground: band.ground, s: 1, face: 1, pose: POSES.sit }).hip;
      // the hip joint sits on the seat, the thigh's line (6 wide) just above its top
      expect(seat[1] - hip[1], name).toBeGreaterThanOrEqual(0);
      expect(seat[1] - hip[1], name).toBeLessThanOrEqual(5);
    }
  });
  it("the bed's mattress top is a lying figure's ground, the figure inside the bed, its head on the pillow end", () => {
    for (const [name, band] of BANDS) {
      const bed = placeSpots("hospital", band).bed!;
      expect(bed.top, name).toBeLessThan(band.ground - 30);
      const p = rigPoints({ x: bed.x, ground: bed.top, s: 1, face: 1, pose: POSES.lie });
      for (const q of [p.head, ...p.low, p.hip]) {
        expect(q[0], name).toBeGreaterThan(bed.x0);
        expect(q[0], name).toBeLessThan(bed.x1);
        expect(q[1], name).toBeLessThanOrEqual(bed.top + 1);
      }
      expect(p.head[0], name).toBeLessThan(bed.x);
      expect(p.head[0] - bed.x0, name).toBeLessThan(70);
    }
  });
  it("places with nowhere to sit or lie have no seat or bed", () => {
    expect(placeSpots("empty", WHOLE).seat).toBeUndefined();
    expect(placeSpots("street", WHOLE).bed).toBeUndefined();
    expect(placeSpots("shop", WHOLE).sign).toBeDefined();
  });
});

describe("the props", () => {
  it("draws every prop in both looks, arriving and arrived, with no NaN", () => {
    for (const pal of LOOKS) {
      for (const kind of STAGE_PROPS) {
        for (const [name, band] of BANDS) {
          const at = PROP_SPOTS[kind](band);
          for (const p of [0.2, 0.6, 1]) {
            const html = svg(<Prop prop={PROPS[kind]} at={at} band={band} pal={pal} t={1.3} p={p} />);
            const where = `${pal.look} ${kind} ${name} p${p}`;
            expect(html.length, where).toBeGreaterThan(40);
            pure(html, where);
          }
        }
      }
    }
  });
  it("a prop that has not come draws nothing", () => {
    for (const kind of STAGE_PROPS) {
      for (const p of [0, -0.2]) {
        expect(renderToStaticMarkup(<Prop prop={PROPS[kind]} at={[270, 400]} band={WHOLE} pal={STAGE_PALETTES.white} t={1} p={p} />), kind).toBe("");
      }
    }
  });
  it("has a default spot for every prop, inside the sheet and its band", () => {
    expect(Object.keys(PROP_SPOTS).sort()).toEqual([...STAGE_PROPS].sort());
    for (const kind of STAGE_PROPS) {
      for (const [name, band] of BANDS) {
        const [x, y] = PROP_SPOTS[kind](band);
        expect(x, `${kind} ${name}`).toBeGreaterThan(40);
        expect(x, `${kind} ${name}`).toBeLessThan(SHEET.w - 40);
        expect(y, `${kind} ${name}`).toBeGreaterThan(band.y0);
        expect(y, `${kind} ${name}`).toBeLessThan(band.ground);
      }
    }
  });
  it("a 12-letter word fits its prop's box", () => {
    expect(letters(TWELVE)).toBe(12);
    expect(Object.keys(PROP_WORD_BOX).sort()).toEqual(["closed", "cloud", "shield", "umbrella"]);
    for (const pal of LOOKS) {
      for (const [kind, box] of Object.entries(PROP_WORD_BOX) as [StagePropKind, number][]) {
        const html = svg(<Prop prop={{ kind, word: TWELVE }} at={PROP_SPOTS[kind](WHOLE)} band={WHOLE} pal={pal} t={1} p={1} />);
        const m = new RegExp(`font-size="(\\d+(?:\\.\\d+)?)"[^>]*>${TWELVE}<`).exec(html);
        expect(m, `${pal.look} ${kind}`).not.toBeNull();
        const fs = Number(m![1]);
        expect(12 * fs * KANIT_LETTER, `${pal.look} ${kind}`).toBeLessThanOrEqual(box);
        expect(fs, `${pal.look} ${kind}`).toBeGreaterThanOrEqual(16);
      }
    }
  });
  it("a word prop with words off draws its prop alone", () => {
    const html = svg(<Prop prop={PROPS.umbrella} at={PROP_SPOTS.umbrella(WHOLE)} band={WHOLE} pal={STAGE_PALETTES.white} t={1} p={1} words={false} />);
    expect(html).not.toContain("ประกันสุขภาพ");
    expect(html.length).toBeGreaterThan(40);
  });
  it("number counts up from 0 to the value exactly, comma-grouped, with its unit", () => {
    const draw = (p: number) => svg(<Prop prop={PROPS.number} at={PROP_SPOTS.number(WHOLE)} band={WHOLE} pal={STAGE_PALETTES.white} t={1} p={p} />);
    expect(draw(0.03)).toContain(">0<");
    expect(draw(1)).toContain(">500,000<");
    expect(draw(1)).toContain(">บาท<");
    const shown = [0.1, 0.3, 0.5, 0.7, 0.9, 1].map((p) => Number(/>([\d,]+)</.exec(draw(p))![1].replace(/,/g, "")));
    for (let i = 1; i < shown.length; i++) expect(shown[i]).toBeGreaterThanOrEqual(shown[i - 1]);
    expect(shown[2]).toBeGreaterThan(0);
    expect(shown[2]).toBeLessThan(500000);
    // an odd figure lands exactly too
    expect(svg(<Prop prop={{ kind: "number", value: 1234567, unit: "บาท" }} at={[270, 300]} band={WHOLE} pal={STAGE_PALETTES.dark} t={1} p={1} />)).toContain(">1,234,567<");
  });
  it("number counts over the shot's first 45%; the others come in early in the shot", () => {
    expect(PROP_IN.number).toEqual([0, 0.45]);
    expect(propArrival("number", 0)).toBe(0);
    expect(propArrival("number", 0.45)).toBe(1);
    expect(propArrival("number", 0.2)).toBeCloseTo(0.2 / 0.45, 6);
    for (const kind of STAGE_PROPS) {
      expect(propArrival(kind, 1), kind).toBe(1);
      expect(PROP_IN[kind][1], kind).toBeLessThanOrEqual(0.45);
    }
  });
  it("white props draw no glow; the dark shield glows gold", () => {
    for (const kind of STAGE_PROPS) {
      const w = svg(<Prop prop={PROPS[kind]} at={PROP_SPOTS[kind](WHOLE)} band={WHOLE} pal={STAGE_PALETTES.white} t={1} p={1} />);
      expect(w, kind).not.toMatch(/filter=|stGoldGrad/);
    }
    expect(svg(<Prop prop={PROPS.shield} at={PROP_SPOTS.shield(WHOLE)} band={WHOLE} pal={STAGE_PALETTES.dark} t={1} p={1} />)).toContain("filter=");
  });
});
