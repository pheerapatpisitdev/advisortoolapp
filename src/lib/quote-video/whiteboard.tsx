import type { CSSProperties, ReactNode } from "react";
import type { Product, QuoteVideoFacts } from "./script";
import { figureText, type SpokenFigure } from "./classic-fill";
import type { Shape, StickPlan, StickScene } from "./stick-plan";
import type { Stroke } from "./whiteboard-trace";

/**
 * วิดีโอนำเสนอแบบไวท์บอร์ด (owner, 2026-12-21: "Whiteboard Animation", "น้ำหมึก 3 สี ดำ น้ำเงิน แดง", "วาดเป็นรูปคนด้วย
 * มันจะได้แบบอินกับผู้เอาประกัน", "ให้สมจริงเหมือนกับโปรแกรมมืออาชีพ", "วาดตัวหนังสือทีละตัว ... ทำเหมือนสปีดวาดให้เร็วขึ้น").
 *
 * The แบบปกติ clip's scenes, voice and storyboard (stick-plan.ts) drawn on a whiteboard by a real hand: each shot a
 * fresh page the camera slides to; its title written letter by letter in black, its picture from คลังรูปไวท์บอร์ด
 * drawn stroke by stroke (outline first), each figure the voice says written in blue as it is said, the chapter line
 * in red; the pen is the colour of the ink. As VideoScribe does, each picture has a time to draw, a time to be looked
 * at and a time to move on; a shot too short to draw slides its picture in (owner's research, 2026-12-21). Pure.
 */

export const W = 1080;
export const H = 1920;
/** seconds the camera takes to glide from one page to the next */
const MOVE = 0.55;
/** the board itself, on each page: a page the camera pushes into is its own layer, so the pictures' white must
 * multiply against the board inside that page, not against what lies under it */
const BOARD = "radial-gradient(ellipse at 50% 40%, rgba(255,255,255,0.9), rgba(236,232,222,0.6)), #fbfaf6";
export const INK = { black: "#1e1e22", blue: "#1b4fbf", red: "#c82424" } as const;
export type Ink = keyof typeof INK;
const FONT = "Mali";
const PAPER = "#fbfaf6";

/** a picture of the library as a clip has it: its link, its strokes' link once fetched, what it tells */
export interface WbArt { id: string; kind: "person" | "prop"; fits: string[]; plans: string[]; w: number; h: number; url: string; strokesUrl: string }
export interface WbStrokes { [id: string]: Stroke[] }
export interface WbContact { name: string; phone: string; line?: string; credit?: string }

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { const t = clamp01(x); return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; };
const short = (f: SpokenFigure) => `${figureText(f.value, f.decimals)}${f.unit ? ` ${f.unit}` : ""}`;
/** the word before a figure that names it, as the stick stage reads it */
const labelOf = (sc: StickScene, f: SpokenFigure) => f.label ?? ((w) => (w && !/\d/.test(w) && w.length <= 24 ? w : ""))((sc.words[f.k - 1] ?? "").replace(/(ค่ะ|คะ|ครับ|นะคะ|นะครับ)$/, ""));

/** a seeded number in 0..1, so a redraw of a clip draws the same */
const hash = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

/** the person and prop that tell a shot: the plan's own first, then any that fit; a chart or table draws none */
export function pickArt(arts: WbArt[], shape: Shape, product: Product, key: string): { person?: WbArt; prop?: WbArt } {
  const fit = (a: WbArt) => a.fits.includes(shape);
  // the waving figure drawn with a blank card beside him looked unfinished on the closing page (owner, 2026-12-21)
  const people = arts.filter((a) => a.kind === "person" && fit(a) && a.id !== "contact");
  const own = people.filter((a) => a.plans.includes(product));
  const free = people.filter((a) => !a.plans.length);
  // a picture no person tells (a chart, a table, one the library has not got yet) still has someone explaining it:
  // a blank page while the voice talks reads as a fault (first sample, 2026-12-21)
  const explain = arts.filter((a) => a.kind === "person" && !a.plans.length && a.fits.some((x) => x === "talk" || x === "list" || x === "think"));
  const pool = own.length && (hash(key + "o") < 0.6 || !free.length) ? own : free.length ? free : people.length ? people : explain;
  const props = arts.filter((a) => a.kind === "prop" && fit(a));
  const person = pool.length ? pool[Math.floor(hash(key) * pool.length)] : undefined;
  const prop = props.length && hash(key + "p") < 0.7 ? props[Math.floor(hash(key + "q") * props.length)] : undefined;
  return { ...(person ? { person } : {}), ...(prop ? { prop } : {}) };
}

