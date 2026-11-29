import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loopVolume, stageSounds, stageVolume, TROUBLE_LOOP } from "@/lib/prompt-story/stage/sound";
import { STAGE_TROUBLES, type PromptScene, type PromptStoryInput, type StageLayout } from "@/lib/prompt-story/types";
import { LEAD, XFADE } from "@/lib/quote-video/timeline";

/** ละครตัวเส้น's ambience (owner, 2026-11-29, spec "Sound"): a rain bed, a loop a troubled scene, thunder and a chime */
const SOUNDS = join(__dirname, "../../remotion/sounds");
const sc = (stage: StageLayout): PromptScene => ({ voice: "ทดสอบ", screen: "ทดสอบ", picture: "", stage });
const input = (stages: StageLayout[]): PromptStoryInput => ({
  product: "FREESTORY", brief: "", title: "", caption: "", style: "flat", painter: "standard", design: "stage", faces: { narrator: "m03" },
  scenes: stages.map(sc),
});
const HOOK: StageLayout = { kind: "hook", lines: ["ก", "ข"] };
const SPLIT: StageLayout = { kind: "split", bad: "ก", good: "ข", trouble: "storm", troubleWord: "ฝน", help: "umbrella", helpWord: "ร่ม" };
const END: StageLayout = { kind: "end", lines: ["ก", "ข", "ค"] };
// the three scenes and the agent's card after them, each overlapping the next by the join
const PLAN = [
  { start: 0, dur: 4, voiceSec: 2.5 },
  { start: 3.5, dur: 6, voiceSec: 4 },
  { start: 9, dur: 4, voiceSec: 2.5 },
  { start: 12.5, dur: 5, voiceSec: 3 },
];
const TOTAL = 17.5;

describe("stageSounds", () => {
  it("a rain bed, the storm's loop over its scene only, thunder at its strike and a chime at the help", () => {
    const s = stageSounds(input([HOOK, SPLIT, END]), PLAN, TOTAL);
    expect(s.bed).toBe("st-rain");
    expect(s.loops).toEqual([{ file: "st-storm", from: 3.5, to: 9.5 }]);
    const thunder = s.cues.filter((c) => c.file === "st-thunder");
    const chime = s.cues.filter((c) => c.file === "st-chime");
    expect(thunder).toHaveLength(1);
    expect(chime).toHaveLength(1);
    expect(thunder[0].at).toBeCloseTo(3.5 + LEAD + 0.38 * 6, 2);
    expect(chime[0].at).toBeCloseTo(3.5 + LEAD + 0.62 * 6, 2);
    expect(thunder[0].volume).toBe(0.6);
    expect(chime[0].volume).toBe(0.5);
  });

  it("a loop for each trouble a split, number or alone scene names; thunder only where a storm strikes; a chime where a help arrives", () => {
    const stages: StageLayout[] = [
      { kind: "alone", who: "ก", trouble: "storm", troubleWord: "ฝน" },
      { kind: "number", value: 100, unit: "บาท", tag: "ค่า", who: "ก", trouble: "storm" },
      { kind: "rescue", who: "ข", help: "net", helpWord: "ตาข่าย", ticks: ["ก", "ข"] },
      { kind: "split", bad: "ก", good: "ข", trouble: "fire", troubleWord: "ไฟ", help: "shield", helpWord: "โล่" },
    ];
    const plan = stages.map((_, i) => ({ start: i * 5, dur: 5.5, voiceSec: 3 }));
    const s = stageSounds(input(stages), plan, 20.5);
    expect(s.loops.map((l) => l.file)).toEqual(["st-storm", "st-storm", "st-fire"]);
    expect(s.loops[1]).toEqual({ file: "st-storm", from: 5, to: 10.5 });
    // the alone storm strikes (its strike beat); the number's storm is drawn struck already, so no thunder
    expect(s.cues.filter((c) => c.file === "st-thunder").map((c) => c.at)).toEqual([expect.closeTo(LEAD + 0.45 * 5.5, 2)]);
    // the rescue's light comes up; the split's help comes in
    expect(s.cues.filter((c) => c.file === "st-chime").map((c) => c.at)).toEqual([
      expect.closeTo(10 + LEAD + 0.12 * 5.5, 2), expect.closeTo(15 + LEAD + 0.62 * 5.5, 2),
    ]);
  });

  it("every trouble has its loop", () => {
    expect(Object.keys(TROUBLE_LOOP).sort()).toEqual([...STAGE_TROUBLES].sort());
    expect(TROUBLE_LOOP).toEqual({ storm: "st-storm", hospital: "st-monitor", fire: "st-fire", bills: "st-paper", closed: "st-wind", cane: "st-clock" });
  });

  it("every file it names is in remotion/sounds, each at most 300 KB", () => {
    const named = new Set(["st-rain", "st-thunder", "st-chime", ...Object.values(TROUBLE_LOOP)]);
    for (const f of named) {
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
    const speaking = at("loop", 5.5);
    const between = at("loop", 3.35);
    expect(speaking).toBeLessThan(between);
    expect(at("bed", 5.5)).toBeLessThan(at("bed", 3.35));
  });

  it("fades in from the start and out at the end", () => {
    expect(at("bed", 0)).toBe(0);
    expect(at("loop", TOTAL)).toBe(0);
  });
});

describe("loopVolume", () => {
  const loop = { file: "st-storm", from: 3.5, to: 9.5 };
  const at = (T: number) => loopVolume(T, loop, PLAN, TOTAL);
  it("comes in with its scene through the join, and is gone by the time its scene has faded out", () => {
    expect(at(3.5)).toBe(0);
    expect(at(3.5 + XFADE / 2)).toBeGreaterThan(0);
    expect(at(3.5 + XFADE)).toBeCloseTo(stageVolume("loop", 3.5 + XFADE, PLAN, TOTAL), 6);
    expect(at(6)).toBeCloseTo(stageVolume("loop", 6, PLAN, TOTAL), 6);
    expect(at(9.5 - XFADE)).toBeCloseTo(stageVolume("loop", 9.5 - XFADE, PLAN, TOTAL), 6);
    expect(at(9.5 - XFADE / 2)).toBe(0);
    expect(at(9.5)).toBe(0);
    for (let T = 0; T <= TOTAL; T += 0.05) expect(at(T)).toBeLessThanOrEqual(0.18 + 1e-9);
  });
});
