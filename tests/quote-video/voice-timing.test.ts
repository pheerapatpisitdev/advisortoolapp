import { describe, expect, it } from "vitest";
import { sayWeight, speechSpans, spokenWordTimes } from "@/lib/quote-video/voice-timing";
import { planScenes, LEAD } from "@/lib/quote-video/timeline";
import { storyOrder } from "@/lib/quote-video/told";
import { hookWordsOf } from "@/lib/quote-video/make";

const RATE = 24000;
/** a voice made of tone bursts and silences, each [seconds, loud?] */
function voice(parts: [number, boolean][]): Buffer {
  const n = parts.reduce((s, [sec]) => s + Math.round(sec * RATE), 0);
  const b = Buffer.alloc(n * 2);
  let i = 0;
  for (const [sec, loud] of parts) {
    for (let k = 0; k < Math.round(sec * RATE); k++, i++) b.writeInt16LE(loud ? Math.round(9000 * Math.sin(k / 6)) : 0, i * 2);
  }
  return b;
}

describe("voice timing (owner, 2026-12-17: ซิงก์ตัวหนังสือกับเสียงจริง)", () => {
  it("finds where the reader starts, stops and pauses", () => {
    const s = speechSpans(voice([[0.4, false], [1, true], [0.3, false], [0.8, true], [0.5, false]]))!;
    expect(s.start).toBeCloseTo(0.4, 1);
    expect(s.end).toBeCloseTo(2.5, 1);
    expect(s.pauses).toHaveLength(1);
    expect(s.pauses[0][0]).toBeCloseTo(1.4, 1);
    expect(s.pauses[0][1]).toBeCloseTo(1.7, 1);
  });

  it("puts each phrase where the voice says it, not where its letters would", () => {
    // two phrases of equal letters, but the first is said three times as long
    const pcm = voice([[0.2, false], [1.5, true], [0.3, false], [0.5, true], [0.2, false]]);
    const w = spokenWordTimes("สวัสดีค่ะ คุณสมชาย", pcm, RATE)!;
    expect(w[0].from).toBeCloseTo(0.2, 1);
    expect(w[0].to).toBeCloseTo(1.7, 1);
    expect(w[1].from).toBeCloseTo(2.0, 1);
    expect(w[1].to).toBeCloseTo(2.5, 1);
  });

  it("gives nothing for a silent voice, so the letter guess stands", () => {
    expect(spokenWordTimes("สวัสดีค่ะ", voice([[1, false]]), RATE)).toBeNull();
    const [plan] = planScenes([{ key: "lead", voice: "สวัสดีค่ะ คุณสมชาย", voiceSec: 2 }]);
    expect(plan.frames.length).toBeGreaterThan(1);
  });

  it("lights the words in the scene as heard", () => {
    const [plan] = planScenes([{ key: "lead", voice: "หนึ่ง สอง", voiceSec: 3, said: [{ from: 0.5, to: 1 }, { from: 2, to: 2.5 }] }]);
    const second = plan.frames.find((f) => f.state.word === 1)!;
    expect(second.t).toBeCloseTo(LEAD + 2, 3);
  });

  it("weighs a figure as it is read", () => {
    expect(sayWeight("2,583")).toBeGreaterThan(sayWeight("บาท"));
  });
});

describe("แบบปกติ's plan story order (owner, 2026-12-17: สลับลำดับฉากตามแผน)", () => {
  it("tells what the plan gives before its price", () => {
    expect(storyOrder("LIFEPROTECT", ["price", "cover", "rider1", "value"])).toEqual(["cover", "rider1", "price", "value"]);
    expect(storyOrder("ISHIELD", ["price", "cover", "value"])).toEqual(["cover", "price", "value"]);
    expect(storyOrder("IHEALTHY", ["price", "cover", "compare"])).toEqual(["cover", "price", "compare"]);
  });
  it("tells a saving plan as a timeline, the price last", () => {
    expect(storyOrder("PENSION", ["price", "cover", "value"])).toEqual(["cover", "value", "price"]);
  });
  it("leaves a middle without a price as it is", () => {
    expect(storyOrder("LEGACY", ["cover", "critical"])).toEqual(["cover", "critical"]);
  });
});

describe("the opening question's words", () => {
  it("counts the name and the hook at the start of the lead", () => {
    expect(hookWordsOf({ hook: "ถ้าพรุ่งนี้คุณไม่อยู่ ครอบครัวจะมีเงินใช้ต่ออีกกี่ปีคะ" }, false, "สมชาย", "คุณสมชาย ถ้าพรุ่งนี้คุณไม่อยู่ ครอบครัวจะมีเงินใช้ต่ออีกกี่ปีคะ แผนนี้ อายุ 35")).toBe(3);
  });
  it("has none for a looping clip or a lead without a hook", () => {
    expect(hookWordsOf({ hook: "ถามอะไรคะ" }, true, "", "ถามอะไรคะ แผนนี้")).toBeUndefined();
    expect(hookWordsOf(undefined, false, "", "สวัสดีค่ะ")).toBeUndefined();
  });
});
