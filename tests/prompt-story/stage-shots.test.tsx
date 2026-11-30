import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { STAGE_ACTIONS, STAGE_CAMERAS, STAGE_PLACES, STAGE_PROPS, type ActShot, type PromptScene, type PromptStoryInput, type StageAction, type StageCamera, type StageProp, type StagePropKind } from "@/lib/prompt-story/types";
import { stageBody, type StageCtx } from "@/lib/prompt-story/stage/layouts";
import { actShot, sceneShotAt, shotPlan } from "@/lib/prompt-story/stage/shots";
import { aboutRain, clipRainy, sceneAir } from "@/lib/prompt-story/stage/air";
import { CHIME, RAIN, spanVolume, stageSounds, stageVolume, THUNDER, TROUBLE_LOOP } from "@/lib/prompt-story/stage/sound";
import { countShown, SHEET, SHOT_BEATS } from "@/lib/prompt-story/stage/sheet";
import { countAt, PROP_IN } from "@/lib/prompt-story/stage/sets";
import { letters } from "@/lib/prompt-story/motion/fit";
import type { VideoSize } from "@/lib/quote-video/timeline";

/**
 * ละครตัวเส้น round 2's story shots (spec "Model"): a place, one or two acting figures, up to two props, a camera and
 * a heading, drawn over the shot's time; a scene of 1–3 shots cut with a short fade; their rain and sounds
 */
const SIZES: VideoSize[] = ["portrait", "square", "landscape"];
const US = [0.02, 0.2, 0.45, 0.7, 0.98];
const ctx = (size: VideoSize, extra: Partial<StageCtx> = {}): StageCtx => ({ size, dur: 4, figure: null, look: "white", ...extra });
const pure = (html: string, at: string) => {
  expect(html, at).not.toContain("NaN");
  expect(html, at).not.toContain("Infinity");
  expect(html, at).not.toContain("undefined");
  expect(html, at).not.toMatch(/animation|transition/);
};

/* ---- every word's box on the sheet, read from the markup with its transforms ---- */
type M = [number, number, number, number, number, number];
const mul = (p: M, q: M): M => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
const ID: M = [1, 0, 0, 1, 0, 0];
function parseTransform(s: string): M {
  let m = ID;
  for (const [, name, raw] of s.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const a = raw.trim().split(/[\s,]+/).map(Number);
    if (name === "translate") m = mul(m, [1, 0, 0, 1, a[0], a[1] ?? 0]);
    else if (name === "scale") m = mul(m, [a[0], 0, 0, a[1] ?? a[0], 0, 0]);
    else if (name === "rotate") {
      const r = (a[0] * Math.PI) / 180;
      const [cx, cy] = [a[1] ?? 0, a[2] ?? 0];
      m = mul(mul(mul(m, [1, 0, 0, 1, cx, cy]), [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]), [1, 0, 0, 1, -cx, -cy]);
    } else throw new Error(`transform ${name}`);
  }
  return m;
}
type WordBox = { text: string; x0: number; y0: number; x1: number; y1: number };
/** the words drawn inside the sheet's svg, each as the box it covers on the sheet once every transform is applied */
function sheetWords(html: string): WordBox[] {
  const start = html.indexOf('viewBox="0 0 540 600"');
  expect(start).toBeGreaterThan(0);
  const body = html.slice(start);
  const stack: M[] = [ID];
  const out: WordBox[] = [];
  const re = /<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>([^<]*)/g;
  let depth = 0;
  for (const [, close, tag, attrs, self, text] of body.matchAll(re)) {
    if (close) {
      stack.pop();
      if (tag === "svg" && --depth < 0) break;
      continue;
    }
    if (tag === "svg") depth++;
    const tr = /transform="([^"]*)"/.exec(attrs);
    const m = tr ? mul(stack[stack.length - 1], parseTransform(tr[1])) : stack[stack.length - 1];
    if (tag === "text" && text) {
      const num = (k: string) => Number(new RegExp(`${k}="([^"]*)"`).exec(attrs)![1]);
      const fs = num("font-size");
      const w = letters(text) * 0.6 * fs;
      const x = num("x");
      const y = num("y");
      const x0 = /text-anchor="start"/.test(attrs) ? x : x - w / 2;
      const corners = [[x0, y - fs / 2], [x0 + w, y - fs / 2], [x0, y + fs / 2], [x0 + w, y + fs / 2]].map(([px, py]) => [m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]]);
      out.push({ text, x0: Math.min(...corners.map((c) => c[0])), y0: Math.min(...corners.map((c) => c[1])), x1: Math.max(...corners.map((c) => c[0])), y1: Math.max(...corners.map((c) => c[1])) });
    }
    if (!self) stack.push(m);
  }
  return out;
}

