import { describe, expect, it } from "vitest";
import { quoteGlobalSaving } from "@/calc/global-saving/engine";
import { quoteGlobalSaving255 } from "@/calc/global-saving/engine-25-5";
import { displayedAmount, type QuoteInput } from "@/components/global-saving/quote-input";

describe("Global Savings field switching", () => {
  it("keeps a 15/8 premium at the ceiling after showing the rounded sum", () => {
    const input = { basis: "premium", amount: 20_000_000 } as const;
    const q = quoteGlobalSaving({ ...input, age: 35 });
    expect(displayedAmount(input, "sumAssured", q)).toBe(20_222_447);
    expect(displayedAmount(input, "premium", q)).toBe(input.amount);
    expect(q.warnings).toEqual([]);
  });
  it("preserves the entered 25/5 sum even when its premium needs whole-baht display", () => {
    const input = { basis: "sumAssured", amount: 100_503 } as const;
    const q = quoteGlobalSaving255({ ...input, age: 35 });
    expect(displayedAmount(input, "premium", q)).toBe(Math.ceil(q.premium));
    expect(displayedAmount(input, "sumAssured", q)).toBe(input.amount);
  });
  it("keeps a cleared field empty", () => {
    const input: QuoteInput = { basis: "premium", amount: "" };
    expect(displayedAmount(input, "sumAssured", null)).toBe("");
  });
});
