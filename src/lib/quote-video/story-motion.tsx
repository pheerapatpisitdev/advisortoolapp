import type React from "react";
import { CARD_PALETTE as P, QUOTE_VIDEO_COLORS, STORY_CLIP_COLORS } from "@/lib/card-theme";
import { CROWD_HERO, FACE_PAPER } from "@/lib/story/faces";
import { blend, Figure, GROUNDS, lookFromId, type GroundColors, POSES, type Drawn, type Pose, type PoseName } from "@/lib/story/figure";
import { dollLook, PaperDoll } from "@/lib/story/paper-doll";
import { infoArt, topicOf } from "@/lib/story/topics";
import { a, abs, box, El, look, stroke, type Anim } from "./motion";
import { INFO_GROUND, kitFor, type Kit } from "./story-kits";
import { heroName, planName, storyEvent, termShort, type StorySceneKey, type StoryVideoInput } from "./story";
import { AFTER_CLOSE, type AfterTopic } from "./story-after";
import type { KnowSceneKey } from "./story-knowledge";
import { captionShown, wordAt } from "./caption";
import { LEAD, SIZES, wordTimes, type VideoSize } from "./timeline";
import { VIDEO_WORDS } from "./video-words";
import { creditOf } from "@/lib/quote-video/credit";

export { INFO_GROUND };

/**
 * คลิปเล่าเรื่อง's six scenes (story.ts), drawn on paper with the owner's cartoon faces, as the
 * owner approved them in the mockup (2026-10-15): the crowd of 48 popping in, a coin on every
 * face and the jar filling, the one it happens to ringed in red, the jar paying out, everyone
 * coloured in, and the agent's card.
 *
 * Each frame is transparent over the paper (storyBackground), drawn at scene time t; the
 * Motion Graphic world's helpers (motion.tsx) time the movements. Titles are in a handwriting
 * face (Mali) when it can be had, in Plex when not.
 */

const C = STORY_CLIP_COLORS;
const INK = C.ink;
const RED = C.red;
const COIN = C.coin;
const NOTE = C.note;
const HAND = "Mali";

type Rect = { x: number; y: number; w: number; h: number };
interface Geo {
  cols: number;
  rows: number;
  title: number;
  titleSize: number;
  crowd: Rect;
  pool: { crowd: Rect; jar: Rect };
  help: { jar: Rect; arrow: Rect; hero: Rect; name: Rect; note: Rect };
  /** the agent's card, as วิดีโอนำเสนอ draws it (draw.tsx and classic-wide.tsx ContactScene) */
  contact: { side: number; top: number; face: number; px: (portrait: number, square: number, landscape: number) => number };
  sub: number;
}

/** where everything stands, for each shape of clip */
const GEO: Record<VideoSize, Geo> = {
  portrait: {
    cols: 6, rows: 8, title: 110, titleSize: 104,
    crowd: { x: 110, y: 380, w: 860, h: 1140 },
    pool: { crowd: { x: 170, y: 360, w: 740, h: 880 }, jar: { x: 390, y: 1270, w: 300, h: 330 } },
    help: { jar: { x: 80, y: 560, w: 340, h: 380 }, arrow: { x: 430, y: 690, w: 190, h: 95 }, hero: { x: 630, y: 520, w: 380, h: 380 }, name: { x: 600, y: 920, w: 440, h: 80 }, note: { x: 140, y: 1100, w: 800, h: 330 } },
    contact: { side: 70, top: 220, face: 220, px: (v) => v },
    sub: 96,
  },
  square: {
    cols: 8, rows: 6, title: 50, titleSize: 76,
    crowd: { x: 130, y: 225, w: 820, h: 560 },
    pool: { crowd: { x: 70, y: 230, w: 620, h: 520 }, jar: { x: 730, y: 330, w: 280, h: 310 } },
    help: { jar: { x: 90, y: 250, w: 250, h: 280 }, arrow: { x: 350, y: 350, w: 150, h: 80 }, hero: { x: 540, y: 215, w: 280, h: 280 }, name: { x: 490, y: 500, w: 380, h: 64 }, note: { x: 230, y: 590, w: 620, h: 170 } },
    contact: { side: 56, top: 90, face: 170, px: (_, v) => v },
    sub: 60,
  },
  landscape: {
    cols: 12, rows: 4, title: 46, titleSize: 80,
    crowd: { x: 220, y: 230, w: 1480, h: 500 },
    pool: { crowd: { x: 110, y: 230, w: 1200, h: 470 }, jar: { x: 1420, y: 250, w: 360, h: 400 } },
    help: { jar: { x: 200, y: 260, w: 340, h: 380 }, arrow: { x: 580, y: 400, w: 200, h: 100 }, hero: { x: 830, y: 220, w: 400, h: 400 }, name: { x: 810, y: 630, w: 440, h: 80 }, note: { x: 1320, y: 300, w: 520, h: 300 } },
    contact: { side: 90, top: 130, face: 220, px: (_, __, v) => v },
    sub: 60,
  },
};

/** กองกลาง 48 คน's scenes (an episode of ความรู้ประกัน 1 นาที has its own, story-knowledge.ts) */
export type PoolSceneKey = Exclude<StorySceneKey, KnowSceneKey | "freeScene">;

const rowsOf = (size: VideoSize) => GEO[size].rows;

/** When each element of a scene moves, in scene seconds. */
export function storySpec(key: PoolSceneKey, input: StoryVideoInput, size: VideoSize): Record<string, Anim> {
  const rows = rowsOf(size);
  const s: Record<string, Anim> = { title: a(0.2, "up") };
  switch (key) {
    case "storyHook":
      for (let r = 0; r < rows; r++) s[`row${r}`] = a(0.45 + r * 0.12, "pop", 0.45);
      return s;
    case "storyPool":
      s.jar = a(0.4, "pop");
      for (let r = 0; r < rows; r++) s[`coin${r}`] = a(0.9 + r * 0.15, "pop", 0.4);
      s.fill = a(0.9, "grow", rows * 0.15 + 0.5);
      return s;
    case "storyHit":
      return { ...s, dim: a(0.5, "fade", 0.6), hero: a(1.0, "pop"), ring: a(1.3, "stroke", 0.9) };
    case "storyHelp":
      return { ...s, jar: a(0.4, "pop"), arrow: a(0.9, "stroke", 0.7), hero: a(1.4, "pop"), color: a(1.9, "fade", 0.8), name: a(1.9, "fade"), ...(input.figure ? { note: a(2.6, "pop") } : {}) };
    case "storyAll":
      for (let r = 0; r < rows; r++) s[`row${r}`] = a(0.5 + r * 0.22, input.palette === "color" ? "pop" : "fade", 0.7);
      return s;
    case "storyContact":
      return contactSpec();
  }
}

/** the agent's card, every story's last scene: its heading, the card, and the small print */
export const contactSpec = (): Record<string, Anim> => ({ head: a(0.2, "up"), card: a(0.7, "up"), legal: a(1.4, "fade") });

