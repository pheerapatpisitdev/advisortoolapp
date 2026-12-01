import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { checkScript } from "@/lib/prompt-story/check";
import { checkedPromptStory } from "@/lib/prompt-story/checked";
import { figureLines, freeTail, freeWindows } from "@/lib/prompt-story/frames";
import { clipRainy, sceneAir } from "@/lib/prompt-story/stage/air";
import { stageLayer } from "@/lib/prompt-story/stage/clip";
import { sceneShotAt } from "@/lib/prompt-story/stage/shots";
import {
  readStageLook, STAGE_ACTIONS, STAGE_CAMERAS, STAGE_HELPS, STAGE_KINDS, STAGE_PLACES, STAGE_PROPS, STAGE_TROUBLES, shotTimes,
  type ActShot, type PromptScene, type StageLayout,
} from "@/lib/prompt-story/types";
import { MOTION_FPS } from "@/lib/quote-video/motion";
import type { StoryContext } from "@/lib/quote-video/story-motion";
import { planScenes } from "@/lib/quote-video/timeline";
import { sampleSecs, STAGE_SAMPLES, STAGE_SHOT_SAMPLES } from "../../remotion/prepare/stage-samples";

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

/** the words a story shot puts on screen: its heading, its actors' labels, its props' words, a number and its unit */
function shotWords(m: ActShot): string[] {
  return [
    ...(m.words ?? []).filter(Boolean), ...m.cast.flatMap((a) => (a.label ? [a.label] : [])),
    ...m.props.flatMap((p) => [...(p.word ? [p.word] : []), ...(p.value !== undefined ? [p.value.toLocaleString("en-US")] : []), ...(p.unit ? [p.unit] : [])]),
  ];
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
    // drawn dark, so the smoke renders keep covering round 1's dark special layouts (controller, 2026-11-30)
    expect(STAGE_SAMPLES.map((x) => x.input.stageLook)).toEqual(["dark", "dark"]);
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
          const html = renderToStaticMarkup(stageLayer({ scene: sc, c, t, dur, figure: null, heading, rainy, clipT: start + t, look: readStageLook(input.stageLook) }));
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

describe("the round-2 stage sample clips (story shots)", () => {
  const all = STAGE_SHOT_SAMPLES.flatMap((x) => x.input.scenes.flatMap((sc) => sc.shots ?? []));

  it("are a white portrait and a dark landscape clip, story shots mixed with special scenes", () => {
    expect(STAGE_SHOT_SAMPLES.map((x) => [x.name, x.size, readStageLook(x.input.stageLook)])).toEqual([
      ["st-free-stage-white", "portrait", "white"], ["st-free-stage-mix", "landscape", "dark"],
    ]);
    for (const { name, input } of STAGE_SHOT_SAMPLES) {
      expect(input.size, name).toBe(STAGE_SHOT_SAMPLES.find((x) => x.name === name)!.size);
      // a stage scene has a special layout or its story shots, never both
      for (const sc of input.scenes) expect(Boolean(sc.stage) !== Boolean(sc.shots?.length), name).toBe(true);
      expect(input.scenes.some((sc) => sc.stage), name).toBe(true);
      expect(input.scenes.filter((sc) => sc.shots).length * 2, name).toBeGreaterThanOrEqual(input.scenes.length);
    }
    expect(STAGE_SHOT_SAMPLES[0].input.scenes.at(-1)?.stage?.kind).toBe("end");
    // a scene of more than one shot, so the cuts are rendered
    expect(Math.max(...STAGE_SHOT_SAMPLES.flatMap((x) => x.input.scenes.map((sc) => sc.shots?.length ?? 0)))).toBe(3);
  });

  it("between them use every action, place, prop and camera at least once", () => {
    const actions = new Set(all.flatMap((m) => m.cast.flatMap((a) => [a.action, ...(a.then ? [a.then] : [])])));
    expect([...actions].sort()).toEqual([...STAGE_ACTIONS].sort());
    expect([...new Set(all.map((m) => m.place))].sort()).toEqual([...STAGE_PLACES].sort());
    expect([...new Set(all.flatMap((m) => m.props.map((p) => p.kind)))].sort()).toEqual([...STAGE_PROPS].sort());
    expect([...new Set(all.map((m) => m.camera))].sort()).toEqual([...STAGE_CAMERAS].sort());
  });

  it("pass the app's own checks against their briefs, and come through the request's check unchanged", () => {
    for (const { name, input } of STAGE_SHOT_SAMPLES) {
      expect(checkScript(input.scenes, input.brief), name).toEqual([]);
      const back = checkedPromptStory({ ...input, draftId: "00000000-0000-4000-8000-000000000000" } as unknown as Record<string, unknown>, input.narrator ?? "F");
      expect(typeof back, `${name}: ${String(back)}`).toBe("object");
      const ok = back as Exclude<typeof back, string>;
      expect(ok.scenes, name).toEqual(input.scenes);
      expect(ok.stageLook, name).toBe(input.stageLook);
      expect(ok.size, name).toBe(input.size);
    }
  });

  it("Remotion's StoryClip draws a stage clip in its look, on that look's ground (a white clip's joins never pass through black)", () => {
    const src = readFileSync(join(__dirname, "../../remotion/src/StoryClip.tsx"), "utf8");
    expect(src).toMatch(/const look = readStageLook\(freeIn\?\.stageLook\)/);
    expect(src).toMatch(/stageLayer\(\{[^}]*\blook\b[^}]*\}\)/);
    expect(src).toContain("const pal = stagePalette(look)");
    expect(src).toContain("background: stage ? (pal.backdrop ?? pal.ground)");
    expect(src).not.toContain("STORY_CLIP_COLORS.stGround");
  });

  for (const { name, size, input } of STAGE_SHOT_SAMPLES) {
    it(`${name}: every shot's layer, in the clip's look, shows its words at three times`, () => {
      const look = readStageLook(input.stageLook);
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
        // a special scene late in its length; each story shot late in its own share of the scene
        const times = sc.shots
          ? shotTimes(sc.shots.length, dur).flatMap(({ at, dur: d }, i) => [0.6, 0.7, 0.75].map((share) => ({ t: at + share * d, words: shotWords(sc.shots![i]), shot: i })))
          : [0.78, 0.88, 0.97].map((share) => ({ t: share * dur, words: wordsOf(sc.stage!), shot: -1 }));
        for (const { t, words, shot } of times) {
          if (shot >= 0) expect(sceneShotAt(sc, dur, t).index).toBe(shot);
          const html = renderToStaticMarkup(stageLayer({ scene: sc, c, t, dur, figure: null, heading, rainy, clipT: start + t, look }));
          for (const w of words) expect(html, `${name} scene ${s + 1}${shot >= 0 ? ` shot ${shot + 1}` : ""} at ${r(t)}: ${w}`).toContain(`>${w}<`);
          expect(html).not.toContain("NaN");
        }
      });
    });
  }
});

const r = (v: number) => Math.round(v * 100) / 100;
