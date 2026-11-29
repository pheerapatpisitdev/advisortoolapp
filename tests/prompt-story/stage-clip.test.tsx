import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { checkScript } from "@/lib/prompt-story/check";
import { figureLines, freeTail, freeWindows } from "@/lib/prompt-story/frames";
import { clipRainy, sceneAir } from "@/lib/prompt-story/stage/air";
import { stageLayer } from "@/lib/prompt-story/stage/clip";
import { STAGE_HELPS, STAGE_KINDS, STAGE_TROUBLES, type PromptScene, type StageLayout } from "@/lib/prompt-story/types";
import { MOTION_FPS } from "@/lib/quote-video/motion";
import type { StoryContext } from "@/lib/quote-video/story-motion";
import { planScenes } from "@/lib/quote-video/timeline";
import { sampleSecs, STAGE_SAMPLES } from "../../remotion/prepare/stage-samples";

/**
 * ละครตัวเส้น's sample clips as Remotion's StoryClip draws them (remotion/prepare/stage-samples.ts, rendered by the ship
 * script): every scene's layer, late in its scene and at the scene's length the clip plans, shows all its words.
 */
const CONTACT = { name: "ภีรพัฒน์ ตัวอย่าง", phone: "081-234-5678", line: "@unitclub" };

/** the words a stage layout puts on screen */
function wordsOf(m: StageLayout): string[] {
  switch (m.kind) {
    case "hook": return m.lines.filter(Boolean);
    case "split": return [m.bad, m.good, m.troubleWord, m.helpWord];
    case "number": return [m.tag, m.unit, m.who, m.value.toLocaleString("en-US")];
    case "rescue": return [m.who, m.helpWord, ...m.ticks];
    case "alone": return [m.who, m.troubleWord];
    case "end": return [...m.lines];
  }
}

describe("the stage sample clips", () => {
  it("cover every kind, and every trouble and every help exactly once", () => {
    const stages = STAGE_SAMPLES.flatMap((x) => x.input.scenes.map((sc) => sc.stage!));
    expect(new Set(stages.map((m) => m.kind))).toEqual(new Set(STAGE_KINDS.map((k) => k.id)));
    const troubles = stages.flatMap((m) => ("trouble" in m ? [m.trouble] : []));
    const helps = stages.flatMap((m) => ("help" in m ? [m.help] : []));
    expect([...troubles].sort()).toEqual([...STAGE_TROUBLES].sort());
    expect([...helps].sort()).toEqual([...STAGE_HELPS].sort());
    expect(STAGE_SAMPLES.map((x) => x.size)).toEqual(["portrait", "landscape"]);
  });

  it("pass the app's own check against their briefs", () => {
    for (const { name, input } of STAGE_SAMPLES) expect(checkScript(input.scenes, input.brief), name).toEqual([]);
  });

  for (const { name, size, input } of STAGE_SAMPLES) {
    it(`${name}: every scene's layer shows its words at three times`, () => {
      const plans = planScenes(input.scenes.map((sc) => ({
        key: "freeScene" as const, voice: sc.voice, voiceSec: sampleSecs(sc.voice), windows: freeWindows(), fps: MOTION_FPS, ...freeTail(sc, sampleSecs(sc.voice)),
      })));
      const first = input.scenes.find((sc) => sc.stage?.kind === "hook")?.stage;
      const heading = first?.kind === "hook" ? first.lines : undefined;
      const rainy = clipRainy(input.scenes);
      input.scenes.forEach((sc, s) => {
        const { start, dur } = plans[s];
        const c: StoryContext = {
          input: {} as StoryContext["input"], size, customer: "", narrator: input.narrator ?? "F", contact: CONTACT, crowd: [], faces: {},
          words: sc.voice.split(" ").filter(Boolean), voiceSec: sampleSecs(sc.voice),
        };
        for (const share of [0.78, 0.88, 0.97]) {
          const t = share * dur;
          const html = renderToStaticMarkup(stageLayer({ scene: sc, c, t, dur, figure: null, heading, rainy, clipT: start + t }));
          for (const w of wordsOf(sc.stage!)) expect(html, `${name} scene ${s + 1} (${sc.stage!.kind}) at ${share}: ${w}`).toContain(`>${w}<`);
          expect(html).not.toContain("NaN");
        }
      });
      // the agent's card closes the clip: its name and LINE, in the clip's air
      const card = renderToStaticMarkup(stageLayer({
        scene: null, c: { input: {} as StoryContext["input"], size, customer: "", narrator: input.narrator ?? "F", contact: CONTACT, crowd: [], faces: {}, words: ["ทัก"], voiceSec: 2 },
        t: 3, dur: 5, figure: null, heading, rainy, clipT: 40,
      }));
      expect(card).toContain(CONTACT.name);
      expect(card).toContain(`LINE ${CONTACT.line}`);
      expect(card).not.toContain("NaN");
    });
  }

  it("rain only where the owner wants it: st-free-stage's storm and umbrella make its hook and end rain too; st-free-stage-2 has none", () => {
    const [shop, home] = STAGE_SAMPLES.map((x) => x.input);
    expect(clipRainy(shop.scenes)).toBe(true);
    expect(shop.scenes.map((sc) => sceneAir(sc, true))).toEqual(["rain", "rain", "dust", "dust", "dust", "rain"]);
    expect(clipRainy(home.scenes)).toBe(false);
    expect(home.scenes.map((sc) => sceneAir(sc, false))).toEqual(["dust", "dust", "dust", "dust", "dust", "dust"]);
  });

  it("a figure scene is dust, and its layout does not make the clip rainy, when the card is drawn", () => {
    const storm: StageLayout = { kind: "alone", who: "ก", trouble: "storm", troubleWord: "ฝน" };
    const sc: PromptScene = { voice: "ก", screen: "ข", picture: "", stage: storm, showFigure: true };
    expect(sceneAir(sc, false)).toBe("rain");
    expect(sceneAir(sc, false, true)).toBe("dust");
    expect(clipRainy([sc])).toBe(true);
    expect(clipRainy([sc], true)).toBe(false);
  });

  it("a figure scene shows the plan's figure lines in place of its layout", () => {
    const { input } = STAGE_SAMPLES[0];
    const figure = figureLines({ ...input, figure: { plan: "LIFEPROTECT", variant: "WLF19H", sex: "M", age: 35, sumAssured: 1_000_000, annual: 25_000, monthly: 2_200 } as never });
    expect(figure?.length).toBeGreaterThan(0);
    const sc = { ...input.scenes[4], showFigure: true };
    const c: StoryContext = { input: {} as StoryContext["input"], size: "portrait", customer: "", narrator: "M", contact: CONTACT, crowd: [], faces: {}, words: ["ก"], voiceSec: 2 };
    const html = renderToStaticMarkup(stageLayer({ scene: sc, c, t: 3, dur: 5, figure, rainy: true }));
    for (const l of figure!) expect(html).toContain(`>${l.text}<`);
    expect(html).not.toContain(">นอนโรงพยาบาล<");
  });
});
