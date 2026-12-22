import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { STORY_CLIP_COLORS as C } from "@/lib/card-theme";
import { stageBody, type StageCtx } from "@/lib/prompt-story/stage/layouts";
import { StageSubtitle, stageContact, stagePill } from "@/lib/prompt-story/stage/chrome";
import { SMALL_PRINT } from "@/lib/prompt-story/motion/chrome";
import { sheetBox, subBox } from "@/lib/prompt-story/stage/sheet";
import { stageJoin, stageLayer } from "@/lib/prompt-story/stage/clip";
import { clipRainy, sceneAir } from "@/lib/prompt-story/stage/air";
import { letters } from "@/lib/prompt-story/motion/fit";
import { STAGE_HELPS, STAGE_TROUBLES, type PromptScene, type StageLayout } from "@/lib/prompt-story/types";
import type { StoryContext } from "@/lib/quote-video/story-motion";
import { LEAD, SIZES, wordTimes, XFADE, type VideoSize } from "@/lib/quote-video/timeline";
import { VIDEO_WORDS } from "@/lib/quote-video/video-words";

/**
 * ละครตัวเส้น's scenes drawn as functions of scene time (owner, 2026-11-29, mockup v2), in round 1's dark look, which
 * these were written for (no look is white since round 2; stage-palette.test.tsx draws the white look)
 */
const SIZE_LIST: VideoSize[] = ["portrait", "square", "landscape"];
const DUR = 6;
const LAYOUTS: Record<StageLayout["kind"], { m: StageLayout; words: string[] }> = {
  hook: { m: { kind: "hook", lines: ["ป่วยเหมือนกัน", "ทำไมร้านไปต่อไม่เท่ากัน?"] }, words: ["ป่วยเหมือนกัน", "ทำไมร้านไปต่อไม่เท่ากัน?"] },
  split: {
    m: { kind: "split", bad: "ไม่มีประกันสุขภาพ", good: "มีประกันสุขภาพ", trouble: "storm", troubleWord: "ป่วยหนัก", help: "umbrella", helpWord: "ประกันสุขภาพ" },
    words: ["ไม่มีประกันสุขภาพ", "มีประกันสุขภาพ", "ป่วยหนัก", "ประกันสุขภาพ"],
  },
  number: { m: { kind: "number", value: 500000, unit: "บาท", tag: "ค่าผ่าตัดหัวใจ", who: "ไม่มีประกันสุขภาพ", trouble: "bills" }, words: ["ค่าผ่าตัดหัวใจ", "บาท", "ไม่มีประกันสุขภาพ", "500,000"] },
  rescue: {
    m: { kind: "rescue", who: "มีประกันสุขภาพ", help: "shop", helpWord: "ร้านยังเปิด", ticks: ["ค่ารักษา ประกันจ่าย", "ร้านเปิดต่อได้"] },
    words: ["มีประกันสุขภาพ", "ร้านยังเปิด", "ค่ารักษา ประกันจ่าย", "ร้านเปิดต่อได้"],
  },
  alone: { m: { kind: "alone", who: "คนหาเงินคนเดียว", trouble: "hospital", troubleWord: "นอนโรงพยาบาล" }, words: ["คนหาเงินคนเดียว", "นอนโรงพยาบาล"] },
  end: { m: { kind: "end", lines: ["เพราะ", "ร่ม", "ต้องกาง ก่อนป่วย"] }, words: ["เพราะ", "ร่ม", "ต้องกาง ก่อนป่วย"] },
};
const scene = (m: StageLayout | undefined, extra: Partial<PromptScene> = {}): PromptScene => ({ voice: "ทดสอบ เสียง", screen: "คำบนจอ", picture: "", ...(m ? { stage: m } : {}), ...extra });
const ctx = (size: VideoSize, extra: Partial<StageCtx> = {}): StageCtx => ({ size, dur: DUR, figure: null, look: "dark", ...extra });
const body = (m: StageLayout, size: VideoSize, t: number, extra: Partial<StageCtx> = {}) => renderToStaticMarkup(stageBody(scene(m), ctx(size, extra), t));
const pure = (html: string) => {
  expect(html).not.toContain("NaN");
  expect(html).not.toContain("Infinity");
  expect(html).not.toMatch(/animation|transition/);
};
/** an svg word's type size (Words writes font-size before its text) */
const svgFont = (html: string, text: string) => Number(new RegExp(`font-size="(\\d+(?:\\.\\d+)?)"[^>]*>${text}<`).exec(html)?.[1] ?? NaN);
/** an html word's type size (the nearest font-size before it) */
const htmlFont = (html: string, text: string) => Number(new RegExp(`font-size:(\\d+(?:\\.\\d+)?)px[^"]*"[^>]*>(?:<[^>]*>)*${text}<`).exec(html)?.[1] ?? NaN);
/** base letters only (no Thai marks), so the longest words are exactly at their limits */
const ALPHA = "กขคงจฉชซฌญฎฏฐฑฒณดตถทธนบปผฝพฟภมยรลวศษสหฬอฮ";
const long = (n: number) => ALPHA.slice(0, n);
const fits = (html: string, text: string, box: number, at: string) => {
  const fs = svgFont(html, text);
  expect(fs, at).toBeGreaterThan(0);
  expect(letters(text) * fs * 0.6, at).toBeLessThanOrEqual(box);
};