export const storyWindows = (key: PoolSceneKey, input: StoryVideoInput, size: VideoSize): [number, number][] =>
  Object.values(storySpec(key, input, size)).map((x) => [x.at, x.at + x.dur]);

export interface StoryContext {
  input: StoryVideoInput;
  size: VideoSize;
  /** the hero's name as told, "" for a clip without one */
  customer: string;
  narrator: "F" | "M";
  contact: { name: string; phone: string; line?: string; more?: string; photo?: string; credit?: string };
  /** the 48, the hero at CROWD_HERO (lib/story/faces.ts crowdOf) */
  crowd: string[];
  /** face id → data URI; `${id}-g` the grey one (remotion StoryClip.tsx loads them) */
  faces: Record<string, string>;
  words: string[];
  voiceSec: number;
}

/** the big title and the line under it, scene by scene: drawn, and the handwriting face is cut to them */
export function storyTitles(input: StoryVideoInput, customer: string): Record<Exclude<PoolSceneKey, "storyContact">, [string, string]> {
  const ev = storyEvent(input.figure);
  const name = heroName(customer);
  return {
    storyHook: ["48 คน", `ถ้ามีคนหนึ่ง${ev.shown} จะเป็นใคร?`],
    storyPool: ["หยอดคนละนิด", "ลงโหลใบเดียวกัน"],
    storyHit: ["วันหนึ่ง…", name ? `คนนั้นคือ ${name}` : `คนหนึ่ง${ev.shown}`],
    storyHelp: ["เงินกองกลาง", `${ev.paid}${name || "คนนั้น"}`],
    storyAll: ["นี่แหละ", "คือประกัน"],
  };
}

const n = (v: number) => Math.round(v).toLocaleString("en-US");
const sumWord = (v: number) => (v >= 1_000_000 && v % 100_000 === 0 ? `${(v / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 1 })} ล้าน` : n(v));

/** the scene's jar note: the figure, when the clip shows one */
export function noteLines(input: StoryVideoInput): [string, string, string] | null {
  const f = input.figure;
  if (!f) return null;
  return [`${f.sex === "F" ? "หญิง" : "ชาย"} ${f.age} ปี · ทุน ${sumWord(f.sumAssured)}`, `หยอดปีละ ${n(f.annual)} บาท`, `ตัวอย่างจาก ${planName(f.plan)} ${termShort(f)}`];
}

/** every letter a clip's titles and note use, for the handwriting face */
export function storyHandText(input: StoryVideoInput, customer: string): string {
  return [...Object.values(storyTitles(input, customer)).flat(), ...(noteLines(input) ?? []), "0123456789,"].join("");
}

/** สต็อปโมชันกระดาษ's poses a second: every scene's time is held to them (story-frames.tsx clipFrame) */
export const PAPER_POSES = 12;
export const paperTime = (t: number) => Math.floor(t * PAPER_POSES + 1e-6) / PAPER_POSES;
/** a cut piece's white edge and the shadow it throws on the table, for a piece `w` wide */
export const cutEdge = (w: number): React.CSSProperties => {
  const b = Math.max(3, Math.round(w * 0.035));
  return { border: `${b}px solid ${C.cutEdge}`, boxShadow: `${b}px ${Math.round(b * 1.6)}px ${Math.round(b * 1.4)}px ${C.cutShadow}` };
};

/** Thai marks set above or below a letter: they take no width of their own */
const MARK = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/;
/**
 * the largest size, capped at `cap`, at which `text` in the handwriting face and `pad` ems of padding fit `room` px on
 * one line: 0.7 em a letter that takes width (Mali's widest, ก; measured 2026-11-13), the marks over and under none
 */
export const fitHand = (text: string, room: number, cap: number, pad = 0) =>
  Math.floor(Math.min(cap, room / (0.7 * Math.max(1, [...text].filter((x) => !MARK.test(x)).length) + pad)));

/**
 * สต็อปโมชันกระดาษ's title: each word on its own coloured tile, laid down one after another from the title's
 * moment, the line under it on a strip of note paper. A tile is put down, not faded in.
 */
export function PaperTitle({ w, top, size, an, t, text, fit }: { w: number; top: number; size: number; an?: Anim; t: number; text: [string, string]; fit?: boolean }) {
  // a word a tile; ๆ stays on the tile of the word it repeats
  const words = text[0].split(" ").filter(Boolean).reduce<string[]>((all, x) => (x === "ๆ" && all.length ? [...all.slice(0, -1), `${all[all.length - 1]} ๆ`] : [...all, x]), []);
  const at = an?.at ?? 0;
  const own = Math.round(size * (text[0].length > 14 ? 0.6 : 0.78));
  // fit (a title anyone may write, up to 40 letters): each tile, its padding and edge, no wider than the frame
  const fontSize = fit ? Math.min(...words.map((x) => fitHand(x, w - 80 - 18, own, 0.75))) : own;
  const second = Math.round(size * 0.42);
  const secondSize = fit && text[1] ? fitHand(text[1], w - 80 - 52 - 2 * Math.max(3, Math.round(size * 1.2 * 0.035)), second) : second;
  const down = (i: number) => !an || t >= at + i * 0.25;
  return (
    <div style={abs({ left: 40, width: w - 80, top: top - 10, flexDirection: "column", alignItems: "center", fontFamily: HAND, color: INK })}>
      <div style={box({ flexWrap: "wrap", justifyContent: "center" })}>
        {words.map((word, i) => (
          <div key={i} style={box({ margin: "0 9px 14px", padding: `${Math.round(fontSize * 0.08)}px ${Math.round(fontSize * 0.3)}px`, background: C.tiles[i % C.tiles.length], fontSize, fontWeight: 600, lineHeight: 1.25, opacity: down(i) ? 1 : 0, transform: `rotate(${[-2.5, 2, -1.2, 2.8][i % 4] + (t < at + i * 0.25 + 2 / PAPER_POSES ? 3 : 0)}deg)`, ...cutEdge(fontSize * 2.2) })}>{word}</div>
        ))}
      </div>
      {text[1] ? <div style={box({ marginTop: 4, padding: "6px 26px", background: C.note, fontSize: secondSize, textAlign: "center", opacity: down(words.length) ? 1 : 0, transform: "rotate(-0.8deg)", ...cutEdge(size * 1.2) })}>{text[1]}</div> : null}
    </div>
  );
}

