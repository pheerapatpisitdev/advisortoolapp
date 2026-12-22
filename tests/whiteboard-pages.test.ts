import { describe, expect, it } from "vitest";
import { quoteVideoFacts, quoteVideoScript, type VideoInput } from "@/lib/quote-video/script";
import { stickPlan } from "@/lib/quote-video/stick-plan";
import { LIBRARY } from "@/lib/quote-video/whiteboard-library";
import { pickArt, usedArts, wbPages, type WbArt } from "@/lib/quote-video/whiteboard";

const TODAY = new Date("2026-12-21T12:00:00+07:00");
const CONTACT = { name: "ภีรพัฒน์ ตัวอย่าง", phone: "081-234-5678", line: "@unitclub" };
const ARTS: WbArt[] = LIBRARY.map((a) => ({ id: a.id, kind: a.kind, fits: a.fits, plans: a.plans ?? [], w: 600, h: 900, url: `x/${a.id}.png`, strokesUrl: `x/${a.id}.json` }));
const STROKES = Object.fromEntries(ARTS.map((a) => [a.id, [[[0, 0], [100, 100], [300, 50]] as [number, number][]]]));

/** a clip's scenes laid end to end, each word said at an even pace */
function planOf(input: VideoInput) {
  const f = quoteVideoFacts(input, TODAY)!;
  const script = quoteVideoScript(f, "", "F", "full", {});
  let t = 0;
  const scenes = script.map((s) => { const dur = Math.max(4, s.voice.split(" ").length * 0.45); const sc = { key: s.key, voice: s.voice, start: t, dur }; t += dur; return sc; });
  const starts = scenes.map((sc) => sc.voice.split(" ").filter(Boolean).map((_, k) => 0.3 + k * 0.4));
  return { f, plan: stickPlan(f, scenes, starts, 0), total: t };
}

describe("ไวท์บอร์ด", () => {
  for (const input of [
    { product: "PENSION", age: 35, sex: "M", annuityAge: 60, pay: "untilAnnuity", sumAssured: 1_000_000 },
    { product: "LIFEPROTECT", variant: "WLF19H", age: 35, sex: "M", sumAssured: 1_000_000 },
    { product: "ISHIELD", variant: "WLCI10", age: 35, sex: "F", sumAssured: 1_000_000 },
  ] as VideoInput[]) {
    it(`draws every shot of ${input.product} on a page of its own, inside its time`, () => {
      const { f, plan } = planOf(input);
      const pages = wbPages(plan, f, CONTACT, ARTS, STROKES);
      expect(pages.length).toBe(plan.scenes.reduce((n, s) => n + s.shots.length, 0));
      for (const p of pages) {
        expect(p.marks.length).toBeGreaterThan(0);
        // nothing starts after its page is gone
        for (const m of p.marks) expect(m.at).toBeLessThan(p.end);
      }
      // a picture with people drawn somewhere in the clip
      expect(pages.some((p) => p.marks.some((m) => m.kind === "art"))).toBe(true);
    });
  }
  it("fetches only the pictures a clip draws", () => {
    const { f, plan } = planOf({ product: "LIFEPROTECT", variant: "WLF19H", age: 35, sex: "M", sumAssured: 1_000_000 } as VideoInput);
    const used = usedArts(plan, f.product, ARTS);
    expect(used.length).toBeGreaterThan(0);
    expect(used.length).toBeLessThan(ARTS.length);
  });
  it("prefers iShield's own critical-illness pictures for a hospital", () => {
    const picks = Array.from({ length: 20 }, (_, i) => pickArt(ARTS, "hospital", "ISHIELD", `k${i}`).person?.id);
    expect(picks.some((id) => id?.startsWith("ci-"))).toBe(true);
    // and never for a plan they are not for
    const pension = Array.from({ length: 20 }, (_, i) => pickArt(ARTS, "hospital", "PENSION", `k${i}`).person?.id);
    expect(pension.every((id) => !id?.startsWith("ci-"))).toBe(true);
  });
});
