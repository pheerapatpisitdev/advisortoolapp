import { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { ClassicClipProps } from "@/lib/quote-video/remotion";
import type { OverlayState } from "@/lib/quote-video/timeline";
import { stickPlan } from "@/lib/quote-video/stick-plan";
import { penTimes, usedArts, WhiteboardFrame, wbPages, type WbStrokes } from "@/lib/quote-video/whiteboard";
import { classicCues } from "@/lib/quote-video/fx-cues";
import { loadFonts } from "./Clip";
import { FxSound } from "./Fx";

/**
 * วิดีโอนำเสนอแบบไวท์บอร์ด (owner, 2026-12-21): a แบบปกติ clip's props — its scenes, its voice, when each word is
 * said, its storyboard — drawn on a whiteboard by a real hand (src/lib/quote-video/whiteboard.tsx), the pictures
 * from คลังรูปไวท์บอร์ด (props.board). ClassicClip hands a clip over here when its props say art "whiteboard".
 */

function wordStarts(frames: { t: number; state: OverlayState }[], n: number): number[] {
  const at = Array.from({ length: n }, () => Infinity);
  for (const f of frames) for (let k = 0; k <= Math.min(f.state.word, n - 1); k++) if (at[k] === Infinity) at[k] = f.t;
  return at;
}

const HANDS = { black: staticFile("whiteboard/hand-black.png"), blue: staticFile("whiteboard/hand-blue.png"), red: staticFile("whiteboard/hand-red.png") };
/** a marker on a whiteboard, looped under every run of the pen, quiet under the voice */
const PEN = staticFile("whiteboard/pen.mp3");
const linkOf = (u: string) => (/^https?:\/\//.test(u) ? u : staticFile(u));
const loadImage = (src: string) => new Promise<void>((ok) => { const i = new Image(); i.onload = () => ok(); i.onerror = () => ok(); i.src = src; });

export function WhiteboardClip(p: ClassicClipProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [handle] = useState(() => delayRender("fonts, hands and the pictures' strokes"));
  const [strokes, setStrokes] = useState<WbStrokes | null>(null);
  const plan = useMemo(() => {
    const starts = p.scenes.map((sc) => wordStarts(sc.frames, sc.voice.split(" ").filter(Boolean).length));
    return stickPlan(p.facts, p.scenes, starts, p.shown.hookWords ?? 0, p.story);
  }, [p]);
  // a sample's pictures sit in the bundle (remotion/whiteboard/sample.test.ts); a clip's are links
  const board = useMemo(() => (p.board ?? []).map((a) => ({ ...a, url: linkOf(a.url), strokesUrl: linkOf(a.strokesUrl) })), [p]);
  const used = useMemo(() => usedArts(plan, p.facts.product, board), [plan, p, board]);
  useEffect(() => {
    // the strokes are set last: the pages measure their words, so the fonts must be in first
    const got = Promise.all(used.map(async (a) => {
      const r = await fetch(a.strokesUrl);
      if (!r.ok) throw new Error(`strokes of ${a.id}: ${r.status}`);
      return [a.id, ((await r.json()) as { strokes: WbStrokes[string] }).strokes] as const;
    }));
    Promise.all([loadFonts(), document.fonts.ready, ...Object.values(HANDS).map(loadImage), ...used.map((a) => loadImage(a.url))])
      .then(() => got)
      .then((pairs) => { setStrokes(Object.fromEntries(pairs)); continueRender(handle); })
      .catch((e) => { console.error(e); throw e; });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pages = useMemo(() => (strokes ? wbPages(plan, p.facts, p.contact, used, strokes) : null), [plan, p, used, strokes]);
  if (!pages || !strokes) return null;
  return (
    <AbsoluteFill style={{ background: "#fbfaf6" }}>
      <WhiteboardFrame pages={pages} strokes={strokes} contact={p.contact} T={frame / fps} hands={HANDS} />
      <Audio src={/^https?:\/\//.test(p.audio) ? p.audio : staticFile(p.audio)} />
      {penTimes(pages).map(([a, b]) => (
        <Sequence key={a} from={Math.round(a * fps)} durationInFrames={Math.max(1, Math.round((b - a) * fps))}>
          <Audio src={PEN} loop volume={(f) => 0.16 * Math.min(1, f / 3, (Math.round((b - a) * fps) - f) / 3)} />
        </Sequence>
      ))}
      {p.fx ? <FxSound music={p.fx.music} cues={classicCues(p.scenes)} scenes={p.scenes} total={p.total} fps={fps} /> : null}
    </AbsoluteFill>
  );
}