/* ---- the shots the checks draw: two actors and two props, the longest words, every place, action and prop ---- */
const ALPHA = "กขคงจฉชซฌญฎฏฐฑฒณดตถทธนบปผฝพฟภมยรลวศษสหฬอฮ";
const long = (n: number, from = 0) => ALPHA.slice(from, from + n);
const PROP: Record<StagePropKind, StageProp> = {
  box: { kind: "box" },
  bill: { kind: "bill" },
  number: { kind: "number", value: 500000, unit: long(10, 20) },
  phone: { kind: "phone" },
  umbrella: { kind: "umbrella", word: long(12, 1) },
  shield: { kind: "shield", word: long(12, 2) },
  money: { kind: "money" },
  closed: { kind: "closed", word: long(12, 3) },
  cloud: { kind: "cloud", word: long(12, 4) },
  heart: { kind: "heart" },
};
const PAIRS: [StagePropKind, StagePropKind][] = [["number", "cloud"], ["umbrella", "shield"], ["closed", "bill"], ["money", "heart"], ["box", "phone"], ["cloud", "umbrella"], ["number", "money"]];
const SMALL = long(22, 5);
const BIG = long(22, 8);
const LABEL1 = long(16, 10);
const LABEL2 = long(16, 12);
/** a shot for check `i`: its place, two actors acting in turn through the library, a pair of props, the camera */
function shot(i: number, camera: StageCamera, extra: Partial<ActShot> = {}): ActShot {
  const a = STAGE_ACTIONS[i % STAGE_ACTIONS.length];
  const b = STAGE_ACTIONS[(i * 5 + 3) % STAGE_ACTIONS.length];
  const then = STAGE_ACTIONS[(i * 3 + 1) % STAGE_ACTIONS.length];
  const [p, q] = PAIRS[i % PAIRS.length];
  return {
    place: STAGE_PLACES[i % STAGE_PLACES.length],
    cast: [{ action: a, then, label: LABEL1 }, { action: b, label: LABEL2 }],
    props: [PROP[p], PROP[q]],
    camera,
    words: [SMALL, BIG],
    ...extra,
  };
}
const draw = (s: ActShot, size: VideoSize, u: number, look: "white" | "dark" = "white") =>
  renderToStaticMarkup(<svg viewBox="0 0 540 600">{actShot(s, ctx(size, { look }), u, u * 4)}</svg>);