/** the pictures a clip draws, so the renderer fetches only their strokes */
export function usedArts(plan: StickPlan, product: Product, arts: WbArt[]): WbArt[] {
  const ids = new Set<string>();
  plan.scenes.forEach((sc, s) => sc.shots.forEach((sh, i) => {
    const p = sh.shape === "contact" ? pickArt(arts, "contact", product, `${s}-${i}`) : pickArt(arts, sh.shape, product, `${s}-${i}-${sh.shape}`);
    if (p.person) ids.add(p.person.id);
    if (p.prop) ids.add(p.prop.id);
  }));
  return arts.filter((a) => ids.has(a.id));
}

/** the grapheme clusters of a line, so Thai vowels and tone marks are written with their consonant */
const graphemes = (s: string): string[] => {
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
  return Seg ? [...new Seg("th", { granularity: "grapheme" }).segment(s)].map((x) => x.segment) : [...s];
};

/** a line's width in the board's face, measured once per text and size */
const widths = new Map<string, number>();
let ctx: CanvasRenderingContext2D | null = null;
export function textWidth(s: string, size: number, weight = 600): number {
  const k = `${size}|${weight}|${s}`;
  const hit = widths.get(k);
  if (hit !== undefined) return hit;
  if (!ctx && typeof document !== "undefined") ctx = document.createElement("canvas").getContext("2d");
  let w = s.length * size * 0.55;
  if (ctx) { ctx.font = `${weight} ${size}px ${FONT}`; w = ctx.measureText(s).width; }
  widths.set(k, w);
  return w;
}

/** something written on the board: when it starts, how long the pen takes, where, how big, in which ink */
interface Writing { kind: "text"; text: string; x: number; y: number; size: number; ink: Ink; at: number; dur: number; weight?: number }
/** a picture drawn: its strokes run from at to at + dur, then the whole picture shows; slide = no time to draw */
interface Drawing { kind: "art"; art: WbArt; x: number; y: number; w: number; h: number; at: number; dur: number; slide: boolean }
/** a line drawn in ink: underline, a bar, an arrow */
interface Line { kind: "line"; d: string; len: number; ink: Ink; width: number; at: number; dur: number }
type Mark = Writing | Drawing | Line;

/** one page of the board: a shot, in clip time */
interface Page { key: string; start: number; end: number; marks: Mark[]; contact?: boolean }

const WRITE_PER_LETTER = 0.055;
/** how fast a line of text goes down: letter by letter, but never longer than the time it has */
const writeDur = (text: string, room: number) => Math.max(0.25, Math.min(graphemes(text).length * WRITE_PER_LETTER, room));

