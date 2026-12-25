import { describe, expect, it } from "vitest";
import { growthView, missingWords, nextRound, targetWords } from "@/lib/recruit/growth";
import { SAMPLE_FIGURES as F } from "@/lib/recruit/sample";

const line = (v: ReturnType<typeof growthView>, id: string) => v.lines.find((l) => l.id === id)!;

describe("how far to the next step", () => {
  it("starts with all ten missing", () => {
    const v = growthView({}, F);
    expect(v.lines).toHaveLength(10);
    expect(v.passed).toBe(0);
    expect(missingWords(line(v, "own"))).toBe("อีก 600,000 บาท");
    expect(missingWords(line(v, "course1"))).toBe("ยังไม่ได้อบรม");
  });

  it("says what is missing in each line's own unit, and passes on the exact number", () => {
    const v = growthView({ own: 350_000, agents: 3, keep: 65, license: 9, course1: 1 }, F);
    expect(missingWords(line(v, "own"))).toBe("อีก 250,000 บาท");
    expect(missingWords(line(v, "keep"))).toBe("อีก 5%");
    expect(line(v, "agents").passed && line(v, "license").passed && line(v, "course1").passed).toBe(true);
    expect(missingWords(line(v, "agents"))).toBe("ผ่านแล้ว");
    expect(v.passed).toBe(3);
  });

  it("counts the agent's own premium no further than its cap in the total", () => {
    const v = growthView({ own: 5_000_000, team: 100_000 }, F);
    expect(line(v, "both").value).toBe(700_000);
    expect(line(v, "both").passed).toBe(false);
    expect(line(growthView({ own: 600_000, team: 400_000 }, F), "both").passed).toBe(true);
  });

  it("takes the total from its parts, whatever a browser sends for it, and no nonsense for a number", () => {
    const v = growthView({ both: 9e9, own: Number.NaN, team: -4, agents: "9" as never }, F);
    expect(v.lines.every((l) => l.value === 0)).toBe(true);
  });

  it("writes the targets with their units", () => {
    const v = growthView({}, F);
    expect([targetWords(line(v, "agents")), targetWords(line(v, "keep")), targetWords(line(v, "course2"))]).toEqual(["3 คน", "70%", "อบรมจบ"]);
  });
});

describe("the next round", () => {
  it("is the 1st of the next listed month, over the new year when need be, by Bangkok's calendar", () => {
    expect(nextRound([1, 7], new Date("2026-12-25T12:00:00Z"))).toBe("2027-01-01");
    expect(nextRound([1, 7], new Date("2027-03-01T00:00:00Z"))).toBe("2027-07-01");
    expect(nextRound([1, 7], new Date("2026-06-30T18:00:00Z"))).toBe("2027-01-01");
    expect(nextRound([], new Date())).toBeNull();
  });
});