describe("every stage kind draws its words", () => {
  for (const [kind, { m, words }] of Object.entries(LAYOUTS)) {
    it(`${kind} shows every word, in Kanit, in all three sizes`, () => {
      for (const size of SIZE_LIST) {
        const html = body(m, size, DUR - 0.3);
        for (const w of words) expect(html, `${kind} ${size} ${w}`).toContain(`>${w}<`);
        expect(html).toContain("Kanit");
        expect(html).toContain('viewBox="0 0 540 600"');
        pure(html);
        for (const t of [0, 0.2 * DUR, 0.4 * DUR, 0.6 * DUR, DUR]) pure(body(m, size, t));
      }
    });
  }

  it("every trouble and every help draws in split, alone, number and rescue", () => {
    for (const trouble of STAGE_TROUBLES) {
      for (const help of STAGE_HELPS) {
        const ms: StageLayout[] = [
          { kind: "split", bad: "ก", good: "ข", trouble, troubleWord: "เรื่องร้าย", help, helpWord: "ของช่วย" },
          { kind: "alone", who: "ก", trouble, troubleWord: "เรื่องร้าย" },
          { kind: "number", value: 1200, unit: "บาท", tag: "ค่า", who: "ก", trouble },
          { kind: "rescue", who: "ข", help, helpWord: "ของช่วย", ticks: ["หนึ่ง", "สอง"] },
        ];
        for (const m of ms) {
          const html = body(m, "portrait", DUR - 0.3);
          pure(html);
          if (m.kind === "split" || m.kind === "alone") expect(html, `${m.kind} ${trouble}`).toContain(">เรื่องร้าย<");
          if (m.kind === "split" || m.kind === "rescue") expect(html, `${m.kind} ${help}`).toContain(">ของช่วย<");
        }
      }
    }
  });

  it("a scene with no stage draws its screen words as a hook", () => {
    const html = renderToStaticMarkup(stageBody(scene(undefined, { screen: "ป่วยทีเดียว ค่ารักษาเท่าไหร่" }), ctx("portrait"), DUR - 0.3));
    // longer than the big line: split at its space (types.ts plainStage)
    expect(html).toContain(">ป่วยทีเดียว<");
    expect(html).toContain(">ค่ารักษาเท่าไหร่<");
  });
});

describe("the stage's clock", () => {
  const number = LAYOUTS.number.m;
  it("counts the number up from 0 to its value", () => {
    expect(body(number, "portrait", 0)).toContain(">0<");
    expect(body(number, "portrait", 0)).not.toContain(">500,000<");
    expect(body(number, "portrait", DUR)).toContain(">500,000<");
  });

  it("brings the help only after the trouble in a split", () => {
    const split = LAYOUTS.split.m;
    expect(body(split, "portrait", 0.1 * DUR)).not.toContain(">ประกันสุขภาพ<");
    expect(body(split, "portrait", 0.1 * DUR)).not.toContain(">ป่วยหนัก<");
    expect(body(split, "portrait", 0.9 * DUR)).toContain(">ประกันสุขภาพ<");
  });

  it("ticks a rescue's two lines in turn", () => {
    const rescue = LAYOUTS.rescue.m;
    expect(body(rescue, "portrait", 0.2 * DUR)).not.toContain(">ค่ารักษา ประกันจ่าย<");
    const mid = body(rescue, "portrait", 0.4 * DUR);
    expect(mid).toContain(">ค่ารักษา ประกันจ่าย<");
    expect(mid).not.toContain(">ร้านเปิดต่อได้<");
  });

  it("is a pure function of time: the same t draws the same markup", () => {
    for (const { m } of Object.values(LAYOUTS)) expect(body(m, "square", 2.3)).toBe(body(m, "square", 2.3));
  });
});