/** การ์ตูนลายเส้น's title: the words in a round-cornered sign with a thick black edge, the line under it in red */
export function LineTitle({ w, top, size, an, t, text, fit }: { w: number; top: number; size: number; an?: Anim; t: number; text: [string, string]; fit?: boolean }) {
  const own = Math.round(size * (text[0].length > 14 ? 0.56 : 0.72));
  const edge = Math.max(4, Math.round(size * 0.055));
  // fit (a title anyone may write, up to 40 letters): the sign, its padding and edge, on one line in the frame
  const fontSize = fit ? fitHand(text[0], w - 80 - edge * 2, own, 1) : own;
  const second = Math.round(size * 0.46);
  const secondSize = fit && text[1] ? fitHand(text[1], w - 80, second) : second;
  return (
    <El an={an} t={t} style={{ position: "absolute", left: 40, width: w - 80, top: top - 6, flexDirection: "column", alignItems: "center", color: INK }}>
      <div style={box({ background: C.white, border: `${edge}px solid ${INK}`, borderRadius: Math.round(size * 0.3), padding: `${Math.round(fontSize * 0.1)}px ${Math.round(fontSize * 0.5)}px`, fontSize, fontWeight: 700, lineHeight: 1.3, textAlign: "center" })}>{text[0]}</div>
      {text[1] ? <div style={box({ marginTop: Math.round(size * 0.14), fontSize: secondSize, fontWeight: 700, color: RED, textAlign: "center" })}>{text[1]}</div> : null}
    </El>
  );
}

function Title({ c, an, t, text }: { c: StoryContext; an?: Anim; t: number; text: [string, string] }) {
  const g = GEO[c.size];
  const { w } = SIZES[c.size];
  if (paper(c.input)) return <PaperTitle w={w} top={g.title} size={g.titleSize} an={an} t={t} text={text} />;
  if (line(c.input)) return <LineTitle w={w} top={g.title} size={g.titleSize} an={an} t={t} text={text} />;
  // a dressed look writes it as its scenes' titles are written: its face, its accent and its second colour
  const k = dressOf(c.input);
  return (
    // (inside the look's frame, which stands where the title would start)
    <El an={an} t={t} style={{ position: "absolute", left: 40, width: w - 80, top: g.title + (k ? Math.round(g.titleSize * 0.5) : 0), flexDirection: "column", alignItems: "center", fontFamily: k?.hand ?? HAND, color: paperInk(c.input) }}>
      <div style={box({ fontSize: g.titleSize, fontWeight: k?.bold ?? 600, lineHeight: 1.15, ...(k ? { color: k.gold, ...glowOf(k, k.gold) } : {}) })}>{text[0]}</div>
      <div style={box({ fontSize: Math.round(g.titleSize * 0.46), marginTop: 6, textAlign: "center", ...(k ? { color: k.sub, ...glowOf(k, k.sub) } : {}) })}>{text[1]}</div>
    </El>
  );
}

/** the crowd's cells: each face's box inside `area`, centred, `cols` across */
function cells(area: Rect, cols: number, rows: number): Rect[] {
  const cell = Math.floor(Math.min(area.w / cols, area.h / rows));
  const face = Math.round(cell * 0.92);
  const left = area.x + Math.round((area.w - cell * cols) / 2);
  const top = area.y + Math.round((area.h - cell * rows) / 2);
  return Array.from({ length: cols * rows }, (_, i) => ({
    x: left + (i % cols) * cell + Math.round((cell - face) / 2), y: top + Math.floor(i / cols) * cell + Math.round((cell - face) / 2), w: face, h: face,
  }));
}

// eslint-disable-next-line @next/next/no-img-element
export const Img = ({ src, r, opacity = 1 }: { src?: string; r: Rect; opacity?: number }) => (src ? <img src={src} width={r.w} height={r.h} style={{ position: "absolute", left: r.x, top: r.y, opacity }} alt="" /> : null);

/** มินิมอล (lib/story/figure.tsx): whole people in place of the faces, on the ground the agent picked */
export const minimal = (input: StoryVideoInput) => input.art === "minimal";
/** สต็อปโมชันกระดาษ's people stand on the kraft sheet, every part of them edged in white as a cut piece is; their shadow is the clip's own */
const PAPER_GROUND: GroundColors = { name: "กระดาษ", bg: C.kraft, ink: C.ink, outline: C.cutEdge, shadow: "rgba(0,0,0,0)", chair: C.paperChair, chairLeg: C.ink };
export const groundOf = (input: StoryVideoInput): GroundColors => (input.art === "paper" ? PAPER_GROUND : GROUNDS[input.ground ?? "lav"]);
/** ฉากกระดาษใต้แสงอุ่น (owner, 2026-11-12): มินิมอล's people on the paper stage under a warm lamp */
export const warm = (input: StoryVideoInput) => input.art === "minimal" && input.ground === "warm";
/** การ์ตูนลายเส้น (owner, 2026-11-12): the dolls in a thick black line on a clean white ground, a fourth look */
export const line = (input: StoryVideoInput) => input.art === "line";
/** its people are the dolls (lib/story/paper-doll.tsx): สต็อปโมชันกระดาษ's cut ones, or การ์ตูนลายเส้น's inked ones */
export const dolls = (input: StoryVideoInput) => input.art === "paper" || input.art === "line";
/** drawn with whole people (lib/story/figure.tsx), not the faces: มินิมอล and สต็อปโมชันกระดาษ */
export const whole = (input: StoryVideoInput) => input.art === "minimal" || dolls(input);
/** the colour of words written straight on the ground: light on the dark one */
export const paperInk = (input: StoryVideoInput) => (minimal(input) ? groundOf(input).ink : plot(input) ? C.plotInk : dressOf(input) ? kitFor(input).white : info(input) ? C.white : INK);
/**
 * อินโฟกราฟิก's route (story-info-motion.tsx), no faces: อินโฟกราฟิก's tiles and icons on วิดีโอนำเสนอ Motion's navy, and
 * the looks drawn with its drawers in their own Kit (topics.ts INFO_ARTS: ปากกาพล็อตเตอร์, ไวต์บอร์ด, นีออน, บลูพริ้นท์)
 */
export const info = (input: StoryVideoInput) => input.art === "info" || input.art === "motion" || infoArt(input.art);
/** ปากกาพล็อตเตอร์ (owner, 2026-11-12): อินโฟกราฟิก's scenes on cream paper, written by one pen as the voice goes */
export const plot = (input: StoryVideoInput) => input.art === "plot";
/**
 * ไวต์บอร์ด, นีออน, บลูพริ้นท์ (owner, 2026-11-14, spec 2026-11-14-story-looks-board-neon-blueprint): a look of the
 * info route that also dresses what is around the scenes — its background, titles, subtitle band, card and footer
 */
export const dressOf = (input: StoryVideoInput): (Kit & { dress: NonNullable<Kit["dress"]> }) | null => {
  const k = info(input) ? kitFor(input) : null;
  return k?.dress ? (k as Kit & { dress: NonNullable<Kit["dress"]> }) : null;
};
/** นีออน's glow on words written around the scenes, in their own colour (a shadow, never a blur) */
const glowOf = (k: Kit | null, c: string): React.CSSProperties => (k?.glow ? { textShadow: `0 0 8px ${c}, 0 0 20px ${c}` } : {});
/** the footer's own colour, at full strength, in a dressed look; the shared footer's otherwise */
export const footStyle = (input: StoryVideoInput, shared: React.CSSProperties): React.CSSProperties => {
  const k = dressOf(input);
  return k ? { color: k.dress.foot } : shared;
};
/** สต็อปโมชันกระดาษ (owner, 2026-11-12): the faces cut out of paper on a wooden table, 12 poses a second */
export const paper = (input: StoryVideoInput) => input.art === "paper";

