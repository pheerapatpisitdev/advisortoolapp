"use client";
import { memo, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { StageAir } from "@/lib/prompt-story/stage/air";
import { StageSubtitle } from "@/lib/prompt-story/stage/chrome";
import { stageBody } from "@/lib/prompt-story/stage/layouts";
import { KANIT } from "@/lib/prompt-story/stage/pieces";
import type { PromptScene, StageLook } from "@/lib/prompt-story/types";
import { SIZES, type VideoSize } from "@/lib/quote-video/timeline";

/**
 * A ละครตัวเส้น scene's small preview beside its words in the script editor: the very drawing the clip is made with
 * (stage/layouts.tsx stageBody and its subtitle), at the real frame's px, scaled down to the box. A clock plays the scene,
 * holds its end and plays it again; with reduced motion it stands still where every word is in. The clip's heading (its first
 * hook scene's lines) and the scene's air (air.ts sceneAir, clipRainy) are handed in so the preview matches the clip, and its look
 * (white or the dark stage). The premium card's scene is drawn only when the clip is made, and is said so in words.
 *
 * A storyboard's shot card hands in a scene of that shot alone, its share of the voice line as the subtitle, and `onPlay`: then the
 * preview is a button that stands still mid-shot until tapped and plays while it is the one playing (the editor plays one at a
 * time), as in the owner's mockup. The clock runs only while the preview plays and is on screen; with reduced motion it stands still.
 */

/** a scene's length here: there is no voice to time it by yet */
export const PREVIEW_DUR = 4;
const LOOP = PREVIEW_DUR + 1.2;
const STILL = PREVIEW_DUR - 0.3;
/** the box's width in px per size, as the editor's column sets it */
export const PREVIEW_W: Record<VideoSize, number> = { portrait: 96, square: 112, landscape: 160 };
const FONT = "https://fonts.googleapis.com/css2?family=Kanit:wght@500;800&display=swap";
/** the clock redraws at most this often: a dozen scenes may be on the page */
const FRAME_MS = 1000 / 30;

/** what moves in a scene's shots, for its clock to start again on: never the words typed */
const shotsMotion = (shots: NonNullable<PromptScene["shots"]>): string =>
  shots.map((x) => [x.place, x.camera, ...x.cast.map((a) => `${a.action}>${a.then ?? ""}`), ...x.props.map((p) => p.kind)].join(",")).join("|");

/** where a shot that waits for a tap stands: mid-shot, its actors at their marks */
export const SHOT_STILL = PREVIEW_DUR / 2;

/** the scene's time `sec` seconds after its preview started */
export const previewTime = (sec: number): number => Math.min(STILL, sec % LOOP);

const REDUCED = "(prefers-reduced-motion: reduce)";
function onReducedChange(then: () => void) {
  const mq = typeof window.matchMedia === "function" ? window.matchMedia(REDUCED) : null;
  mq?.addEventListener("change", then);
  return () => mq?.removeEventListener("change", then);
}
const reducedNow = () => typeof window.matchMedia === "function" && window.matchMedia(REDUCED).matches;

function StagePreviewBox({ scene, size, heading, air, look, still = false, label = "ภาพตัวอย่างฉาก", words: said, playing = false, onPlay, playName }: {
  scene: PromptScene;
  size: VideoSize;
  /** the clip's look (the form's chips); none draws white, as the clip does */
  look?: StageLook;
  /** the clip's opening hook lines, the heading of a scene that has none of its own */
  heading?: [string, string];
  /** the scene's air as the clip draws it (sceneAir over the draft's scenes) */
  air?: StageAir;
  /** held at its still time, as with reduced motion */
  still?: boolean;
  label?: string;
  /** the subtitle's words, when not the whole voice line (a shot's share of it); none shown when empty */
  words?: string[];
  /** a tap-to-play preview: whether it is the one playing now */
  playing?: boolean;
  /** a tap-to-play preview: pressed to play or stop it */
  onPlay?: () => void;
  /** a tap-to-play preview: the button's name */
  playName?: string;
}) {
  const { w, h } = SIZES[size];
  const reduced = useSyncExternalStore(onReducedChange, reducedNow, () => false);
  const held = still || reduced;
  const tap = Boolean(onPlay);
  const rest = tap ? SHOT_STILL : STILL;
  const [t, setT] = useState(held || tap ? rest : 0);
  const [width, setWidth] = useState(PREVIEW_W[size]);
  const [shown, setShown] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const drawn = !scene.showFigure;
  // a story shot's preview starts again when what moves in it changes (place, camera, actions, props), as a layout's does with its kind; never for a word typed
  const kind = scene.stage?.kind ?? (scene.shots?.length ? shotsMotion(scene.shots) : undefined);
  const running = drawn && !held && shown && (!tap || playing);

  // the box's width as laid out: the drawing is scaled to it
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      if (el.clientWidth) setWidth(el.clientWidth);
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [drawn]);

  // whether the box is on screen: off it, the clock stops
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => setShown(entries[entries.length - 1]?.isIntersecting ?? true));
    io.observe(el);
    return () => io.disconnect();
  }, [drawn]);

  // the clock: only while it plays and is on screen, from the start again when the kind changes; a held or waiting preview stands still
  useEffect(() => {
    if (!running) {
      if (held || (tap && !playing)) setT(rest);
      return;
    }
    const start = performance.now();
    let last = -Infinity;
    let raf = requestAnimationFrame(function tick(now) {
      if (now - last >= FRAME_MS) {
        last = now;
        setT(previewTime((now - start) / 1000));
      }
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [running, held, tap, playing, rest, kind]);

  const frame = { width: "100%", aspectRatio: `${w} / ${h}` };
  if (!drawn) {
    return (
      <div ref={ref} role="img" aria-label={label} style={frame} className="flex items-center justify-center rounded-lg border border-dashed border-[var(--ct-line)] bg-[var(--ct-ground)] p-1 text-center text-[11px] leading-tight text-[var(--ct-mute)]">
        การ์ดเบี้ยจริง (ระบบวาด)
      </div>
    );
  }
  const words = said ?? scene.voice.split(/\s+/).filter(Boolean);
  const subtitle = said ? said : words.length ? words : [scene.screen];
  const box = (
    // a ring, not a border: the box is the frame's shape all the way to its edge
    <div ref={ref} role="img" aria-label={label} style={{ ...frame, position: "relative", overflow: "hidden" }} className="rounded-lg bg-[var(--ct-ground)] ring-1 ring-[var(--ct-hair)]">
      <div aria-hidden style={{ position: "absolute", left: 0, top: 0, width: w, height: h, transform: `scale(${(width / w).toFixed(4)})`, transformOrigin: "0 0", pointerEvents: "none", fontFamily: KANIT }}>
        <div style={{ display: "flex", position: "relative", width: w, height: h }}>
          {stageBody(scene, { size, dur: PREVIEW_DUR, figure: null, heading, air, look }, t)}
          {subtitle.length > 0 && <StageSubtitle words={subtitle} voiceSec={PREVIEW_DUR - 0.5} size={size} t={t} />}
        </div>
      </div>
    </div>
  );
  return (
    <>
      <link rel="stylesheet" href={FONT} precedence="default" />
      {onPlay ? (
        <button type="button" aria-pressed={playing} aria-label={playName} onClick={onPlay} className="block w-full rounded-lg">
          {box}
        </button>
      ) : box}
    </>
  );
}

/** memoised: a word typed in another box does not draw this preview again */
export const StagePreview = memo(StagePreviewBox);
