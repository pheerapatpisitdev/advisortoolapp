import { plainStage, type PromptScene, type StageLayout } from "../types";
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

/** is this layout about rain: the storm comes, or the umbrella helps */
export const aboutRain = (m: StageLayout): boolean =>
  ("trouble" in m && m.trouble === "storm") || ("help" in m && m.help === "umbrella");

/**
 * the layout a scene is drawn with, or none: under the premium card (showFigure, and the plan priced: `figured`) the card
 * takes the layout's place (layouts.tsx stageBody), so the layout's rain, loop and cues are not drawn or heard
 */
const shownLayout = (sc: PromptScene, figured: boolean): StageLayout | null => (sc.showFigure && figured ? null : sc.stage ?? plainStage(sc.screen));

/** does the clip have rain anywhere, so its hook, end and card rain too */
export const clipRainy = (scenes: PromptScene[], figured = false): boolean => scenes.some((sc) => {
  const m = shownLayout(sc, figured);
  return m ? aboutRain(m) : false;
});

/** a scene's air; `null` is the agent's card. A scene with no layout is drawn as its plainStage hook */
export function sceneAir(scene: PromptScene | null, rainy: boolean, figured = false): StageAir {
  const m = scene ? shownLayout(scene, figured) : null;
  if (m && aboutRain(m)) return "rain";
  if (scene && !m) return "dust";
  if (!m || m.kind === "hook" || m.kind === "end") return rainy ? "rain" : "dust";
  return "dust";
}