/** how someone is drawn: the hero and the agent as the agent dressed them, anyone else from their id */
export function lookFor(id: string, input: StoryVideoInput): Drawn {
  const cast = input.cast;
  if (cast && id === input.faces.hero) return { ...cast.hero, age: "adult" };
  if (cast && id === input.faces.narrator) return { ...cast.narrator, age: "adult" };
  return dolls(input) ? dollLook(id) : lookFromId(id);
}

/**
 * Someone in the box `r`: their face, or (มินิมอล) their whole self in `pose`, moving at scene time t.
 * `gray`: the grey face, or drawn grey; `dash`: only a dashed outline (มินิมอล; a face scene draws its own ring).
 */
export function Pic({ c, id, r, opacity = 1, gray, dash, pose = "stand", t = 0, dir }: {
  c: StoryContext; id: string; r: Rect; opacity?: number; gray?: boolean; dash?: boolean; pose?: PoseName | Pose; t?: number; dir?: 1 | -1;
}) {
  if (!whole(c.input)) return <Img src={c.faces[gray ? `${id}-g` : id]} r={r} opacity={opacity} />;
  if (dolls(c.input)) {
    return (
      <div style={abs({ left: r.x, top: r.y, width: r.w, height: r.h, opacity })}>
        <PaperDoll look={lookFor(id, c.input)} pose={typeof pose === "string" ? POSES[pose](t) : pose} w={r.w} h={r.h} gray={gray} dash={dash} dir={dir} ink={line(c.input)} />
      </div>
    );
  }
  const p = typeof pose === "string" ? POSES[pose](t) : pose;
  return (
    <div style={abs({ left: r.x, top: r.y, width: r.w, height: r.h, opacity })}>
      <Figure look={lookFor(id, c.input)} pose={p} w={r.w} h={r.h} g={groundOf(c.input)} gray={gray} dash={dash} dir={dir} />
    </div>
  );
}

/**
 * The 48. `color`: how coloured each row is, 0 grey to 1 colour (a "color" palette is always 1);
 * `rowAn`: each row's entrance; `opacity`: each face's own, the hero's apart.
 */
function Crowd({ c, area, t, rowAn, color, opacity, coins, pose }: {
  c: StoryContext; area: Rect; t: number; rowAn?: (r: number) => Anim | undefined;
  color: (r: number) => number; opacity?: (i: number) => number; coins?: (r: number) => Anim | undefined;
  /** มินิมอล: how the people stand, row by row */
  pose?: (r: number) => PoseName;
}) {
  const g = GEO[c.size];
  const rects = cells(area, g.cols, g.rows);
  return (
    <>
      {c.crowd.map((id, i) => {
        const r = rects[i];
        const row = Math.floor(i / g.cols);
        const l = look(rowAn?.(row), t);
        const p = c.input.palette === "color" ? 1 : color(row);
        const o = (opacity?.(i) ?? 1) * l.opacity;
        const coin = coins?.(row);
        const tall = minimal(c.input) ? { x: 0, y: -Math.round(r.h * 0.5), w: r.w, h: Math.round(r.h * 1.5) } : { x: 0, y: 0, w: r.w, h: r.h };
        const cl = coin ? look(coin, t) : null;
        return (
          <div key={i} style={{ display: "flex", position: "absolute", left: r.x, top: r.y, width: r.w, height: r.h, opacity: o, ...(l.transform ? { transform: l.transform } : {}) }}>
            {/* each a little out of step with the next, so the crowd does not breathe as one; มินิมอล's people stand
                taller than their cell, each row a little in front of the one behind */}
            {p < 1 ? <Pic c={c} id={id} r={tall} gray pose={pose?.(row)} t={t + i * 0.37} /> : null}
            {p > 0 ? <Pic c={c} id={id} r={tall} opacity={p} pose={pose?.(row)} t={t + i * 0.37} /> : null}
            {cl && cl.opacity > 0 ? (
              <div style={abs({ right: -Math.round(r.w * 0.06), bottom: -Math.round(r.w * 0.04), width: Math.round(r.w * 0.34), height: Math.round(r.w * 0.34), borderRadius: 999, background: COIN, border: `${Math.max(3, Math.round(r.w * 0.035))}px solid ${INK}`, opacity: cl.opacity, ...(cl.transform ? { transform: cl.transform } : {}) })} />
            ) : null}
          </div>
        );
      })}
    </>
  );
}

const COINS: [number, number][] = [[44, 98], [64, 104], [82, 96], [52, 84], [72, 82], [36, 80], [90, 80], [60, 66], [44, 64], [78, 64], [62, 50], [48, 50]];

/** the jar, `p` of its coins in, drawn in the box `r` */
function jar(r: Rect, p: number) {
  const shown = Math.round(COINS.length * Math.max(0, Math.min(1, p)));
  return (
    <div style={abs({ left: r.x, top: r.y, width: r.w, height: r.h })}>
      <svg width={r.w} height={r.h} viewBox="0 0 120 130">
        <path d="M30 14 Q60 8 90 14 L92 28 Q108 40 106 74 Q104 118 60 122 Q16 118 14 74 Q12 40 28 28 Z" fill={C.jar} stroke={INK} strokeWidth={3.4} strokeLinejoin="round" />
        <path d="M27 28 Q60 34 93 28" fill="none" stroke={INK} strokeWidth={2.6} />
        {COINS.slice(0, shown).map(([x, y], i) => <circle key={i} cx={x} cy={y} r={8.5} fill={COIN} stroke={INK} strokeWidth={2.4} />)}
      </svg>
    </div>
  );
}

function Hook({ c, t }: { c: StoryContext; t: number }) {
  const s = storySpec("storyHook", c.input, c.size);
  return (
    <>
      <Title c={c} an={s.title} t={t} text={storyTitles(c.input, c.customer).storyHook} />
      <Crowd c={c} area={GEO[c.size].crowd} t={t} rowAn={(r) => s[`row${r}`]} color={() => 0} />
    </>
  );
}

function Pool({ c, t }: { c: StoryContext; t: number }) {
  const s = storySpec("storyPool", c.input, c.size);
  const g = GEO[c.size].pool;
  const j = look(s.jar, t);
  return (
    <>
      <Title c={c} an={s.title} t={t} text={storyTitles(c.input, c.customer).storyPool} />
      <Crowd c={c} area={g.crowd} t={t} color={() => 0} coins={(r) => s[`coin${r}`]} />
      <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: SIZES[c.size].w, height: SIZES[c.size].h, opacity: j.opacity, ...(j.transform ? { transform: j.transform } : {}) }}>
        {jar(g.jar, look(s.fill, t).p)}
      </div>
    </>
  );
}