describe("the longest words stay inside their boxes", () => {
  const L = { line: long(22), pill: long(16), word: long(12), tag: long(22), unit: long(10), tick: long(24), endSmall: long(10), endBig: long(8), endBottom: long(26) };
  it("at every size", () => {
    for (const size of SIZE_LIST) {
      const hook = body({ kind: "hook", lines: [L.line, L.line.slice(1) + "ฮ"] }, size, DUR - 0.3);
      fits(hook, L.line, 440, `hook small ${size}`);
      fits(hook, L.line.slice(1) + "ฮ", 490, `hook big ${size}`);
      const split = body({ kind: "split", bad: L.pill, good: L.pill.slice(1) + "ฮ", trouble: "storm", troubleWord: L.word, help: "umbrella", helpWord: L.word.slice(1) + "ฮ" }, size, DUR - 0.3);
      fits(split, L.pill, 16 * 12 + 10, `split bad ${size}`);
      fits(split, L.pill.slice(1) + "ฮ", 16 * 12 + 10, `split good ${size}`);
      fits(split, L.word, 170, `split trouble word ${size}`);
      fits(split, L.word.slice(1) + "ฮ", 170, `split help word ${size}`);
      const number = body({ kind: "number", value: 12345678, unit: L.unit, tag: L.tag, who: L.pill, trouble: "fire" }, size, DUR);
      fits(number, L.tag, 280, `number tag ${size}`);
      fits(number, L.unit, 280, `number unit ${size}`);
      fits(number, "12,345,678", 300, `number value ${size}`);
      const rescue = body({ kind: "rescue", who: L.pill, help: "ring", helpWord: L.word, ticks: [L.tick, L.tick.slice(1) + "ฮ"] }, size, DUR - 0.3);
      fits(rescue, L.tick, 380, `rescue tick ${size}`);
      fits(rescue, L.word, 170, `rescue help word ${size}`);
      const end = body({ kind: "end", lines: [L.endSmall, L.endBig, L.endBottom] }, size, DUR - 0.3);
      fits(end, L.endSmall, 470, `end small ${size}`);
      fits(end, L.endBig, 440, `end big ${size}`);
      fits(end, L.endBottom, 470, `end bottom ${size}`);
    }
  });

  it("the agent's pill fits the frame's width, name only without a LINE", () => {
    for (const size of SIZE_LIST) {
      const name = long(30);
      const html = renderToStaticMarkup(stagePill({ contact: { name, phone: "081", line: "@abcdefghijkl" }, size }));
      const text = `${name} · LINE @abcdefghijkl`;
      expect(html).toContain(text);
      const fs = htmlFont(html, text);
      expect(fs).toBeGreaterThan(0);
      expect([...text].length * fs * 0.6).toBeLessThanOrEqual(SIZES[size].w - 120);
      expect(renderToStaticMarkup(stagePill({ contact: { name: "ก", phone: "081" }, size }))).not.toContain("LINE");
    }
  });
});

describe("the figure card", () => {
  const lines = [{ text: "หญิง 35 ปี · ทุน 1 ล้าน", big: true }, { text: "เบี้ยปีละ 25,000 บาท" }, { text: "Life Protect ชำระเบี้ย 20 ปี" }];
  it("draws the three figure lines, the big one in gold, in place of the layout", () => {
    for (const size of SIZE_LIST) {
      const html = renderToStaticMarkup(stageBody(scene(LAYOUTS.alone.m, { showFigure: true }), ctx(size, { figure: lines }), DUR - 0.3));
      for (const l of lines) expect(html).toContain(`>${l.text}<`);
      expect(html).toMatch(/fill="url\(#stGoldGrad\)"[^>]*>หญิง 35 ปี · ทุน 1 ล้าน</);
      expect(html).not.toContain(">นอนโรงพยาบาล<");
      pure(html);
    }
  });
  it("draws the layout when there is no figure", () => {
    const html = renderToStaticMarkup(stageBody(scene(LAYOUTS.alone.m, { showFigure: true }), ctx("portrait"), DUR - 0.3));
    expect(html).toContain(">นอนโรงพยาบาล<");
  });
});

