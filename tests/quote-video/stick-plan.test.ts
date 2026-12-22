import { describe, expect, it } from "vitest";
import { checked } from "@/lib/quote-video/check-input";
import { quoteVideoFacts, quoteVideoScript, type Product, type SceneKey, type VideoInput } from "@/lib/quote-video/script";
import { shapeOf, stickPlan } from "@/lib/quote-video/stick-plan";
import { spokenFigures } from "@/lib/quote-video/classic-fill";

/** แอนิเมชันแบบใหม่ (owner, 2026-12-17: "ปรับใช้ทุกประกันได้เลยไหมครับ"): every plan's scenes get a picture, and only what is said is drawn */

const TODAY = new Date("2026-12-17T12:00:00+07:00");
const PLANS: Record<string, VideoInput> = {
  lp: { product: "LIFEPROTECT", variant: "WLF19H", age: 35, sex: "M", sumAssured: 1_000_000 },
  ishield: { product: "ISHIELD", variant: "WLCI10", age: 35, sex: "M", sumAssured: 1_000_000 },
  ihealthy: { product: "IHEALTHY", age: 35, sex: "M", plan: "GOLD", compare: [] },
  pension: { product: "PENSION", age: 35, sex: "M", annuityAge: 60, pay: "untilAnnuity", sumAssured: 0, monthly: 10_000 } as VideoInput,
  legacy: { product: "LEGACY", age: 30, sex: "F", tier: 1 } as VideoInput,
  plb: { product: "PLB", age: 35, sex: "M", variant: "PLB12", sumAssured: 1_000_000 } as VideoInput,
  gsaving: { product: "GSAVING", age: 35, sex: "M", premium: 50_000, rate: 3 } as VideoInput,
  twelvepl: { product: "TWELVEPL", age: 35, sex: "F", sumAssured: 1_000_000, dividend: 2 } as VideoInput,
  easyprotect: { product: "EASYPROTECT", age: 35, sex: "M", sumAssured: 1_000_000 } as VideoInput,
  lifetreasure: { product: "LIFETREASURE", variant: "H99F12A", age: 45, sex: "M", sumAssured: 10_000_000 } as VideoInput,
  ci123: { product: "CI123", age: 35, sex: "M", sumAssured: 1_000_000 },
  cancer: { product: "CANCER", age: 40, sex: "M", sumAssured: 500_000 },
  pa: { product: "PA", plan: "PAP02", cls: 1 },
  group: { product: "GROUP", kind: "health", groups: [{ biz: "biz1", plan: 3, rider: 3, count: 20 }] } as VideoInput,
};

function planFor(raw: VideoInput, length: "short" | "full" | "max" = "full") {
  const c = checked({ ...raw, style: "classic", size: "portrait", length, art: "stick" } as VideoInput);
  if (typeof c === "string") throw new Error(c);
  const f = quoteVideoFacts(c, TODAY)!;
  const script = quoteVideoScript(f, "สมชาย", "F", length);
  // a second a word, one scene after another: enough to say who is drawn when
  let at = 0;
  const scenes = script.map((s) => { const n = s.voice.split(" ").filter(Boolean).length; const sc = { key: s.key as SceneKey, voice: s.voice, start: at, dur: n + 1 }; at += n + 1; return sc; });
  const starts = scenes.map((sc) => sc.voice.split(" ").filter(Boolean).map((_, k) => k + 0.2));
  return { c, f, plan: stickPlan(f, scenes, starts, 0) };
}

describe("แอนิเมชันแบบใหม่ (stick-plan.ts)", () => {
  it("is kept by the server on a portrait Thai แบบปกติ clip only", () => {
    const ask = { ...PLANS.lp, style: "classic", length: "full", art: "stick" } as VideoInput;
    expect(checked({ ...ask, size: "portrait" })).toMatchObject({ art: "stick" });
    expect(checked({ ...ask, size: "square" })).not.toHaveProperty("art");
    expect(checked({ ...PLANS.lp, style: "classic", size: "portrait", length: "full" } as VideoInput)).not.toHaveProperty("art");
    expect(checked({ ...PLANS.ihealthy, lang: "en", style: "classic", size: "portrait", length: "full", art: "stick" } as VideoInput)).not.toHaveProperty("art");
  });

  for (const [name, raw] of Object.entries(PLANS)) {
    for (const length of ["short", "full", "max"] as const) {
      it(`${name} (${length}): every scene has a picture, and draws only figures its voice says`, () => {
        const { f, plan } = planFor(raw, length);
        expect(plan.scenes.length).toBeGreaterThan(1);
        expect(plan.scenes.at(-1)?.shape).toBe("contact");
        for (const sc of plan.scenes) {
          const said = spokenFigures(sc.words).map((x) => x.value);
          for (const item of sc.items) expect(said).toContain(item.value);
          if (sc.shape === "bars" || sc.shape === "stairs" || sc.shape === "steps") expect(sc.items.length).toBeGreaterThanOrEqual(2);
          if (sc.shape === "list") expect(sc.items.length).toBeGreaterThanOrEqual(1);
          // the road of age only where the price is a person's
          if (!f.sex) expect(["savings", "road", "bench"]).not.toContain(sc.shape);
          if (sc.road) for (const a of sc.road) { expect(a).toBeGreaterThanOrEqual(plan.road!.from); expect(a).toBeLessThanOrEqual(plan.road!.to); }
        }
      });
    }
  }

  it("tells each plan its own way", () => {
    const leads = Object.values(PLANS).map((p) => shapeOf((p.product ?? "LIFEPROTECT") as Product, "lead"));
    expect(new Set(leads).size).toBeGreaterThanOrEqual(6);
    expect(shapeOf("PENSION", "lead")).toBe("bench");
    expect(shapeOf("IHEALTHY", "lead")).toBe("hospital");
    expect(shapeOf("PLB", "lead")).toBe("burden");
    expect(shapeOf("GROUP", "lead")).toBe("team");
    expect(shapeOf("LIFEPROTECT", "contact")).toBe("contact");
  });

  it("walks the road of age from today to where the cover ends", () => {
    const { plan } = planFor(PLANS.pension);
    const lead = plan.scenes.find((s) => s.key === "lead")!;
    expect(lead.shape).toBe("bench");
    expect(lead.road).toEqual([35, 60]);
    expect(plan.scenes.find((s) => s.key === "contact")?.road?.[1]).toBe(95);
  });
});
