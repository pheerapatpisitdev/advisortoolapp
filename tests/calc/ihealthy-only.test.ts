import { describe, expect, it } from "vitest";
import { iHealthyCard, type IHealthyCard } from "@/lib/ihealthy-card";
import { compareText, type ComparePlanFacts } from "@/lib/ihealthy-compare";
import { compareLines, iHealthyCompareCard } from "@/lib/ihealthy-compare-card";
import { COMPARE_WORDS } from "@/lib/ihealthy-compare-words";
import { iHealthyFullCard } from "@/lib/ihealthy-full-card";
import { LANGS } from "@/lib/ihealthy-lang";
import { cutToColumn, ONLY_WORDS, onlyFrom, onlyPart, pricedAlone } from "@/lib/ihealthy-only";
import { WORDS } from "@/lib/ihealthy-words";

/** Pinned, as the card's own tests are: a lapsed rate table has no price at all. */
const WHILE_CURRENT = new Date("2026-09-12");
const query = (extra = "", age = 35) =>
  new URLSearchParams(`age=${age}&sex=M&base=WLF99HX&sa=50000&plan=GOLD&area=&cover=&mode=annual${extra}`);
const CODES = ["SMART", "BRONZE", "SILVER", "GOLD", "DIAMOND", "PLATINUM"];
const same = WORDS.th.samePlans;
const alone = <T extends Pick<IHealthyCard, "columns" | "premiumRows"> & { rows: never[] | IHealthyCard["rows"] }>(card: T, code: string) =>
  cutToColumn(card, CODES.indexOf(code), same);

describe("the plan an address sends alone", () => {
  it("is one of the six or nothing", () => {
    expect(onlyFrom("SILVER")).toBe("SILVER");
    expect(onlyFrom(["GOLD", "SMART"])).toBe("GOLD");
    for (const v of [undefined, null, "", "silver", "NOPE", "constructor"]) expect(onlyFrom(v)).toBeUndefined();
  });

  it("leaves every-plan addresses as they were", () => {
    expect(onlyPart(undefined)).toBe("");
    expect(onlyPart("SILVER")).toBe("&only=SILVER");
  });

  it("is the plan the picture prices, whatever `plan` says", () => {
    expect(iHealthyCard(pricedAlone(query("&only=SILVER")), WHILE_CURRENT).planLine).toBe("iHealthy Ultra Silver");
    expect(iHealthyCard(pricedAlone(query("&only=NOPE")), WHILE_CURRENT).planLine).toBe("iHealthy Ultra Gold");
  });
});

describe("a picture cut to one plan", () => {
  it("keeps that plan's figures and no other plan's, on all three pictures", () => {
    for (const make of [iHealthyCard, iHealthyFullCard, iHealthyCompareCard]) {
      const whole = make(query(), WHILE_CURRENT);
      whole.columns.forEach((column, i) => {
        const cut = cutToColumn(whole, i, same);
        expect(cut.columns).toEqual([column]);
        expect(cut.premiumRows.map((r) => r.cells)).toEqual(whole.premiumRows.map((r) => [r.cells[i]]));
        for (const row of cut.rows.filter((r) => r.cells.length > 0)) {
          expect(row.cells).toEqual([whole.rows.find((r) => r.label === row.label)!.cells[i]]);
        }
      });
    }
  });

  it("drops what the plan does not pay, and says so nowhere", () => {
    for (const make of [iHealthyCard, iHealthyFullCard, iHealthyCompareCard]) {
      const whole = make(query(), WHILE_CURRENT);
      whole.columns.forEach((_, i) => {
        const cut = cutToColumn(whole, i, same);
        expect(cut.rows.flatMap((r) => [...r.cells.map((c) => c.text), r.span ?? ""])).not.toContain("-");
        expect(JSON.stringify(cut.rows)).not.toContain(same);
      });
    }
    // Smart has no OPD; a benefit refused in words stays, because it is an answer
    const smart = alone(iHealthyFullCard(query(), WHILE_CURRENT), "SMART").rows;
    expect(smart.some((r) => r.pair)).toBe(false);
    expect(smart.some((r) => r.cells[0]?.text === "ไม่คุ้มครอง")).toBe(true);
    expect(alone(iHealthyFullCard(query(), WHILE_CURRENT), "SILVER").rows.some((r) => r.pair)).toBe(true);
  });

  it("leaves no heading over nothing, at a child's age too", () => {
    for (const age of [8, 35, 70]) {
      const whole = iHealthyFullCard(query("", age), WHILE_CURRENT);
      whole.columns.forEach((_, i) => {
        const { rows } = cutToColumn(whole, i, same);
        rows.forEach((r, n) => {
          if (r.kind === "heading") expect(rows[n + 1]?.kind).toBe("sub");
          if (r.kind === "group") {
            expect(rows[n + 1] !== undefined && rows[n + 1].kind !== "group").toBe(true);
            // the daily cash closes the table; it is not one of the group's benefits
            expect(rows[n + 1].span).toBeUndefined();
          }
        });
      });
    }
  });

  it("leaves the picture it was cut from alone", () => {
    const whole = iHealthyFullCard(query(), WHILE_CURRENT);
    const before = JSON.stringify(whole);
    alone(whole, "SMART");
    expect(JSON.stringify(whole)).toBe(before);
  });
});

describe("the words", () => {
  it("are in every language of the page", () => {
    for (const lang of LANGS) {
      const o = ONLY_WORDS[lang];
      for (const text of [o.title, o.all(4), o.one("Gold"), o.every(4), o.everyLit(6, "Gold"), o.table("Gold"), o.life("50,000")]) {
        expect(text.trim()).toBeTruthy();
      }
      for (const text of [o.one("Gold"), o.everyLit(6, "Gold"), o.table("Gold")]) expect(text).toContain("Gold");
    }
  });

  it("copies one plan's text with no word of the others", () => {
    const plan: ComparePlanFacts = { code: "SILVER", name: "Silver", ceiling: "15 ล้าน", premiums: [{ label: "รายปี", amount: "30,775" }] };
    const text = compareText(
      { age: 35, sex: "M", plans: [plan], lines: compareLines("th"), lifeSum: 50_000 },
      WORDS.th, { ...COMPARE_WORDS.th, lifeAll: ONLY_WORDS.th.life },
    );
    expect(text).toContain("🏆 Silver");
    expect(text).toContain("💼 ทุนประกันชีวิต 50,000 บาท");
    expect(text).not.toMatch(/ทุกแผน|Gold|Bronze|Smart/);
  });
});