function Hit({ c, t }: { c: StoryContext; t: number }) {
  const s = storySpec("storyHit", c.input, c.size);
  const g = GEO[c.size];
  const dim = look(s.dim, t).p;
  const hero = cells(g.crowd, g.cols, g.rows)[CROWD_HERO];
  const h = look(s.hero, t);
  // มินิมอล: a whole person is small in a crowd's cell, so the hero comes forward further, and slumps
  const grow = h.p > 0 ? 1 + (minimal(c.input) ? 1.3 : dolls(c.input) ? 0.7 : 0.25) * Math.min(1, h.p) : 1;
  const big = { x: Math.round(hero.x - (hero.w * (grow - 1)) / 2), y: Math.round(hero.y - (hero.h * (grow - 1)) / 2), w: Math.round(hero.w * grow), h: Math.round(hero.h * grow) };
  const ring = { x: big.x - Math.round(big.w * 0.22), y: big.y - Math.round(big.h * 0.2), w: Math.round(big.w * 1.44), h: Math.round(big.h * 1.4) };
  const heroId = c.crowd[CROWD_HERO];
  return (
    <>
      <Title c={c} an={s.title} t={t} text={storyTitles(c.input, c.customer).storyHit} />
      <Crowd c={c} area={g.crowd} t={t} color={() => 0} opacity={(i) => (i === CROWD_HERO ? 0 : 1 - 0.72 * dim)} />
      <Pic c={c} id={heroId} r={big} gray={c.input.palette !== "color"} pose={h.p > 0 ? "slump" : "stand"} t={t} />
      <div style={abs({ left: ring.x, top: ring.y, width: ring.w, height: ring.h })}>
        <svg width={ring.w} height={ring.h} viewBox="0 0 100 100">
          {stroke({ d: "M50 6 C80 4 96 26 94 52 C92 80 70 96 46 94 C20 92 4 72 6 46 C8 22 26 8 56 8", len: 300, p: look(s.ring, t).p, color: RED, width: 5 })}
        </svg>
      </div>
    </>
  );
}

function Help({ c, t }: { c: StoryContext; t: number }) {
  const s = storySpec("storyHelp", c.input, c.size);
  const g = GEO[c.size].help;
  const heroId = c.crowd[CROWD_HERO];
  const h = look(s.hero, t);
  const color = c.input.palette === "color" ? 1 : look(s.color, t).p;
  const note = noteLines(c.input);
  const j = look(s.jar, t);
  const nl = look(s.note, t);
  const name = heroName(c.customer);
  const ink = paperInk(c.input);
  // มินิมอล: slumped as the money comes, sitting up as it reaches them
  const up = blend(POSES.slump(t), POSES.sit(t), look(s.color, t).p);
  return (
    <>
      <Title c={c} an={s.title} t={t} text={storyTitles(c.input, c.customer).storyHelp} />
      <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: SIZES[c.size].w, height: SIZES[c.size].h, opacity: j.opacity }}>{jar(g.jar, 1 - 0.75 * look(s.arrow, t).p)}</div>
      <div style={abs({ left: g.arrow.x, top: g.arrow.y, width: g.arrow.w, height: g.arrow.h })}>
        <svg width={g.arrow.w} height={g.arrow.h} viewBox="0 0 80 40">
          {stroke({ d: "M4 24 Q36 8 64 20 M52 9 L66 20 L52 31", len: 110, p: look(s.arrow, t).p, color: ink, width: 4 })}
        </svg>
      </div>
      <div style={{ display: "flex", position: "absolute", left: g.hero.x, top: g.hero.y, width: g.hero.w, height: g.hero.h, opacity: h.opacity, ...(h.transform ? { transform: h.transform } : {}) }}>
        {color < 1 ? <Pic c={c} id={heroId} r={{ x: 0, y: 0, w: g.hero.w, h: g.hero.h }} gray pose={up} /> : null}
        <Pic c={c} id={heroId} r={{ x: 0, y: 0, w: g.hero.w, h: g.hero.h }} opacity={color} pose={up} />
      </div>
      {name ? (
        <El an={s.name} t={t} style={{ position: "absolute", left: g.name.x, width: g.name.w, top: g.name.y, justifyContent: "center", fontFamily: dressOf(c.input)?.hand ?? HAND, fontWeight: dressOf(c.input)?.bold ?? 600, fontSize: Math.round(g.name.h * 0.72), color: ink }}>{name}</El>
      ) : null}
      {note ? (
        <div className="cut" style={{ display: "flex", position: "absolute", left: g.note.x, top: g.note.y, width: g.note.w, flexDirection: "column", alignItems: "center", background: NOTE, border: `4px solid ${INK}`, borderRadius: 14, padding: "22px 26px", opacity: nl.opacity, transform: `rotate(-1.5deg)${nl.transform ? ` ${nl.transform}` : ""}`, fontFamily: HAND, color: INK }}>
          <div style={box({ fontSize: Math.round(g.note.w * 0.05) })}>{note[0]}</div>
          <div style={box({ fontSize: Math.round(g.note.w * 0.078), fontWeight: 600, marginTop: 4 })}>{note[1]}</div>
          <div style={box({ fontSize: Math.round(g.note.w * 0.04), marginTop: 6, fontFamily: "Plex" })}>{note[2]}</div>
        </div>
      ) : null}
    </>
  );
}

function All({ c, t }: { c: StoryContext; t: number }) {
  const s = storySpec("storyAll", c.input, c.size);
  const reveal = c.input.palette !== "color";
  return (
    <>
      <Title c={c} an={s.title} t={t} text={storyTitles(c.input, c.customer).storyAll} />
      <Crowd c={c} area={GEO[c.size].crowd} t={t} rowAn={reveal ? undefined : (r) => s[`row${r}`]} color={(r) => (reveal ? look(s[`row${r}`], t).p : 1)} pose={(r) => (look(s[`row${r}`], t).p > 0.5 ? "cheer" : "stand")} />
    </>
  );
}

/**
 * the agent's card, every story's last scene (owner, 2026-10-16, choice ข, mockup
 * https://claude.ai/artifact/Ba6GTBtTTzGwqsFmqysnd2): วิดีโอนำเสนอ's closing card, the agent's
 * photo or their initial, laid on the story's paper, with the story's own small print under it.
 * An after-sale clip (หลังการขาย) does not offer to look at a plan: its big line is the story's
 * own close, "ด้วยความห่วงใย" and the like, and with no customer named it has no heading over it
 * (owner, 2026-10-16).
 */
