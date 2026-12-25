import { describe, expect, it } from "vitest";
import { applyPatch, AUDIENCES, cleanSlides, newDeck, shownSlide, SLIDES, visibleSlides, type Deck } from "@/lib/recruit/deck";
import { detectIncome } from "./words";

const deck: Deck = { ...newDeck("salary", 2569), id: "00000000-0000-4000-8000-000000000001", updatedAt: "" };

describe("a new presentation", () => {
  it("has the nine pages in order, all showing", () => {
    expect(visibleSlides(deck)).toHaveLength(9);
    expect(deck.slides.map((s) => s.id)).toEqual(SLIDES.map((s) => s.id));
    expect(deck).toMatchObject({ name: "มนุษย์เงินเดือน", year: 2569 });
  });
  it("says why to each audience in words of their own", () => {
    const why = AUDIENCES.map((a) => shownSlide({ id: "why" }, a.id).points.join());
    expect(new Set(why).size).toBe(AUDIENCES.length);
  });
  it("carries no income figure in its words: those come from the calculator, with their warning", () => {
    for (const a of AUDIENCES) for (const s of SLIDES) {
      const { title, points } = shownSlide({ id: s.id }, a.id);
      expect(detectIncome([title, ...points].join(" "))).toBe(false);
    }
  });
});

describe("what an agent changes", () => {
  it("keeps every page once, whatever order or rubbish comes in", () => {
    const got = cleanSlides([{ id: "next" }, { id: "next" }, { id: "zzz" }, null, { id: "cover", hidden: true }], "zero");
    expect(got).toHaveLength(9);
    expect(got[0].id).toBe("next");
    expect(got[1]).toEqual({ id: "cover", hidden: true });
  });
  it("never takes words for the income pages or the licence page", () => {
    const got = cleanSlides([{ id: "income", title: "รายได้แน่นอน", points: ["รับรอง"] }, { id: "yours", title: "x" }, { id: "license", title: "ไม่ต้องสอบ", points: ["x"] }], "zero");
    expect(got.slice(0, 3)).toEqual([{ id: "income" }, { id: "yours" }, { id: "license" }]);
  });
  it("trims words to their length, and keeps none that are the template's own", () => {
    const [day] = cleanSlides([{ id: "day", title: " หนึ่งวันของตัวแทน ", points: ["ก".repeat(200), "", "  ข\n ค  "] }], "zero");
    expect(day.title).toBeUndefined();
    expect(day.points).toEqual(["ก".repeat(80), "ข ค"]);
  });
  it("cannot hide every page", () => {
    expect(visibleSlides({ slides: cleanSlides(SLIDES.map((s) => ({ id: s.id, hidden: true })), "zero") })).toHaveLength(1);
  });
  it("lays a change over the rest, and leaves a blank name alone", () => {
    expect(applyPatch(deck, { name: "   " }).name).toBe("มนุษย์เงินเดือน");
    const next = applyPatch(deck, { income: { ...deck.income, cases: 500 }, year: 2570 });
    expect(next.income.cases).toBe(30);
    expect(next.year).toBe(2570);
    expect(applyPatch(deck, { slides: [{ id: "next" }] }).year).toBe(2569);
  });
});
