import type React from "react";
import { STORY_CLIP_COLORS } from "@/lib/card-theme";
import { abs, box } from "@/lib/quote-video/motion";
import { planName, termShort, type StoryVideoInput } from "@/lib/quote-video/story";
import { showText } from "@/lib/quote-video/story-knowledge";
import { infoDrawn } from "@/lib/quote-video/story-info-motion";
import { deviceTail, Note, showBody } from "@/lib/quote-video/story-knowledge-motion";
import { info, LineTitle, PaperTitle, Subtitle, type StoryContext } from "@/lib/quote-video/story-motion";
import { SIZES, type VideoSize } from "@/lib/quote-video/timeline";
import type { InfoArt } from "@/lib/story/topics";
import type { DeviceScene, PromptScene, PromptStoryInput } from "./types";

/**
 * คลิปตามโจทย์'s scene: the screen words in the handwriting face over a soft paper band, subtitles as
 * in the other story clips, on a transparent frame. The scene's picture is not in the frame: it is
 * filed once as the scene's own layer, full bleed, and ffmpeg pushes it in (make.ts freeParts, job.ts
 * buildJob), so a frame is drawn only when a word lights up. A scene with no picture sits on the
 * paper base with its words centred. The figure card is drawn by the system, never by the painter,
 * on the scene marked `showFigure`. A scene with a health device has no picture: the device is drawn as
 * คลิปเล่าเรื่อง draws it in the clip's look, its own title in place of the screen words (deviceFrame).
 */

const C = STORY_CLIP_COLORS;
const HAND = "Mali";

/**
 * ไวต์บอร์ด นีออน บลูพริ้นท์'s screen words over a picture (owner, 2026-11-14): a sheet of the white board written on in
 * dark marker; a dark rounded sign, its words a glowing cyan tube at Sriracha's one weight; a blueprint-blue plate with
 * white words and a thin white border
 */
const SIGNS: Record<"board" | "neon" | "blueprint", React.CSSProperties> = {
  board: { background: C.boardBoard, color: C.boardInk, fontFamily: HAND, fontWeight: 600, borderRadius: 18, border: `6px solid ${C.boardFrame}`, transform: "rotate(-1deg)" },
  neon: { background: C.neonSub, color: C.neonCyan, fontFamily: "Sriracha", fontWeight: 400, borderRadius: 36, border: `4px solid ${C.neonPink}`, textShadow: `0 0 8px ${C.neonCyan}, 0 0 20px ${C.neonCyan}`, boxShadow: `0 0 10px ${C.neonPink}, 0 0 22px ${C.neonPink}` },
  blueprint: { background: C.bpGround, color: C.bpInk, fontFamily: "Plex", fontWeight: 600, border: `3px solid ${C.bpInk}` },
};

/** the context a scene is drawn with: a story clip's, with a คลิปตามโจทย์ input */
export type FreeContext = Omit<StoryContext, "input"> & { input: PromptStoryInput };

/** where the words stand: top of the band, its side margin, the type size, and the figure card */
const GEO: Record<VideoSize, { top: number; side: number; size: number; note: { x: number; y: number; w: number }; text: number }> = {
  portrait: { top: 150, side: 60, size: 76, note: { x: 140, y: 1020, w: 800 }, text: 46 },
  square: { top: 50, side: 50, size: 60, note: { x: 420, y: 520, w: 610 }, text: 30 },
  landscape: { top: 50, side: 80, size: 66, note: { x: 1080, y: 440, w: 780 }, text: 36 },
};

/**
 * The look of คลิปเล่าเรื่อง a picture style is dressed in (story-motion.tsx reads these off a clip's input): the
 * words' band, the subtitle, the figure card and the agent's card are drawn as that look draws them. A style
 * with none ("real", and the two that left the form) keeps the plain paper band.
 */