describe("the subtitle, the pill and the agent's card", () => {
  const words = "ถ้ามีประกันสุขภาพ ค่ารักษา ประกันจ่าย เงินทุนร้าน ยังอยู่".split(" ");
  const voiceSec = 4;
  it("marks the word being spoken in gold", () => {
    const times = wordTimes(words.join(" "), voiceSec, LEAD);
    for (const size of SIZE_LIST) {
      const t = (times[2].from + times[2].to) / 2;
      const html = renderToStaticMarkup(<StageSubtitle words={words} voiceSec={voiceSec} size={size} t={t} look="dark" />);
      expect(html).toMatch(new RegExp(`color:${C.stGoldTop}[^>]*>${words[2]}<`));
      expect(html).toContain("rgba(255,255,255,0.08)");
      expect(html).toContain("font-family:Kanit");
      expect(html).toContain("font-weight:500");
      // held by its foot: a one-line pill's top at subBox's top, so a wrapped piece grows upward
      const { top, fs } = subBox(size);
      expect(html).toContain(`bottom:${Math.round((SIZES[size].h - top - 1.75 * fs) * 100) / 100}px`);
      expect(html).not.toMatch(/^<div style="[^"]*top:/);
      pure(html);
    }
  });

  const CONTACT = { name: "ภีรพัฒน์ ตัวอย่าง", phone: "081-234-5678", line: "@unitclub" };
  const c = (size: VideoSize): StoryContext => ({
    input: {} as StoryContext["input"], size, customer: "", narrator: "F", contact: CONTACT, crowd: [], faces: {}, words, voiceSec,
  });

  it("closes on the agent's card: name, phone, LINE, both lines, small print, footer; no pill", () => {
    for (const size of SIZE_LIST) {
      const html = renderToStaticMarkup(stageLayer({ scene: null, c: c(size), t: 3, dur: 5, figure: null, rainy: true, look: "dark" }));
      expect(html).toContain(CONTACT.name);
      expect(html).toContain(`LINE ${CONTACT.line}`);
      expect(html).toContain(CONTACT.phone);
      expect(html).toContain(VIDEO_WORDS.th.contactMore);
      for (const l of VIDEO_WORDS.th.contactLines("F")) expect(html).toContain(l);
      for (const l of SMALL_PRINT) expect(html).toContain(`>${l}<`);
      // no credit set: the foot is bare, and the site's line is gone for good (owner, 2026-12-21)
      expect(html).not.toContain("advisortool");
      expect(html).not.toContain(" · LINE");
      expect(html).toContain(C.stGround);
      pure(html);
    }
    const forCustomer = renderToStaticMarkup(stageContact({ contact: { name: "ก", phone: "081" }, customer: "สมชาย", narrator: "M", size: "portrait", t: 3, look: "dark" }));
    expect(forCustomer).toContain(VIDEO_WORDS.th.contactFor("สมชาย"));
    expect(forCustomer).toContain(VIDEO_WORDS.th.contactLines("M")[1]);
    expect(forCustomer).toContain(">ก<");
    const photo = renderToStaticMarkup(stageContact({ contact: { name: "ก", phone: "081", photo: "data:image/png;base64,AA" }, customer: "", narrator: "F", size: "square", t: 3, look: "dark" }));
    expect(photo).toContain('src="data:image/png;base64,AA"');
  });

  it("a scene's layer has its body, its subtitle and the pill", () => {
    for (const size of SIZE_LIST) {
      const html = renderToStaticMarkup(stageLayer({ scene: scene(LAYOUTS.end.m), c: c(size), t: 4.5, dur: 5, figure: null, rainy: true, look: "dark" }));
      expect(html).toContain(">ร่ม<");
      expect(html).toContain(`${CONTACT.name} · LINE ${CONTACT.line}`);
      expect(html).toContain(`>${words[words.length - 1]}<`);
      pure(html);
    }
  });
});