export function Contact({ c, t }: { c: StoryContext; t: number }) {
  const s = contactSpec();
  const { w, h } = SIZES[c.size];
  const g = GEO[c.size].contact;
  const k = c.contact;
  const vw = VIDEO_WORDS.th;
  const after = topicOf(c.input.topic)?.shelf === "after";
  const lines = after ? [AFTER_CLOSE[c.input.topic as AfterTopic].cta] : vw.contactLines(c.narrator);
  // "สนใจรายละเอียดเพิ่มเติม" is a sales line: an after-sale clip with no customer goes without one
  const kicker = c.customer ? vw.contactFor(c.customer) : after ? "" : vw.contactMore;
  const initial = [...k.name.trim()][0] ?? "?";
  const more = k.more ? k.more.split("\n").filter(Boolean) : [];
  const portrait = c.size === "portrait";
  const wide = c.size === "landscape";
  const big = g.px(88, 62, 84);
  // on the dark ground the card's navy words would be lost: they take the ground's own ink (ไวต์บอร์ด's board is
  // light: its card is the paper's); นีออน and บลูพริ้นท์ head it in their accent
  const dk = dressOf(c.input);
  const onDark = (minimal(c.input) && c.input.ground === "dark") || (info(c.input) && !plot(c.input) && c.input.art !== "board");
  // ไวต์บอร์ด's heading in its blue marker and dark ink, the card itself the paper's
  const kickerInk = dk ? dk.gold : onDark ? paperInk(c.input) : P.accent;
  const linesInk = dk || onDark ? paperInk(c.input) : P.figure;
  // a dressed look's frame stands inside the edge: the card keeps clear of it
  const side = g.side + (dk ? 40 : 0);
  const head = (
    <El an={s.head} t={t} style={{ flexDirection: "column", ...(wide ? { width: 820, flexShrink: 0 } : {}) }}>
      {kicker ? <div style={box({ fontSize: g.px(44, 34, 44), fontWeight: 600, color: kickerInk, ...glowOf(dk, kickerInk) })}>{kicker}</div> : null}
      <div style={box({ flexDirection: "column", fontSize: big, fontWeight: 600, color: linesInk, lineHeight: vw.lineHeight, marginTop: kicker ? (portrait ? 40 : 12) : 0 })}>
        {lines.map((l, i) => <div key={i} style={box({})}>{l}</div>)}
      </div>
    </El>
  );
  return (
    <div style={abs({ left: side, width: w - side * 2, top: g.top, height: h - g.top - GEO[c.size].sub - 140, flexDirection: wide ? "row" : "column", alignItems: wide ? "center" : "flex-start" })}>
      {head}
      <div className="cut-card" style={box({ flexDirection: "column", ...(wide ? { flex: 1 } : { width: w - side * 2 }), marginLeft: wide ? 40 : 0, marginTop: g.px(120, 36, 0) })}>
        <El an={s.card} t={t} style={{ background: C.white, border: `3px solid ${dk?.dress.cardEdge ?? P.hair}`, borderRadius: g.px(44, 36, 36), padding: g.px(44, 30, 40), alignItems: "center", ...(dk?.glow ? { boxShadow: `0 0 8px ${dk.dress.cardEdge}, 0 0 18px ${dk.dress.cardEdge}` } : {}) }}>
          {k.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={k.photo} width={g.face} height={g.face} style={{ borderRadius: g.face / 2, objectFit: "cover" }} alt="" />
          ) : (
            <div style={box({ width: g.face, height: g.face, borderRadius: g.face / 2, background: QUOTE_VIDEO_COLORS.noPhoto, alignItems: "center", justifyContent: "center", fontSize: g.px(110, 84, 110), fontWeight: 600, color: P.figure })}>{initial}</div>
          )}
          <div style={box({ flexDirection: "column", marginLeft: g.px(44, 34, 34), flexShrink: 1 })}>
            <div style={box({ fontSize: g.px(58, 44, 56), fontWeight: 600, color: P.ink })}>{k.name}</div>
            <div style={box({ fontSize: g.px(46, 34, 44), color: P.mute, marginTop: g.px(10, 6, 6) })}>{`${vw.phone} ${k.phone}`}</div>
            {k.line ? <div style={box({ fontSize: g.px(46, 34, 44), color: P.mute })}>{`LINE ${k.line}`}</div> : null}
          </div>
        </El>
        {/* the agent's own lines stand on the ground under the card: นีออน and บลูพริ้นท์ write them in the ground's ink */}
        {more.length > 0 && (
          <El an={s.card} t={t} style={{ flexDirection: "column", fontSize: g.px(44, 34, 44), color: dk && onDark ? paperInk(c.input) : P.ink, lineHeight: 1.45, marginTop: g.px(30, 30, 30) }}>
            {more.map((m, i) => <div key={i} style={box({})}>{m}</div>)}
          </El>
        )}
        <El an={s.legal} t={t} style={{ flexWrap: "wrap", fontSize: g.px(32, 22, 26), color: onDark ? paperInk(c.input) : P.mute, opacity: onDark ? 0.8 : 1, marginTop: g.px(24, 18, 18) }}>
          {/* the drawing breaks Thai only at a space: one where the line may wrap */}
          ผู้ซื้อควรทำความเข้าใจรายละเอียดความคุ้มครอง และเงื่อนไขก่อนตัดสินใจทำประกันภัยทุกครั้ง
        </El>
      </div>
      {/* มินิมอล, portrait: the agent waves under their card (the mockup's last scene); the wider shapes have no room */}
      {whole(c.input) && portrait && c.input.faces.narrator ? (
        // in the band between the small print and the subtitle: 1420–1700 of the 1920
        <El an={s.legal} t={t} style={{ position: "absolute", left: Math.round((w - g.side * 2 - 260) / 2), top: 1420 - g.top, width: 260, height: 280 }}>
          <Pic c={c} id={c.input.faces.narrator} r={{ x: 0, y: 0, w: 260, h: 280 }} pose="wave" t={t} />
        </El>
      ) : null}
    </div>
  );
}

