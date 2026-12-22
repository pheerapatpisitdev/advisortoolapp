import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LIBRARY, PEOPLE, PROPS, artFor, drawList } from "@/lib/quote-video/whiteboard-library";

describe("คลังรูปไวท์บอร์ด", () => {
  it("holds 33 people and 18 props, drawn in 36 AI pictures", () => {
    expect(PEOPLE).toHaveLength(33);
    expect(PROPS).toHaveLength(18);
    expect(drawList()).toHaveLength(36);
    expect(new Set(LIBRARY.map((a) => a.id)).size).toBe(LIBRARY.length);
  });
  it("asks for line art with no words in every picture", () => {
    for (const d of drawList()) expect(d.prompt).toMatch(/no text, no letters, no numbers/);
  });
  it("tells every storyboard picture a person can tell", () => {
    for (const s of ["think", "family", "burden", "hospital", "shield", "savings", "road", "bench", "jar", "team", "talk", "qa", "contact", "rain", "clock", "phone", "walk", "dream", "house", "umbrella", "hug", "desk", "tree", "mountain", "calendar"] as const) {
      expect(artFor(s, "PENSION", 1).person, s).toBeDefined();
    }
  });
  it("draws no person for a chart, and the same pictures for the same seed", () => {
    expect(artFor("ledger" as never, "PENSION", 2).person).toBeUndefined();
    expect(artFor("bench", "PENSION", 5)).toEqual(artFor("bench", "PENSION", 5));
  });
  it("skips pictures not in the library yet", () => {
    const got = artFor("bench", "PENSION", 1, new Set(["piggy"]));
    expect(got.person).toBeUndefined();
  });
});

describe("remotion/whiteboard/sheets.json", () => {
  it("lists each props sheet's cells as the library does", () => {
    const file = JSON.parse(readFileSync("remotion/whiteboard/sheets.json", "utf8")) as Record<string, string[]>;
    const want: Record<string, string[]> = {};
    for (const p of PROPS) (want[p.sheet!.id] ??= [])[p.sheet!.cell] = p.id;
    expect(file).toEqual(want);
  });
});
