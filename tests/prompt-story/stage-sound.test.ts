import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHIME, RAIN, spanVolume, STAGE_SOUND_FILES, stageSounds, stageVolume, THUNDER, TROUBLE_LOOP } from "@/lib/prompt-story/stage/sound";
import { STAGE_BEATS } from "@/lib/prompt-story/stage/sheet";
import { STAGE_TROUBLES, type PromptScene, type PromptStoryInput, type StageLayout } from "@/lib/prompt-story/types";
import { XFADE } from "@/lib/quote-video/timeline";

/**
 * ละครตัวเส้น's ambience (owner, 2026-11-29, spec "Sound"; rain only under rain scenes, owner chose ข 2026-11-30): a rain
 * bed under the scenes about rain, a loop a troubled scene, thunder at a storm's flash and a chime as a help arrives
 */
const SOUNDS = join(__dirname, "../../remotion/sounds");
const HALF = XFADE / 2;
const sc = (stage: StageLayout): PromptScene => ({ voice: "ทดสอบ", screen: "ทดสอบ", picture: "", stage });
const input = (stages: StageLayout[]): PromptStoryInput => ({
  product: "FREESTORY", brief: "", title: "", caption: "", style: "flat", painter: "standard", design: "stage", faces: { narrator: "m03" },
  scenes: stages.map(sc),
});
const HOOK: StageLayout = { kind: "hook", lines: ["ก", "ข"] };
const SPLIT: StageLayout = { kind: "split", bad: "ก", good: "ข", trouble: "storm", troubleWord: "ฝน", help: "umbrella", helpWord: "ร่ม" };
const END: StageLayout = { kind: "end", lines: ["ก", "ข", "ค"] };
const HOSPITAL: StageLayout = { kind: "alone", who: "ก", trouble: "hospital", troubleWord: "นอน" };
const FIRE: StageLayout = { kind: "split", bad: "ก", good: "ข", trouble: "fire", troubleWord: "ไฟ", help: "shield", helpWord: "โล่" };
// the three scenes and the agent's card after them, each overlapping the next by the join
const PLAN = [
  { start: 0, dur: 4, voiceSec: 2.5 },
  { start: 3.5, dur: 6, voiceSec: 4 },
  { start: 9, dur: 4, voiceSec: 2.5 },
  { start: 12.5, dur: 5, voiceSec: 3 },
];
const TOTAL = 17.5;
const mid = ([a, b]: readonly [number, number]) => (a + b) / 2;

