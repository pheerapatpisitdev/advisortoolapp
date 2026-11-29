import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { STORY_CLIP_COLORS as C } from "@/lib/card-theme";
import { stageBody, type StageCtx } from "@/lib/prompt-story/stage/layouts";
import { StageSubtitle, stageContact, stagePill } from "@/lib/prompt-story/stage/chrome";
import { stageJoin, stageLayer } from "@/lib/prompt-story/stage/clip";
import { letters } from "@/lib/prompt-story/motion/fit";
import { STAGE_HELPS, STAGE_TROUBLES, type PromptScene, type StageLayout } from "@/lib/prompt-story/types";
import type { StoryContext } from "@/lib/quote-video/story-motion";
import { LEAD, SIZES, wordTimes, XFADE, type VideoSize } from "@/lib/quote-video/timeline";
import { VIDEO_WORDS } from "@/lib/quote-video/video-words";

/** ละครตัวเส้น's scenes drawn as functions of scene time (owner, 2026-11-29, mockup v2) */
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
const ctx = (size: VideoSize, extra: Partial<StageCtx> = {}): StageCtx => ({ size, dur: DUR, figure: null, ...extra });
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
      const html = renderToStaticMarkup(<StageSubtitle words={words} voiceSec={voiceSec} size={size} t={t} />);
      expect(html).toMatch(new RegExp(`color:${C.stGoldTop}[^>]*>${words[2]}<`));
      expect(html).toContain("rgba(255,255,255,0.08)");
      expect(html).toContain("font-family:Kanit");
      expect(html).toContain("font-weight:500");
      pure(html);
    }
  });

  const CONTACT = { name: "ภีรพัฒน์ ตัวอย่าง", phone: "081-234-5678", line: "@unitclub" };
  const c = (size: VideoSize): StoryContext => ({
    input: {} as StoryContext["input"], size, customer: "", narrator: "F", contact: CONTACT, crowd: [], faces: {}, words, voiceSec,
  });

  it("closes on the agent's card: name, phone, LINE, both lines, small print, footer; no pill", () => {
    for (const size of SIZE_LIST) {
      const html = renderToStaticMarkup(stageLayer({ scene: null, c: c(size), t: 3, dur: 5, figure: null }));
      expect(html).toContain(CONTACT.name);
      expect(html).toContain(`LINE ${CONTACT.line}`);
      expect(html).toContain(CONTACT.phone);
      expect(html).toContain(VIDEO_WORDS.th.contactMore);
      for (const l of VIDEO_WORDS.th.contactLines("F")) expect(html).toContain(l);
      expect(html).toContain(">ผู้ซื้อควรทำความเข้าใจรายละเอียดความคุ้มครอง<");
      expect(html).toContain(">และเงื่อนไขก่อนตัดสินใจทำประกันภัยทุกครั้ง<");
      expect(html).toContain("Application by www.advisortool.app");
      expect(html).not.toContain(" · LINE");
      expect(html).toContain(C.stGround);
      pure(html);
    }
    const forCustomer = renderToStaticMarkup(stageContact({ contact: { name: "ก", phone: "081" }, customer: "สมชาย", narrator: "M", size: "portrait", t: 3 }));
    expect(forCustomer).toContain(VIDEO_WORDS.th.contactFor("สมชาย"));
    expect(forCustomer).toContain(VIDEO_WORDS.th.contactLines("M")[1]);
    expect(forCustomer).toContain(">ก<");
    const photo = renderToStaticMarkup(stageContact({ contact: { name: "ก", phone: "081", photo: "data:image/png;base64,AA" }, customer: "", narrator: "F", size: "square", t: 3 }));
    expect(photo).toContain('src="data:image/png;base64,AA"');
  });

  it("a scene's layer has its body, its subtitle and the pill", () => {
    for (const size of SIZE_LIST) {
      const html = renderToStaticMarkup(stageLayer({ scene: scene(LAYOUTS.end.m), c: c(size), t: 4.5, dur: 5, figure: null }));
      expect(html).toContain(">ร่ม<");
      expect(html).toContain(`${CONTACT.name} · LINE ${CONTACT.line}`);
      expect(html).toContain(`>${words[words.length - 1]}<`);
      pure(html);
    }
  });
});

describe("a join between two stage scenes", () => {
  it("fades in over the first XFADE of every scene but the first, out over the next one's", () => {
    expect(stageJoin(1, 0, 10).opacity).toBe(0);
    expect(stageJoin(1, XFADE / 2, 10).opacity).toBe(0.5);
    expect(stageJoin(1, XFADE, 10).opacity).toBe(1);
    expect(stageJoin(0, 0, 0).opacity).toBe(1);
    expect(stageJoin(0, 4, 4, 4).opacity).toBe(1);
    expect(stageJoin(0, 4 + XFADE / 2, 4 + XFADE / 2, 4).opacity).toBe(0.5);
    expect(stageJoin(0, 4 + XFADE, 4 + XFADE, 4).opacity).toBe(0);
  });
});
