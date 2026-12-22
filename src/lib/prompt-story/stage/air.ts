import { plainStage, type ActShot, type PromptScene, type StageLayout } from "../types";
import type { StagePalette } from "./palette";

/**
 * ละครตัวเส้น's air (owner chose ข, 2026-11-30, spec "What changes for the agent"): light rain in a scene about rain — its
 * trouble the storm or its help the umbrella — and in the hook, the end and the agent's card of a clip that has one;
 * slow dust motes in the spotlights everywhere else. The drawing (layouts.tsx, chrome.tsx) and the rain bed
 * (sound.ts) both go by it. The white look (round 2, palette.ts) has no spotlights and no dust: its rain falls as in
 * the dark, and its dust air is still air (drawsDust); it sounds the same.
 */
export type StageAir = "rain" | "dust";

/** does this air draw dust motes in this look: dust air, in a look with dust (the dark; never the white) */
export const drawsDust = (air: StageAir, pal: StagePalette): boolean => air === "dust" && pal.dust !== null;

/**
 * is this layout about rain: the storm comes, or the umbrella helps; a story shot (round 2) is about rain when a cloud
 * or an umbrella is among its props
 */
export const aboutRain = (m: StageLayout | ActShot): boolean => {
  if ("place" in m) return m.props.some((p) => p.kind === "cloud" || p.kind === "umbrella");
  return ("trouble" in m && m.trouble === "storm") || ("help" in m && m.help === "umbrella");
};

/** a scene's story shots, or none: a scene with `shots` draws them (layouts.tsx stageBody) unless the card takes its place */
export const sceneShots = (sc: PromptScene, figured = false): ActShot[] | null => (sc.showFigure && figured ? null : sc.shots?.length ? sc.shots : null);

/**
 * the layout a scene is drawn with, or none: under the premium card (showFigure, and the plan priced: `figured`) the card
 * takes the layout's place (layouts.tsx stageBody), so the layout's rain, loop and cues are not drawn or heard; a scene of
 * story shots has its shots in place of a layout
 */
const shownLayout = (sc: PromptScene, figured: boolean): StageLayout | null => (sc.showFigure && figured ? null : sc.stage ?? plainStage(sc.screen));

/** does the clip have rain anywhere, so its hook, end and card rain too */
export const clipRainy = (scenes: PromptScene[], figured = false): boolean => scenes.some((sc) => {
  const shots = sceneShots(sc, figured);
  if (shots) return shots.some(aboutRain);
  const m = shownLayout(sc, figured);
  return m ? aboutRain(m) : false;
});

/**
 * a scene's air; `null` is the agent's card. A scene with no layout is drawn as its plainStage hook. A scene of story
 * shots rains when one of its shots is about rain (the drawing and the rain bed then go by each shot: shotAir)
 */
export function sceneAir(scene: PromptScene | null, rainy: boolean, figured = false): StageAir {
  const shots = scene ? sceneShots(scene, figured) : null;
  if (shots) return shots.some(aboutRain) ? "rain" : "dust";
  const m = scene ? shownLayout(scene, figured) : null;
  if (m && aboutRain(m)) return "rain";
  if (scene && !m) return "dust";
  if (!m || m.kind === "hook" || m.kind === "end") return rainy ? "rain" : "dust";
  return "dust";
}

/** a story shot's own air: rain when it is about rain, still air (the dark's dust) otherwise */
export const shotAir = (shot: ActShot): StageAir => (aboutRain(shot) ? "rain" : "dust");