/** words broken to fit a width, at most two lines */
/** Thai has no spaces between words: break at the words the browser finds, or at letters when it finds none */
function thaiWords(s: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
  return Seg ? [...new Seg("th", { granularity: "word" }).segment(s)].map((x) => x.segment) : graphemes(s);
}
function lines(text: string, size: number, max: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of thaiWords(text)) {
    const next = cur + w;
    if (textWidth(next, size) > max && cur.trim()) { out.push(cur.trim()); cur = w.trimStart(); } else cur = next;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
/** text kept inside the board (owner, 2026-12-21: a hook ran off both edges): broken into at most `most` lines, smaller when it must */
export function wrap(text: string, size: number, max: number, most = 2): { lines: string[]; size: number } {
  for (let s = size; ; s = Math.floor(s * 0.92)) {
    const ls = lines(text, s, max);
    if ((ls.length <= most && ls.every((l) => textWidth(l, s) <= max)) || s <= 28) return { lines: ls.slice(0, most), size: s };
  }
}
/** the board speaks for an agent of either sex (owner, 2026-12-21: "ปรึกษาเรานะคะ"): no ค่ะ, คะ or ครับ on what is written */
export function neutral(s: string): string {
  return s.replace(/(ค่ะ|คะ|ครับ|คับ)(?=[\s!?.…]|$)/g, "").replace(/\s{2,}/g, " ").trim();
}

/** the pages of the whole clip */
export function wbPages(plan: StickPlan, facts: QuoteVideoFacts, contact: WbContact, arts: WbArt[], strokes: WbStrokes): Page[] {
  const pages: Page[] = [];
  plan.scenes.forEach((sc, s) => {
    sc.shots.forEach((sh, i) => {
      const t0 = sc.start + sh.at, t1 = sc.start + sh.end, room = t1 - t0;
      const marks: Mark[] = [];
      // the camera takes MOVE to reach a fresh page; the pen starts once it is there
      let cursor = t0 + MOVE + 0.05;
      // the title: the scene's kicker on its first shot, the chapter line after
      const title = neutral(i === 0 || sh.opening ? (sh.opening ? sc.words.slice(0, sc.hookWords).join(" ") : sc.kicker) : "");
      let below = 140;
      if (title) {
        const { lines: tl, size } = wrap(title, 64, W - 160);
        const gap = Math.round(size * 1.3);
        tl.forEach((ln, j) => {
          const d = writeDur(ln, Math.min(1.2, room * 0.25));
          marks.push({ kind: "text", text: ln, x: W / 2, y: 200 + j * gap, size, ink: sh.opening ? "red" : "black", at: cursor, dur: d });
          cursor += d;
        });
        const lw = Math.min(W - 200, Math.max(...tl.map((l) => textWidth(l, size))));
        const y = 200 + (tl.length - 1) * gap + 34;
        marks.push({ kind: "line", d: `M${(W - lw) / 2} ${y} q ${lw / 2} -14 ${lw} 4`, len: lw, ink: "blue", width: 7, at: cursor, dur: 0.3 });
        cursor += 0.3;
        below = y + 30;
      }
      const caption = neutral(sh.caption ?? "");
      if (caption) {
        const { lines: cl, size } = wrap(caption, 46, W - 160);
        cl.forEach((ln, j) => {
          const d = writeDur(ln, 0.8);
          marks.push({ kind: "text", text: ln, x: W / 2, y: below + 50 + j * Math.round(size * 1.25), size, ink: "red", at: cursor, dur: d });
          cursor += d;
        });
        below = below + 50 + (cl.length - 1) * Math.round(size * 1.25) + 20;
      }
      // the picture: the person, and a prop beside when there is one
      const contactShot = sh.shape === "contact";
      const figs = sh.items.length ? sh.items : sh.figures;
      const picked = contactShot ? pickArt(arts, "contact", facts.product, `${s}-${i}`) : pickArt(arts, sh.shape, facts.product, `${s}-${i}-${sh.shape}`);
      // the closing page is the person and the agent's details alone (owner, 2026-12-21: an empty card floated beside him)
      const pick = contactShot ? { ...picked, prop: undefined } : picked;
      // the picture keeps clear of the words above it and of the figures or the agent's details under it
      const top = Math.max(440, below + 40), bottom = contactShot ? 1240 : figs.length > 2 ? 1150 : figs.length ? 1300 : 1500;
      const boxH = bottom - top;
      const room4art = Math.max(0, t1 - cursor - 0.4);
      // VideoScribe: a picture with too little time slides in rather than being drawn badly
      const slide = room4art < 1.4;
      const drawDur = Math.min(4, Math.max(1.2, room4art * 0.5));
      if (pick.person && strokes[pick.person.id]) {
        const a = pick.person, k = Math.min((pick.prop ? 620 : 820) / a.w, boxH / a.h);
        const w = a.w * k, h = a.h * k, x = pick.prop ? 70 + (620 - w) / 2 : (W - w) / 2;
        marks.push({ kind: "art", art: a, x, y: top + (boxH - h) / 2, w, h, at: cursor, dur: slide ? 0.4 : drawDur, slide });
        cursor += slide ? 0.4 : drawDur;
      }
      if (pick.prop && strokes[pick.prop.id]) {
        const a = pick.prop, k = Math.min(330 / a.w, 330 / a.h);
        const w = a.w * k, h = a.h * k;
        const d = slide ? 0.35 : Math.min(1.5, drawDur * 0.45);
        marks.push({ kind: "art", art: a, x: pick.person ? 700 + (330 - w) / 2 : (W - w) / 2, y: bottom - h - 40, w, h, at: cursor, dur: d, slide });
        cursor += d;
      }
      // the figures, each written in blue when the voice says it, its name in black above
      if (contactShot) {
        const rows: [string, number, Ink][] = [["สนใจ ทักมาคุยกันได้", 44, "black"], [contact.name, 60, "black"], [contact.phone, 56, "blue"], ...(contact.line ? [[`LINE ${contact.line}`, 50, "blue"] as [string, number, Ink]] : [])];
        let y = 1340;
        for (const [text, size0, ink] of rows) {
          if (!text) continue;
          const { lines: rl, size } = wrap(text, size0, W - 120, 1);
          for (const ln of rl) {
            const d = writeDur(ln, 0.9);
            marks.push({ kind: "text", text: ln, x: W / 2, y, size, ink, at: cursor, dur: d });
            cursor += d; y += size + 30;
          }
        }
      } else {
        const shown = figs.slice(0, 4);
        const rows = shown.length;
        shown.forEach((f, j) => {
          const said = sc.start + (sc.starts[f.k] ?? Infinity);
          const at = Math.max(t0 + 0.2, Math.min(Number.isFinite(said) ? said - 0.1 : cursor, t1 - 0.8));
          const label = labelOf(sc, f);
          const colW = rows > 2 ? W / 2 : W;
          const cx = rows > 2 ? (j % 2 ? W * 0.75 : W * 0.25) : W / 2;
          const baseY = rows > 2 ? 1300 + Math.floor(j / 2) * 230 : 1480 + j * 200;
          const big = rows > 2 ? 64 : 92;
          if (label) marks.push({ kind: "text", text: label, x: cx, y: baseY - big * 0.95, size: 42, ink: "black", at, dur: writeDur(label, 0.4), weight: 400 });
          const value = short(f);
          const fit = Math.min(big, (colW - 60) / Math.max(1, textWidth(value, big) / big));
          const vAt = at + (label ? 0.3 : 0), vDur = writeDur(value, 0.6);
          marks.push({ kind: "text", text: value, x: cx, y: baseY, size: fit, ink: "blue", at: vAt, dur: vDur });
          // the page's one figure that matters most gets a quick red underline once written (owner's master prompt, 2026-12-21:
          // keyword highlight, one focus at a time)
          if (j === 0) {
            const vw = Math.min(colW - 60, textWidth(value, fit));
            marks.push({ kind: "line", d: `M${cx - vw / 2} ${baseY + 16} q ${vw / 2} 10 ${vw} -4`, len: vw, ink: "red", width: 6, at: vAt + vDur + 0.08, dur: 0.28 });
          }
        });
      }
      // สปีดวาด (owner, 2026-12-21: "ถ้าวิดีโอเนื้อหามันมีจำกัดเวลาอาจจะทำเหมือนกับเป็นสปีดวาดให้เร็วขึ้น"): what does not
      // fit the shot is drawn faster, every mark squeezed together, so the page is done before the camera moves on
      const by = t1 - Math.min(0.35, room * 0.1);
      const over = marks.reduce((a, m) => Math.max(a, m.at + m.dur), t0);
      if (over > by && by > t0) {
        const k = (by - t0) / (over - t0);
        for (const m of marks) { m.at = t0 + (m.at - t0) * k; m.dur *= k; }
      }
      pages.push({ key: `${s}-${i}`, start: t0, end: t1, marks, ...(contactShot ? { contact: true } : {}) });
    });
  });
  return pages;
}

/** when the pen is on the board, for its sound (owner's master prompt, 2026-12-21: the pen's sound follows the drawing):
 * every mark the pen draws, runs closer than 0.15 s joined, a picture that slides in left silent */
export function penTimes(pages: Page[]): [number, number][] {
  const runs = pages.flatMap((pg) => pg.marks.filter((m) => !(m.kind === "art" && m.slide)).map((m) => [m.at, Math.min(m.at + m.dur, pg.end)] as [number, number]))
    .filter(([a, b]) => b - a > 0.05).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const r of runs) {
    const last = out[out.length - 1];
    if (last && r[0] - last[1] < 0.15) last[1] = Math.max(last[1], r[1]); else out.push([r[0], r[1]]);
  }
  return out;
}

