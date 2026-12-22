import { describe, it, expect } from "vitest";
import { deskPose, lacePose, walkingPair, travelSpeed } from "@/lib/prompt-story/stage/family-motion";
import story from "../../remotion/src/line-art/story.json";

describe("Shoelaces", () => {
  it("keeps joined hands and planted feet together with their moving targets", () => {
    const position = (frame: number) => walkingPair(frame / 30);
    for (let f = 1; f < 360; f++) {
      const p = position(f),
        prev = position(f - 1);
      for (const arm of [p.adultArm, p.childArm]) {
        expect(Math.hypot(arm.wrist[0] - p.hold[0], arm.wrist[1] - p.hold[1])).toBeLessThan(0.2);
      }
      for (const key of ["dad", "child"] as const) {
        const legs = p[key].legs;
        expect(legs.some((leg) => leg.planted)).toBe(true);
        legs.forEach((leg, i) => {
          const last = prev[key].legs[i];
          if (leg.planted) expect(leg.wrist[1]).toBeCloseTo(480);
          if (leg.planted && last.planted) expect(last.wrist[0] - leg.wrist[0]).toBeCloseTo(travelSpeed / 30);
        });
      }
    }
  });

  it("keeps the support hand on the chin and the writing hand on the pencil", () => {
    for (let f = 0; f < 240; f++) {
      const rest = deskPose(f / 30, false);
      expect(rest.arm.wrist[0]).toBeCloseTo(rest.head[0] + 11);
      expect(rest.arm.wrist[1]).toBeCloseTo(rest.head[1] + 45);
      const write = deskPose(f / 30, true);
      expect(write.arm.wrist[0]).toBeCloseTo(write.tip[0] - 12);
      expect(write.arm.wrist[1]).toBeCloseTo(write.tip[1] - 23);
    }
  });

  it("crosses laces then releases the knot without untying it", () => {
    expect(lacePose(0).left[0]).toBeLessThan(0);
    expect(lacePose(1.45).left[0]).toBeGreaterThan(0);
    expect(lacePose(3.8).left).toEqual(lacePose(5).left);
    expect(lacePose(5)).toMatchObject({ bow: 1, pull: 1, release: 1 });
  });

  it("allows exactly one subtitle at a time", () => {
    let last = 0;
    for (const [start, end, words] of story.lines) {
      expect(start).toBeGreaterThanOrEqual(last);
      expect(end).toBeGreaterThan(Number(start));
      expect(String(words).trim()).not.toBe("");
      last = Number(end);
    }
    expect(last).toBeLessThanOrEqual(story.seconds);
  });
});
