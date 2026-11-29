import type { CSSProperties, JSX } from "react";
import { STORY_CLIP_COLORS } from "@/lib/card-theme";
import type { StoryContext } from "@/lib/quote-video/story-motion";
import { SIZES, XFADE } from "@/lib/quote-video/timeline";
import type { PromptScene } from "../types";
import { clamp, r2 } from "../motion/ease";
import { StageSubtitle, stageContact, stagePill } from "./chrome";
import { KANIT, stageBody, type StageCtx } from "./layouts";

/**
 * A ละครตัวเส้น clip's scene as Remotion's StoryClip draws it (owner, 2026-11-29): the stage's ground, the scene's
 * layout (stageBody) or the agent's card that closes the clip, the voice's subtitle, and the agent's name-and-LINE pill
 * on every scene but the card. Drawn here, without Remotion, so it can be tested and seen in a still.
 */

/**
 * One scene's layer at scene time t. `scene` null is the agent's card; `c.words` and `c.voiceSec` are the voice the
 * subtitle follows; the figure card's lines (frames.tsx figureLines) are handed in, as motionLayer's are.
 */
export function stageLayer(p: { scene: PromptScene | null; c: StoryContext; t: number; dur: number; figure: StageCtx["figure"] }): JSX.Element {
  const { scene, c, t, dur } = p;
  const { w, h } = SIZES[c.size];
  const body = scene ? stageBody(scene, { size: c.size, dur, figure: p.figure }, t) : stageContact({ contact: c.contact, customer: c.customer, narrator: c.narrator, size: c.size, t });
  return (
    <div style={{ display: "flex", position: "relative", width: w, height: h, overflow: "hidden", background: STORY_CLIP_COLORS.stGround, fontFamily: KANIT }}>
      {body}
      <StageSubtitle words={c.words} voiceSec={c.voiceSec} size={c.size} t={t} />
      {scene ? stagePill({ contact: c.contact, size: c.size }) : null}
    </div>
  );
}

/**
 * How scene `s`'s layer stands at a join, a fade through the stage's black: in over its first XFADE (the first scene
 * is there from the start), out over the next scene's first XFADE once it starts at `nextStart`. `t` is the scene's
 * own time, `T` the clip's.
 */
export function stageJoin(s: number, t: number, T: number, nextStart?: number): CSSProperties {
  const fadeIn = s > 0 ? clamp(t / XFADE) : 1;
  const fadeOut = nextStart !== undefined ? 1 - clamp((T - nextStart) / XFADE) : 1;
  return { opacity: r2(Math.min(fadeIn, fadeOut)) };
}