describe("a join between two stage scenes", () => {
  it("passes through black: the outgoing out over the first half of XFADE, the incoming in over the second", () => {
    expect(stageJoin(1, 0, 10).opacity).toBe(0);
    expect(stageJoin(1, XFADE / 2, 10).opacity).toBe(0);
    expect(stageJoin(1, XFADE * 0.75, 10).opacity).toBe(0.5);
    expect(stageJoin(1, XFADE, 10).opacity).toBe(1);
    expect(stageJoin(0, 0, 0).opacity).toBe(1);
    expect(stageJoin(0, 4, 4, 4).opacity).toBe(1);
    expect(stageJoin(0, 4 + XFADE / 4, 4 + XFADE / 4, 4).opacity).toBe(0.5);
    expect(stageJoin(0, 4 + XFADE / 2, 4 + XFADE / 2, 4).opacity).toBe(0);
    // at no moment of the join are both scenes partly up
    for (let k = 0; k <= 10; k++) {
      const T = 4 + (XFADE * k) / 10;
      expect(Math.min(stageJoin(0, T, T, 4).opacity as number, stageJoin(1, T - 4, T).opacity as number)).toBe(0);
    }
  });
});

describe("ตัวเลขใหญ่ with each trouble", () => {
  /** the trouble here has no word: no empty label, and the bills no blank big bill */
  for (const trouble of STAGE_TROUBLES) {
    it(`${trouble}: no word card, the column and the pill untouched`, () => {
      for (const size of SIZE_LIST) {
        const html = body({ kind: "number", value: 500000, unit: "บาท", tag: "ค่าผ่าตัดหัวใจ", who: "ไม่มีประกันสุขภาพ", trouble }, size, DUR - 0.3);
        expect(html, `${trouble} ${size}`).not.toMatch(/<text[^>]*><\/text>/);
        expect(html).not.toContain('width="156"');
        for (const w of ["ค่าผ่าตัดหัวใจ", "บาท", "ไม่มีประกันสุขภาพ", "500,000"]) expect(html).toContain(`>${w}<`);
        pure(html);
      }
    });
  }
  it("the storm cloud hangs over the figure, under the who-pill and left of the number's column", () => {
    const html = body({ kind: "number", value: 500000, unit: "บาท", tag: "ค่าผ่าตัดหัวใจ", who: "ไม่มีประกันสุขภาพ", trouble: "storm" }, "portrait", DUR - 0.3);
    const puffs = [...html.matchAll(/<circle cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/g)].map((m) => m.slice(1).map(Number));
    expect(puffs.length).toBeGreaterThanOrEqual(5);
    for (const [cx, cy, r] of puffs.slice(0, 5)) {
      expect(cy - r).toBeGreaterThan(115 + 33 + 17); // the who-pill's foot
      expect(cx + r).toBeLessThan(380 - 150); // the column's left edge
      expect(cx - r).toBeGreaterThanOrEqual(0);
    }
  });
  it("counts in whole thousands while it runs, landing on the value itself", () => {
    const value = 512345;
    const m: StageLayout = { kind: "number", value, unit: "บาท", tag: "ค่า", who: "ก", trouble: "bills" };
    const counts = [0.15, 0.2, 0.25, 0.3].map((k) => Number(/>([\d,]+)<\/text>/.exec(body(m, "portrait", k * DUR))![1].replace(/,/g, "")));
    for (const c of counts) {
      expect(c % 1000).toBe(0);
      expect(c).toBeLessThanOrEqual(value);
    }
    expect(body(m, "portrait", DUR)).toContain(">512,345<");
    const small: StageLayout = { ...m, value: 1234 } as StageLayout;
    expect(body(small, "portrait", DUR)).toContain(">1,234<");
  });
});

describe("the clip's heading", () => {
  const heading: [string, string] = ["ป่วยเหมือนกัน", "ทำไมร้านไปต่อไม่เท่ากัน?"];
  it("every scene but the hook and the end carries the opening hook lines at the top", () => {
    for (const [kind, { m }] of Object.entries(LAYOUTS)) {
      for (const size of SIZE_LIST) {
        const html = body(m, size, DUR - 0.3, { heading: ["บรรทัดเล็กหัว", "คำถามใหญ่หัว"] });
        const own = kind === "hook" || kind === "end";
        expect(html.includes(">คำถามใหญ่หัว<"), `${kind} ${size}`).toBe(!own);
        expect(html.includes(">บรรทัดเล็กหัว<"), `${kind} ${size}`).toBe(!own);
        if (!own) expect(svgFont(html, "คำถามใหญ่หัว")).toBeGreaterThan(0);
      }
    }
    const fig = renderToStaticMarkup(stageBody(scene(LAYOUTS.alone.m, { showFigure: true }), ctx("portrait", { heading, figure: [{ text: "ก", big: true }] }), 3));
    expect(fig).toContain(`>${heading[1]}<`);
  });
  it("the heading is drawn whole from the start, a small line may be empty", () => {
    const html = body(LAYOUTS.split.m, "square", 0, { heading: ["", heading[1]] });
    expect(html).toMatch(new RegExp(`y="72"[^>]*>${heading[1].replace("?", "\\?")}<`));
    expect(html).not.toMatch(/<text[^>]*><\/text>/);
  });
});