describe("a story shot keeps its words on the sheet and its heading over the action", () => {
  for (const camera of STAGE_CAMERAS) {
    it(`${camera}: two actors, two props, the longest words, every size, through the shot`, () => {
      for (let i = 0; i < 14; i++) {
        const s = shot(i, camera);
        for (const size of SIZES) {
          for (const u of US) {
            const at = `${camera} #${i} ${s.place} ${s.cast.map((c) => c.action).join("+")} ${s.props.map((p) => p.kind).join("+")} ${size} u${u}`;
            const html = draw(s, size, u, i % 2 ? "dark" : "white");
            pure(html, at);
            const words = sheetWords(html);
            for (const w of words) {
              expect(w.x0, `${at} ${w.text} left`).toBeGreaterThanOrEqual(0);
              expect(w.x1, `${at} ${w.text} right`).toBeLessThanOrEqual(SHEET.w);
              expect(w.y0, `${at} ${w.text} top`).toBeGreaterThanOrEqual(0);
              expect(w.y1, `${at} ${w.text} foot`).toBeLessThanOrEqual(SHEET.h);
            }
            const heads = words.filter((w) => w.text === SMALL || w.text === BIG);
            expect(heads.map((w) => w.text).sort(), at).toEqual([BIG, SMALL].sort());
            const headFoot = Math.max(...heads.map((w) => w.y1));
            for (const w of words.filter((x) => x.text !== SMALL && x.text !== BIG)) expect(w.y0, `${at} ${w.text} under the heading`).toBeGreaterThanOrEqual(headFoot);
            const plan = shotPlan(s, u, u * 4);
            for (const box of plan.action) expect(box.y0, `${at} action under the heading`).toBeGreaterThanOrEqual(headFoot);
            for (const label of [LABEL1, LABEL2]) expect(words.some((w) => w.text === label), `${at} ${label}`).toBe(true);
          }
        }
      }
    });
  }

  it("the heading is drawn unzoomed: the same at the start and the end of a zooming shot", () => {
    for (const camera of ["zoomIn", "zoomOut", "follow"] as const) {
      const s = shot(2, camera);
      const head = (u: number) => sheetWords(draw(s, "portrait", u)).filter((w) => w.text === SMALL || w.text === BIG);
      expect(head(0.05), camera).toEqual(head(0.95));
    }
  });

  it("the cameras move: zoomIn grows to 1.35 about the first actor, zoomOut settles from 1.25 to 1, follow pans with a walker, wide and split hold", () => {
    const one: ActShot = { place: "shop", cast: [{ action: "clutch" }], props: [], camera: "zoomIn", words: ["", "วันหนึ่ง"] };
    expect(shotPlan(one, 0, 0).camera.s).toBeCloseTo(1, 6);
    expect(shotPlan(one, 1, 4).camera.s).toBeCloseTo(1.35, 6);
    // about the first actor: its feet stay put
    const feet = (u: number) => {
      const p = shotPlan(one, u, u * 4);
      const a = p.bands[0].actors[0];
      return [a.x * p.camera.s + p.camera.tx, a.ground * p.camera.s + p.camera.ty];
    };
    expect(feet(1)[0]).toBeCloseTo(feet(0)[0], 4);
    expect(feet(1)[1]).toBeCloseTo(feet(0)[1], 4);
    const out = { ...one, camera: "zoomOut" as const };
    expect(shotPlan(out, 0, 0).camera.s).toBeCloseTo(1.25, 6);
    expect(shotPlan(out, 1, 4).camera.s).toBeCloseTo(1, 6);
    const walk: ActShot = { place: "shop", cast: [{ action: "walk" }], props: [{ kind: "box" }], camera: "follow" };
    const pan = [0.1, 0.4, 0.7].map((u) => shotPlan(walk, u, u * 4).camera.tx);
    expect(pan[1]).toBeLessThan(pan[0]);
    expect(pan[2]).toBeLessThan(pan[1]);
    for (const camera of ["wide", "split"] as const) {
      for (const u of [0, 0.5, 1]) expect(shotPlan({ ...one, camera }, u, u).camera, camera).toEqual({ s: 1, tx: 0, ty: 0 });
    }
  });

  it("split draws the place twice, actor 1 above and actor 2 below, with the divider", () => {
    const s: ActShot = { place: "shop", cast: [{ action: "sad", label: "ไม่มีประกัน" }, { action: "cheer", label: "มีประกัน" }], props: [{ kind: "closed" }, { kind: "umbrella", word: "ประกันสุขภาพ" }], camera: "split" };
    const plan = shotPlan(s, 0.9, 3.6);
    expect(plan.bands).toHaveLength(2);
    expect(plan.bands[0].actors[0].actor.action).toBe("sad");
    expect(plan.bands[1].actors[0].actor.action).toBe("cheer");
    expect(plan.bands[0].actors[0].ground).toBeLessThan(plan.bands[1].actors[0].ground);
    expect(plan.bands[0].props.map((p) => p.prop.kind)).toEqual(["closed"]);
    expect(plan.bands[1].props.map((p) => p.prop.kind)).toEqual(["umbrella"]);
    // before the upper shop shuts, both shops write ร้าน; shut, the upper one's goes
    expect(renderToStaticMarkup(stageBody(scene([s]), ctx("portrait"), 0.2)).match(/>ร้าน</g) ?? []).toHaveLength(2);
    const html = renderToStaticMarkup(stageBody(scene([s]), ctx("portrait"), 3.6));
    expect(html.match(/>ร้าน</g) ?? []).toHaveLength(1);
    // the divider, across the frame behind the sheet
    expect(html).toMatch(/<rect [^>]*y="351"[^>]*height="2"/);
  });

  it("a shut shop with the closed sign writes ปิด once", () => {
    const s: ActShot = { place: "shop", cast: [{ action: "sad" }], props: [{ kind: "closed" }], camera: "wide" };
    expect(draw(s, "portrait", 0.9).match(/>ปิด</g) ?? []).toHaveLength(1);
  });

  it("two props never take the same spot", () => {
    for (const [p, q] of [["box", "money"], ["bill", "shield"], ["heart", "cloud"], ["umbrella", "closed"]] as [StagePropKind, StagePropKind][]) {
      for (const place of STAGE_PLACES) {
        const plan = shotPlan({ place, cast: [{ action: "stand" }], props: [PROP[p], PROP[q]], camera: "wide" }, 1, 4);
        const [a, b] = plan.bands[0].props.map((x) => x.hit);
        const apart = a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0;
        expect(apart, `${p}+${q} at ${place}`).toBe(true);
      }
    }
  });
});

