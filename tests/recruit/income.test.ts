import { describe, expect, it } from "vitest";
import { parseFigures, thaiYear, type Figures } from "@/lib/recruit/figures";
import { assumptions, besideCases, casesForGoal, cleanInput, DEFAULT_INPUT, incomeView, monthIncome, NOT_A_PROMISE, yearIncome } from "@/lib/recruit/income";
import { SAMPLE_FIGURES as F } from "@/lib/recruit/sample";

/** Every number here is made up (src/lib/recruit/sample.ts): the company's own may not be in this repository. */
const at = (cases: number, over: Partial<typeof DEFAULT_INPUT> = {}) => ({ ...DEFAULT_INPUT, cases, ...over });

describe("a month's income in the first year", () => {
  it("is the commission, a share of four quarters' bonuses and a share of the year-end one", () => {
    // 2 × 20,000 × 30% = 12,000 a month; a quarter of 36,000 reaches 10%; a year of 144,000 reaches 2%
    expect(monthIncome(at(2), F)).toEqual({ cases: 2, commission: 12_000, quarterly: 1_200, yearEnd: 240, total: 13_440 });
  });

  it("works each quarter out on its own amount, never on the year's", () => {
    // the year's 144,000 would reach the top quarterly tier (30%); no quarter does
    expect(yearIncome(Array(12).fill(2), at(2), F).quarters).toEqual([3_600, 3_600, 3_600, 3_600]);
  });

  it("gives an uneven year each quarter's own tier", () => {
    const y = yearIncome([8, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0], at(0), F);
    expect(y.commission).toBe(66_000);
    expect(y.quarters).toEqual([48_000 * 0.2, 0, 0, 0]);
  });

  it("counts a tier from its first baht", () => {
    const f: Figures = { ...F, quarterTiers: [{ min: 36_000, rate: 0.1 }] };
    expect(monthIncome(at(2), f).quarterly).toBe(1_200);
    expect(monthIncome(at(2), { ...f, quarterTiers: [{ min: 36_000.01, rate: 0.1 }] }).quarterly).toBe(0);
  });

  it("works the year-end bonus out on what the year's figures say", () => {
    const monthly = at(2, { mode: "monthly" });
    expect(monthIncome(monthly, F).yearEnd).toBe(240); // on the commission: how it is paid changes nothing
    expect(monthIncome(monthly, { ...F, yearEndBase: "credit" }).yearEnd).toBe(192); // on the credit: 80% of it
  });

  it("cuts the bonuses by the persistency, never the commission, and no higher than the cap", () => {
    expect(monthIncome(at(2, { persistencyPct: 50 }), F)).toMatchObject({ commission: 12_000, quarterly: 600, yearEnd: 120 });
    expect(monthIncome({ ...at(2), persistencyPct: 130 }, F).quarterly).toBe(1_200);
  });

  it("is nothing for nothing sold", () => {
    expect(monthIncome(at(0), F).total).toBe(0);
  });

  it("adds up on the screen whatever the rounding", () => {
    for (let c = 1; c <= 30; c++) {
      const m = monthIncome(at(c, { premium: 17_333, ratePct: 23 }), F);
      expect(m.commission + m.quarterly + m.yearEnd).toBe(m.total);
    }
  });
});

describe("what is sent to the browser", () => {
  const view = incomeView(at(2), F);

  it("always has a slower and a busier month beside the figure", () => {
    expect([view.low.cases, view.high.cases]).toEqual([1, 4]);
    expect(besideCases(1)).toEqual([0, 2]);
    expect(besideCases(0)).toEqual([0, 1]);
  });

  it("has no rate and no tier in it", () => {
    const sent = JSON.stringify(view);
    for (const key of ["modeFactor", "quarterTiers", "yearTiers", "rate\"", "min\""]) expect(sent).not.toContain(key);
    expect(view.figures).toEqual({ year: 2569, sample: true, confirmed: false });
  });

  it("says when the next step of the quarterly bonus comes", () => {
    expect(view.stepUp).toEqual({ cases: 3 });
    expect(incomeView(at(30), F).stepUp).toBeNull();
  });

  it("says what it rests on: the year, and that it is made up or not confirmed", () => {
    expect(assumptions(view.input, view.figures).join(" ")).toContain("อัตราสมมติ ปี 2569");
    expect(assumptions(view.input, { year: 2570, sample: false, confirmed: false })).toContain("อัตราปี 2570 (ยังไม่ยืนยัน)");
    expect(assumptions(view.input, { year: 2570, sample: false, confirmed: true })).toContain("อัตราปี 2570");
    expect(NOT_A_PROMISE).toContain("ไม่ใช่รายได้ที่รับรอง");
  });
});

describe("the other way round", () => {
  it("finds the fewest cases that reach the goal", () => {
    const cases = casesForGoal(30_000, DEFAULT_INPUT, F)!;
    expect(monthIncome(at(cases), F).total).toBeGreaterThanOrEqual(30_000);
    expect(monthIncome(at(cases - 1), F).total).toBeLessThan(30_000);
  });
  it("says so when no number of cases does", () => {
    expect(casesForGoal(500_000, { ...DEFAULT_INPUT, premium: 5_000, ratePct: 1 }, F)).toBeNull();
  });
});

describe("what a browser may send", () => {
  it("is held to the calculator's limits", () => {
    expect(cleanInput({ cases: 9_999, premium: -5, ratePct: Number.NaN, mode: "weekly" as never, persistencyPct: 400 }))
      .toEqual({ cases: 30, premium: 5_000, ratePct: 30, mode: "annual", persistencyPct: 100 });
    expect(cleanInput(null)).toEqual(DEFAULT_INPUT);
  });
});

describe("a year's figures out of the database", () => {
  const raw = { modeFactor: F.modeFactor, quarterTiers: F.quarterTiers, yearTiers: F.yearTiers, yearEndBase: "credit", persistencyCapPct: 100, promotion: F.promotion };
  it("are read, and never as made up", () => {
    expect(parseFigures(2570, true, raw)).toMatchObject({ year: 2570, sample: false, confirmed: true, yearEndBase: "credit" });
  });
  it("are refused whole when one thing in them is wrong", () => {
    const wrong = [
      null, {}, { ...raw, yearEndBase: "nbc" }, { ...raw, quarterTiers: [] },
      { ...raw, quarterTiers: [{ min: 20, rate: 0.1 }, { min: 10, rate: 0.2 }] },
      { ...raw, yearTiers: [{ min: 10, rate: 12 }] }, // 12 for 12%
      { ...raw, modeFactor: { annual: 1 } },
      { ...raw, promotion: { ...F.promotion, rules: [{ id: "a", label: "ก", kind: "sum", target: 1, of: [{ id: "none" }] }] } },
      { ...raw, promotion: { ...F.promotion, rounds: [13] } },
    ];
    for (const w of wrong) expect(parseFigures(2570, true, w), JSON.stringify(w)).toBeNull();
  });
  it("change with the year in Bangkok, not in London", () => {
    expect(thaiYear(new Date("2026-12-31T16:59:59Z"))).toBe(2569);
    expect(thaiYear(new Date("2026-12-31T17:00:00Z"))).toBe(2570);
  });
});
