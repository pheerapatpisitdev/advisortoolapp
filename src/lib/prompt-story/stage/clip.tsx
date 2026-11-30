import type { CSSProperties, JSX } from "react";
import type { StoryContext } from "@/lib/quote-video/story-motion";
import { SIZES, XFADE } from "@/lib/quote-video/timeline";
import type { PromptScene, StageLook } from "../types";
import { clamp, r2 } from "../motion/ease";
import { StageSubtitle, stageContact, stagePill } from "./chrome";
import { stageBody, type StageCtx } from "./layouts";
import { KANIT } from "./pieces";
import { sceneAir } from "./air";
import { stagePalette } from "./palette";

/**
 * A ละครตัวเส้น clip's scene as Remotion's StoryClip draws it (owner, 2026-11-29): the stage's ground, the scene's
 * layout (stageBody) or the agent's card that closes the clip, the voice's subtitle, and the agent's name-and-LINE pill
 * on every scene but the card. Drawn here, without Remotion, so it can be tested and seen in a still.
 */

/**
 * One scene's layer at scene time t. `scene` null is the agent's card; `c.words` and `c.voiceSec` are the voice the
 * subtitle follows; the figure card's lines (frames.tsx figureLines) are handed in, as motionLayer's are, and so are
 * the clip's opening hook lines (the heading of every scene that has none of its own) and the clip's time `clipT`,
 * which the rain falls and the dust drifts by. `rainy` is whether the clip has rain anywhere (air.ts clipRainy): the scene's
 * air is sceneAir's. `look` is the clip's look (input.stageLook; none = white), the whole layer drawn in it.
 */
export function stageLayer(p: {
  scene: PromptScene | null; c: StoryContext; t: number; dur: number; figure: StageCtx["figure"]; heading?: StageCtx["heading"]; rainy: boolean; clipT?: number; look?: StageLook;
}): JSX.Element {
  const { scene, c, t, dur, clipT, look } = p;
  const { w, h } = SIZES[c.size];
  const air = sceneAir(scene, p.rainy, Boolean(p.figure));
  const body = scene
    ? stageBody(scene, { size: c.size, dur, figure: p.figure, heading: p.heading, clipT, air, look }, t)
    : stageContact({ contact: c.contact, customer: c.customer, narrator: c.narrator, size: c.size, t, clipT, air, look });
  return (
    <div style={{ display: "flex", position: "relative", width: w, height: h, overflow: "hidden", background: stagePalette(look).ground, fontFamily: KANIT }}>
      {body}
      <StageSubtitle words={c.words} voiceSec={c.voiceSec} size={c.size} t={t} look={look} />
      {scene ? stagePill({ contact: c.contact, size: c.size, look }) : null}
    </div>
  );
}

/**
 * How scene `s`'s layer stands at a join, a fade through the stage's ground (the black, or the white look's off-white) (spec "Motion"): the outgoing scene fades
 * out over the first half of the XFADE after the next one starts at `nextStart`, the incoming one in over the second
 * half (the first scene is there from the start). `t` is the scene's own time, `T` the clip's.
 */
const HALF = XFADE / 2;
export function stageJoin(s: number, t: number, T: number, nextStart?: number): CSSProperties {
  const fadeIn = s > 0 ? clamp((t - HALF) / HALF) : 1;
  const fadeOut = nextStart !== undefined ? 1 - clamp((T - nextStart) / HALF) : 1;
  return { opacity: r2(Math.min(fadeIn, fadeOut)) };
}