describe("a moving camera never cuts the figures at the sheet's foot", () => {
  // the sheet's geometry is one in every size (sheet.ts sheetBox only places it), so the plan's boxes hold for all three
  for (const camera of ["zoomIn", "zoomOut", "follow"] as const) {
    it(`${camera}: with a cloud, a number or a bill, every place and action, the whole action stays above the sheet's foot`, () => {
      const highs: StageProp[][] = [[PROP.cloud], [PROP.number], [PROP.bill], [PROP.number, PROP.cloud]];
      for (const props of highs) {
        for (const place of STAGE_PLACES) {
          for (const action of STAGE_ACTIONS) {
            const s: ActShot = { place, cast: [{ action, label: LABEL1 }], props, camera, words: [SMALL, BIG] };
            for (const u of [0, 0.5, 1]) {
              const plan = shotPlan(s, u, u * 4);
              const at = `${camera} ${place} ${action} ${props.map((p) => p.kind).join("+")} u${u}`;
              for (const box of plan.action) {
                expect(box.y1, `${at} foot`).toBeLessThanOrEqual(SHEET.h);
                expect(box.y0, `${at} under the heading`).toBeGreaterThanOrEqual(plan.ceiling - 0.01);
              }
              const g = Math.max(...plan.bands[0].actors.map((a) => a.ground)) * plan.camera.s + plan.camera.ty;
              expect(g, `${at} ground`).toBeLessThanOrEqual(SHEET.h - 6);
            }
          }
        }
      }
    });
  }
});

describe("two actors never overlap", () => {
  it("every pair of actions, in every place and camera", () => {
    for (const place of STAGE_PLACES) {
      for (const a of STAGE_ACTIONS) {
        for (const b of STAGE_ACTIONS) {
          for (const camera of ["wide", "zoomIn"] as const) {
            const plan = shotPlan({ place, cast: [{ action: a }, { action: b, then: a }], props: [{ kind: "box" }], camera }, 1, 4);
            const [x, y] = plan.bands[0].actors.map((q) => q.box);
            const at = `${place} ${a}+${b} ${camera}`;
            expect(x.x1 <= y.x0 || y.x1 <= x.x0, `${at}: ${x.x0}–${x.x1} and ${y.x0}–${y.x1}`).toBe(true);
            for (const q of [x, y]) {
              expect(q.x0, at).toBeGreaterThanOrEqual(0);
              expect(q.x1, at).toBeLessThanOrEqual(SHEET.w);
            }
          }
        }
      }
    }
  });

  it("walkers come in from the frame's edge and reach their marks by 75% of the shot", () => {
    const s: ActShot = { place: "street", cast: [{ action: "walk" }, { action: "run" }], props: [], camera: "wide" };
    const at = (u: number) => shotPlan(s, u, u * 4).bands[0].actors.map((a) => a.x);
    const [l0, r0] = at(0);
    const [l1, r1] = at(SHOT_BEATS.walkIn);
    expect(l0).toBeLessThan(0);
    expect(r0).toBeGreaterThan(SHEET.w);
    expect(at(1)).toEqual([l1, r1]);
    expect(l1).toBeGreaterThan(0);
    expect(r1).toBeLessThan(SHEET.w);
  });

  it("a carrier holds the box, a caller holds the phone, a sitter has a seat, a lier lies on the hospital bed", () => {
    const carry = shotPlan({ place: "shop", cast: [{ action: "walk" }], props: [{ kind: "box" }], camera: "wide" }, 0.5, 2);
    const a = carry.bands[0].actors[0];
    const box = carry.bands[0].props[0];
    expect(box.held).toBe(true);
    expect(Math.abs(box.at[0] - a.x)).toBeLessThan(60);
    const call = shotPlan({ place: "home", cast: [{ action: "phone" }], props: [{ kind: "phone" }], camera: "wide" }, 0.5, 2);
    expect(call.bands[0].props[0].held).toBe(true);
    const bed = shotPlan({ place: "hospital", cast: [{ action: "lie" }], props: [], camera: "wide" }, 0.5, 2);
    expect(bed.bands[0].actors[0].ground).toBeLessThan(bed.bands[0].band.ground - 30);
    const sit = renderToStaticMarkup(<svg>{actShot({ place: "street", cast: [{ action: "sit" }], props: [], camera: "wide" }, ctx("portrait"), 0.5, 2)}</svg>);
    pure(sit, "sit");
  });
});