/** the words of the line as the voice reaches them, on a dark strip near the foot */
export function Subtitle({ c, t }: { c: StoryContext; t: number }) {
  const { w } = SIZES[c.size];
  const fontSize = c.size === "portrait" ? 41 : 36;
  const maxWidth = c.size === "landscape" ? 1400 : w - 120;
  const times = wordTimes(c.words.join(" "), c.voiceSec);
  // the piece the voice is on (caption.ts), one line of the band at most
  // การ์ตูนลายเส้น's words are larger, so fewer fit the one line
  const big = Math.round(fontSize * 1.18);
  const shown = captionShown(c.words, (maxWidth - 56) / (line(c.input) ? big * 1.08 : fontSize), wordAt(c.words, t, c.voiceSec, LEAD));
  if (line(c.input)) {
    // no band; big white words with a black edge all round, the one being spoken yellow
    // a line with no space in it cannot be broken: it is set smaller until it fits across
    const wide = Math.max(...shown.map((i) => c.words[i].replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, "").length)) * big * 0.62;
    const fit = wide > maxWidth ? Math.max(Math.round(big * 0.55), Math.floor(big * (maxWidth / wide))) : big;
    const e = Math.max(3, Math.round(fit * 0.055));
    const edge = [[-e, 0], [e, 0], [0, -e], [0, e], [-e, -e], [e, -e], [-e, e], [e, e]].map(([x, y]) => `${x}px ${y}px 0 ${INK}`).join(", ");
    return (
      <div style={abs({ left: 60, width: w - 120, bottom: GEO[c.size].sub, justifyContent: "center" })}>
        <div style={box({ flexWrap: "wrap", justifyContent: "center", fontSize: fit, fontWeight: 700, lineHeight: 1.45, maxWidth, textShadow: edge })}>
          {shown.map((i, k) => <div key={i} style={box({ color: t >= times[i].from && t < times[i].to ? C.lineSpoken : C.white, marginRight: k < shown.length - 1 ? 14 : 0 })}>{c.words[i]}</div>)}
        </div>
      </div>
    );
  }
  const k = dressOf(c.input);
  if (k) {
    // a dressed look's own band (the spec's table), in Plex: the words in its colour, the one being spoken lit,
    // the ones still to come quieter
    const d = k.dress;
    return (
      <div style={abs({ left: 60, width: w - 120, bottom: GEO[c.size].sub, justifyContent: "center" })}>
        <div style={box({ flexWrap: "wrap", justifyContent: "center", background: d.band, borderRadius: 28, padding: "16px 28px", fontSize, lineHeight: 1.45, maxWidth })}>
          {shown.map((i, n) => {
            const spoken = t >= times[i].from && t < times[i].to;
            const color = spoken ? d.spoken : d.words;
            return <div key={i} style={box({ color, ...glowOf(k, color), ...(t < times[i].from ? { opacity: 0.55 } : {}), marginRight: n < shown.length - 1 ? 12 : 0 })}>{c.words[i]}</div>;
          })}
        </div>
      </div>
    );
  }
  return (
    <div style={abs({ left: 60, width: w - 120, bottom: GEO[c.size].sub, justifyContent: "center" })}>
      <div style={box({ flexWrap: "wrap", justifyContent: "center", background: "rgba(20,22,26,0.82)", borderRadius: 28, padding: "16px 28px", fontSize, lineHeight: 1.45, maxWidth })}>
        {shown.map((i, k) => {
          const color = t >= times[i].to ? C.white : t >= times[i].from ? C.spoken : "rgba(255,255,255,0.55)";
          return <div key={i} style={box({ color, marginRight: k < shown.length - 1 ? 12 : 0 })}>{c.words[i]}</div>;
        })}
      </div>
    </div>
  );
}

/** One frame of a story scene at scene time t: transparent, over the paper. */
export function storyFrame(key: PoolSceneKey, c: StoryContext, t: number) {
  const { w, h } = SIZES[c.size];
  const body = {
    storyHook: <Hook c={c} t={t} />,
    storyPool: <Pool c={c} t={t} />,
    storyHit: <Hit c={c} t={t} />,
    storyHelp: <Help c={c} t={t} />,
    storyAll: <All c={c} t={t} />,
    storyContact: <Contact c={c} t={t} />,
  }[key];
  return (
    <div style={{ display: "flex", position: "relative", width: w, height: h, background: "transparent", fontFamily: "Plex", color: paperInk(c.input) }}>
      {body}
      <Subtitle c={c} t={t} />
      {creditOf(c.contact) ? <div style={abs({ left: 0, width: w, bottom: c.size === "portrait" ? 34 : 18, justifyContent: "center", fontSize: 26, ...footStyle(c.input, { color: paperInk(c.input), opacity: 0.55 }) })}>{creditOf(c.contact)}</div> : null}
    </div>
  );
}

/** the paper every scene is drawn on: the faces' own colour, so they sit on it with no edge; มินิมอล's ground its own */
export function storyBackground(size: VideoSize, input?: StoryVideoInput) {
  const { w, h } = SIZES[size];
  if (input && paper(input)) {
    // the table's grain, the sheet pinned on it a little askew, a pin at each top corner
    const m = Math.round(Math.min(w, h) * 0.04);
    const lines = Array.from({ length: Math.ceil(h / 64) }, (_, i) => i);
    return (
      <div style={{ display: "flex", position: "relative", width: w, height: h, background: C.wood }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0 }}>
          {lines.map((i) => <path key={i} d={`M0 ${30 + i * 64} Q ${w * 0.3 + (i % 5) * 40} ${8 + i * 64} ${w} ${40 + i * 64}`} fill="none" stroke={C.woodGrain} strokeWidth={2 + (i % 3) * 1.5} opacity={0.6} />)}
        </svg>
        <div style={abs({ left: m, top: m, width: w - m * 2, height: h - m * 2, background: C.kraft, transform: "rotate(-0.35deg)", boxShadow: `6px 10px 14px ${C.cutShadow}` })} />
        {[m + 26, w - m - 26].map((x) => <div key={x} style={abs({ left: x - 11, top: m + 14, width: 22, height: 22, borderRadius: 999, background: RED, boxShadow: `2px 3px 3px ${C.cutShadow}` })} />)}
      </div>
    );
  }
  if (input && line(input)) return <div style={{ display: "flex", width: w, height: h, background: C.lineGround }} />;
  if (input && dressOf(input)) return dressedGround(size, input);
  if (input && plot(input)) {
    // the plotter's sheet: a registration mark at each corner, the drawing's frame inside them
    const m = Math.round(Math.min(w, h) * 0.05);
    const mark = (x: number, y: number) => <g key={`${x}-${y}`}><circle cx={x} cy={y} r={m * 0.2} /><path d={`M${x - m * 0.38} ${y}h${m * 0.76}M${x} ${y - m * 0.38}v${m * 0.76}`} /></g>;
    return (
      <div style={{ display: "flex", position: "relative", width: w, height: h, background: C.plotPaper }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" stroke={C.plotInk} strokeWidth={2.5} style={{ position: "absolute", left: 0, top: 0 }}>
          {[[m * 0.55, m * 0.55], [w - m * 0.55, m * 0.55], [m * 0.55, h - m * 0.55], [w - m * 0.55, h - m * 0.55]].map(([x, y]) => mark(x, y))}
          <rect x={m * 1.15} y={m * 1.15} width={w - m * 2.3} height={h - m * 2.3} strokeWidth={3} />
        </svg>
      </div>
    );
  }
  if (input && warm(input)) {
    // a paper backdrop under one hanging lamp: its glow from the top corner, the stage darker toward the edges and its foot
    const k = Math.min(w, h) / 1080;
    const lx = Math.round(w * 0.9), ly = Math.round(96 * k);
    return (
      <div style={{ display: "flex", position: "relative", width: w, height: h, background: groundOf(input).bg }}>
        <div style={abs({ left: 0, top: 0, width: w, height: h, background: `radial-gradient(circle at ${lx}px ${ly + 60 * k}px, ${C.warmGlow} 0%, ${C.warmGlowFar} ${Math.round(Math.max(w, h) * 0.62)}px)` })} />
        <div style={abs({ left: 0, top: 0, width: w, height: h, background: `radial-gradient(ellipse at ${lx}px ${ly}px, ${C.warmShadeFar} 45%, ${C.warmShade} 130%)` })} />
        <div style={abs({ left: 0, bottom: 0, width: w, height: Math.round(h * 0.16), background: `linear-gradient(to top, ${C.warmShade}, ${C.warmShadeFar})` })} />
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <line x1={lx} y1={0} x2={lx} y2={ly - 58 * k} stroke={C.lampCord} strokeWidth={5 * k} />
          <circle cx={lx} cy={ly + 6 * k} r={22 * k} fill={C.lampBulb} />
          <path d={`M${lx - 30 * k} ${ly - 60 * k} L${lx + 30 * k} ${ly - 60 * k} L${lx + 78 * k} ${ly + 6 * k} L${lx - 78 * k} ${ly + 6 * k} Z`} fill={C.lampShade} />
        </svg>
      </div>
    );
  }
  return <div style={{ display: "flex", width: w, height: h, background: input && minimal(input) ? groundOf(input).bg : input && info(input) ? INFO_GROUND : FACE_PAPER }} />;
}

