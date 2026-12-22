import { readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { insuredPortrait } from "../../remotion/src/insured-portrait";

it("matches every insured age from 0 through 70 to the approved portrait for each sex", () => {
  const files = new Set<string>();
  const bands = [
    [0, 1], [2, 5], [6, 11], [12, 17], [18, 29],
    [30, 39], [40, 49], [50, 59], [60, 70],
  ];
  for (const sex of ["M", "F"] as const) {
    for (const [from, to] of bands) {
      const name = from === 0 ? "newborn" : `${sex === "M" ? "m" : "f"}-${String(from).padStart(2, "0")}`;
      files.add(`${name}.jpg`);
      for (let age = from; age <= to; age++) {
        expect(insuredPortrait({ age, sex }), `${sex} age ${age}`).toBe(`portraits/${name}.jpg`);
      }
    }
  }
  const portraits = readdirSync(join(__dirname, "../../remotion/portraits")).filter((f) => f.endsWith(".jpg"));
  expect(portraits.sort()).toEqual([...files].sort());
});

it("leaves plan-only quotes and ages outside the supported range on the family photo", () => {
  for (const age of [0, 1, 18, 35]) expect(insuredPortrait({ age })).toBeUndefined();
  for (const age of [-1, 1.5, 71, NaN, Infinity]) expect(insuredPortrait({ age, sex: "F" })).toBeUndefined();
});