describe("a scene of shots", () => {
  const two: ActShot[] = [
    { place: "shop", cast: [{ action: "walk" }], props: [{ kind: "box" }], camera: "follow", words: ["แม่ค้าออนไลน์ อายุ 40", "ขายดีทุกวัน"] },
    { place: "hospital", cast: [{ action: "lie" }], props: [{ kind: "bill" }], camera: "wide", words: ["", "นอนโรงพยาบาล"] },
    { place: "empty", cast: [{ action: "point" }], props: [{ kind: "umbrella", word: "ประกัน" }], camera: "zoomOut", words: ["เพราะ", "ร่มต้องกางก่อนป่วย"] },
  ];
  it("sceneShotAt splits the scene equally and fades 0.25 s either side of each cut", () => {
    const sc = scene(two);
    expect(sceneShotAt(sc, 9, 0)).toMatchObject({ index: 0, u: 0, fade: 1 });
    expect(sceneShotAt(sc, 9, 2.99).index).toBe(0);
    expect(sceneShotAt(sc, 9, 3)).toMatchObject({ index: 1, u: 0, fade: 0 });
    expect(sceneShotAt(sc, 9, 4.5)).toMatchObject({ index: 1, u: 0.5, fade: 1 });
    expect(sceneShotAt(sc, 9, 2.875).fade).toBeCloseTo(0.5, 6);
    expect(sceneShotAt(sc, 9, 3.125).fade).toBeCloseTo(0.5, 6);
    expect(sceneShotAt(sc, 9, 3 - SHOT_BEATS.fadeSec).fade).toBe(1);
    expect(sceneShotAt(sc, 9, 6.1).index).toBe(2);
    expect(sceneShotAt(sc, 9, 9)).toMatchObject({ index: 2, u: 1, fade: 1 });
    // a short middle shot still comes up to full between its cuts: each fade is at most half the shorter shot beside it
    const short = scene([two[0], two[1], two[2]]);
    expect(sceneShotAt(short, 0.9, 0.45).fade).toBeCloseTo(1, 6);
    expect(sceneShotAt(short, 0.9, 0.3).fade).toBe(0);
    expect(sceneShotAt(short, 0.9, 0.375).fade).toBeCloseTo(0.5, 6);
    // one shot: no cut, no fade
    for (const t of [0, 2, 4]) expect(sceneShotAt(scene([two[0]]), 4, t)).toMatchObject({ index: 0, fade: 1 });
  });

  it("stageBody draws the scene's current shot, through its fade", () => {
    const sc = scene(two);
    const at = (t: number) => renderToStaticMarkup(stageBody(sc, ctx("portrait", { dur: 9 }), t));
    expect(at(1.5)).toContain(">ขายดีทุกวัน<");
    expect(at(1.5)).not.toContain(">นอนโรงพยาบาล<");
    expect(at(4.5)).toContain(">นอนโรงพยาบาล<");
    expect(at(7.5)).toContain(">ร่มต้องกางก่อนป่วย<");
    expect(at(3)).toContain("opacity:0");
    for (const t of [0, 1, 2.9, 3, 3.1, 5, 6, 8.9]) {
      for (const look of ["white", "dark"] as const) pure(renderToStaticMarkup(stageBody(sc, ctx("landscape", { dur: 9, look, clipT: t + 20 }), t)), `t${t} ${look}`);
    }
  });

  it("the figure card still takes a shot scene's place under showFigure", () => {
    const html = renderToStaticMarkup(stageBody({ ...scene(two), showFigure: true }, ctx("portrait", { figure: [{ text: "เบี้ยปีละ 25,000 บาท", big: true }] }), 2));
    expect(html).toContain(">เบี้ยปีละ 25,000 บาท<");
    expect(html).not.toContain(">ขายดีทุกวัน<");
  });

  it("draws every place, action, prop and camera in both looks with no NaN", () => {
    for (const look of ["white", "dark"] as const) {
      for (const place of STAGE_PLACES) {
        for (const camera of STAGE_CAMERAS) {
          STAGE_ACTIONS.forEach((action, i) => {
            const prop = STAGE_PROPS[i % STAGE_PROPS.length];
            const s: ActShot = { place, cast: [{ action, then: STAGE_ACTIONS[(i + 4) % 14] as StageAction }], props: [PROP[prop]], camera };
            for (const u of [0, 0.5, 1]) pure(draw(s, "square", u, look), `${look} ${place} ${camera} ${action} ${prop} ${u}`);
          });
        }
      }
    }
  });
});