/** the longest name บลูพริ้นท์'s title block holds, in letters */
const BLOCK = 24;
/**
 * บลูพริ้นท์'s title block: the iHealthy plan when the clip shows a health figure, else the clip's own title (คลิปตามโจทย์)
 * or its topic's name, cut to BLOCK letters; "" leaves the block blank
 */
export function titleBlock(input: StoryVideoInput): string {
  const plan = input.health?.figures?.planName;
  const own = (input as { title?: unknown }).title;
  const name = plan ? `iHealthy ${plan}` : typeof own === "string" && own.trim() ? own.trim() : (topicOf(input.topic)?.name ?? "");
  const letters = [...name];
  return letters.length <= BLOCK ? name : `${letters.slice(0, BLOCK - 1).join("")}…`;
}

/**
 * The ground of ไวต์บอร์ด, นีออน and บลูพริ้นท์, as the mockup's sketches draw them (owner, 2026-11-14), at every
 * size: the drawing's frame stops above the subtitle's band, so the words of the band stand on the wall or the ground.
 */
function dressedGround(size: VideoSize, input: StoryVideoInput) {
  const { w, h } = SIZES[size];
  const k = Math.min(w, h) / 1080;
  const portrait = size === "portrait";
  // the top of the subtitle's band (Subtitle: one line of 41 or 36 px at 1.45, 16 px above and under it)
  const band = h - GEO[size].sub - (portrait ? 92 : 84);
  if (input.art === "board") {
    // the white board in its grey frame on the pale wall; the marker tray under it, a blue and a red marker on it
    const side = Math.round(40 * k), top = portrait ? 110 : Math.round(36 * k), foot = band - Math.round(40 * k);
    const tray = { w: Math.round(w * 0.44), h: Math.round(26 * k) };
    const tx = Math.round((w - tray.w) / 2);
    const marker = { w: Math.round(Math.min(w * 0.1, 200 * k)), h: Math.round(26 * k) };
    const inner = w - side * 2;
    return (
      <div style={{ display: "flex", position: "relative", width: w, height: h, background: C.boardWall }}>
        <div style={abs({ left: side, top, width: inner, height: foot - top, background: C.boardBoard, border: `${Math.round(20 * k)}px solid ${C.boardFrame}`, borderRadius: Math.round(18 * k) })} />
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <path d={`M${side + inner * 0.8} ${top + 52 * k} c${36 * k} ${20 * k} ${86 * k} ${14 * k} ${120 * k} ${-8 * k}`} fill="none" stroke={C.boardShine} strokeWidth={26 * k} strokeLinecap="round" opacity={0.6} />
        </svg>
        <div style={abs({ left: tx, top: foot, width: tray.w, height: tray.h, background: C.boardFrame, borderRadius: Math.round(8 * k) })} />
        {[[C.boardBlue, 0.1], [C.boardRed, 0.37]].map(([color, at]) => (
          <div key={color} style={abs({ left: tx + Math.round(tray.w * Number(at)), top: foot - marker.h, width: marker.w, height: marker.h, background: String(color), borderRadius: Math.round(8 * k) })} />
        ))}
      </div>
    );
  }
  if (input.art === "neon") {
    // dark violet from its centre to the edges, faint lines low down, one thin pink tube for a frame
    const m = Math.round(48 * k), top = portrait ? 120 : Math.round(28 * k), foot = band - Math.round(24 * k);
    const tube = Math.max(3, Math.round(4 * k));
    const lines = Array.from({ length: 10 }, (_, i) => Math.round(h * (0.78 + i * 0.0208)));
    return (
      <div style={{ display: "flex", position: "relative", width: w, height: h, background: C.neonEdge }}>
        <div style={abs({ left: 0, top: 0, width: w, height: h, background: `radial-gradient(ellipse ${Math.round(w * 0.75)}px ${Math.round(h * 0.75)}px at ${Math.round(w / 2)}px ${Math.round(h * 0.35)}px, ${C.neonCentre} 0%, ${C.neonEdge} 100%)` })} />
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <path d={lines.map((y) => `M0 ${y}H${w}`).join("")} stroke={C.neonLine} strokeWidth={Math.max(2, Math.round(3 * k))} />
        </svg>
        <div style={abs({ left: m, top, width: w - m * 2, height: foot - top, border: `${tube}px solid ${C.neonPink}`, borderRadius: Math.round(60 * k), boxShadow: `0 0 10px ${C.neonPink}, 0 0 24px ${C.neonPink}`, opacity: 0.85 })} />
      </div>
    );
  }
  if (input.art === "motion") {
    // โมชันกราฟิก: the navy, lit from the top left (the mockup's 165deg, navy2 to navy at 70%)
    return <div style={{ display: "flex", position: "relative", width: w, height: h, background: `linear-gradient(165deg, ${C.mgNavy2}, ${C.mgNavy} 70%)` }} />;
  }
  // บลูพริ้นท์: the blue, a fine grid every 60 px and a coarse one every 300 (the sketch's 12 and 60 at 216 wide), a
  // thin white border, and the title block in its bottom right corner
  const m = Math.round(54 * k), top = portrait ? 130 : Math.round(30 * k), foot = band - Math.round(24 * k);
  const grid = (step: number) => [
    ...Array.from({ length: Math.floor(w / step) + 1 }, (_, i) => `M${i * step} 0V${h}`),
    ...Array.from({ length: Math.floor(h / step) + 1 }, (_, i) => `M0 ${i * step}H${w}`),
  ].join("");
  const name = titleBlock(input);
  const bw = Math.round(340 * k), bh = Math.round(64 * k);
  return (
    <div style={{ display: "flex", position: "relative", width: w, height: h, background: C.bpGround }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none" style={{ position: "absolute", left: 0, top: 0 }}>
        <path d={grid(Math.round(60 * k))} stroke={C.bpGridFine} strokeWidth={2} />
        <path d={grid(Math.round(300 * k))} stroke={C.bpGridCoarse} strokeWidth={3} />
      </svg>
      <div style={abs({ left: m, top, width: w - m * 2, height: foot - top, border: `${Math.max(3, Math.round(4 * k))}px solid ${C.bpInk}` })} />
      <div data-block={name} style={abs({ left: w - m - bw, top: foot - bh, width: bw, height: bh, background: C.bpGround, border: `${Math.max(2, Math.round(3 * k))}px solid ${C.bpInk}`, alignItems: "center", justifyContent: "center", fontFamily: "Plex", fontSize: Math.round(24 * k), color: C.bpInk })}>{name}</div>
    </div>
  );
}
