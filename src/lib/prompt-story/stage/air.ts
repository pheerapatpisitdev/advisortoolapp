import { plainStage, type PromptScene, type StageLayout } from "../types";

/**
 * ละครตัวเส้น's air (owner chose ข, 2026-11-30, spec "What changes for the agent"): light rain in a scene about rain — its
 * trouble the storm or its help the umbrella — and in the hook, the end and the agent's card of a clip that has one;
 * slow dust motes in the spotlights everywhere else. The drawing (layouts.tsx, chrome.tsx) and the rain bed
 * (sound.ts) both go by it.
 */
export type StageAir = "rain" | "dust";

/** is this layout about rain: the storm comes, or the umbrella helps */
export const aboutRain = (m: StageLayout): boolean =>
  ("trouble" in m && m.trouble === "storm") || ("help" in m && m.help === "umbrella");

/** does the clip have rain anywhere, so its hook, end and card rain too */
export const clipRainy = (scenes: PromptScene[]): boolean => scenes.some((sc) => aboutRain(sc.stage ?? plainStage(sc.screen)));

/** a scene's air; `null` is the agent's card. A scene with no layout is drawn as its plainStage hook */
export function sceneAir(scene: PromptScene | null, rainy: boolean): StageAir {
  const m = scene ? scene.stage ?? plainStage(scene.screen) : null;
  if (m && aboutRain(m)) return "rain";
  if (!m || m.kind === "hook" || m.kind === "end") return rainy ? "rain" : "dust";
  return "dust";
}