describe("stageSounds", () => {
  it("the storm's loop over its scene only, thunder at its flash and a chime as the help comes, on the picture's clock", () => {
    const s = stageSounds(input([HOOK, SPLIT, END]), PLAN, TOTAL);
    expect(s.loops).toEqual([{ file: "st-storm", from: 3.5, to: 9.5 }]);
    const thunder = s.cues.filter((c) => c.file === THUNDER.file);
    const chime = s.cues.filter((c) => c.file === CHIME.file);
    expect(thunder).toHaveLength(1);
    expect(chime).toHaveLength(1);
    // the flash peaks in the middle of the strike; the help starts in at helpIn[0]
    expect(thunder[0].at).toBeCloseTo(3.5 + mid(STAGE_BEATS.split.strike) * 6, 2);
    expect(thunder[0].at).toBeCloseTo(3.5 + 0.43 * 6, 2);
    expect(chime[0].at).toBeCloseTo(3.5 + 0.62 * 6, 2);
    expect(thunder[0].volume).toBe(0.6);
    expect(chime[0].volume).toBe(0.5);
  });

  it("a clip with a storm rains from its hook to its card, one span with no dip at the joins", () => {
    const s = stageSounds(input([HOOK, SPLIT, END]), PLAN, TOTAL);
    expect(s.rain).toEqual([{ file: RAIN, from: 0, to: TOTAL }]);
  });

  it("a clip with no storm and no umbrella has no rain at all", () => {
    const s = stageSounds(input([HOOK, HOSPITAL, END]), PLAN, TOTAL);
    expect(s.rain).toEqual([]);
    expect(s.loops).toEqual([{ file: "st-monitor", from: 3.5, to: 9.5 }]);
  });

  it("rain only under the rain scenes, the hook, the end and the card of a rainy clip; consecutive ones merged", () => {
    const stages = [HOSPITAL, SPLIT, FIRE, { ...END }, HOOK];
    const plan = [...stages, null].map((_, i) => ({ start: i * 5, dur: 5.5, voiceSec: 3 }));
    const s = stageSounds(input(stages), plan, 30.5);
    // 0 hospital dust; 1 storm rain; 2 fire dust; 3 end, 4 hook and 5 the card rain (merged)
    expect(s.rain).toEqual([{ file: RAIN, from: 5, to: 10.5 }, { file: RAIN, from: 15, to: 30.5 }]);
  });

  it("a loop for each trouble a split, number or alone scene names; thunder only where a storm strikes; a chime where a help arrives", () => {
    const stages: StageLayout[] = [
      { kind: "alone", who: "ก", trouble: "storm", troubleWord: "ฝน" },
      { kind: "number", value: 100, unit: "บาท", tag: "ค่า", who: "ก", trouble: "storm" },
      { kind: "rescue", who: "ข", help: "net", helpWord: "ตาข่าย", ticks: ["ก", "ข"] },
      FIRE,
    ];
    const plan = stages.map((_, i) => ({ start: i * 5, dur: 5.5, voiceSec: 3 }));
    const s = stageSounds(input(stages), plan, 20.5);
    expect(s.loops.map((l) => l.file)).toEqual(["st-storm", "st-storm", "st-fire"]);
    expect(s.loops[1]).toEqual({ file: "st-storm", from: 5, to: 10.5 });
    // the alone storm strikes (its flash at the strike's middle); the number's storm is drawn struck already, so no thunder
    expect(s.cues.filter((c) => c.file === THUNDER.file).map((c) => c.at)).toEqual([expect.closeTo(mid(STAGE_BEATS.alone.strike) * 5.5, 2)]);
    // the rescue's light comes up; the split's help comes in
    expect(s.cues.filter((c) => c.file === CHIME.file).map((c) => c.at)).toEqual([
      expect.closeTo(10 + 0.12 * 5.5, 2), expect.closeTo(15 + 0.62 * 5.5, 2),
    ]);
  });

  it("a premium-card scene (showFigure with a priced plan) has no rain, loop or cue from its hidden layout", () => {
    const fig = { plan: "LIFEPROTECT" } as never;
    const carded: PromptScene = { ...sc(SPLIT), showFigure: true };
    const inp = (figure: unknown): PromptStoryInput => ({ ...input([HOOK]), scenes: [sc(HOOK), carded, sc(END)], ...(figure ? { figure: figure as never } : {}) });
    const withCard = stageSounds(inp(fig), PLAN, TOTAL);
    expect(withCard.rain).toEqual([]);
    expect(withCard.loops).toEqual([]);
    expect(withCard.cues).toEqual([]);
    // no plan priced: the card is not drawn, the layout is, and it sounds as before
    const noCard = stageSounds(inp(undefined), PLAN, TOTAL);
    expect(noCard.loops).toEqual([{ file: "st-storm", from: 3.5, to: 9.5 }]);
    expect(noCard.rain.length).toBeGreaterThan(0);
  });
  it("every trouble has its loop", () => {
    expect(Object.keys(TROUBLE_LOOP).sort()).toEqual([...STAGE_TROUBLES].sort());
    expect(TROUBLE_LOOP).toEqual({ storm: "st-storm", hospital: "st-monitor", fire: "st-fire", bills: "st-paper", closed: "st-wind", cane: "st-clock" });
  });

  it("every file it names is in remotion/sounds, each at most 300 KB", () => {
    const s = stageSounds(input([HOOK, SPLIT, HOSPITAL, END]), [...PLAN, { start: 17, dur: 5, voiceSec: 3 }], 22);
    const named = [...s.rain, ...s.loops, ...s.cues].map((x) => x.file);
    for (const f of named) expect(STAGE_SOUND_FILES, f).toContain(f);
    expect(new Set(STAGE_SOUND_FILES)).toEqual(new Set([RAIN, THUNDER.file, CHIME.file, ...Object.values(TROUBLE_LOOP)]));
    for (const f of STAGE_SOUND_FILES) {
      const file = join(SOUNDS, `${f}.mp3`);
      expect(existsSync(file), file).toBe(true);
      expect(statSync(file).size, file).toBeLessThanOrEqual(300 * 1024);
    }
  });
});