export function freeLook(input: Pick<PromptStoryInput, "style" | "design">): { art?: "paper" | "minimal" | "line" | "motion" | InfoArt; ground?: "warm" } {
  // โมชันกราฟิก (owner, 2026-11-26): its own look whatever the picture style
  if (input.design === "motion") return { art: "motion" };
  // ละครตัวเส้น draws its own ground (the stage branch of the Remotion clip): no look is dressed around it
  if (input.design === "stage") return {};
  switch (input.style) {
    case "paper": return { art: "paper" };
    case "warm": return { art: "minimal", ground: "warm" };
    case "plot": return { art: "plot" };
    case "line": return { art: "line" };
    // ไวต์บอร์ด นีออน บลูพริ้นท์ (2026-11-14): คลิปเล่าเรื่อง's look of the same id
    case "board": case "neon": case "blueprint": return { art: input.style };
    default: return {};
  }
}

/** nothing in a frame moves between words (the picture's push-in is ffmpeg's): one frame per word */
export const freeWindows = (): [number, number][] => [];

/** a scene's silence after its voice when not TAIL: a device's, held whole before the next scene (deviceTail) */
export function freeTail(scene: Pick<PromptScene, "device">, voiceSec: number): { tail?: number } {
  const tail = scene.device ? deviceTail(scene.device, voiceSec) : undefined;
  return tail === undefined ? {} : { tail };
}

const n = (v: number) => Math.round(v).toLocaleString("en-US");
const sumWord = (v: number) => (v >= 1_000_000 && v % 100_000 === 0 ? `${(v / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 1 })} ล้าน` : n(v));

/** the figure card's lines, from the plan the agent chose */
export function figureLines(input: PromptStoryInput) {
  const f = input.figure;
  if (!f) return null;
  return [
    { text: `${f.sex === "F" ? "หญิง" : "ชาย"} ${f.age} ปี · ทุน ${sumWord(f.sumAssured)}`, big: true },
    { text: `เบี้ยปีละ ${n(f.annual)} บาท` },
    { text: `${planName(f.plan)} ${termShort(f)}` },
  ];
}

/**
 * Whether a scene shows the figure card, which takes the place of its words: the page shows the
 * agent "การ์ดเบี้ยจริง (ระบบวาด)" there, so no word they cannot see goes into the clip.
 * A device scene shows its device, never the card (the device wins).
 */
const carded = (scene: PromptScene, input: PromptStoryInput) => Boolean(!scene.device && scene.showFigure && figureLines(input));

/** every letter the handwriting face is cut to: the title, each scene's words or device as drawn, and the figure card */
export function freeHandText(input: PromptStoryInput): string {
  const drawn = input.scenes.filter((s) => !carded(s, input)).map((s) => (s.device ? showText(s.device) : s.screen));
  return [input.title, ...drawn, ...(figureLines(input) ?? []).map((l) => l.text), "0123456789,.·"].join("");
}

/**
 * The story clip a device scene is drawn as: the clip's look (freeLook) on a story input that carries only what
 * the device drawers read, its art and ground.
 */
function deviceContext(c: FreeContext): StoryContext {
  const i = c.input;
  const input: StoryVideoInput = {
    // a placeholder the type asks for: a device's drawers must never read the topic (infoShow without a key
    // draws the layout's own icon, and a device draws no face), or a prompt clip would draw this topic's things
    product: "STORY", topic: "lumpsum", style: "story", length: "full", palette: "color", size: c.size,
    ...(i.narrator ? { narrator: i.narrator } : {}), faces: { narrator: i.faces.narrator, hero: i.faces.narrator }, ...freeLook(i),
  };
  return { ...c, input };
}

/** A device scene's body at scene time t: the device in the clip's look on the look's ground (StoryClip), no subtitle. */
export function deviceBody(device: DeviceScene, c: FreeContext, t: number) {
  const dc = deviceContext(c);
  return info(dc.input) ? infoDrawn(device, dc, t) : showBody(device, dc, t);
}

