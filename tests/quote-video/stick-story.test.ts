import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { checked } from "@/lib/quote-video/check-input";
import { quoteVideoFacts, quoteVideoScript, type SceneKey, type VideoInput } from "@/lib/quote-video/script";
import { oneLine, StickFrame } from "@/lib/quote-video/stick";
import { stickPlan } from "@/lib/quote-video/stick-plan";
import { castOf, cleanCaption, cleanStory, randomStory, readStory, rng, shapesFor, storyParts, OPENINGS } from "@/lib/quote-video/stick-story";
import { freshBrief } from "@/lib/quote-video/stick-director";
import { roadOf, spokenFigures } from "@/lib/quote-video/classic-fill";
import { tableOf, tableShapes } from "@/lib/quote-video/stick-table";

/** แอนิเมชันแบบใหม่ as a fresh story every clip (owner, 2026-12-18: "ให้เอไอช่วยร่าง Story ขึ้นมาใหม่หมดเลย", "ให้ดูเป็น Story") */

const TODAY = new Date("2026-12-17T12:00:00+07:00");
const PLANS: Record<string, VideoInput> = {
  lp: { product: "LIFEPROTECT", variant: "WLF19H", age: 35, sex: "M", sumAssured: 1_000_000 },
  ihealthy: { product: "IHEALTHY", age: 35, sex: "M", plan: "GOLD", compare: [] },
  pension: { product: "PENSION", age: 35, sex: "M", annuityAge: 60, pay: "untilAnnuity", sumAssured: 0, monthly: 10_000 } as VideoInput,
  ci123: { product: "CI123", age: 35, sex: "M", sumAssured: 1_000_000 },
  pa: { product: "PA", plan: "PAP02", cls: 1 },
  group: { product: "GROUP", kind: "health", groups: [{ biz: "biz1", plan: 3, rider: 3, count: 20 }] } as VideoInput,
};

function setup(raw: VideoInput, length: "full" | "max" = "full", hook = 3) {
  const c = checked({ ...raw, style: "classic", size: "portrait", length, art: "stick" } as VideoInput);
  if (typeof c === "string") throw new Error(c);
  const f = quoteVideoFacts(c, TODAY)!;
  const script = quoteVideoScript(f, "สมชาย", "F", length);
  let at = 0;
  const scenes = script.map((s) => { const n = s.voice.split(" ").filter(Boolean).length; const sc = { key: s.key as SceneKey, voice: s.voice, start: at, dur: n + 1 }; at += n + 1; return sc; });
  const starts = scenes.map((sc) => sc.voice.split(" ").filter(Boolean).map((_, k) => k + 0.2));
  return { f, scenes, starts, hook };
}

