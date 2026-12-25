import { describe, expect, it } from "vitest";
import { parseFigures } from "@/lib/recruit/figures";
import { monthIncome } from "@/lib/recruit/income";
import { blankForm, cleanForm, differences, gaps, gapsLeft, numberIn, ruleGap, tidyNumber, tierGaps, toData, toForm, tryRates, type RatesForm } from "@/lib/recruit/rates-form";
import { SAMPLE_FIGURES } from "@/lib/recruit/sample";

const full = (): RatesForm => toForm(SAMPLE_FIGURES, "ตัวอย่าง");

describe("typed numbers", () => {
  it("takes commas and decimals and nothing else", () => {
    expect(["20,000", " 12.5 ", ".5", "7."].map(numberIn)).toEqual([20000, 12.5, 0.5, 7]);
    expect(["", "-5", "1e5", "สิบ", "0x10", "1.2.3"].map(numberIn)).toEqual([null, null, null, null, null, null]);
    expect(tidyNumber("1234567.5")).toBe("1,234,567.5");
    expect(tidyNumber(" สิบ ")).toBe("สิบ");
  });
});

describe("a year's form", () => {
  it("goes to the row and back without a rate changing", () => {
    const { year, sample, confirmed, ...data } = SAMPLE_FIGURES;
    expect([sample, confirmed]).toEqual([true, false]);
    expect(toData(year, full())).toEqual(data);
  });
  it("keeps a percent as the exact decimal", () => {
    const f = { ...full(), quarter: [["0", "14.35"], ["1,000", "28.7"]] as RatesForm["quarter"] };
    expect(toData(2570, f)!.quarterTiers.map((t) => t.rate)).toEqual([0.1435, 0.287]);
    expect(toForm(parseFigures(2570, true, toData(2570, f))!, "x").quarter).toEqual([["0", "14.35"], ["1,000", "28.7"]]);
  });
  it("counts every empty place, and is never put in use with one", () => {
    expect(gaps(blankForm())).toEqual({ mode: 3, quarter: 2, year: 3, keep: 1, promotion: 3, source: 1 });
    expect(gapsLeft(full())).toBe(0);
    for (const hole of [{ source: " " }, { base: "" as const }, { cap: "" }, { rounds: [] }, { rules: [] }, { title: "" }]) {
      expect(toData(2570, { ...full(), ...hole })).toBeNull();
    }
  });
  it("says which step of a bonus is out of order or out of range", () => {
    expect(tierGaps([["25,000", "10"], ["20,000", "20"], ["100,000", "800"]])).toEqual([
      { row: 1, col: 0, say: "ต้องมากกว่า 25,000 บาท" }, { row: 2, col: 1, say: "ใส่ % ระหว่าง 0–100" },
    ]);
  });
  it("asks a sum which lines it counts, and its limits to be numbers", () => {
    const sum = { id: "s", label: "รวม", kind: "sum" as const, target: "10", hint: "", of: [] as { id: string; cap: string }[] };
    expect(ruleGap(sum)).toBe("เลือกเกณฑ์ที่นำมารวม");
    expect(ruleGap({ ...sum, of: [{ id: "a", cap: "หก" }] })).toBe("ยอดสูงสุดต้องเป็นตัวเลข");
    expect(ruleGap({ ...sum, of: [{ id: "a", cap: "" }] })).toBe("");
  });
});

describe("what a browser sent", () => {
  it("becomes a form whatever it was", () => {
    for (const raw of [null, 5, "x", [], { mode: null, quarter: [null], rules: [null, { id: "" }], rounds: "x", base: "both" }]) expect(cleanForm(raw)).toEqual(blankForm());
    expect(cleanForm(full())).toEqual(full());
  });
  it("keeps only real months, one line an id, and a sum of money lines above it", () => {
    const got = cleanForm({
      rounds: [7, 1, 7, 13, 1.5],
      rules: [
        { id: "a", label: "ก", kind: "baht", target: "1" }, { id: "a", label: "ซ้ำ", kind: "baht", target: "1" }, { id: "p", label: "คน", kind: "people", target: "3" },
        { id: "s", label: "รวม", kind: "sum", target: "9", of: [{ id: "a", cap: "5" }, { id: "p", cap: "" }, { id: "later", cap: "" }, { id: "a", cap: "6" }] },
        { id: "later", label: "ข", kind: "baht", target: "1" }, { id: "x", label: "แปลก", kind: "constructor", target: "1" },
      ],
    });
    expect(got.rounds).toEqual([1, 7]);
    expect(got.rules.map((r) => r.id)).toEqual(["a", "p", "s", "later", "x"]);
    expect(got.rules[2].of).toEqual([{ id: "a", cap: "5" }]);
    expect(got.rules[4].kind).toBe("baht");
  });
});

describe("before a year is used", () => {
  it("works a month out exactly as the agents' calculator does", () => {
    const input = { cases: 3, premium: 25_000, ratePct: 30, mode: "monthly" as const, persistencyPct: 100 };
    expect(tryRates(full(), { cases: "3", premium: "25,000", rate: "30", mode: "monthly" })).toEqual(monthIncome(input, SAMPLE_FIGURES));
    expect(tryRates({ ...full(), cap: "" }, { cases: "3", premium: "25,000", rate: "30", mode: "monthly" })).toBeNull();
    expect(tryRates(full(), { cases: "", premium: "25,000", rate: "30", mode: "monthly" })).toBeNull();
  });
  it("tells every kind of change, and none when only commas differ", () => {
    const was = full();
    expect(differences(was, { ...full(), quarter: was.quarter.map(([m, r]) => [m.replace(/,/g, ""), r]) })).toEqual([]);
    const now: RatesForm = {
      ...full(), mode: { ...was.mode, semi: "95" }, quarter: [...was.quarter, ["900,000", "40"]], year: was.year.slice(0, -1), base: "credit", cap: "90", title: "ใหม่", rounds: [4], source: "ฉบับใหม่",
      rules: was.rules.map((r, i) => (i === 0 ? { ...r, hint: "ต่างไป" } : r.kind === "sum" ? { ...r, of: r.of.map((o) => ({ ...o, cap: "" })) } : r)).slice(0, -1),
    };
    const said = differences(was, now).map((d) => d.what);
    expect(said).toEqual([
      "ผลงานงวดราย 6 เดือน", `โบนัสไตรมาส ขั้นที่ ${was.quarter.length + 1}`, `โบนัสสิ้นปี ขั้นที่ ${was.year.length}`, "โบนัสสิ้นปี คิดจาก", "ความยั่งยืนสูงสุด", "ตำแหน่งถัดไป", "รอบเลื่อนตำแหน่ง",
      `เกณฑ์ ${was.rules[0].label}`, `เกณฑ์ ${was.rules.find((r) => r.kind === "sum")!.label}`, `เกณฑ์ ${was.rules.at(-1)!.label}`, "ที่มาของอัตรา",
    ]);
  });
});