/** A device scene at scene time t: deviceBody, the subtitle under it. */
function deviceFrame(device: DeviceScene, c: FreeContext, t: number) {
  const { w, h } = SIZES[c.size];
  return (
    <div style={{ display: "flex", position: "relative", width: w, height: h, background: "transparent", fontFamily: "Plex", overflow: "hidden" }}>
      {deviceBody(device, c, t)}
      <Subtitle c={deviceContext(c)} t={t} />
    </div>
  );
}

/** One frame of a scene at scene time t: the words over the scene's picture layer (`picture`), or over the paper; a device in its look. */
export function freeFrame(scene: PromptScene, picture: boolean, c: FreeContext, t: number) {
  if (scene.device) return deviceFrame(scene.device, c, t);
  const { w, h } = SIZES[c.size];
  const g = GEO[c.size];
  const card = carded(scene, c.input) ? figureLines(c.input) : null;
  // the drawing breaks Thai only at a space: a line with none is shrunk until it fits across
  const avail = w - g.side * 2 - 80;
  const len = [...scene.screen].length || 1;
  const size = scene.screen.includes(" ") ? g.size : Math.min(g.size, Math.floor(avail / (len * 0.52)));
  const style = c.input.style;
  const top = picture ? g.top : Math.round(h * 0.36);
  const lit = { ...c, input: { ...c.input, ...freeLook(c.input) } } as unknown as StoryContext;
  // the words as the style's look writes a title: paper tiles, a sign, a sheet lifted off the stage, the pen's sheet
  const words = card ? null
    : style === "paper" ? <PaperTitle w={w} top={top} size={Math.round(size * 1.65)} t={t} text={[scene.screen, ""]} />
    : style === "line" ? <LineTitle w={w} top={top} size={Math.round(size * 1.6)} t={t} text={[scene.screen, ""]} />
    : style === "warm" || style === "plot" ? (
      <div style={abs({ left: g.side, width: w - g.side * 2, top, justifyContent: "center" })}>
        <div className={style === "warm" ? "cut" : undefined} style={box({ justifyContent: "center", textAlign: "center", maxWidth: w - g.side * 2, padding: "20px 40px", fontFamily: HAND, fontWeight: 600, fontSize: size, lineHeight: 1.2, ...(style === "warm"
          ? { background: C.note, color: C.ink, borderRadius: 22, border: "4px solid transparent" }
          : { background: C.plotPaper, color: C.plotInk, border: `4px solid ${C.plotInk}`, transform: "rotate(-1deg)" }) })}>
          {scene.screen}
        </div>
      </div>
    ) : style === "board" || style === "neon" || style === "blueprint" ? (
      <div style={abs({ left: g.side, width: w - g.side * 2, top, justifyContent: "center" })}>
        <div style={box({ justifyContent: "center", textAlign: "center", maxWidth: w - g.side * 2, padding: "20px 40px", fontSize: size, lineHeight: 1.25, ...SIGNS[style] })}>
          {scene.screen}
        </div>
      </div>
    ) : null;
  const dressed = style === "paper" || style === "line" || style === "warm" || style === "plot" || style === "board" || style === "neon" || style === "blueprint";
  return (
    <div style={{ display: "flex", position: "relative", width: w, height: h, background: "transparent", fontFamily: "Plex", overflow: "hidden" }}>
      {words}
      {card || dressed ? null : (
        <div style={abs({ left: g.side, width: w - g.side * 2, top: picture ? g.top : Math.round(h * 0.36), justifyContent: "center" })}>
          <div style={box({ justifyContent: "center", textAlign: "center", background: picture ? "rgba(236,232,223,0.9)" : "transparent", borderRadius: 32, padding: picture ? "20px 36px" : "0 36px", maxWidth: w - g.side * 2, fontFamily: HAND, fontWeight: 600, fontSize: size, lineHeight: 1.2, color: C.ink })}>
            {scene.screen}
          </div>
        </div>
      )}
      {card ? <Note g={{ text: g.text }} r={{ x: g.note.x, y: g.note.y, w: g.note.w, h: 0 }} t={t} lines={card} /> : null}
      <Subtitle c={lit} t={t} />
    </div>
  );
}