describe("แอนิเมชันแบบใหม่ storyboard (stick-story.ts)", () => {
  for (const [name, raw] of Object.entries(PLANS)) {
    it(`${name}: different clips get different stories, each drawing only what its own words say`, () => {
      const { f, scenes, starts, hook } = setup(raw);
      const road = Boolean(roadOf(f));
      const boards = [1, 2, 3, 4, 5].map((seed) => {
        const parts = storyParts(scenes, hook, rng(seed));
        return randomStory(f.product, parts, road, castOf(f.product, undefined, rng(seed)), seed);
      });
      // more shots than scenes, and no two clips told alike
      for (const b of boards) expect(b.scenes.flat().length).toBeGreaterThan(scenes.length);
      expect(new Set(boards.map((b) => JSON.stringify(b.scenes.map((s) => s.map((x) => x.shape))))).size).toBeGreaterThan(3);
      for (const b of boards) {
        expect(readStory(b, scenes)).toBeDefined();
        const plan = stickPlan(f, scenes, starts, hook, b);
        expect(plan.scenes.at(-1)?.shape).toBe("contact");
        for (const sc of plan.scenes) {
          for (const sh of sc.shots) {
            const said = spokenFigures(sc.words.slice(sh.k0, sh.k1)).map((x) => x.value);
            for (const item of sh.items) expect(said).toContain(item.value);
            if (["bars", "stairs", "steps", "scale"].includes(sh.shape)) expect(sh.items.length).toBeGreaterThanOrEqual(2);
            if (!road) expect(["savings", "road", "bench"]).not.toContain(sh.shape);
            expect(sh.end).toBeGreaterThan(sh.at);
          }
        }
        // the opening question is its own shot
        expect(OPENINGS).toContain(b.scenes[0][0].shape);
      }
    });
  }

  it("keeps a model's storyboard only where it is allowed", () => {
    const { f, scenes, hook } = setup(PLANS.lp);
    const parts = storyParts(scenes, hook, rng(9));
    const fb = randomStory(f.product, parts, true, "family", 9);
    const raw = {
      premise: "พ่อลูกสองที่ภูเก็ต", cast: "parents",
      scenes: parts.map((ps) => ps.map(() => ({ shape: "rocket", camera: "spin", caption: "ได้ 2 ล้าน" }))),
    };
    const s = cleanStory(raw, f.product, parts, true, fb);
    expect(s.cast).toBe("parents");
    s.scenes.forEach((shots, i) => shots.forEach((x, j) => {
      expect(x.shape).toBe(fb.scenes[i][j].shape);
      expect(x.caption).toBeUndefined();
      expect(x.k).toBe(parts[i][j].k);
    }));
    const good = cleanStory({ scenes: parts.map((ps) => ps.map((p) => ({ shape: shapesFor(f.product, p, true).at(-1), camera: "push", caption: "วันที่ฝนตก" }))) }, f.product, parts, true, fb);
    good.scenes.forEach((shots, i) => shots.forEach((x, j) => expect(x.shape).toBe(shapesFor(f.product, parts[i][j], true).at(-1))));
    expect(good.scenes[0][0].caption).toBe("วันที่ฝนตก");
  });

  it("writes no figure or banned word as a chapter line", () => {
    expect(cleanCaption("ก้าวแรกของบ้าน")).toBe("ก้าวแรกของบ้าน");
    expect(cleanCaption("อายุ 60")).toBeUndefined();
    expect(cleanCaption("วันที่ต้องเสียชีวิต")).toBeUndefined();
    expect(cleanCaption("Hello")).toBeUndefined();
    expect(cleanCaption("ยาวเกินไปมากมากมากมากมากมากมากมาก")).toBeUndefined();
  });

  it("draws a clip without a storyboard, or with one that no longer fits, the standing way", () => {
    const { f, scenes, starts, hook } = setup(PLANS.pension);
    const plain = stickPlan(f, scenes, starts, hook);
    expect(plain.cast).toBeNull();
    expect(plain.scenes[0].shots[0].shape).toBe("think");
    const parts = storyParts(scenes, hook, rng(1));
    const b = randomStory(f.product, parts, true, "partner", 1);
    expect(readStory({ ...b, scenes: b.scenes.slice(1) }, scenes)).toBeUndefined();
    expect(stickPlan(f, scenes, starts, hook, { ...b, scenes: b.scenes.slice(1) }).cast).toBeNull();
  });

  it("draws no line scenery behind the stage, a storyboard kept with a place included (owner, 2026-12-20)", () => {
    const { f, scenes, starts } = setup(PLANS.lp);
    const draw = (extra: object) => {
      const story = { v: 1, premise: "", cast: "family", scenes: scenes.map(() => [{ k: 0, shape: "tree", camera: "push", ...extra }]) };
      const plan = stickPlan(f, scenes, starts, 0, story);
      return renderToStaticMarkup(createElement(StickFrame, { plan, facts: f, contact: { name: "สมชาย", phone: "" }, T: scenes[0].dur * 0.9 }));
    };
    const bare = draw({});
    expect(draw({ place: "cafe" })).toBe(bare);
    // the coin tree's coins are seen face on
    expect(bare.match(/>฿</g)).toHaveLength(6);
  });

  it("keeps the amounts said earlier on one line, clear of the picture below (owner, 2026-12-20)", () => {
    expect(oneLine(["ทำทุน 1 ล้าน"])).toEqual({ texts: ["ทำทุน 1 ล้าน"], size: 34 });
    const two = oneLine(["ประมาณ 37,143 บาท", "และตอนครบสัญญาอีกประมาณ 140,608 บาท"]);
    expect(two.texts).toHaveLength(2);
    expect(two.size).toBeLessThan(34);
    // two that would be too small to read together: the latest alone
    const long = "และตอนครบสัญญาอีกประมาณ 140,608 บาท";
    expect(oneLine([long, long]).texts).toEqual([long]);
    const { f, scenes, starts } = setup(PLANS.pension);
    const plan = stickPlan(f, scenes, starts, 0, { v: 1, premise: "", cast: "family", scenes: scenes.map(() => [{ k: 0, shape: "talk", camera: "push" }]) });
    const drawn = scenes.map((sc) => renderToStaticMarkup(createElement(StickFrame, { plan, facts: f, contact: { name: "สมชาย", phone: "" }, T: sc.start + sc.dur * 0.95 }))).join("");
    expect(drawn).toContain("white-space:nowrap");
  });

  it("gives an auto brief a story and a customer of its own each time, keeping what the agent picked", () => {
    const { f } = setup(PLANS.lp);
    const picks = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => JSON.stringify(freshBrief({ hook: "auto" }, f, s))));
    expect(picks.size).toBeGreaterThan(2);
    expect(freshBrief({ hook: "question", story: "depend", audience: "single" }, f, 3)).toMatchObject({ story: "depend", audience: "single" });
    expect(freshBrief({ hook: "plain" }, f, 3)).toEqual({ hook: "plain" });
  });
  it("tells the plan's own benefit table at least once, from its own figures (owner, 2026-12-18)", () => {
    for (const [name, raw] of Object.entries(PLANS)) {
      const { f, scenes, starts, hook } = setup(raw);
      const table = tableOf(f);
      const tables = tableShapes(table);
      expect(tables.length, name).toBeGreaterThan(0);
      for (const seed of [1, 2, 3]) {
        const parts = storyParts(scenes, hook, rng(seed));
        const b = randomStory(f.product, parts, Boolean(roadOf(f)), "family", seed, tables);
        const told = b.scenes.flat().map((x) => x.shape).filter((s) => tables.includes(s as never));
        expect(told.length, name).toBeGreaterThanOrEqual(1);
        // the policy value table itself, in every clip of a plan that has one
        if (table?.rows) expect(told, name).toContain("slot");
        const plan = stickPlan(f, scenes, starts, hook, b);
        expect(plan.table?.cover.map((r) => r.amount)).toEqual(f.cover.slice(0, 5).map((r) => r.amount));
        for (const sc of plan.scenes) for (const sh of sc.shots) if (tables.includes(sh.shape as never)) expect(sh.camera).toBe("still");
      }
    }
  });
});