/** where the pen is at time T in a mark, and whether it is down */
function penIn(m: Mark, T: number, strokes: WbStrokes): { x: number; y: number } | null {
  if (T < m.at || T > m.at + m.dur) return null;
  const p = clamp01((T - m.at) / m.dur);
  if (m.kind === "text") {
    const g = graphemes(m.text), n = Math.ceil(p * g.length);
    const full = textWidth(m.text, m.size, m.weight ?? 600), left = m.x - full / 2;
    return { x: left + textWidth(g.slice(0, n).join(""), m.size, m.weight ?? 600), y: m.y - m.size * 0.3 };
  }
  if (m.kind === "line") {
    const nums = m.d.match(/-?\d+(\.\d+)?/g)!.map(Number);
    return { x: nums[0] + (nums[4] ?? 0) * p, y: nums[1] + (nums[5] ?? 0) * p };
  }
  if (m.slide) return null;
  const st = strokes[m.art.id];
  const at = strokeAt(st, p);
  return at ? { x: m.x + (at[0] / m.art.w) * m.w, y: m.y + (at[1] / m.art.h) * m.h } : null;
}

/** total and running lengths of a picture's strokes, kept per picture */
const lengths = new WeakMap<Stroke[], { each: number[]; total: number }>();
function lengthsOf(st: Stroke[]) {
  let hit = lengths.get(st);
  if (!hit) {
    const each = st.map((s) => s.reduce((n, q, i) => (i ? n + Math.hypot(q[0] - s[i - 1][0], q[1] - s[i - 1][1]) : 0), 0) + 4);
    hit = { each, total: each.reduce((a, b) => a + b, 0) };
    lengths.set(st, hit);
  }
  return hit;
}
/** the pen as a person moves it (owner's master prompt, 2026-12-21): each stroke starts slow, runs, and slows into its
 * end; between strokes the pen lifts and travels for a moment rather than the picture filling at one even speed */