describe("the frame behind the sheet", () => {
  const frame = (html: string) => /<svg[^>]*>[\s\S]*?<\/svg>/.exec(html)![0];
  it("the rain falls by the clip's time when given, so it runs on across a join", () => {
    const end = LAYOUTS.end.m;
    expect(frame(body(end, "portrait", 1, { clipT: 10 }))).toBe(frame(body(end, "portrait", 2, { clipT: 10 })));
    expect(frame(body(end, "portrait", 1))).not.toBe(frame(body(end, "portrait", 2)));
  });
  it("the split's divider spans the frame, and a storm lights the sky edge to edge with no seam at the sheet", () => {
    for (const size of SIZE_LIST) {
      const b = sheetBox(size);
      const x0 = -b.x / b.scale;
      const vw = SIZES[size].w / b.scale;
      for (const m of [LAYOUTS.split.m, { kind: "alone", who: "ก", trouble: "storm", troubleWord: "ป่วยหนัก" } as StageLayout]) {
        const html = body(m, size, (m.kind === "split" ? 0.43 : 0.5) * DUR);
        if (m.kind === "split") {
          const divider = /<rect x="([^"]+)" y="351" width="([^"]+)" height="2"/.exec(frame(html));
          expect(divider, size).not.toBeNull();
          expect(Number(divider![1])).toBeCloseTo(x0, 1);
          expect(Number(divider![2])).toBeCloseTo(vw, 1);
        }
        const sky = /<rect data-flash="frame" x="([^"]+)" y="[^"]+" width="([^"]+)"/.exec(frame(html));
        expect(sky, `${m.kind} ${size}`).not.toBeNull();
        expect(Number(sky![1])).toBeCloseTo(x0, 1);
        expect(Number(sky![2])).toBeCloseTo(vw, 1);
        // the sheet lights no sky of its own over it
        expect(html).not.toContain('data-flash="1"');
      }
    }
  });
});

/**
 * the look's air (owner chose ข, 2026-11-30): rain in a scene about rain (a storm trouble or an umbrella help), and in
 * the hook, the end and the agent's card of a clip that has one; slow dust motes in the light everywhere else
 */