describe("stageVolume", () => {
  const at = (kind: "bed" | "loop", T: number) => stageVolume(kind, T, PLAN, TOTAL);
  const times = Array.from({ length: 176 }, (_, i) => i / 10);

  it("the bed peaks at 0.12 and a loop at 0.18", () => {
    expect(Math.max(...times.map((T) => at("bed", T)))).toBeCloseTo(0.12, 2);
    expect(Math.max(...times.map((T) => at("loop", T)))).toBeCloseTo(0.18, 2);
    for (const T of times) {
      expect(at("bed", T)).toBeLessThanOrEqual(0.12 + 1e-9);
      expect(at("loop", T)).toBeLessThanOrEqual(0.18 + 1e-9);
    }
  });

  it("is lower while the voice speaks", () => {
    // scene 2's voice runs 3.85 – 7.85; the gap after scene 1's voice (ends 2.85) and before it is quiet
    expect(at("loop", 5.5)).toBeLessThan(at("loop", 3.35));
    expect(at("bed", 5.5)).toBeLessThan(at("bed", 3.35));
  });

  it("fades in from the start and out at the end", () => {
    expect(at("bed", 0)).toBe(0);
    expect(at("loop", TOTAL)).toBe(0);
  });
});

describe("spanVolume", () => {
  const loop = { from: 3.5, to: 9.5 };
  const at = (T: number, span = loop) => spanVolume("loop", T, span, PLAN, TOTAL);
  it("rises as its scene's picture shows (from HALF into the join) and is gone once its scene has faded out", () => {
    expect(at(3.5)).toBe(0);
    expect(at(3.5 + HALF)).toBe(0);
    expect(at(3.5 + 0.75 * XFADE)).toBeGreaterThan(0);
    expect(at(3.5 + XFADE)).toBeCloseTo(stageVolume("loop", 3.5 + XFADE, PLAN, TOTAL), 6);
    expect(at(6)).toBeCloseTo(stageVolume("loop", 6, PLAN, TOTAL), 6);
    expect(at(9.5 - XFADE)).toBeCloseTo(stageVolume("loop", 9.5 - XFADE, PLAN, TOTAL), 6);
    expect(at(9.5 - HALF)).toBe(0);
    expect(at(9.5)).toBe(0);
    for (let T = 0; T <= TOTAL; T += 0.05) expect(at(T)).toBeLessThanOrEqual(0.18 + 1e-9);
  });
  it("a span from the clip's start or to its end follows the clip's own fades, with no join of its own", () => {
    const whole = { from: 0, to: TOTAL };
    expect(spanVolume("bed", 1.5, whole, PLAN, TOTAL)).toBeCloseTo(stageVolume("bed", 1.5, PLAN, TOTAL), 6);
    expect(spanVolume("bed", TOTAL - 0.4, whole, PLAN, TOTAL)).toBeCloseTo(stageVolume("bed", TOTAL - 0.4, PLAN, TOTAL), 6);
    expect(spanVolume("bed", TOTAL - 0.4, whole, PLAN, TOTAL)).toBeGreaterThan(0);
  });
});

describe("StageSound", () => {
  it("every looped Audio extends its volume curve over the clip (Remotion's default repeats it each pass of the file)", () => {
    const src = readFileSync(join(__dirname, "../../remotion/src/StageSound.tsx"), "utf8");
    const audios = src.match(/<Audio\b[^>]*>/g) ?? [];
    const looped = audios.filter((a) => /\sloop\b/.test(a));
    expect(looped.length).toBeGreaterThanOrEqual(1);
    for (const a of looped) expect(a).toContain('loopVolumeCurveBehavior="extend"');
  });
});
