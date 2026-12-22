import { describe, expect, it } from "vitest";
import { presentationLook } from "@/lib/quote-video/check-input";
import type { VideoInput } from "@/lib/quote-video/script";

// Motion Graphic came off วิดีโอนำเสนอ (owner, 2026-12-17: "ลบออกให้หน่อย")
describe("presentationLook", () => {
  const lp = { product: "LIFEPROTECT", variant: "WLF19H", age: 35, sex: "M", sumAssured: 1_000_000, length: "full" } as unknown as VideoInput;
  it("a Motion request is made แบบปกติ, its theme, น้องโล่, carried figures and recipe dropped", () => {
    const out = presentationLook({ ...lp, style: "motion", theme: "cinematic", mascot: true, carry: true, recipe: "life" } as unknown as VideoInput);
    expect(out.style).toBe("classic");
    expect(out).not.toHaveProperty("theme");
    expect(out).not.toHaveProperty("mascot");
    expect(out).not.toHaveProperty("carry");
    expect(out).not.toHaveProperty("recipe");
    expect(out).toMatchObject({ product: "LIFEPROTECT", sumAssured: 1_000_000, length: "full" });
  });
  it("แบบปกติ is left as it is", () => {
    const v = { ...lp, style: "classic" } as VideoInput;
    expect(presentationLook(v)).toBe(v);
  });
  it("เทียบ 4 แผน stays Motion, the one look it is drawn in", () => {
    const all = { product: "IHEALTHY", age: 40, sex: "F", plan: "SILVER", compare: [], allPlans: "annual", style: "motion", length: "full" } as unknown as VideoInput;
    expect(presentationLook(all)).toBe(all);
  });
});