describe("rain and sound for shots", () => {
  const cloud: ActShot = { place: "street", cast: [{ action: "sad" }], props: [{ kind: "cloud", word: "ป่วยหนัก" }], camera: "wide" };
  const hospital: ActShot = { place: "hospital", cast: [{ action: "lie" }], props: [], camera: "wide" };
  const umbrella: ActShot = { place: "empty", cast: [{ action: "point" }], props: [{ kind: "umbrella", word: "ประกัน" }], camera: "zoomOut" };
  const dry: ActShot = { place: "office", cast: [{ action: "sit" }], props: [{ kind: "money" }], camera: "wide" };
  const input = (scenes: PromptScene[]): PromptStoryInput => ({
    product: "FREESTORY", brief: "", title: "", caption: "", style: "flat", painter: "standard", design: "stage", faces: { narrator: "m03" }, scenes,
  });
  const PLAN = [
    { start: 0, dur: 6, voiceSec: 5 },
    { start: 5.5, dur: 4, voiceSec: 3 },
    { start: 9, dur: 4, voiceSec: 3 },
  ];

  it("a cloud or an umbrella shot is about rain; the scene and the clip rain with it", () => {
    expect(aboutRain(cloud)).toBe(true);
    expect(aboutRain(umbrella)).toBe(true);
    expect(aboutRain(hospital)).toBe(false);
    expect(aboutRain(dry)).toBe(false);
    expect(sceneAir(scene([dry, cloud]), false)).toBe("rain");
    expect(sceneAir(scene([dry, hospital]), true)).toBe("dust");
    expect(clipRainy([scene([dry]), scene([hospital, umbrella])])).toBe(true);
    expect(clipRainy([scene([dry]), scene([hospital])])).toBe(false);
  });

  it("a cloud's flash fades toward its band's foot, no hard edge", () => {
    for (const look of ["white", "dark"] as const) {
      const html = renderToStaticMarkup(stageBody(scene([cloud]), ctx("portrait", { dur: 4, look, air: "rain" }), 0.5 * 4));
      const flash = /<rect data-flash="frame"[^>]*>/.exec(html);
      expect(flash, look).not.toBeNull();
      expect(flash![0], look).toMatch(/fill="url\(#stShotFlash\)"/);
      expect(html, look).toMatch(/<linearGradient id="stShotFlash"[^>]*>.*stop-opacity="0"/);
    }
  });

  it("only the rain shots draw rain", () => {
    const sc = scene([dry, cloud]);
    const drops = (t: number) => (renderToStaticMarkup(stageBody(sc, ctx("portrait", { dur: 8, clipT: t, air: sceneAir(sc, false) }), t)).match(/<line /g) ?? []).length;
    expect(drops(2)).toBe(0);
    expect(drops(6)).toBeGreaterThan(20);
  });

  it("a cloud shot plays the storm loop and thunder at its strike, on the shot's own clock", () => {
    const s = stageSounds(input([scene([dry, cloud, hospital])]), PLAN, 13);
    // the scene's 6 s in three shots of 2 s: the cloud from 2 to 4, the hospital from 4 to 6
    expect(s.loops.find((l) => l.file === TROUBLE_LOOP.storm)).toMatchObject({ from: 2, to: 4 });
    expect(s.loops.find((l) => l.file === TROUBLE_LOOP.hospital)).toMatchObject({ from: 4, to: 6 });
    const thunder = s.cues.filter((c) => c.file === THUNDER.file);
    expect(thunder).toHaveLength(1);
    expect(thunder[0].at).toBeCloseTo(2 + ((SHOT_BEATS.strike[0] + SHOT_BEATS.strike[1]) / 2) * 2, 3);
    // the cloud's shot rains; the agent's card after it rains too, the clip having rain
    expect(s.rain[0]).toMatchObject({ file: RAIN, from: 2, to: 4 });
    expect(s.rain.slice(1).every((r) => r.from >= 5.5)).toBe(true);
  });

  it("a hospital shot plays the monitor loop; an umbrella or a shield chimes as it arrives; bills rustle and a closed sign blows", () => {
    const s = stageSounds(input([scene([hospital]), scene([umbrella, { ...dry, props: [{ kind: "shield", word: "โล่" }] }]), scene([{ ...dry, props: [{ kind: "bill" }, { kind: "closed" }] }])]), PLAN, 13);
    expect(s.loops).toEqual(expect.arrayContaining([
      expect.objectContaining({ file: TROUBLE_LOOP.hospital, from: 0, to: 6 }),
      expect.objectContaining({ file: TROUBLE_LOOP.bills, from: 9, to: 13 }),
      expect.objectContaining({ file: TROUBLE_LOOP.closed, from: 9, to: 13 }),
    ]));
    const chimes = s.cues.filter((c) => c.file === CHIME.file).map((c) => c.at);
    expect(chimes[0]).toBeCloseTo(5.5 + PROP_IN.umbrella[0] * 2, 3);
    expect(chimes[1]).toBeCloseTo(7.5 + PROP_IN.shield[0] * 2, 3);
    // the umbrella's rain over its own shot only
    expect(s.rain).toEqual([expect.objectContaining({ from: 5.5, to: 7.5 })]);
  });

  it("a sound that starts or ends at a cut inside a scene comes and goes with the cut's fade", () => {
    const s = stageSounds(input([scene([dry, cloud, hospital])]), PLAN, 13);
    const storm = s.loops.find((l) => l.file === TROUBLE_LOOP.storm)!;
    const v = (T: number) => spanVolume("loop", T, storm, PLAN, 13);
    expect(v(2)).toBe(0);
    expect(v(2 + SHOT_BEATS.fadeSec)).toBeGreaterThan(0);
    expect(v(3)).toBeGreaterThan(0);
    expect(v(4)).toBe(0);
    expect(v(4 - SHOT_BEATS.fadeSec)).toBeGreaterThan(0);
  });

  it("a sound's cut fade is capped as the picture's is: at half the shot beside the cut, not half the sound's own span", () => {
    // a 1.2 s scene of three 0.4 s shots: the storm over the first two (3.5 → 4.3), the hospital the third. The picture's
    // cut at 4.3 fades over min(fadeSec, 0.2) = 0.2 s either side (shots.tsx sceneShotAt), so the storm is full 0.2 s before it
    const plan = [{ start: 0, dur: 4, voiceSec: 3 }, { start: 3.5, dur: 1.2, voiceSec: 1 }, { start: 4.2, dur: 4, voiceSec: 3 }];
    const s = stageSounds(input([scene([dry]), scene([cloud, cloud, hospital])]), plan, 8.2);
    const storm = s.loops.find((l) => l.file === TROUBLE_LOOP.storm)!;
    expect(storm).toMatchObject({ from: 3.5, to: 4.3 });
    const sc = scene([cloud, cloud, hospital]);
    const cut = 0.2;
    expect(sceneShotAt(sc, 1.2, 0.8 - cut).fade).toBeCloseTo(1, 6);
    expect(spanVolume("loop", 4.3 - cut, storm, plan, 8.2)).toBeCloseTo(stageVolume("loop", 4.3 - cut, plan, 8.2), 6);
    expect(spanVolume("loop", 4.3 - cut / 2, storm, plan, 8.2)).toBeCloseTo(stageVolume("loop", 4.3 - cut / 2, plan, 8.2) * sceneShotAt(sc, 1.2, 0.8 - cut / 2).fade, 6);
    // a storm from the first cut (3.9) to the scene's end rises as its picture does
    const late = stageSounds(input([scene([dry]), scene([hospital, cloud, cloud])]), plan, 8.2).loops.find((l) => l.file === TROUBLE_LOOP.storm)!;
    expect(late).toMatchObject({ from: 3.9, to: 4.7 });
    expect(spanVolume("loop", 3.9 + cut / 2, late, plan, 8.2)).toBeCloseTo(stageVolume("loop", 3.9 + cut / 2, plan, 8.2) * sceneShotAt(sc, 1.2, 0.4 + cut / 2).fade, 6);
    expect(spanVolume("loop", 3.9 + cut, late, plan, 8.2)).toBeCloseTo(stageVolume("loop", 3.9 + cut, plan, 8.2), 6);
  });

  it("a special scene sounds as before", () => {
    const s = stageSounds(input([{ voice: "ก", screen: "ก", picture: "", stage: { kind: "alone", who: "ก", trouble: "hospital", troubleWord: "นอน" } }]), PLAN, 13);
    expect(s.loops).toEqual([{ file: "st-monitor", from: 0, to: 6 }]);
  });
});

