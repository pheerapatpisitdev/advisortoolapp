import { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { ClassicClipProps } from "@/lib/quote-video/remotion";
import type { OverlayState } from "@/lib/quote-video/timeline";
import { stickPlan } from "@/lib/quote-video/stick-plan";
import { StickFrame } from "@/lib/quote-video/stick";
import { classicCues } from "@/lib/quote-video/fx-cues";
import { loadFonts } from "./Clip";
import { FxSound } from "./Fx";

/**
 * วิดีโอนำเสนอ's แอนิเมชันแบบใหม่ (owner, 2026-12-17): a แบบปกติ clip's props — its scenes, its voice, when each word
 * is said — drawn as the stick-figure stage (src/lib/quote-video/stick.tsx) instead of the card. ClassicClip hands a
 * clip over here when its props say art "stick".
 */

/** when each word of a scene is first lit, in scene time, from its overlay frames (ClassicClip's own reading) */
function wordStarts(frames: { t: number; state: OverlayState }[], n: number): number[] {
  const at = Array.from({ length: n }, () => Infinity);
  for (const f of frames) for (let k = 0; k <= Math.min(f.state.word, n - 1); k++) if (at[k] === Infinity) at[k] = f.t;
  return at;
}

export function StickClip(p: ClassicClipProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [handle] = useState(() => delayRender("fonts"));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    loadFonts().then(() => { setReady(true); continueRender(handle); }).catch((e) => { console.error(e); throw e; });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const plan = useMemo(() => {
    const starts = p.scenes.map((sc) => wordStarts(sc.frames, sc.voice.split(" ").filter(Boolean).length));
    return stickPlan(p.facts, p.scenes, starts, p.shown.hookWords ?? 0, p.story);
  }, [p]);
  if (!ready) return null;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <StickFrame plan={plan} facts={p.facts} contact={p.contact} T={frame / fps} />
      <Audio src={/^https?:\/\//.test(p.audio) ? p.audio : staticFile(p.audio)} />
      {p.fx ? <FxSound music={p.fx.music} cues={classicCues(p.scenes)} scenes={p.scenes} total={p.total} fps={fps} /> : null}
    </AbsoluteFill>
  );
}
