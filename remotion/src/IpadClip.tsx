import { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { ClassicClipProps } from "@/lib/quote-video/remotion";
import type { OverlayState } from "@/lib/quote-video/timeline";
import { stickPlan } from "@/lib/quote-video/stick-plan";
import { IpadBook, IpadFrame, IpadPainter, ipadArts, ipadPages, ipadPenTimes, type IpadImages, type IpadRoom } from "@/lib/quote-video/ipad";
import type { WbArt, WbStrokes } from "@/lib/quote-video/whiteboard";
import { classicCues } from "@/lib/quote-video/fx-cues";
import { loadFonts } from "./Clip";
import { FxSound } from "./Fx";

/**
 * วิดีโอนำเสนอแบบมือเขียนบน iPad (owner, 2026-12-24): a แบบปกติ clip's props — its scenes, its voice, when each word
 * is said, its storyboard — written by a hand with a stylus on a tablet (src/lib/quote-video/ipad.tsx), the pictures
 * from คลังรูปไวท์บอร์ด (props.board). ClassicClip hands a clip over here when its props say art "ipad".
 */

function wordStarts(frames: { t: number; state: OverlayState }[], n: number): number[] {
  const at = Array.from({ length: n }, () => Infinity);
  for (const f of frames) for (let k = 0; k <= Math.min(f.state.word, n - 1); k++) if (at[k] === Infinity) at[k] = f.t;
  return at;
}

const TABLE = staticFile("ipad/table.jpg"), HAND = staticFile("ipad/hand.webp"), SHADOWS: [string, string] = [staticFile("ipad/shadow-near.webp"), staticFile("ipad/shadow-far.webp")];
/** ไวท์บอร์ด's marker sound, softer: a stylus on glass */
const PEN = staticFile("whiteboard/pen.mp3");
const linkOf = (u: string) => (/^https?:\/\//.test(u) ? u : staticFile(u));
/** decoded, and readable by the canvas that takes its ink (the bucket allows any origin) */
const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => no(new Error(`picture not loaded: ${src.split("?")[0]}`)); i.src = src; });
export async function loadPen() {
  await Promise.all([[500, "Mali-500"], [600, "Mali-600"]].map(async ([weight, file]) => {
    document.fonts.add(await new FontFace("MaliPen", `url(${staticFile(`fonts/${file}.ttf`)})`, { weight: String(weight) }).load());
  }));
}

export function IpadClip(p: ClassicClipProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [handle] = useState(() => delayRender("fonts, the hand and the pictures' strokes"));
  const [got, setGot] = useState<{ used: WbArt[]; strokes: WbStrokes; images: IpadImages; room: IpadRoom } | null>(null);
  const plan = useMemo(() => {
    const starts = p.scenes.map((sc) => wordStarts(sc.frames, sc.voice.split(" ").filter(Boolean).length));
    return stickPlan(p.facts, p.scenes, starts, p.shown.hookWords ?? 0, p.story);
  }, [p]);
  // a sample's pictures sit in the bundle; a clip's are links
  const board = useMemo(() => (p.board ?? []).map((a) => ({ ...a, url: linkOf(a.url), strokesUrl: linkOf(a.strokesUrl) })), [p]);
  useEffect(() => {
    (async () => {
      // the pages measure their words, so the fonts must be in before the first of them is laid out
      await Promise.all([loadFonts(), loadPen()]);
      await document.fonts.ready;
      const used = ipadArts(plan, p.facts, board, p.pad);
      const pictures = used.map(async (a) => {
        const r = await fetch(a.strokesUrl);
        if (!r.ok) throw new Error(`strokes of ${a.id}: ${r.status}`);
        return [a.id, ((await r.json()) as { strokes: WbStrokes[string] }).strokes, await loadImage(a.url)] as const;
      });
      const [all, table, hand, near, far] = await Promise.all([Promise.all(pictures), loadImage(TABLE), loadImage(HAND), loadImage(SHADOWS[0]), loadImage(SHADOWS[1])]);
      setGot({ used, strokes: Object.fromEntries(all.map(([id, s]) => [id, s])), images: Object.fromEntries(all.map(([id, , i]) => [id, i])), room: { table, hand, shadows: [near, far] } });
      continueRender(handle);
    })().catch((e) => { console.error(e); throw e; });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const book = useMemo(() => (got ? new IpadBook(ipadPages(plan, p.facts, p.contact, got.used, got.strokes, p.pad), got.images, got.strokes, p.padDark === true) : null), [plan, p, got]);
  const painter = useMemo(() => (book && got ? new IpadPainter(book, p.contact, got.room) : null), [book, got, p.contact]);
  if (!book || !painter) return null;
  return (
    <AbsoluteFill style={{ background: "#8a6440" }}>
      <IpadFrame painter={painter} T={frame / fps} />
      <Audio src={linkOf(p.audio)} />
      {ipadPenTimes(book.pages).map(([a, b]) => (
        <Sequence key={a} from={Math.round(a * fps)} durationInFrames={Math.max(1, Math.round((b - a) * fps))}>
          <Audio src={PEN} loop volume={(f) => 0.09 * Math.min(1, f / 3, (Math.round((b - a) * fps) - f) / 3)} />
        </Sequence>
      ))}
      {p.fx ? <FxSound music={p.fx.music} cues={classicCues(p.scenes)} scenes={p.scenes} total={p.total} fps={fps} /> : null}
    </AbsoluteFill>
  );
}