const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const LIFT = 0.012;
function penPlan(st: Stroke[]) {
  const { each, total } = lengthsOf(st);
  const lift = Math.max(total * LIFT, 1);
  return { each, total, lift, sum: total + lift * st.length };
}
/** how much of a picture's line is down at progress p, and where the pen is while it travels between strokes */
function penProgress(st: Stroke[], p: number): { drawn: number; travel?: { from: [number, number]; to: [number, number]; k: number } } {
  const { each, lift, sum } = penPlan(st);
  let t = clamp01(p) * sum, acc = 0;
  for (let i = 0; i < st.length; i++) {
    if (t <= each[i]) return { drawn: acc + each[i] * smooth(t / each[i]) * 0.999 + (t / each[i]) * each[i] * 0.001 };
    t -= each[i]; acc += each[i];
    if (t <= lift) {
      const s = st[i], n = st[i + 1];
      return n ? { drawn: acc, travel: { from: s[s.length - 1], to: n[0], k: smooth(t / lift) } } : { drawn: acc };
    }
    t -= lift;
  }
  return { drawn: acc };
}
/** the point the pen has reached at progress p through a picture's strokes */
function strokeAt(st: Stroke[], p: number): [number, number] | null {
  if (!st.length) return null;
  const { each } = lengthsOf(st);
  const pr = penProgress(st, p);
  if (pr.travel) { const { from, to, k } = pr.travel; return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]; }
  let left = pr.drawn;
  for (let i = 0; i < st.length; i++) {
    if (left <= each[i]) {
      const s = st[i];
      for (let j = 1; j < s.length; j++) {
        const d = Math.hypot(s[j][0] - s[j - 1][0], s[j][1] - s[j - 1][1]);
        if (left <= d) return [s[j - 1][0] + ((s[j][0] - s[j - 1][0]) * left) / (d || 1), s[j - 1][1] + ((s[j][1] - s[j - 1][1]) * left) / (d || 1)];
        left -= d;
      }
      return s[s.length - 1];
    }
    left -= each[i];
  }
  return st[st.length - 1][st[st.length - 1].length - 1];
}

