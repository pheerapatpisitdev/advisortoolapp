import { useEffect, useState } from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { RecruitClipProps } from "@/lib/quote-video/remotion";
import { recruitArts, recruitBoard, recruitPad } from "@/lib/quote-video/recruit-draw";
import { penTimes, WhiteboardFrame, type WbStrokes } from "@/lib/quote-video/whiteboard";
import { IpadBook, IpadFrame, IpadPainter, ipadPenTimes } from "@/lib/quote-video/ipad";
import { loadFonts } from "./Clip";
import { loadPen } from "./IpadClip";

/**
 * คลิปชวนคน of Advisor Recruit (owner, 2026-12-26; src/lib/quote-video/recruit.ts): its pages drawn on a whiteboard or
 * written on an iPad, as วิดีโอนำเสนอ's two looks are, with pages of its own (recruit-draw.ts) in place of a quote's.
 */
const HANDS = { black: staticFile("whiteboard/hand-black.png"), blue: staticFile("whiteboard/hand-blue.png"), red: staticFile("whiteboard/hand-red.png") };
const ROOM = ["table.jpg", "hand.webp", "shadow-near.webp", "shadow-far.webp"].map((f) => staticFile(`ipad/${f}`));
const PEN = staticFile("whiteboard/pen.mp3");
const linkOf = (u: string) => (/^https?:\/\//.test(u) ? u : staticFile(u));
const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => no(new Error(`picture not loaded: ${src.split("?")[0]}`)); i.src = src; });

export function RecruitClip(p: RecruitClipProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const [handle] = useState(() => delayRender("fonts, the hand and the pictures' strokes"));
  const [got, setGot] = useState<{ draw: (T: number) => React.ReactNode; pen: [number, number][] } | null>(null);
  useEffect(() => {
    (async () => {
      // the pages measure their words, so the fonts must be in before the first of them is laid out
      await Promise.all([loadFonts(), loadPen()]);
      await document.fonts.ready;
      const scenes = p.scenes.map((s) => s.scene), beats = p.scenes.map((s, i) => ({ start: s.start, end: p.scenes[i + 1]?.start ?? p.total, at: s.at }));
      const arts = recruitArts(scenes, p.board.map((a) => ({ ...a, url: linkOf(a.url), strokesUrl: linkOf(a.strokesUrl) })));
      const pictures = await Promise.all(arts.map(async (a) => {
        const r = await fetch(a.strokesUrl);
        if (!r.ok) throw new Error(`strokes of ${a.id}: ${r.status}`);
        return [a.id, ((await r.json()) as { strokes: WbStrokes[string] }).strokes, await loadImage(a.url)] as const;
      }));
      const strokes: WbStrokes = Object.fromEntries(pictures.map(([id, s]) => [id, s]));
      if (p.look === "pad") {
        const [table, hand, near, far] = await Promise.all(ROOM.map(loadImage));
        const pages = recruitPad(scenes, beats, p.contact, arts);
        const painter = new IpadPainter(new IpadBook(pages, Object.fromEntries(pictures.map(([id, , i]) => [id, i])), strokes, false), p.contact, { table, hand, shadows: [near, far] });
        setGot({ pen: ipadPenTimes(pages), draw: (T) => <IpadFrame painter={painter} T={T} /> });
      } else {
        await Promise.all(Object.values(HANDS).map(loadImage));
        const pages = recruitBoard(scenes, beats, p.contact, arts);
        setGot({ pen: penTimes(pages), draw: (T) => <WhiteboardFrame pages={pages} strokes={strokes} contact={p.contact} T={T} hands={HANDS} /> });
      }
      continueRender(handle);
    })().catch((e) => { console.error(e); throw e; });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!got) return null;
  const loud = p.look === "pad" ? 0.09 : 0.16;
  return (
    <AbsoluteFill style={{ background: p.look === "pad" ? "#8a6440" : "#fbfaf6" }}>
      {got.draw(frame / fps)}
      {p.audio ? <Audio src={linkOf(p.audio)} /> : null}
      {got.pen.map(([a, b]) => {
        const n = Math.max(1, Math.round((b - a) * fps));
        return (
          <Sequence key={a} from={Math.round(a * fps)} durationInFrames={n}>
            <Audio src={PEN} loop volume={(f) => loud * Math.max(0, Math.min(1, f / 3, (n - f) / 3))} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}