describe("the air: rain or dust", () => {
  const frame = (html: string) => /<svg[^>]*>[\s\S]*?<\/svg>/.exec(html)![0];
  const HOSPITAL: StageLayout = { kind: "alone", who: "ก", trouble: "hospital", troubleWord: "นอน รพ." };
  const FIRE: StageLayout = { kind: "split", bad: "ก", good: "ข", trouble: "fire", troubleWord: "ไฟ", help: "shield", helpWord: "โล่" };
  const UMBRELLA_RESCUE: StageLayout = { kind: "rescue", who: "ข", help: "umbrella", helpWord: "ร่ม", ticks: ["หนึ่ง", "สอง"] };
  const drops = (html: string) => (frame(html).match(/<line /g) ?? []).length;
  // the motes lie over the sheet, in their own frame-wide svg
  const motes = (html: string) => [...html.matchAll(/<circle data-mote="1"[^>]*opacity="([^"]+)"/g)].map((m) => Number(m[1]));
  const moteSvg = (html: string) => /<svg[^>]*>(?:(?!<\/svg>)[\s\S])*data-mote[\s\S]*?<\/svg>/.exec(html)?.[0] ?? "";

  it("a scene is about rain when its trouble is the storm or its help the umbrella; hook, end and the card follow the clip", () => {
    expect(sceneAir(scene(LAYOUTS.split.m), false)).toBe("rain");
    expect(sceneAir(scene(UMBRELLA_RESCUE), false)).toBe("rain");
    expect(sceneAir(scene({ kind: "number", value: 1, unit: "บาท", tag: "ก", who: "ข", trouble: "storm" }), false)).toBe("rain");
    for (const m of [HOSPITAL, FIRE, LAYOUTS.number.m, LAYOUTS.rescue.m]) {
      expect(sceneAir(scene(m), true), m.kind).toBe("dust");
      expect(sceneAir(scene(m), false), m.kind).toBe("dust");
    }
    for (const m of [LAYOUTS.hook.m, LAYOUTS.end.m]) {
      expect(sceneAir(scene(m), true)).toBe("rain");
      expect(sceneAir(scene(m), false)).toBe("dust");
    }
    // a scene with no layout is drawn as a hook; the agent's card closes the clip
    expect(sceneAir(scene(undefined), true)).toBe("rain");
    expect(sceneAir(null, true)).toBe("rain");
    expect(sceneAir(null, false)).toBe("dust");
    expect(clipRainy([scene(HOSPITAL), scene(LAYOUTS.split.m)])).toBe(true);
    expect(clipRainy([scene(HOSPITAL), scene(UMBRELLA_RESCUE)])).toBe(true);
    expect(clipRainy([scene(HOSPITAL), scene(FIRE), scene(LAYOUTS.end.m)])).toBe(false);
  });

  it("rain is the default; dust draws motes and no drops, in every size", () => {
    for (const size of SIZE_LIST) {
      const rain = body(HOSPITAL, size, 3, { clipT: 7 });
      expect(drops(rain), size).toBeGreaterThan(10);
      expect(motes(rain)).toHaveLength(0);
      const dust = body(HOSPITAL, size, 3, { clipT: 7, air: "dust" });
      expect(drops(dust), size).toBe(0);
      expect(motes(dust).length, size).toBeGreaterThan(20);
      expect(dust).not.toContain(C.stRain);
      pure(dust);
    }
  });

  it("the motes are brighter in the cone than out of it, and drift by the clip's time", () => {
    const dust = body(HOSPITAL, "portrait", 3, { clipT: 7, air: "dust" });
    const o = motes(dust);
    expect(Math.max(...o)).toBeGreaterThan(3 * Math.min(...o));
    expect(Math.min(...o)).toBeGreaterThan(0);
    expect(moteSvg(body(HOSPITAL, "portrait", 1, { clipT: 10, air: "dust" }))).toBe(moteSvg(body(HOSPITAL, "portrait", 2, { clipT: 10, air: "dust" })));
    expect(moteSvg(body(HOSPITAL, "portrait", 3, { clipT: 7, air: "dust" }))).not.toBe(moteSvg(body(HOSPITAL, "portrait", 3, { clipT: 9, air: "dust" })));
    // over the sheet, so the cone does not cover the motes that shine in it
    expect(dust.indexOf("data-mote")).toBeGreaterThan(dust.indexOf('viewBox="0 0 540 600"'));
  });

  it("the split's divider still spans the frame in dust", () => {
    expect(frame(body(FIRE, "landscape", 3, { air: "dust" }))).toMatch(/<rect x="[^"]+" y="351" width="[^"]+" height="2"/);
  });

  it("the umbrella still keeps the rain off what it covers", () => {
    const m = LAYOUTS.split.m;
    const open = body(m, "portrait", DUR - 0.3, { clipT: 5 });
    const shut = body({ ...m, help: "shield" } as StageLayout, "portrait", DUR - 0.3, { clipT: 5 });
    expect(drops(open)).toBeLessThan(drops(shut));
  });

  it("a stage layer takes its air from its scene and the clip", () => {
    const cOf = (size: VideoSize): StoryContext => ({ input: {} as StoryContext["input"], size, customer: "", narrator: "F", contact: { name: "ก", phone: "081" }, crowd: [], faces: {}, words: ["ก"], voiceSec: 1 });
    const layer = (sc: PromptScene | null, rainy: boolean) => renderToStaticMarkup(stageLayer({ scene: sc, c: cOf("portrait"), t: 2, dur: 5, figure: null, rainy, clipT: 4, look: "dark" }));
    expect(drops(layer(scene(HOSPITAL), true))).toBe(0);
    expect(drops(layer(scene(LAYOUTS.split.m), false))).toBeGreaterThan(10);
    expect(drops(layer(scene(LAYOUTS.end.m), true))).toBeGreaterThan(10);
    expect(drops(layer(scene(LAYOUTS.end.m), false))).toBe(0);
    expect(drops(layer(null, true))).toBeGreaterThan(10);
    expect(drops(layer(null, false))).toBe(0);
    expect(motes(layer(null, false)).length).toBeGreaterThan(20);
  });
});