/** a picture as far as the pen has drawn it: the picture shown through its strokes, then whole */
function ArtMark({ m, T, strokes }: { m: Drawing; T: number; strokes: WbStrokes }) {
  if (T < m.at) return null;
  const p = clamp01((T - m.at) / m.dur);
  if (m.slide) {
    const k = ease(p);
    // eslint-disable-next-line @next/next/no-img-element -- drawn by Remotion, not served by Next
    return <img src={m.art.url} alt="" style={{ position: "absolute", left: m.x + (1 - k) * 260, top: m.y, width: m.w, height: m.h, opacity: k, mixBlendMode: "multiply" }} />;
  }
  const st = strokes[m.art.id];
  const { each } = lengthsOf(st);
  const done = penProgress(st, p).drawn;
  const whole = clamp01((T - (m.at + m.dur)) / 0.35);
  let acc = 0;
  const paths: ReactNode[] = [];
  if (whole < 1) {
    for (let i = 0; i < st.length && acc < done; i++) {
      const s = st[i];
      const d = `M${s.map((q) => `${q[0]} ${q[1]}`).join(" L")}`;
      const show = Math.min(each[i], done - acc);
      paths.push(<path key={i} d={d} stroke="#fff" strokeWidth={Math.max(10, m.art.w / 70)} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${show} ${each[i] + 10}`} />);
      acc += each[i];
    }
  }
  const id = `wb-${m.art.id}-${Math.round(m.at * 100)}`;
  return (
    <svg style={{ position: "absolute", left: m.x, top: m.y, width: m.w, height: m.h, overflow: "visible", mixBlendMode: "multiply" }} viewBox={`0 0 ${m.art.w} ${m.art.h}`}>
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={m.art.w} height={m.art.h}>{paths}</mask>
        {/* line boil: a new seed ten times a second, a pixel or so of wobble, the same on every render */}
        <filter id={`${id}-boil`} x="-2%" y="-2%" width="104%" height="104%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={1} seed={(Math.floor(T * 10) % 7) + Math.round(m.at)} result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale={1.6 * (m.art.w / m.w)} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
      {whole < 1 ? <image href={m.art.url} width={m.art.w} height={m.art.h} mask={`url(#${id})`} /> : null}
      {whole > 0 ? (
        <g style={{ transformBox: "fill-box", transformOrigin: "50% 100%", transform: m.art.kind === "person" ? `scale(1, ${1 + 0.006 * Math.sin(((T - m.at) / 3.6) * Math.PI * 2)})` : undefined }}>
          <image href={m.art.url} width={m.art.w} height={m.art.h} opacity={whole} filter={`url(#${id}-boil)`} />
        </g>
      ) : null}
    </svg>
  );
}

function TextMark({ m, T }: { m: Writing; T: number }) {
  if (T < m.at) return null;
  const g = graphemes(m.text), n = Math.ceil(clamp01((T - m.at) / m.dur) * g.length);
  const full = textWidth(m.text, m.size, m.weight ?? 600);
  const style: CSSProperties = { position: "absolute", left: m.x - full / 2, top: m.y - m.size, fontFamily: FONT, fontWeight: m.weight ?? 600, fontSize: m.size, lineHeight: `${m.size * 1.25}px`, color: INK[m.ink], whiteSpace: "pre" };
  return <div style={style}>{g.slice(0, n).join("")}</div>;
}

function LineMark({ m, T }: { m: Line; T: number }) {
  if (T < m.at) return null;
  const p = clamp01((T - m.at) / m.dur);
  return (
    <svg style={{ position: "absolute", left: 0, top: 0, width: W, height: H, overflow: "visible" }}>
      <path d={m.d} stroke={INK[m.ink]} strokeWidth={m.width} fill="none" strokeLinecap="round" strokeDasharray={`${m.len * p} ${m.len + 20}`} />
    </svg>
  );
}

/** the hand: its pen tip at (x, y), the pen the colour of the ink; off the board when it rests */
// hand.mjs's pictures, made 800 wide (sips -Z 1200): the pen's tip at (35, 33) of the 1024-wide original
const HAND = { w: 800, h: 1200, tip: [35 * 800 / 1024, 33 * 800 / 1024] as const, scale: 1 };
function Hand({ x, y, ink, hands }: { x: number; y: number; ink: Ink; hands: Record<Ink, string> }) {
  const s = HAND.scale;
  // eslint-disable-next-line @next/next/no-img-element -- drawn by Remotion, not served by Next
  return <img src={hands[ink]} alt="" style={{ position: "absolute", left: x - HAND.tip[0] * s, top: y - HAND.tip[1] * s, width: HAND.w * s, height: HAND.h * s, filter: "drop-shadow(-14px 20px 22px rgba(0,0,0,0.10))" }} />;
}

/** the frame at clip time T */
export function WhiteboardFrame({ pages, strokes, contact, T, hands }: { pages: Page[]; strokes: WbStrokes; contact: WbContact; T: number; hands: Record<Ink, string> }) {
  const idx = Math.max(0, pages.findIndex((p) => T >= p.start && T < p.end));
  const cur = pages[idx] ?? pages[pages.length - 1];
  const prev = idx > 0 ? pages[idx - 1] : null;
  // the camera glides to a fresh page (eased, MOVE s), then pushes in slowly while the page is drawn (owner's master
  // prompt, 2026-12-21: 3-12% a shot, every move eased)
  const move = prev ? ease((T - cur.start) / MOVE) : 1;
  const push = (p: Page) => 1 + 0.04 * smooth((Math.min(T, p.end) - p.start) / Math.max(1, p.end - p.start));
  const page = (p: Page, dx: number, hand?: ReactNode) => (
    <div key={p.key} style={{ position: "absolute", left: dx, top: 0, width: W, height: H, transformOrigin: "50% 40%", transform: `scale(${push(p)})`, background: BOARD }}>
      {p.marks.map((m, i) => m.kind === "text" ? <TextMark key={i} m={m} T={T} /> : m.kind === "line" ? <LineMark key={i} m={m} T={T} /> : <ArtMark key={i} m={m} T={T} strokes={strokes} />)}
      {hand}
    </div>
  );
  // the pen: on whichever mark is being drawn; else it leaves the board to the lower right
  let pen: { x: number; y: number; ink: Ink } | null = null;
  if (move >= 1) for (const m of cur.marks) {
    const at = penIn(m, T, strokes);
    if (at) { pen = { ...at, ink: m.kind === "art" ? "black" : m.ink }; break; }
  }
  const last = cur.marks.reduce((a, m) => Math.max(a, m.at + m.dur), cur.start);
  const away = { x: W * 0.92, y: H * 1.05 };
  let hand = pen;
  if (!hand) {
    // between marks the hand glides to the next one; after the last it leaves
    const next = cur.marks.filter((m) => m.at > T).sort((a, b) => a.at - b.at)[0];
    const lastDone = cur.marks.filter((m) => m.at + m.dur <= T).sort((a, b) => b.at + b.dur - (a.at + a.dur))[0];
    const from = lastDone ? penIn(lastDone, lastDone.at + lastDone.dur - 0.001, strokes) : null;
    if (next && move >= 1) {
      const to = penIn(next, next.at + 0.001, strokes) ?? away;
      const k = ease(clamp01(1 - (next.at - T) / 0.3));
      const f = from ?? away;
      hand = { x: f.x + (to.x - f.x) * k, y: f.y + (to.y - f.y) * k, ink: next.kind === "art" ? "black" : (next as Writing | Line).ink };
    } else if (T > last && T < last + 0.6 && from) {
      const k = ease((T - last) / 0.6);
      hand = { x: from.x + (away.x - from.x) * k, y: from.y + (away.y - from.y) * k, ink: "black" };
    }
  }
  return (
    <div style={{ position: "absolute", inset: 0, width: W, height: H, overflow: "hidden", background: PAPER }}>
      {prev && move < 1 ? page(prev, -W * move) : null}
      {page(cur, prev ? W * (1 - move) : 0, hand ? <Hand x={hand.x} y={hand.y} ink={hand.ink} hands={hands} /> : null)}
      {/* the agent's own credit line (บัญชีของฉัน), as on every other clip; none when they set none, and none on the
          closing page, which shows their details already (owner, 2026-12-21) */}
      {contact.credit?.trim() && !cur.contact ? (
        <div style={{ position: "absolute", left: 60, top: 1800, width: W - 120, textAlign: "center", fontFamily: FONT, fontSize: 30, color: "#77746c", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {contact.credit.trim()}
        </div>
      ) : null}
    </div>
  );
}