/* ---- the bill papers' rectangles on the sheet, with their transforms ---- */
type RectBox = { x0: number; y0: number; x1: number; y1: number; at: number };
/** every bill paper (the falling 36 × 22 ones and the hospital bill's 68 × 88) as the box it covers on the sheet, and where in the markup it is */
function billRects(html: string): RectBox[] {
  const start = html.indexOf('viewBox="0 0 540 600"');
  const body = html.slice(start);
  const stack: M[] = [ID];
  const out: RectBox[] = [];
  const re = /<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g;
  for (const hit of body.matchAll(re)) {
    const [, close, tag, attrs, self] = hit;
    if (close) {
      stack.pop();
      continue;
    }
    const tr = /transform="([^"]*)"/.exec(attrs);
    const m = tr ? mul(stack[stack.length - 1], parseTransform(tr[1])) : stack[stack.length - 1];
    if (tag === "rect" && /width="(36|68)" height="(22|88)"/.test(attrs)) {
      const num = (k: string) => Number(new RegExp(` ${k}="([^"]*)"`).exec(attrs)![1]);
      const [x, y, w, h] = [num("x"), num("y"), num("width"), num("height")];
      const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([px, py]) => [m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]]);
      out.push({ x0: Math.min(...corners.map((c) => c[0])), y0: Math.min(...corners.map((c) => c[1])), x1: Math.max(...corners.map((c) => c[0])), y1: Math.max(...corners.map((c) => c[1])), at: start + (hit.index ?? 0) });
    }
    if (!self) stack.push(m);
  }
  return out;
}
const meets = (a: { x0: number; y0: number; x1: number; y1: number }, b: { x0: number; y0: number; x1: number; y1: number }) =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe("the bills never cover the big number (controller ruling, 2026-11-30)", () => {
  const VALUE = 500000;
  const cases: { s: ActShot; name: string }[] = [];
  for (const place of STAGE_PLACES) {
    for (const camera of ["wide", "zoomIn", "zoomOut", "follow"] as const) {
      for (const order of [0, 1]) {
        const props: StageProp[] = [{ kind: "bill" }, { kind: "number", value: VALUE, unit: "บาท" }];
        if (order) props.reverse();
        cases.push({ name: `${place} ${camera} ${props.map((p) => p.kind).join("+")}`, s: { place, cast: [{ action: place === "hospital" ? "lie" : "sad" }], props, camera, words: ["", "ค่าผ่าตัดหัวใจ"] } });
      }
    }
  }
  // the white sample's hospital shot, and two actors with the longest words
  cases.push({ name: "two actors", s: shot(3, "wide", { props: [{ kind: "bill" }, PROP.number] }) });

  it("no bill paper meets the number's headline or its unit, and the number is drawn over the bills, in every size and look, through the shot", () => {
    for (const { s, name } of cases) {
      const num = s.props.find((p) => p.kind === "number")!;
      for (const size of SIZES) {
        for (const look of ["white", "dark"] as const) {
          for (const u of [0.05, 0.2, 0.35, 0.5, 0.62, 0.75, 0.88, 0.97]) {
            const html = draw(s, size, u, look);
            const at = `${name} ${size} ${look} u${u}`;
            const words = sheetWords(html).filter((w) => /^[\d,]+$/.test(w.text) || w.text === num.unit);
            expect(words.length, at).toBeGreaterThan(0);
            const papers = billRects(html);
            expect(papers.length, at).toBeGreaterThan(0);
            for (const w of words) for (const r of papers) expect(meets(w, r), `${at}: a bill on ${w.text}`).toBe(false);
            // drawn after every paper: on top
            const figure = words.find((w) => /^[\d,]+$/.test(w.text))!.text;
            expect(html.indexOf(`>${figure}<`), at).toBeGreaterThan(Math.max(...papers.map((r) => r.at)));
          }
        }
      }
    }
  });
});

describe("one count for round 1 and the number prop", () => {
  it("counts ten thousand and more in whole thousands, smaller values in whole numbers, the value exactly at the end", () => {
    expect(countShown(500000, 0.4321)).toBe(216000);
    expect(countShown(1234567, 0.5) % 1000).toBe(0);
    expect(countShown(9999, 0.5)).toBe(5000);
    expect(countShown(1200, 0.33)).toBe(396);
    expect(countShown(1234567, 1)).toBe(1234567);
    for (const p of [0.1, 0.3, 0.6, 0.9]) {
      expect(countAt(500000, p) % 1000, `p${p}`).toBe(0);
      expect(Number.isInteger(countAt(4321, p)), `p${p}`).toBe(true);
    }
    expect(countAt(1234567, 1)).toBe(1234567);
  });
});

function scene(shots: ActShot[]): PromptScene {
  return { voice: "ทดสอบ เสียง", screen: "คำบนจอ", picture: "", shots };
}
