import { useLayoutEffect, useRef } from "react";
import type { QuoteVideoFacts } from "./script";
import type { SpokenFigure } from "./classic-fill";
import { bahtOf, type StickPlan, type StickScene, type StickShot } from "./stick-plan";
import type { StickTable } from "./stick-table";
import type { Stroke } from "./whiteboard-trace";
import { trace } from "./whiteboard-trace";
import { neutral, pickArt as anyArt, type WbArt, type WbContact, type WbStrokes } from "./whiteboard";
import type { IpadLook } from "./ipad-look-names";
import { lookScene, mindPages, quotePages, type Print } from "./ipad-looks";
import { inkOf, letterOrder, shownAlpha, smoothLine, tipAt, type Ink } from "./ipad-ink";

/**
 * วิดีโอนำเสนอแบบมือเขียนบน iPad (owner, 2026-12-24: "ผมอยากได้เหมือนกับคนเขียนลงบน iPad อีกทีหนึ่ง แล้วก็เป็นลายมือ ฟอนต์
 * ลายมือภาษาไทย"; he picked ข ตัวบรรจง, Mali): the แบบปกติ clip's scenes, voice and storyboard (stick-plan.ts) written by
 * a real hand with a stylus on a tablet that lies on a table. A scene is one page of the note book: its title under a
 * yellow highlighter, then each shot a band of the page below the last, so the page fills as the voice goes on; the
 * next scene swipes to a fresh page. The road of age is drawn as a line with its years highlighted, what the voice
 * compares as bars, the plan's table as rows; every other shot takes its picture from คลังรูปไวท์บอร์ด. Every figure
 * is one the voice says or the quote's own table holds. Pure but for the canvas the ink is measured and drawn on.
 */

export const W = 1080;
export const H = 1920;
/** the page the pen writes on, and the flat plan the camera looks down on (remotion/ipad/scene.mjs draws the same) */
const PW = 1060, PH = 1530, BEZEL = 30, TABLE = { x: 190, y: 300 };
export const PLANE = { w: PW + 2 * BEZEL + 2 * TABLE.x, h: PH + 2 * BEZEL + 2 * TABLE.y, x: TABLE.x + BEZEL, y: TABLE.y + BEZEL };
/** canvas pixels to a page unit */
const K = 1.25;
const FONT = "MaliPen";
/** seconds a swipe to a fresh page takes */
const SWIPE = 0.55;
const TOP = 84, BOTTOM = 1392, LEFT = 64, RIGHT = PW - 64;

const INKS = {
  navy: "#26303d", grey: "#6f7886", blue: "#2563c9", red: "#d43c34", orange: "#d9730d", green: "#1f8a5b",
  hiYellow: "#ffe45c", hiBlue: "#b3d8ff", hiOrange: "#ffd2a0", hiPink: "#ffc4cf", hiGreen: "#bdebcf",
} as const;
export type IpadInk = keyof typeof INKS;
/** the same pens on a black page (owner, 2026-12-24, from the stills he sent): light inks, and highlighters dark enough to read them on */
const NIGHT: Record<IpadInk, string> = {
  navy: "#f4f5f7", grey: "#aab2bd", blue: "#86bdff", red: "#ff9187", orange: "#ffb763", green: "#7be0aa",
  hiYellow: "#7d6512", hiBlue: "#1f4b80", hiOrange: "#7c4a14", hiPink: "#7d2f3c", hiGreen: "#1b6043",
};
/** the colours of the tray at the foot of the page, and which of them each ink is picked from */
const TRAY: IpadInk[] = ["navy", "blue", "red", "orange", "green", "hiYellow", "hiBlue", "hiPink"];
const trayOf = (i: IpadInk): IpadInk => (i === "grey" ? "navy" : i === "hiOrange" ? "orange" : i === "hiGreen" ? "green" : i);
/** each band's own pair: what its figures are written in, and the highlighter that goes with it */
const PAIRS: [IpadInk, IpadInk][] = [["blue", "hiBlue"], ["orange", "hiOrange"], ["green", "hiGreen"], ["red", "hiPink"]];

interface Timed { at: number; dur: number; ink: IpadInk; /** only decorates: left out when the pen has no time for it */ spare?: true; /** already on the page when the pen has no time for it */ prep?: true; /** on the page before it is turned to */ ready?: true }
export interface TextMark extends Timed { kind: "text"; text: string; x: number; y: number; size: number; bold: boolean }
export interface LineMark extends Timed { kind: "line"; pts: Stroke; width: number }
/** a highlighter's stroke, left to right */
export interface HiMark extends Timed { kind: "hi"; x: number; y: number; w: number; h: number }
/** a shape coloured in with slanted strokes */
export interface FillMark extends Timed { kind: "fill"; pts: Stroke }
export interface ArtMark extends Timed { kind: "art"; art: WbArt; x: number; y: number; w: number; h: number }
/** a picture given colour with a highlighter: a thing inside its own outline, a person behind them */
export interface TintMark extends Timed { kind: "tint"; art: WbArt; x: number; y: number; w: number; h: number }
export type IpadMark = TextMark | LineMark | HiMark | FillMark | ArtMark | TintMark;
/** one page of the note book, in clip time */
export interface IpadPage { key: string; start: number; end: number; marks: IpadMark[]; /** what is on it before the pen comes */ print?: Print[] }

type Untimed<T> = T extends unknown ? Omit<T, "at" | "dur"> & { dur: number } : never;
export type Draft = Untimed<IpadMark> & { /** the page's title: before anything else on it */ lead?: true };

// ------------------------------------------------------------------ measuring and wrapping
type Segs = { segment: (s: string) => Iterable<{ segment: string }> };
const segmenter = (granularity: string): Segs | null => {
  const S = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: string }) => Segs }).Segmenter;
  return S ? new S("th", { granularity }) : null;
};
const LETTERS = segmenter("grapheme"), WORDS = segmenter("word");
/** what a line is never broken inside: a word the segmenter cuts in two, an age or a count and what it is of */
const WHOLE = /การันตี|จากไป|ได้เร็ว|ระยะลุกลาม|ตัวอย่างที่ \d+|เริ่มต้น|รุนแรง|ร้ายแรง|โรงพยาบาล|อะไรไป|ภายใต้|เงื่อนไข|เงินก้อน|ค่ารักษา|(?:ปี|วัน|เดือน|ครั้ง|สัปดาห์|คน|โรค)ละ|ทุกปี|(?:อายุ|ปีที่|ที่) \d+|\d[\d,.]* (?:โรค|ปี|วัน|เดือน|ครั้ง|สัปดาห์|คน|บาท|ล้านบาท|ล้าน)|\d+ ใน \d+/g;
function pieces(s: string): string[] {
  const out: string[] = [];
  let i = 0;
  for (const m of s.matchAll(WHOLE)) { out.push(...split(s.slice(i, m.index), WORDS), m[0]); i = m.index + m[0].length; }
  return [...out, ...split(s.slice(i), WORDS)].filter(Boolean);
}
const split = (s: string, by: Segs | null) => (by ? [...by.segment(s)].map((x) => x.segment) : [...s]);
export const letters = (s: string) => split(s, LETTERS);

let ruler: CanvasRenderingContext2D | null = null;
const widths = new Map<string, number>();
const face = (size: number, bold: boolean) => `${bold ? 600 : 500} ${size}px ${FONT}`;
function widthOf(s: string, size: number, bold = true): number {
  const k = `${size}|${bold}|${s}`, hit = widths.get(k);
  if (hit !== undefined) return hit;
  if (!ruler && typeof document !== "undefined") ruler = document.createElement("canvas").getContext("2d");
  let w = letters(s).length * size * 0.56;
  if (ruler) { ruler.font = face(size, bold); w = ruler.measureText(s).width; }
  widths.set(k, w);
  return w;
}
/** how wide the quote's own type comes */
function typeWidth(s: string, size: number, weight: 400 | 600): number {
  const k = `type|${size.toFixed(1)}|${weight}|${s}`, hit = widths.get(k);
  if (hit !== undefined) return hit;
  if (!ruler && typeof document !== "undefined") ruler = document.createElement("canvas").getContext("2d");
  let w = letters(s).length * size * 0.56;
  if (ruler) { ruler.font = `${weight} ${size}px Plex`; w = ruler.measureText(s).width; }
  widths.set(k, w);
  return w;
}
/** text kept inside its room: at most `most` lines, broken between Thai words, smaller when it must; a label's lines
 * come out near one length, so no last word stands alone */
export function fit(text: string, size: number, room: number, most: number, bold = true): { lines: string[]; size: number } {
  const parts = pieces(text);
  const set = (s: number, wide: number) => {
    const out: string[] = [];
    let cur = "";
    for (const w of parts) {
      if (widthOf(cur + w, s, bold) > wide && cur.trim()) { out.push(cur.trim()); cur = w.trimStart(); } else cur += w;
    }
    if (cur.trim()) out.push(cur.trim());
    // a line never ends on the dot that parts a plan's name from its term
    for (let i = 0; i < out.length; i++) {
      // nor on a bracket whose words are on the next
      if (i < out.length - 1 && /\s*\($/.test(out[i])) { out[i] = out[i].replace(/\s*\($/, ""); out[i + 1] = `(${out[i + 1]}`; }
      out[i] = out[i].replace(/\s*[·•|]$/, "");
    }
    return out;
  };
  for (let s = size; ; s = Math.floor(s * 0.93)) {
    let out = set(s, room);
    if (!((out.length <= most && out.every((l) => widthOf(l, s, bold) <= room)) || s <= 24)) continue;
    if (!bold && out.length > 1 && out.length <= most) for (let wide = room * 0.95; wide > room * 0.5; wide -= room * 0.05) {
      const next = set(s, wide);
      if (next.length > out.length || next.some((l) => widthOf(l, s, bold) > wide)) break;
      out = next;
    }
    return { lines: out.slice(0, most), size: s };
  }
}

const hash = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const clean = (s: string) => s.replace(/\u2060/g, "").trim();

// ------------------------------------------------------------------ what a band holds
const writeDur = (s: string, size: number) => Math.max(0.3, Math.min(1.5, letters(s).length * (size > 60 ? 0.075 : 0.055)));
const text = (t: string, x: number, y: number, size: number, ink: IpadInk, bold = true): Draft => ({ kind: "text", text: t, x, y, size, ink, bold, dur: writeDur(t, size) });
const line = (pts: Stroke, ink: IpadInk, width: number, dur: number): Draft => ({ kind: "line", pts, ink, width, dur });
const hi = (x: number, y: number, w: number, h: number, ink: IpadInk): Draft => ({ kind: "hi", x, y, w, h, ink, dur: Math.max(0.28, Math.min(0.7, w / 1100)) });
const boxLine = (x: number, y: number, w: number, h: number): Stroke => [[x, y + h], [x + 1, y + 2], [x + w - 1, y], [x + w, y + h]];
const oval = (cx: number, cy: number, rx: number, ry: number): Stroke => Array.from({ length: 33 }, (_, i) => { const a = ((-100 + i * 11.5) * Math.PI) / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

/** one line of the notes: what the voice says up to a figure, the figure, and what it says of it after */
export interface Note { /** the word it is said at */ k: number; label: string; value: string; tail: string; amount: boolean; figure: SpokenFigure }
const UNITS = /^(ล้านบาท|ล้าน|บาท|ปี(?!ละ|ที่)|โรค|วัน(?!ละ)|เดือน(?!ละ)|สัปดาห์(?!ละ)|คน(?!ละ)|ครั้ง(?!ละ)|เท่า|%)(แรก|ต่อปี|ต่อเดือน|ต่อคน|ต่อครั้ง)?/;
const POLITE = /(นะคะ|นะครับ|ค่ะ|คะ|ครับ)$/;
/** the word a figure hangs on when it only says when, or for whom, the next amount is */
const WHEN = /(อายุ|ตั้งแต่|ปีที่|ช่วง|ครบ|ระยะ|เจอ|ตรวจพบ|เฉลี่ยปีละ|ตัวอย่างที่|ชั้น|^ถึง|^ใน)/;
/** the words a new thing is said from: what was gathered before it is not said of the amount that comes */
const FRESH = /^(ถ้า|พอ|แต่|ส่วน|แถม|ระหว่าง|กรณี|ที่ชอบ|ครบ|ปีที่|อายุ|ยิ่ง)/, FRESH_ALONE = /^(รวม|และ|มี)/;
/**
 * What the voice says of a scene, as notes: each amount with everything said for it (the age it starts at, the stage
 * it is paid for) in its own words and order, so an amount never stands under another one's age. An age, a term or a
 * count is a note of its own only when no amount in the same breath hangs on it.
 */
export function notesOf(sc: Pick<StickScene, "words" | "hookWords">): Note[] {
  const words = sc.words.map(clean), notes: Note[] = [];
  let cur: string[] = [], held: { k: number; n: number; value: string; figure: SpokenFigure } | null = null, last = -1;
  const isEnd = (i: number) => POLITE.test(words[i]);
  const flush = () => {
    const prev = notes[notes.length - 1], t = cur.join(" ");
    if (prev && last >= 0 && t.length <= 26 && (held ? /^(ตั้งแต่|จน)/ : /^(ของ|หัก|ต่อ)/).test(t)) prev.tail = [prev.tail, t].filter(Boolean).join(" ");
    else if (held && !/^(ตั้งแต่|จน)/.test(t)) {
      const said = cur.slice(held.n + 1).join(" ");
      notes.push({ k: held.k, label: trim(cur.slice(0, held.n)), value: held.value, tail: said.length <= 30 && !/^แล้ว/.test(said) ? said : "", amount: false, figure: held.figure });
    }
    cur = []; held = null; last = -1;
  };
  for (let i = sc.hookWords; i < words.length; i++) {
    const w = words[i], bare = w.replace(POLITE, ""), num = /^(\d+(?:,\d{3})*(?:\.\d+)?)[,.]?(.*)$/.exec(bare);
    if (!num) {
      if ((FRESH.test(bare) && !(/^ถ้า/.test(bare) && /^พอ/.test(cur[0] ?? "")) && !(/^(ครบ|อายุ)/.test(bare) && held)) || (FRESH_ALONE.test(bare) && !held)) flush();
      if (bare) cur.push(bare);
      if (isEnd(i)) flush();
      continue;
    }
    const glued = num[2], after = glued ? "" : (words[i + 1] ?? "").replace(POLITE, ""), u = UNITS.exec(glued || after), n = Number(num[1].replace(/,/g, ""));
    const unit = u?.[0] ?? "", rest = u ? (glued || after).slice(unit.length) : glued, step = u && !glued ? 1 : 0;
    const amount = /^(ล้าน|บาท)/.test(unit) || (!unit && n >= 1000), before = cur[cur.length - 1] ?? "";
    // a bare year count after "ตั้งแต่" is an age, said so
    if (before === "ตั้งแต่" || before === "และตั้งแต่") if (!unit && n >= 15 && n < 100 && words.some((x) => /อายุ$/.test(x))) cur[cur.length - 1] = `${before}อายุ`;
    const value = `${num[1]}${unit ? (unit === "%" ? "%" : ` ${unit}`) : ""}`;
    const figure: SpokenFigure = { k: i, value: n, decimals: (num[1].split(".")[1] ?? "").length, ...(unit ? { unit } : {}) };
    let ahead = false;
    for (let j = i + 1 + step; j < words.length; j++) {
      const m = /^(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(words[j]);
      if (m && (Number(m[1].replace(/,/g, "")) >= 1000 || /^(บาท|ล้าน)/.test(m[2] || (words[j + 1] ?? "")))) { ahead = true; break; }
      if (isEnd(j)) break;
    }
    const named = /^[A-Za-z][A-Za-z ]*$/.test(before);
    if (!amount && (named || (ahead && WHEN.test(before) && !/คุณผู้|เลือก/.test(before)))) {
      cur.push(value + rest);
      if (!named) held = { k: i, n: cur.length - 1, value, figure };
      i += step;
      if (isEnd(i)) flush();
      continue;
    }
    const prev = notes[notes.length - 1];
    if (prev && last === i && !prev.tail && !amount && !prev.amount && (!cur.length || cur.join("") === "หรือ") && (!prev.figure.unit || prev.figure.unit === unit)) {
      // a choice said in one breath, "5, 10, 12 หรือ 15 ปี", is one thing to write
      prev.value = `${prev.value.replace(/ [^\d ]+$/, "")}${cur.length ? " หรือ " : ", "}${value}`;
      prev.figure = { ...prev.figure, ...(unit ? { unit } : {}) };
    } else notes.push({ k: i, label: trim(cur), value, tail: rest && !/^(ก็|เลย|นี้|เต็ม|แล้ว|ด้วย)/.test(rest) ? rest : "", amount, figure });
    cur = []; held = null; i += step;
    // "หรือ" keeps a choice open one word more
    last = words[i + 1]?.replace(POLITE, "") === "หรือ" && !amount ? i + 2 : i + 1;
    if (isEnd(i)) flush();
  }
  if (cur.length) flush();
  // what the voice says is not promised is written so beside each such amount
  if (words.some((w) => /ไม่การันตี/.test(w))) for (const x of notes) if (x.amount && /(โบนัส|ปันผล|ดัชนี|รวมรับทั้งหมด|ครบสัญญาอีก)/.test(x.label)) x.tail = /รวม/.test(x.label) ? "รวมส่วนที่ไม่การันตี" : "ไม่การันตี";
  return notes;

  /** the label, its far end let go when it is long and says no condition */
  function trim(parts: string[]): string {
    const p = parts.slice(), plan = p.findIndex((x) => /^[A-Z]/.test(x));
    if (plan > 0 && p.join(" ").length > 46) p.splice(0, plan);
    while (p.length > 1 && (p.join(" ").length > 46 || /^(ที่ชอบที่สุดคือ|เงินที่ออมไป)/.test(p[0])) && !/^(ถ้า|พอ|ครบ|ตั้งแต่|อายุ|เจอ|ปีที่|กรณี|และตั้งแต่)/.test(p[0])) p.shift();
    return p.join(" ").replace(/^(และ|แต่|ส่วน|แถม)(?=[ก-๙])/, "");
  }
}

/** what is written in a band: `free` whenever the pen has time, `said` when the voice reaches it */
export interface Band { free: Draft[]; said: { at: number; marks: Draft[] }[] }
export interface Box { x: number; y: number; w: number; h: number }

/** a picture as large as its room, its middle in the room's middle */
function placed(a: WbArt, b: Box, ink: IpadInk): Draft[] {
  const k = Math.min(b.w / a.w, b.h / a.h), w = a.w * k, h = a.h * k, x = b.x + (b.w - w) / 2, y = b.y + (b.h - h) / 2;
  // coloured in with the band's highlighter, so the page is not all line
  return [{ kind: "art", art: a, x, y, w, h, ink: "navy", dur: 1.9 }, { kind: "tint", art: a, x, y, w, h, ink, dur: 0.7, spare: true }];
}

/** notes one under another, each amount under its own words, the first under the highlighter; the least of them left
 * out when they would come too small to read */
function noteColumn(all: Note[], b: Box, pair: [IpadInk, IpadInk], when: (f: SpokenFigure) => number): Band["said"] {
  const notes = all.slice();
  const set = (z: number) => {
    const rows = notes.map((n, j) => {
      const lab = n.label ? fit(n.label, 44 * z, b.w, notes.length > 1 ? 3 : 4, false) : null, val = fit(n.value, (j ? 78 : 90) * z, b.w - 24, 1), tail = n.tail ? fit(n.tail, 40 * z, b.w, 1, false) : null;
      return { n, lab, val, tail, h: (lab ? lab.lines.length * lab.size * 1.22 + 6 : 0) + val.size * 1.12 + (tail ? tail.size * 1.35 : 0) };
    });
    return { rows, total: rows.reduce((t, r) => t + r.h, 0) };
  };
  const small = (r: ReturnType<typeof set>) => r.rows.some((x) => (x.lab?.size ?? 40) < 30);
  let z = 1, got = set(z);
  while (got.total + 24 * (notes.length - 1) > b.h || small(got)) {
    if (z > 0.72 && !small(got)) z -= 0.06;
    else if (notes.length > 1) { const least = notes.findLastIndex((n) => !n.amount); notes.splice(least < 0 ? notes.length - 1 : least, 1); z = 1; }
    else break;
    got = set(z);
  }
  const gap = Math.min(64, (b.h - got.total) / (notes.length + 1)), cx = b.x + b.w / 2;
  let y = b.y + (b.h - got.total - gap * (notes.length - 1)) / 2;
  return got.rows.map(({ n, lab, val, tail, h }, j) => {
    const marks: Draft[] = [];
    let base = y;
    if (lab) { lab.lines.forEach((l, i) => marks.push(text(l, cx, y + lab.size * (0.95 + i * 1.22), lab.size, "navy", false))); base += lab.lines.length * lab.size * 1.22 + 6; }
    base += val.size * 0.86;
    marks.push(text(val.lines[0], cx, base, val.size, pair[0]));
    if (j === 0) { const vw = widthOf(val.lines[0], val.size); marks.push(hi(cx - vw / 2 - 12, base - val.size * 0.78, vw + 24, val.size * 1.02, pair[1])); }
    if (tail) marks.push(text(tail.lines[0], cx, base + val.size * 0.26 + tail.size, tail.size, "navy", false));
    y += h + gap;
    return { at: when(n.figure), marks };
  });
}

/** the road of age: a line from today to where the cover ends, each stretch highlighted and named */
function roadBand(plan: StickPlan, b: Box): Draft[] {
  const r = plan.road!, x0 = b.x + 40, x1 = b.x + b.w - 40, y = b.y + Math.min(b.h * 0.42, 170);
  const X = (age: number) => x0 + ((age - r.from) / Math.max(1, r.to - r.from)) * (x1 - x0);
  const out: Draft[] = [line([[x0, y], [x1, y + 3]], "navy", 6, 0.6)];
  // the ages worth naming, the ones too close to the last left out
  const ages = [...new Set([r.from, ...r.legs.flatMap((l) => [l.from, l.to]), r.to])].sort((p, q) => p - q)
    // two stretches that meet a year apart are named once, by the year the next one starts
    .filter((a, i, all) => i === 0 || a === r.to || (X(a) - x0 >= 96 && x1 - X(a) >= 96 && !(all[i + 1] !== r.to && X(all[i + 1]) - X(a) < 96)));
  for (const a of ages) out.push(line([[X(a), y - 22], [X(a) + 1, y + 22]], "navy", 7, 0.14), text(String(a), X(a), y + 78, 54, a === r.to ? "red" : "navy"));
  r.legs.forEach((l, i) => {
    const [ink, mark] = l.tone === "pay" ? PAIRS[0] : PAIRS[1], w = X(l.to) - X(l.from);
    if (w < 24) return;
    out.push(hi(X(l.from) + 6, y - 14, w - 12, 28, mark));
    // a short stretch's words may lean over its neighbour's room, never over the page's edge
    const word = fit(clean(l.word), 44, Math.max(w - 12, Math.min(420, b.w * 0.45)), 1, true), ww = widthOf(word.lines[0], word.size);
    const cx = Math.max(b.x + ww / 2, Math.min(b.x + b.w - ww / 2, (X(l.from) + X(l.to)) / 2));
    out.push(text(word.lines[0], cx, y - 40 - (r.legs.length > 1 && i % 2 && w < ww ? 52 : 0), word.size, ink));
  });
  return out;
}

/** what the voice compares, as bars that rise when each is said, each over its own words; null when those are too long to stand under a bar */
function barsBand(items: Note[], b: Box, when: (f: SpokenFigure) => number): Band | null {
  const n = items.length, gap = 26, bw = Math.min(n < 3 ? 300 : 230, (b.w - gap * (n - 1)) / n), left = b.x + (b.w - (bw * n + gap * (n - 1))) / 2;
  const labs = items.map((x) => (x.label ? fit(x.label, 36, bw + gap - 10, 3, false) : null));
  const tails = items.map((x) => (x.tail ? fit(x.tail, 32, bw + gap - 10, 2, false) : null));
  if (labs.some((l) => !l || l.size < 31)) return null;
  const foot = 22 + Math.max(...labs.map((l) => l!.lines.length * l!.size * 1.2)) + Math.max(...tails.map((t) => (t ? t.lines.length * 40 : 0)));
  const floor = b.y + b.h - foot, room = b.h - foot - 84, max = Math.max(1, ...items.map((x) => bahtOf(x.figure)));
  if (room < 130) return null;
  return {
    free: [],
    said: items.map((x, i) => {
      const [ink, mark] = PAIRS[i % PAIRS.length], x0 = left + i * (bw + gap), h = Math.max(34, room * (bahtOf(x.figure) / max)), lab = labs[i]!;
      const value = fit(x.value, 52, bw + gap - 6, 1), lines = lab.lines.map((l, j) => text(l, x0 + bw / 2, floor + 40 + j * lab.size * 1.2, lab.size, "navy", false));
      return { at: when(x.figure), marks: [
        ...(i ? [] : [line([[left - 22, floor], [left + bw * n + gap * (n - 1) + 22, floor + 2]], "navy", 6, 0.3)]),
        { kind: "fill", pts: [[x0, floor], [x0, floor - h], [x0 + bw, floor - h], [x0 + bw, floor]], ink: mark, dur: 0.35 },
        line(boxLine(x0, floor - h, bw, h), "navy", 5, 0.35),
        text(value.lines[0], x0 + bw / 2, floor - h - 18, value.size, ink),
        ...lines,
        ...(tails[i]?.lines ?? []).map((l, j) => text(l, x0 + bw / 2, floor + 42 + lab.lines.length * lab.size * 1.2 + j * 38, tails[i]!.size, "navy", false)),
      ] };
    }),
  };
}

/** the plan's own table, row by row */
function tableBand(t: StickTable, b: Box): Draft[] {
  const rows = t.cover.slice(0, Math.max(2, Math.min(5, Math.floor(b.h / 82)))), rowH = Math.min(118, b.h / rows.length), top = b.y;
  return rows.flatMap((r, i): Draft[] => {
    const y = top + i * rowH, base = y + rowH * 0.66, [ink, mark] = PAIRS[i % PAIRS.length];
    const amount = fit(clean(r.amount), 54, b.w * 0.44, 1), aw = widthOf(amount.lines[0], amount.size), ax = b.x + b.w - aw / 2 - 10;
    const lab = fit(clean(r.label), 42, b.w - aw - 50, 1, false).size >= 34 ? fit(clean(r.label), 42, b.w - aw - 50, 1, false) : fit(clean(r.label), Math.min(38, rowH * 0.36), b.w - aw - 50, 2, false), two = lab.lines.length > 1;
    return [
      ...lab.lines.map((l, j) => text(l, b.x + 8 + widthOf(l, lab.size, false) / 2, base + (two ? (j - 0.62) * lab.size * 1.12 : 0), lab.size, "navy", false)),
      text(amount.lines[0], ax, base, amount.size, ink),
      ...(r.mark ? [hi(ax - aw / 2 - 10, base - amount.size * 0.78, aw + 20, amount.size * 1.02, mark)] : []),
      ...(i < rows.length - 1 ? [line([[b.x, y + rowH - 4], [b.x + b.w, y + rowH - 3]], "grey", 3, 0.2)] : []),
    ];
  });
}

/** what the voice says the plan gives back, and at what age, when it says so */
function backAt(plan: StickPlan): { note: Note; age: number } | null {
  for (const scene of plan.scenes) for (const note of notesOf(scene)) {
    const age = /อายุ (\d+)/.exec(note.label);
    if (note.amount && age && /(ขอคืนได้|มูลค่าเงินสด)$/.test(note.label)) return { note, age: Number(age[1]) };
  }
  return null;
}
/** the value table as a line that climbs to the year the voice names (its own last year when it names none), and the
 * year it gives back more than was paid */
function valueBand(t: StickTable, b: Box, back: { age: number; cash: string } | null): Draft[] {
  const num = (s: string) => Number(s.replace(/[^\d.]/g, "")) || 0, rows = t.rows!, paid = rows[rows.length - 1], later = back && back.age > paid.age && num(back.cash) >= num(paid.cash) ? back : null, last = later ?? paid;
  const x0 = b.x + 24, x1 = b.x + b.w - 24, y0 = b.y + b.h - 62, y1 = b.y + 120, max = Math.max(1, num(last.cash), ...rows.map((r) => num(r.cash)));
  const X = (age: number) => x0 + ((age - rows[0].age) / Math.max(1, last.age - rows[0].age)) * (x1 - x0), Y = (v: number) => y0 - (v / max) * (y0 - y1);
  const curve = rows.map((r): [number, number] => [X(r.age), Y(num(r.cash))]).filter((_, i) => i % Math.ceil(rows.length / 14) === 0 || i === rows.length - 1);
  const value = fit(`อายุ ${last.age} ขอคืนได้ ${last.cash} บาท`, 50, b.w - 20, 1), vw = widthOf(value.lines[0], value.size);
  const be = t.breakEven, px = X(paid.age), pt = `ออมครบอายุ ${paid.age}`, half = widthOf(pt, 36, false) / 2;
  return [
    line([[x0, y1 - 20], [x0 + 1, y0], [x1 + 14, y0 + 2]], "navy", 6, 0.5),
    text(`อายุ ${rows[0].age}`, x0 + 56, y0 + 48, 36, "navy", false), text(`อายุ ${last.age}`, x1 - 56, y0 + 48, 36, "navy", false),
    line([...smoothLine(curve, 6), ...(later ? [[X(later.age), Y(num(later.cash))] as [number, number]] : [])], "green", 9, 1.1),
    text(value.lines[0], b.x + b.w / 2, b.y + 56, value.size, "green"), hi(b.x + b.w / 2 - vw / 2 - 12, b.y + 56 - value.size * 0.78, vw + 24, value.size * 1.02, "hiGreen"),
    ...(later && px - half > x0 + 130 && px + half < x1 - 130 ? [line([[px, y0], [px + 1, Y(num(paid.cash))]], "blue", 4, 0.3), text(pt, px, y0 + 48, 36, "blue", false)] : []),
    ...(be ? (() => {
      const bx = X(be.age), by = Y(num(be.cash)), w = fit(`อายุ ${be.age} คืนมากกว่าที่ออม`, 38, b.w * 0.6, 1), ww = widthOf(w.lines[0], w.size);
      const cx = Math.max(x0 + ww / 2 + 16, Math.min(x1 - ww / 2, bx)), ty = Math.min(y0 - 24, by + 74);
      return [line(oval(bx, by, 17, 17), "red", 6, 0.25), text(w.lines[0], cx, ty, w.size, "red")];
    })() : []),
  ];
}

/** what a table's cell comes to in baht */
const bahtIn = (s: string) => Number(/\d[\d,]*(?:\.\d+)?/.exec(s)?.[0].replace(/,/g, "") ?? NaN);
const ON_ROAD = ["savings", "road", "bench"], CHART = ["bars", "stairs", "scale"], TABLES = ["ledger", "cards"], VALUES = ["valuechart", "slot"];

/** what one shot puts in its band of the page */
function bandOf(plan: StickPlan, sc: StickScene, sh: StickShot, b: Box, n: number, facts: QuoteVideoFacts, arts: WbArt[], strokes: WbStrokes, key: string, done: Set<string>): Band {
  const pair = PAIRS[n % PAIRS.length];
  const when = (f: SpokenFigure) => { const s = sc.starts[f.k]; return Number.isFinite(s) ? sc.start + s - 0.1 : sc.start + sh.at; };
  const mine = notesOf(sc).filter((x) => x.k >= sh.k0 && x.k < sh.k1), notes = mine.slice(0, 4), figs = notes;
  // a table told on an earlier page is told by the figures alone here: its chapter line would name what is not drawn
  const again = (TABLES.includes(sh.shape) && done.has("table")) || (VALUES.includes(sh.shape) && done.has("value"));
  const caption = again || (figs.length > 1 && b.h / figs.length < 230) ? "" : neutral(sh.caption ?? "");
  const head = (width: number, cx: number, y: number): { marks: Draft[]; used: number } => {
    if (!caption) return { marks: [], used: 0 };
    const one = fit(caption, 48, width, 1), c = one.size >= 36 ? one : fit(caption, 48, width, 2);
    return { marks: c.lines.map((l, i) => ({ ...text(l, cx, y + 44 + i * c.size * 1.25, c.size, pair[0]), spare: true as const })), used: 44 + (c.lines.length - 1) * c.size * 1.25 + 26 };
  };
  const under = (h0: { marks: Draft[]; used: number }): Box => ({ x: b.x, y: b.y + h0.used, w: b.w, h: b.h - h0.used });
  const compared = mine.filter((x) => x.amount && sh.items.some((f) => bahtOf(f) === bahtOf(x.figure)));
  // a table already written says what bars would say again
  const told = done.has("table") && compared.every((x) => plan.table?.cover.some((r) => bahtIn(r.amount) === bahtOf(x.figure)));
  if (CHART.includes(sh.shape) && compared.length > 1 && compared.length < 5 && !told) {
    const h0 = head(b.w, b.x + b.w / 2, b.y), c = barsBand(compared, under(h0), when) ?? barsBand(compared, b, when);
    if (c) return { free: [...(c.said.length && barsBand(compared, under(h0), when) ? h0.marks : []), ...c.free], said: c.said };
  }
  // a table, a value line or the road takes the band only when every amount said here is on it or still has its room
  const said = mine.filter((x) => x.amount), untold = plan.table ? said.filter((x) => !plan.table!.cover.some((r) => bahtIn(r.amount) === bahtOf(x.figure))) : said;
  const tableH = plan.table ? Math.min(118, (b.h - 60) / Math.max(1, Math.min(5, plan.table.cover.length))) * Math.min(5, plan.table.cover.length) + 110 : 0;
  if (TABLES.includes(sh.shape) && plan.table && plan.table.cover.length > 1 && !done.has("table") && (!untold.length || b.h - tableH >= untold.length * 175)) {
    done.add("table");
    // its own title, when the page is headed by something else: amounts a year must not read as amounts a month
    const n0 = Math.min(5, plan.table.cover.length), name = neutral(plan.table.title), own = name && name !== neutral(sc.kicker) ? fit(name, 46, b.w, 1) : null;
    const full = own ? { marks: [text(own.lines[0], b.x + b.w / 2, b.y + 44, own.size, pair[0])], used: 70 } : head(b.w, b.x + b.w / 2, b.y), h0 = own || (b.h - full.used) / n0 >= 82 ? full : { marks: [], used: 0 }, room = under(h0);
    const used = Math.min(untold.length ? room.h - untold.length * 175 : room.h, 118 * n0), below: Box = { ...room, y: room.y + used + 50, h: room.h - used - 50 };
    return { free: [...h0.marks, ...tableBand(plan.table, { ...room, h: used }), ...(!untold.length && below.h > 330 ? pictures(below) : [])], said: untold.length ? noteColumn(untold, { ...below, y: below.y - 30, h: below.h + 30 }, pair, when) : [] };
  }
  const back = backAt(plan);
  if (VALUES.includes(sh.shape) && plan.table?.rows && !done.has("value") && said.every((x) => back && bahtOf(x.figure) === bahtOf(back.note.figure))) { done.add("value"); return { free: valueBand(plan.table, b, back && { age: back.age, cash: back.note.value.replace(/ บาท$/, "") }), said: [] }; }
  if (ON_ROAD.includes(sh.shape) && plan.road && !done.has("road") && b.h >= 300 && (!said.length || b.h - 300 >= figs.length * 165)) {
    done.add("road");
    const roadH = Math.min(300, b.h), rest: Box = { x: b.x, y: b.y + roadH, w: b.w, h: b.h - roadH };
    const pics = rest.h > 200 ? pictures(figs.length ? { ...rest, w: rest.w * 0.4 } : rest) : [];
    const said = rest.h >= 130 && figs.length ? noteColumn(figs, pics.length ? { ...rest, x: b.x + b.w * 0.44, w: b.w * 0.56 } : rest, pair, when) : [];
    return { free: [...roadBand(plan, b), ...pics], said };
  }
  // a picture on one side and what is said on the other, the sides changing down the page
  const left = n % 2 === 0;
  if (!figs.length && !caption) return { free: pictures(b), said: [] };
  const pw = b.w * 0.44, tw = b.w - pw - 30, pb: Box = { x: left ? b.x : b.x + b.w - pw, y: b.y, w: pw, h: b.h }, tx = left ? b.x + pw + 30 : b.x;
  const h0 = head(tw, tx + tw / 2, figs.length ? b.y : b.y + b.h / 2 - 50);
  return { free: [...h0.marks, ...pictures(pb)], said: figs.length ? noteColumn(figs, { x: tx, y: b.y + h0.used, w: tw, h: b.h - h0.used }, pair, when) : [] };

  function pictures(room: Box): Draft[] {
    const pick = pickArt(arts, sh.shape, facts, key);
    const a = pick.person && strokes[pick.person.id] ? pick.person : undefined, p = pick.prop && strokes[pick.prop.id] ? pick.prop : undefined;
    // a wide room has space for the thing beside the person
    if (a && p && room.w > room.h * 1.25 && room.w > 620) return [...placed(a, { ...room, w: room.w * 0.62 }, pair[1]), ...placed(p, { x: room.x + room.w * 0.68, y: room.y + room.h * 0.3, w: room.w * 0.28, h: room.h * 0.6 }, PAIRS[(n + 1) % PAIRS.length][1]).slice(0, 1).map((m) => ({ ...m, dur: 0.9 }))];
    return a ? placed(a, room, pair[1]) : p ? placed(p, room, pair[1]) : [];
  }
}

// ------------------------------------------------------------------ when the pen writes what
/**
 * One pen writes one thing at a time over a whole page: what the voice says goes down when it is said, the rest (each
 * band's from the moment its shot starts) in the gaps between. Short of time the pen first writes quicker, then
 * leaves out what only decorates; whatever still runs past the page's end is squeezed, the last of it first.
 */
export function timed(bands: (Band & { from: number })[], from: number, to: number): IpadMark[] {
  const rest = 0.05, by = to - 0.15, said: IpadMark[] = [];
  // a page whose voice comes to a figure before its title could be written has the title on it already
  const head = bands[0]?.free.filter((m) => m.lead) ?? [], early = Math.min(...bands.flatMap((b) => b.said.map((g) => g.at)));
  const ready = early < from + head.reduce((n, m) => n + m.dur + rest, 0) * 0.8 ? head : [];
  let t = from;
  for (const g of bands.flatMap((b) => b.said).sort((a, b) => a.at - b.at)) {
    let at = Math.max(t, g.at);
    for (const m of g.marks) { said.push({ ...m, at } as IpadMark); at += m.dur + rest; }
    t = at;
  }
  // the time the voice leaves the pen, and what is to be written in it
  const gaps: [number, number][] = [];
  let open = from;
  for (const m of said) { if (m.at - open > 0.3) gaps.push([open, m.at - rest]); open = m.at + m.dur + rest; }
  gaps.push([open, Infinity]);
  const room = gaps.reduce((n, [a, b]) => n + Math.max(0, Math.min(b, by) - a), 0);
  let queue = bands.flatMap((b) => b.free.filter((m) => !ready.includes(m)).map((m) => ({ m, after: b.from })));
  const need = () => queue.reduce((n, q) => n + q.m.dur + rest, 0);
  for (const kind of ["tint", "text"] as const) if (need() * 0.55 > room) queue = queue.filter((q) => !(q.m.kind === kind && q.m.spare));
  const there: Draft[] = [];
  for (const art of [true, false]) if (need() * (art ? 0.55 : 0.75) > room) queue = queue.filter((q) => { const now = !!q.m.prep && q.m.kind === (art ? "art" : "text"); if (now) there.push(q.m); return !now; });
  const k = Math.max(0.4, Math.min(1, room / Math.max(0.01, need()))), out: IpadMark[] = said.slice();
  for (const [a, b] of gaps) {
    let at = a;
    while (queue.length) {
      const { m, after } = queue[0], d = m.dur * k, start = Math.max(at, after);
      if (start + d > b && b - start < d * 0.7) break;
      out.push({ ...m, at: start, dur: Math.min(d, b - start) } as IpadMark);
      at = start + d + rest * k;
      queue.shift();
    }
  }
  out.sort((x, y) => x.at - y.at);
  const end = out.reduce((n, m) => Math.max(n, m.at + m.dur), from);
  if (end > by) {
    // squeezed from the latest moment that leaves the hand a pace it could keep; the whole page when none does
    const cut = out.map((m) => m.at).reverse().find((c) => c < by && (by - c) / (end - c) >= 0.62) ?? from, q = (by - cut) / (end - cut);
    for (const m of out) if (m.at >= cut) { m.at = cut + (m.at - cut) * q; m.dur *= q; } else m.dur = Math.min(m.dur, Math.max(0.05, cut - m.at));
  }
  return [...[...ready, ...there].map((m) => ({ ...m, at: from - SWIPE, dur: 0.01, ready: true }) as IpadMark), ...out];
}

/** the page's title, its last line under the yellow highlighter; how far down it reaches */
function titleOf(title: string, size = 80): { marks: Draft[]; bottom: number } {
  if (!title) return { marks: [], bottom: TOP };
  const one = fit(title, size, RIGHT - LEFT - 30, 1), t = one.size >= size * 0.78 ? one : fit(title, size, RIGHT - LEFT - 30, 2), gap = t.size * 1.36, last = t.lines.length - 1;
  const base = TOP + t.size * 1.08, vw = widthOf(t.lines[last], t.size), y = base + last * gap;
  return { marks: [...t.lines.map((l, i) => text(l, PW / 2, base + i * gap, t.size, "navy")), hi(PW / 2 - vw / 2 - 16, y - t.size * 0.8, vw + 32, t.size * 1.06, "hiYellow")].map((m) => ({ ...m, lead: true as const })), bottom: y + t.size * 0.5 };
}

function contactPage(sc: StickScene, contact: WbContact, facts: QuoteVideoFacts, arts: WbArt[], strokes: WbStrokes, key: string): Band {
  const head = titleOf("สนใจ ทักมาคุยกันได้");
  const rows: [string, number, IpadInk][] = [[contact.name, 84, "navy"], [contact.phone, 92, "blue"], ...(contact.line ? [[`LINE ${contact.line}`, 66, "green"] as [string, number, IpadInk]] : [])];
  const free = head.marks.slice();
  let y = head.bottom + 40;
  for (const [t, s0, ink] of rows) {
    if (!t?.trim()) continue;
    const { lines, size } = fit(t.trim(), s0, RIGHT - LEFT - 40, 1);
    y += size * 1.1;
    free.push(text(lines[0], PW / 2, y, size, ink));
    if (ink === "blue") free.push(line(smoothLine([[PW / 2 - widthOf(lines[0], size) / 2, y + 26], [PW / 2, y + 18], [PW / 2 + widthOf(lines[0], size) / 2, y + 25]]), "red", 6, 0.3));
    y += size * 0.5;
  }
  const a = pickArt(arts, "contact", facts, key).person;
  if (a && strokes[a.id]) free.push(...placed(a, { x: LEFT + 120, y: y + 30, w: RIGHT - LEFT - 240, h: BOTTOM - y - 50 }, "hiYellow"));
  return { free, said: [] };
}

/** what the other looks (ipad-looks.ts) lay their pages out with */
const KIT = {
  pickArt,
  PW, LEFT, RIGHT, BOTTOM, PAIRS, text, line, hi, fit, widthOf, typeWidth, notesOf, noteColumn, placed, titleOf,
  fill: (pts: Stroke, ink: IpadInk, dur: number): Draft => ({ kind: "fill", pts, ink, dur }),
};
export type Kit = typeof KIT;

/** the pages of a whole clip, in the look it asks for (the note book when it asks for none) */
export function ipadPages(plan: StickPlan, facts: QuoteVideoFacts, contact: WbContact, arts: WbArt[], strokes: WbStrokes, look?: IpadLook): IpadPage[] {
  const pages: IpadPage[] = [];
  // the road of age, the plan's table and its value line are each drawn once a clip: twice is the same picture again
  const done = new Set<string>(), args = { plan, facts, arts, strokes, kit: KIT }, quotes = look === "quote" ? quotePages(args) : look === "mind" ? mindPages(args) : [];
  plan.scenes.forEach((sc, s) => {
    const page = (key: string, shots: StickShot[], title: string, big: boolean) => {
      const t0 = sc.start + shots[0].at, end = sc.start + shots[shots.length - 1].end, first = t0 + (pages.length ? SWIPE : 0.35) + 0.05;
      if (sc.key === "contact") { pages.push({ key, start: t0, end, marks: timed([{ ...contactPage(sc, contact, facts, arts, strokes, `${s}-0`), from: first }], first, end) }); return; }
      const head = titleOf(neutral(title), big ? 96 : 80), y0 = head.bottom + 26, gap = 34, h = (BOTTOM - y0 - gap * (shots.length - 1)) / shots.length;
      const bands = shots.map((sh, i) => {
        const band = bandOf(plan, sc, sh, { x: LEFT, y: y0 + i * (h + gap), w: RIGHT - LEFT, h }, i, facts, arts, strokes, `${s}-${sc.shots.indexOf(sh)}-${sh.shape}`, done);
        return { free: i === 0 ? [...head.marks, ...band.free] : band.free, said: band.said, from: i === 0 ? first : sc.start + sh.at };
      });
      const marks = timed(bands, first, end);
      pages.push({ key, start: t0, end, marks });
    };
    const opening = sc.shots.filter((x) => x.opening), rest = sc.shots.filter((x) => !x.opening);
    if (opening.length) page(`${s}-q`, opening, sc.words.slice(0, sc.hookWords).join(" "), true);
    const on = quotes.find((q) => q.scenes.has(sc)), own = look && !on && sc.key !== "contact" && rest.length ? lookScene(look, args, sc, `${s}-${look}`) : null;
    if (on) {
      // the quote, or the map, stays on the glass for every scene that speaks of it
      if (pages.some((p) => p.key === on.key)) return;
      const first = on.from + (pages.length ? SWIPE : 0.35) + 0.05;
      pages.push({ key: on.key, start: on.from, end: on.to, print: on.print, marks: timed(on.bands.map((b, i) => ({ ...b.band, from: i ? b.from : first })), first, on.to) });
      return;
    }
    if (own) {
      const t0 = sc.start + rest[0].at, end = sc.start + rest[rest.length - 1].end, first = t0 + (pages.length ? SWIPE : 0.35) + 0.05;
      pages.push({ key: `${s}-${look}`, start: t0, end, marks: timed([{ free: [...titleOf(own.title).marks, ...own.band.free], said: own.band.said, from: first }], first, end) });
      return;
    }
    for (let i = 0; i < rest.length; i += 3) page(`${s}-${i}`, rest.slice(i, i + 3), sc.kicker, false);
  });
  return pages;
}

/** the pictures the pages draw, so the renderer fetches only those */
export function ipadArts(plan: StickPlan, facts: QuoteVideoFacts, arts: WbArt[], look?: IpadLook): WbArt[] {
  const all = Object.fromEntries(arts.map((a) => [a.id, [[[0, 0]]] as Stroke[]]));
  const ids = new Set(ipadPages(plan, facts, { name: "", phone: "" }, arts, all, look).flatMap((p) => p.marks.flatMap((m) => (m.kind === "art" ? [m.art.id] : []))));
  return arts.filter((a) => ids.has(a.id));
}

/**
 * the library's figures drawn as a man on his own: a clip for a woman shows none of them (2026-12-25, a sample for a
 * woman of 35 was told by drawings of a man). A picture added to the library later is not on the list, so a woman's is used.
 */
const LONE_MAN = new Set(["answer", "bench", "burden", "calendar", "ci-bill", "ci-diagnosis", "ci-lump", "ci-recovered", "ci-scan", "ci-treatment", "clock", "contact", "desk", "dream", "hospital", "house", "mountain", "phone", "rain", "road", "savings", "shield", "talk", "tax", "think", "tree", "walk"]);
/** things that say nothing of a plan when they stand alone, and the plans an ambulance or a hospital's bill belongs to */
const BESIDE = new Set(["car", "suitcase", "gold", "cap"]), CARE = new Set(["ISHIELD", "CI123", "CANCER", "LEGACY", "IHEALTHY", "PA", "GROUP"]);
const seeded = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
/** the picture that tells a shot, as the board picks it (whiteboard.tsx); for a woman, a thing or a family in place of a lone man */
export function pickArt(arts: WbArt[], shape: Parameters<typeof anyArt>[1], facts: QuoteVideoFacts, key: string): { person?: WbArt; prop?: WbArt } {
  if (facts.sex !== "F") return anyArt(arts, shape, facts.product, key);
  const ill = CARE.has(facts.product);
  const have = arts.filter((a) => !LONE_MAN.has(a.id) && !BESIDE.has(a.id) && (ill || !["ambulance", "bill", "medicine"].includes(a.id)) && (!a.plans.length || a.plans.includes(facts.product))), one = (pool: WbArt[]) => pool[Math.floor(seeded(key) * pool.length)];
  const people = have.filter((a) => a.kind === "person"), advisor = people.filter((a) => a.id === "advisor");
  if (shape === "contact" && advisor.length) return { person: advisor[0] };
  const fits = people.filter((a) => a.fits.includes(shape)), props = have.filter((a) => a.kind === "prop" && a.fits.includes(shape));
  const wait = have.filter((a) => a.id === "hourglass");
  // a worry with no picture of its own is told by time running out, not by a happy family
  if (!fits.length && !props.length && /^(burden|rain|phone|think|clock)$/.test(shape) && wait.length) return { prop: wait[0] };
  return fits.length ? { person: one(fits) } : props.length ? { prop: one(props) } : people.length ? { person: one(people.filter((a) => a.id !== "team")) } : {};
}

/** when the pen is on the glass, for its sound */
export function ipadPenTimes(pages: IpadPage[]): [number, number][] {
  const out: [number, number][] = [];
  for (const m of pages.flatMap((p) => p.marks.filter((x) => !x.ready))) {
    const last = out[out.length - 1];
    if (last && m.at - last[1] < 0.15) last[1] = Math.max(last[1], m.at + m.dur); else out.push([m.at, m.at + m.dur]);
  }
  return out.filter(([a, b]) => b - a > 0.05);
}

// ------------------------------------------------------------------ the ink of each mark, on a canvas
export type IpadImages = Record<string, CanvasImageSource>;
const sheet = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return { c, g: c.getContext("2d", { willReadFrequently: true })! }; };
/** a picture's alpha: how dark each pixel is */
function alphaOf(g: CanvasRenderingContext2D, w: number, h: number): Uint8ClampedArray {
  const d = g.getImageData(0, 0, w, h).data, a = new Uint8ClampedArray(w * h);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  return a;
}
/** a hand never draws a line quite straight: a slow, small wave across it */
function wavered(pts: Stroke, seed: string, amp: number): Stroke {
  const a = hash(seed) * 6.28, b = hash(`${seed}b`) * 6.28;
  let d = 0;
  return pts.map((p, i) => { if (i) d += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); return [p[0] + amp * Math.sin(d / 47 + a), p[1] + amp * Math.sin(d / 61 + b)]; });
}
const dense = (pts: Stroke, step: number): Stroke => pts.flatMap((p, i): Stroke => {
  if (!i) return [p];
  const q = pts[i - 1], n = Math.max(1, Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]) / step));
  return Array.from({ length: n }, (_, k) => [q[0] + ((p[0] - q[0]) * (k + 1)) / n, q[1] + ((p[1] - q[1]) * (k + 1)) / n]);
});

/** a line of writing: each letter set down with its own small lean and size, its strokes traced from its own shape */
function textInk(m: TextMark): Ink {
  const size = m.size * K, pad = Math.ceil(size * 0.7), full = widthOf(m.text, m.size, m.bold) * K, w = Math.ceil(full + pad * 2), h = Math.ceil(size * 2.3), base = Math.round(size * 1.45);
  const whole = new Uint8ClampedArray(w * h), strokes: Stroke[] = [];
  const { g } = sheet(w, h);
  let before = "";
  letters(m.text).forEach((ch, i) => {
    const x = pad + widthOf(before, m.size, m.bold) * K, cw = widthOf(before + ch, m.size, m.bold) * K - (x - pad);
    before += ch;
    if (!ch.trim()) return;
    const r = (n: string) => hash(`${m.text}${i}${n}`) - 0.5;
    g.setTransform(1, 0, 0, 1, 0, 0);
    // the letter alone, on its own piece of the line: marks above and below it, and what leans past its own width
    const x0 = Math.max(0, Math.floor(x - size * 0.6)), lw = Math.min(w, Math.ceil(x + cw + size * 0.6)) - x0;
    g.clearRect(x0, 0, lw, h);
    g.translate(x + cw / 2, base + r("y") * size * 0.045);
    g.rotate(r("r") * 0.05);
    g.scale(1 + r("s") * 0.05, 1 + r("t") * 0.05);
    g.font = face(size, m.bold);
    g.fillStyle = "#000";
    g.fillText(ch, -cw / 2, 0);
    const d = g.getImageData(x0, 0, lw, h).data, grey = new Uint8ClampedArray(lw * h);
    for (let q = 0; q < grey.length; q++) { const a = d[q * 4 + 3]; grey[q] = 255 - a; if (a) { const at = ((q / lw) | 0) * w + x0 + (q % lw); whole[at] = Math.max(whole[at], a); } }
    const got = trace(grey, lw, h).strokes.map((s): Stroke => s.map((p) => [p[0] + x0, p[1]]));
    strokes.push(...(got.length ? letterOrder(got, base, size) : [[[x + cw / 2, base - size * 0.1]] as Stroke]));
  });
  return inkOf(strokes, whole, w, h, Math.round(m.x * K - full / 2 - pad), Math.round(m.y * K - base));
}

function lineInk(m: LineMark, key: string): Ink {
  const wd = m.width * K, pad = Math.ceil(wd) + 6, pts = wavered(dense(m.pts.map((p): [number, number] => [p[0] * K, p[1] * K]), 4), key, 1.3 * K);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.floor(Math.min(...xs)) - pad, y0 = Math.floor(Math.min(...ys)) - pad;
  const w = Math.ceil(Math.max(...xs)) + pad - x0, h = Math.ceil(Math.max(...ys)) + pad - y0, { g } = sheet(w, h), own = pts.map((p): [number, number] => [p[0] - x0, p[1] - y0]);
  g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = wd;
  g.beginPath(); own.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
  return inkOf([own], alphaOf(g, w, h), w, h, x0, y0);
}

function hiInk(m: HiMark, key: string): Ink {
  const pad = 8, w = Math.ceil(m.w * K) + pad * 2, h = Math.ceil(m.h * K) + pad * 2, { g } = sheet(w, h), n = 10, r = (i: number, e: string) => (hash(`${key}${e}${i}`) - 0.5) * 5;
  g.beginPath();
  for (let i = 0; i <= n; i++) g.lineTo(pad + ((w - 2 * pad) * i) / n + (i === n ? -3 : 0), pad + r(i, "t"));
  for (let i = n; i >= 0; i--) g.lineTo(pad + ((w - 2 * pad) * i) / n + (i === 0 ? 4 : i === n ? 3 : 0), h - pad + r(i, "b"));
  g.closePath(); g.fill();
  return inkOf([[[pad, h * 0.52], [w - pad, h * 0.52]]], alphaOf(g, w, h), w, h, Math.round(m.x * K) - pad, Math.round(m.y * K) - pad);
}

function fillInk(m: FillMark): Ink {
  const pts = m.pts.map((p): [number, number] => [p[0] * K, p[1] * K]), pad = 6, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.floor(Math.min(...xs)) - pad, y0 = Math.floor(Math.min(...ys)) - pad, w = Math.ceil(Math.max(...xs)) + pad - x0, h = Math.ceil(Math.max(...ys)) + pad - y0, { g } = sheet(w, h);
  g.beginPath(); pts.forEach((p) => g.lineTo(p[0] - x0, p[1] - y0)); g.closePath(); g.fill();
  const alpha = alphaOf(g, w, h);
  return inkOf([scribble(alpha, w, h)], alpha, w, h, x0, y0);
}

/** the slanted to and fro that colours a shape in: along x = c - y, from one side of the shape to the other */
function scribble(alpha: Uint8ClampedArray, w: number, h: number): Stroke {
  const rows: Stroke = [], step = Math.max(16, Math.min(w, h) / 6);
  for (let c = step / 2, k = 0; c < w + h; c += step, k++) {
    let a: [number, number] | null = null, z: [number, number] | null = null;
    for (let y = 0; y < h; y += 2) { const x = Math.round(c - y); if (x < 0 || x >= w || !alpha[y * w + x]) continue; a ??= [x, y]; z = [x, y]; }
    if (a && z) rows.push(...(k % 2 ? [a, z] : [z, a]));
  }
  return rows.length ? rows : [[w / 2, h / 2]];
}

/** each pixel takes the most of its neighbours within r, along rows and then columns */
function spread(a: Uint8ClampedArray, w: number, h: number, r: number): Uint8ClampedArray {
  let from = a;
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const out = new Uint8ClampedArray(a.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let most = 0;
      for (let k = -r; k <= r; k++) { const px = x + k * dx, py = y + k * dy; if (px >= 0 && py >= 0 && px < w && py < h) most = Math.max(most, from[py * w + px]); }
      out[y * w + x] = most;
    }
    from = out;
  }
  return from;
}

/** a library picture's lines as ink: black on white, the line's darkness is its ink, the paper none */
function linesOf(m: ArtMark | TintMark, img: CanvasImageSource): { alpha: Uint8ClampedArray; w: number; h: number } {
  const w = Math.ceil(m.w * K), h = Math.ceil(m.h * K), { g } = sheet(w, h);
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, alpha = new Uint8ClampedArray(w * h);
  for (let i = 0; i < alpha.length; i++) { const v = 255 - (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11); alpha[i] = v < 14 ? 0 : v * 1.7; }
  return { alpha, w, h };
}

function artInk(m: ArtMark, img: CanvasImageSource, st: Stroke[]): Ink {
  // made as thick as the pen that writes beside it: a library line is hair-thin at this size
  const { alpha, w, h } = linesOf(m, img), k = w / m.art.w;
  return inkOf(st.map((s): Stroke => s.map((p) => [p[0] * k, p[1] * k])), spread(alpha, w, h, 1), w, h, Math.round(m.x * K), Math.round(m.y * K));
}

/** a thing's outline coloured in a little off the line, as a hand does, or a patch behind a person: inside is everything the paper outside
 * cannot reach once the outline's small gaps are closed */
function tintInk(m: TintMark, img: CanvasImageSource): Ink {
  const { alpha, w, h } = linesOf(m, img), R = 4, wall = spread(alpha.map((v) => (v > 60 ? 255 : 0)), w, h, R), out = new Uint8ClampedArray(w * h), queue: number[] = [];
  const reach = (x: number, y: number) => { const i = y * w + x; if (x >= 0 && y >= 0 && x < w && y < h && !out[i] && !wall[i]) { out[i] = 255; queue.push(i); } };
  for (let x = 0; x < w; x++) { reach(x, 0); reach(x, h - 1); }
  for (let y = 0; y < h; y++) { reach(0, y); reach(w - 1, y); }
  while (queue.length) { const i = queue.pop()!, x = i % w, y = (i / w) | 0; reach(x + 1, y); reach(x - 1, y); reach(x, y + 1); reach(x, y - 1); }
  const inside = spread(out, w, h, R).map((v) => 255 - v);
  // people are left the colour of the paper: the highlighter goes behind them, never over a face or a hand
  if (m.art.kind === "person") for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x - w * 0.5) / (w * 0.5), dy = (y - h * 0.54) / (h * 0.4);
    inside[y * w + x] = Math.abs(dx) ** 2.6 + Math.abs(dy) ** 2.6 <= 1 ? 255 - inside[y * w + x] : 0;
  }
  const off = m.art.kind === "person" ? 0 : 8;
  return inkOf([scribble(inside, w, h)], inside, w, h, Math.round(m.x * K) + off, Math.round(m.y * K) + off);
}

const isHi = (m: IpadMark) => m.kind === "hi" || m.kind === "fill" || m.kind === "tint";
interface Wet { ink: Ink; whole: HTMLCanvasElement }
const rgbOf = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
function painted(ink: Ink, colour: string, p: number): HTMLCanvasElement {
  const { c, g } = sheet(ink.w, ink.h), d = g.createImageData(ink.w, ink.h), [r, gr, b] = rgbOf(colour);
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = r; d.data[i + 1] = gr; d.data[i + 2] = b; }
  shownAlpha(ink, p, d.data);
  g.putImageData(d, 0, 0);
  return c;
}

/** the pages' ink, each mark made the first time its page is shown and kept */
export class IpadBook {
  private made = new Map<IpadMark, Wet>();
  constructor(readonly pages: IpadPage[], private images: IpadImages, private strokes: WbStrokes, readonly dark = false) {}
  wet(m: IpadMark): Wet {
    const hit = this.made.get(m);
    if (hit) return hit;
    const key = `${m.kind}${m.at.toFixed(2)}`;
    const ink = m.kind === "text" ? textInk(m) : m.kind === "line" ? lineInk(m, key) : m.kind === "hi" ? hiInk(m, key) : m.kind === "fill" ? fillInk(m) : m.kind === "tint" ? tintInk(m, this.images[m.art.id]) : artInk(m, this.images[m.art.id], this.strokes[m.art.id]);
    const got = { ink, whole: painted(ink, (this.dark ? NIGHT : INKS)[m.ink], 1) };
    this.made.set(m, got);
    return got;
  }
  private sheets = new Map<Print[], HTMLCanvasElement>();
  /** the quote a page is written over */
  private printed(print: Print[]): HTMLCanvasElement {
    const hit = this.sheets.get(print);
    if (hit) return hit;
    const { c, g } = sheet(PW * K, PH * K);
    g.scale(K, K);
    for (const p of print) {
      g.fillStyle = p.fill;
      if (p.kind === "box") { g.save(); if (p.shadow) { g.shadowColor = "rgba(40,35,25,0.28)"; g.shadowBlur = 26 * K; g.shadowOffsetY = 8 * K; } g.beginPath(); g.roundRect(p.x, p.y, p.w, p.h, p.r); g.fill(); g.restore(); }
      else { g.font = `${p.weight} ${p.size}px Plex`; g.textAlign = p.align; g.textBaseline = "alphabetic"; g.fillText(p.text, p.x, p.y); }
    }
    this.sheets.set(print, c);
    return c;
  }
  private stamp(g: CanvasRenderingContext2D, m: IpadMark, p: number) {
    const { ink, whole } = this.wet(m);
    // over white a highlighter darkens what it crosses; on black it goes behind the light ink
    g.globalCompositeOperation = !isHi(m) ? "source-over" : this.dark ? "destination-over" : "multiply";
    g.drawImage(p >= 1 ? whole : painted(ink, (this.dark ? NIGHT : INKS)[m.ink], p), ink.x, ink.y);
    g.globalCompositeOperation = "source-over";
  }
  private dry = new Map<IpadPage, { n: number; c: HTMLCanvasElement; g: CanvasRenderingContext2D }>();
  /** the page's first n marks, all written: kept, so a page with a hundred marks costs a frame no more than one with ten */
  private written(page: IpadPage, n: number): HTMLCanvasElement {
    let hit = this.dry.get(page);
    if (!hit || hit.n > n) {
      hit = { n: 0, ...sheet(PW * K, PH * K) };
      if (page.print) hit.g.drawImage(this.printed(page.print), 0, 0);
      this.dry.set(page, hit);
    }
    for (; hit.n < n; hit.n++) this.stamp(hit.g, page.marks[hit.n], 1);
    return hit.c;
  }
  /** a page as far as the pen has got at T, on a cleared canvas */
  draw(g: CanvasRenderingContext2D, page: IpadPage, T: number) {
    const got = (m: IpadMark) => (T <= m.at ? 0 : (T - m.at) / m.dur);
    let n = 0;
    while (n < page.marks.length && got(page.marks[n]) >= 1) n++;
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    g.drawImage(this.written(page, n), 0, 0);
    for (const m of page.marks.slice(n)) if (T > m.at) this.stamp(g, m, got(m));
  }
  /** where the pen's tip is at T, on the page (page units), and how far it is off the glass (0 on it, 1 lifted) */
  pen(T: number): { x: number; y: number; up: number } {
    const away = { x: PW * 1.18, y: PH * 1.22, up: 1 };
    const i = this.pages.findIndex((p) => T >= p.start && T < p.end), page = this.pages[i < 0 ? this.pages.length - 1 : i];
    const at = (m: IpadMark, p: number) => { const [x, y] = tipAt(this.wet(m).ink, p); return { x: x / K, y: y / K }; };
    let before: IpadMark | null = null, after: IpadMark | null = null;
    for (const m of page.marks) {
      if (m.ready) continue;
      if (T >= m.at && T <= m.at + m.dur) return { ...at(m, (T - m.at) / m.dur), up: 0 };
      if (m.at + m.dur < T && (!before || m.at + m.dur > before.at + before.dur)) before = m;
      if (m.at > T && (!after || m.at < after.at)) after = m;
    }
    const from = before ? { t: before.at + before.dur, ...at(before, 1) } : null, to = after ? { t: after.at, ...at(after, 0) } : null;
    // the hand waits beside the page's lower corner while nothing is written for a while
    const wait = { x: PW * 0.99, y: Math.min(PH * 1.02, (from?.y ?? PH * 0.7) + 420) };
    const go = (a: { x: number; y: number }, b: { x: number; y: number }, k: number) => { const e = ease(k); return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e - Math.sin(Math.PI * clamp01(k)) * 8, up: 1 }; };
    if (from && to) {
      const gap = to.t - from.t;
      if (gap < 1.1) return go(from, to, (T - from.t) / Math.max(0.01, gap));
      return T - from.t < 0.5 ? go(from, wait, (T - from.t) / 0.5) : to.t - T < 0.45 ? go(wait, to, 1 - (to.t - T) / 0.45) : { ...wait, up: 1 };
    }
    // a fresh page: the hand comes in from off the picture; a finished one: it goes back out
    if (to) return go(away, to, 1 - (to.t - T) / 0.5);
    return from ? go(from, away, (T - from.t) / 0.7) : away;
  }
}

// ------------------------------------------------------------------ the camera
type M3 = number[];
const mul = (a: M3, b: M3): M3 => Array.from({ length: 9 }, (_, i) => { const r = Math.floor(i / 3), c = i % 3; return a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]; });
/** the frame's rectangle leant back a little, as a camera held over a table sees it */
const LEAN: M3 = (() => {
  // the four corners' move solved for a projective map
  const f = [[0, 0], [W, 0], [W, H], [0, H]], g = [[30, 12], [W - 30, 12], [W + 26, H - 6], [-26, H - 6]], A: number[][] = [];
  f.forEach(([x, y], i) => { const [u, v] = g[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const k = A[r][c] / A[c][c]; for (let q = c; q < 9; q++) A[r][q] -= k * A[c][q]; }
  }
  return [...A.map((r, i) => r[8] / r[i]), 1];
})();
/** the camera at T: held by hand, so it breathes and drifts, and moves in and out slowly */
export function cameraAt(T: number): M3 {
  const z = 0.9 + 0.022 * (0.5 - 0.5 * Math.cos((T * 2 * Math.PI) / 26));
  const wx = 5 * Math.sin(T * 0.9 + 0.4) + 3 * Math.sin(T * 2.1), wy = 5 * Math.sin(T * 0.75 + 1.7) + 2.5 * Math.sin(T * 1.7 + 0.6), a = ((-0.9 + 0.25 * Math.sin(T * 0.6)) * Math.PI) / 180;
  const c = Math.cos(a) * z, s = Math.sin(a) * z, cx = PLANE.w / 2, cy = PLANE.h / 2 - 6;
  return mul(LEAN, [c, -s, W / 2 + wx - c * cx + s * cy, s, c, H / 2 + wy - s * cx - c * cy, 0, 0, 1]);
}
const through = (m: M3, x: number, y: number): [number, number] => { const w = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]; };
/** the way back: from the frame to the plan */
function inverse([a, b, c, d, e, f, g, h, i]: M3): M3 {
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, q = 1 / (a * A + b * B + c * C);
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v * q);
}

// ------------------------------------------------------------------ the frame
/** hand.webp: its stylus's tip, and the elbow end of the arm, which lags behind the fingers */
const HAND = { w: 1024, h: 1536, tip: [35.5, 33.5], elbow: [960, 1500], scale: 1.17, /** the room round its shadows' pictures */ pad: 160 };
function handAt(book: IpadBook, T: number, cam: M3): { matrix: [number, number, number, number, number, number]; up: number } {
  const on = (t: number) => { const p = book.pen(t); return { up: p.up, xy: through(cam, PLANE.x + p.x, PLANE.y + p.y) }; };
  const now = on(T), tip = [now.xy[0] + 2 * now.up, now.xy[1] - 7 * now.up];
  // the arm follows where the writing goes, not every stroke of it
  let ax = 0, ay = 0, n = 0;
  for (let k = -5; k <= 5; k++) { const g = Math.exp(-0.5 * (k / 2.4) ** 2), p = on(Math.max(0, T + k * 0.13)).xy; ax += p[0] * g; ay += p[1] * g; n += g; }
  ax /= n; ay /= n;
  const lean = ((ax - 540) / 540) * 0.07 - ((ay - 900) / 900) * 0.04, s = HAND.scale * (1 + 0.012 * now.up), ex = (HAND.elbow[0] - HAND.tip[0]) * s, ey = (HAND.elbow[1] - HAND.tip[1]) * s;
  const elbow = [ax + Math.cos(lean) * ex - Math.sin(lean) * ey, ay + Math.sin(lean) * ex + Math.cos(lean) * ey];
  // the picture turned and sized so its tip and its elbow both land where they should
  const vx = HAND.elbow[0] - HAND.tip[0], vy = HAND.elbow[1] - HAND.tip[1], ux = elbow[0] - tip[0], uy = elbow[1] - tip[1], q = vx * vx + vy * vy;
  const a = (ux * vx + uy * vy) / q, b = (uy * vx - ux * vy) / q;
  return { matrix: [a, b, -b, a, tip[0] - a * HAND.tip[0] + b * HAND.tip[1], tip[1] - b * HAND.tip[0] - a * HAND.tip[1]], up: now.up };
}

/** the pictures a frame is made of besides the ink: the tablet on its table from above, the hand, its two shadows */
export interface IpadRoom { table: CanvasImageSource; hand: CanvasImageSource; shadows: [near: CanvasImageSource, far: CanvasImageSource] }
/** the plan's own pixels, K to a unit; half a pixel down, so the page's top left corner falls on a whole one */
const FLAT = { w: PLANE.w * K, h: Math.ceil(PLANE.h * K) + 1, dy: 0.5, x: PLANE.x * K, y: PLANE.y * K + 0.5, pw: Math.floor(PW * K), ph: Math.floor(PH * K) };
const pixels = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => new Int32Array(g.getImageData(x, y, w, h).data.buffer);
/** a CSS linear-gradient's line across a w by h box */
function across(g: CanvasRenderingContext2D, w: number, h: number, deg: number) {
  const a = (deg * Math.PI) / 180, l = (Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a))) / 2, x = Math.sin(a) * l, y = -Math.cos(a) * l;
  return g.createLinearGradient(w / 2 - x, h / 2 - y, w / 2 + x, h / 2 + y);
}

/**
 * A frame, painted pixel by pixel. The machine on Google Cloud has no graphics card, and a browser there takes a
 * second and more over one frame of leaning, turning layers: a clip of two minutes ran past the job's fifteen (seen
 * 2026-12-25, five to seven seconds a second of clip). So the plan is kept flat in memory, the page on it is brought
 * up to date, the camera is one pass over the frame's pixels, and the hand goes on top: all on one plain canvas.
 */
export class IpadPainter {
  private plan: Int32Array;
  private bare: HTMLCanvasElement;
  private glass = sheet(FLAT.pw, FLAT.ph);
  private leaf = sheet(FLAT.pw, FLAT.ph);
  private light: HTMLCanvasElement;
  private edge: HTMLCanvasElement;
  private trays = new Map<IpadInk, HTMLCanvasElement>();
  private frame = new ImageData(W, H);
  constructor(private book: IpadBook, private contact: WbContact, private room: IpadRoom) {
    const { c, g } = sheet(FLAT.w, FLAT.h), dark = book.dark;
    g.fillStyle = "#8a6440"; g.fillRect(0, 0, FLAT.w, FLAT.h);
    g.imageSmoothingQuality = "high";
    g.drawImage(room.table, 0, FLAT.dy, PLANE.w * K, PLANE.h * K);
    // the page's paper and its dots
    g.save(); g.translate(FLAT.x, FLAT.y);
    // a hair wider than the page, over the bright rim of the empty one in the picture
    g.fillStyle = dark ? "#121418" : "#fcfcfa"; g.beginPath(); g.roundRect(-3, -3, FLAT.pw + 6, FLAT.ph + 6, 30 * K); g.fill();
    this.rounded(g);
    g.scale(K, K);
    for (let y = 21; y < PH + 34; y += 34) for (let x = 31 - 34; x < PW + 34; x += 34) {
      const dot = g.createRadialGradient(x, y, 0, x, y, 2), rgb = dark ? "52,57,66" : "207,210,215";
      dot.addColorStop(0.7, `rgb(${rgb})`); dot.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = dot; g.fillRect(x - 2, y - 2, 4, 4);
    }
    g.restore();
    this.plan = pixels(g, 0, 0, FLAT.w, FLAT.h);
    const bare = sheet(FLAT.pw, FLAT.ph); bare.g.drawImage(c, -FLAT.x, -FLAT.y); this.bare = bare.c;
    // the room's light across the glass, and the frame's darker rim
    const light = sheet(FLAT.pw, FLAT.ph), shine = across(light.g, FLAT.pw, FLAT.ph, 125);
    shine.addColorStop(0, "rgba(255,255,255,0.10)"); shine.addColorStop(0.55, "rgba(60,50,40,0.02)"); shine.addColorStop(1, "rgba(60,50,40,0.08)");
    this.rounded(light.g); light.g.fillStyle = shine; light.g.fillRect(0, 0, FLAT.pw, FLAT.ph); this.light = light.c;
    const edge = sheet(W, H), rim = edge.g.createRadialGradient(0, 0, 0, 0, 0, 1);
    rim.addColorStop(0.6, "rgba(40,25,10,0)"); rim.addColorStop(1, "rgba(40,25,10,0.20)");
    edge.g.translate(W * 0.48, H * 0.46); edge.g.scale(W * 0.75, H * 0.7); edge.g.fillStyle = rim; edge.g.fillRect(-2, -2, 4, 4); this.edge = edge.c;
  }
  private rounded(g: CanvasRenderingContext2D) { g.beginPath(); g.roundRect(0, 0, FLAT.pw, FLAT.ph, 30 * K); g.clip(); }
  /** the note book's own bar and colour tray, drawn for this clip and no real app's */
  private tray(ink: IpadInk): HTMLCanvasElement {
    const on = trayOf(ink), hit = this.trays.get(on);
    if (hit) return hit;
    const { dark } = this.book, { c, g } = sheet(FLAT.pw, FLAT.ph), step = 66, x0 = PW / 2 - ((TRAY.length - 1) * step) / 2;
    const disc = (x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); };
    this.rounded(g); g.scale(K, K);
    g.fillStyle = dark ? "#1d2025" : "#f4f4f3"; g.fillRect(0, 0, PW, 72);
    g.fillStyle = dark ? "#33373e" : "#dedede"; g.fillRect(0, 71.25, PW, 1.5);
    g.strokeStyle = g.fillStyle = dark ? "#c3c8d0" : "#626874"; g.lineWidth = 4; g.lineCap = "round"; g.lineJoin = "round";
    for (const d of ["M48 24 L35 37 L48 50", "M90 28 H116 M90 38 H116 M90 48 H116", `M${PW - 194} 44 a15 15 0 1 0 6 -17`, `M${PW - 196} 24 l7 4 l-5 8`, `M${PW - 122} 25 V49 M${PW - 134} 37 H${PW - 110}`]) g.stroke(new Path2D(d));
    for (const i of [0, 1, 2]) { disc(PW - 62 + i * 12, 37, 3.2); g.fill(); }
    g.beginPath(); g.roundRect(x0 - 54, 1428, (TRAY.length - 1) * step + 108, 78, 39);
    g.fillStyle = dark ? "#2a2e35" : "#ffffff"; g.fill(); g.strokeStyle = dark ? "#454a53" : "#d6d8dc"; g.lineWidth = 2.5; g.stroke();
    TRAY.forEach((t, i) => {
      if (t === on) { disc(x0 + i * step, 1467, 29); g.strokeStyle = "#78808c"; g.lineWidth = 3; g.stroke(); }
      disc(x0 + i * step, 1467, t === on ? 22 : 18); g.fillStyle = dark && !t.startsWith("hi") ? NIGHT[t] : INKS[t]; g.fill();
    });
    this.trays.set(on, c);
    return c;
  }
  /** the plan as the camera sees it: each of the frame's pixels from the four of the plan's around where it looks */
  private look(cam: M3) {
    const m = inverse(cam), out = new Int32Array(this.frame.data.buffer), { plan } = this, w = FLAT.w, maxX = FLAT.w - 2, maxY = FLAT.h - 2;
    for (let y = 0, o = 0; y < H; y++) {
      let u = m[0] * 0.5 + m[1] * (y + 0.5) + m[2], v = m[3] * 0.5 + m[4] * (y + 0.5) + m[5], q = m[6] * 0.5 + m[7] * (y + 0.5) + m[8];
      for (let x = 0; x < W; x++, o++, u += m[0], v += m[3], q += m[6]) {
        const fx = Math.min(maxX, Math.max(0, (u / q) * K - 0.5)), fy = Math.min(maxY, Math.max(0, (v / q) * K + FLAT.dy - 0.5));
        // two colours at a time and the way between pixels in 128ths, so whole numbers all the way
        const px = fx | 0, py = fy | 0, a = ((fx - px) * 128) | 0, b = ((fy - py) * 128) | 0, i = py * w + px, p = plan[i], r = plan[i + 1], s = plan[i + w], t = plan[i + w + 1];
        const top = (((p & 0xff00ff) * (128 - a) + (r & 0xff00ff) * a + 0x400040) >>> 7) & 0xff00ff, foot = (((s & 0xff00ff) * (128 - a) + (t & 0xff00ff) * a + 0x400040) >>> 7) & 0xff00ff;
        const gt = ((p >>> 8) & 255) * (128 - a) + ((r >>> 8) & 255) * a, gf = ((s >>> 8) & 255) * (128 - a) + ((t >>> 8) & 255) * a;
        out[o] = -16777216 | (((top * (128 - b) + foot * b + 0x400040) >>> 7) & 0xff00ff) | (((gt * (128 - b) + gf * b + 8192) >> 14) << 8);
      }
    }
  }
  /** the frame at clip time T */
  draw(g: CanvasRenderingContext2D, T: number) {
    const { book, glass, leaf } = this, { pages } = book, found = pages.findIndex((p) => T >= p.start && T < p.end), i = found < 0 ? pages.length - 1 : found, page = pages[i];
    const swipe = i > 0 ? ease((T - page.start) / SWIPE) : 1, cam = cameraAt(T), h = handAt(book, T, cam);
    const doing = page.marks.find((m) => T < m.at + m.dur) ?? page.marks[page.marks.length - 1];
    glass.g.drawImage(this.bare, 0, 0);
    if (i > 0 && swipe < 1) { book.draw(leaf.g, pages[i - 1], T); glass.g.drawImage(leaf.c, -PW * K * swipe, 0); }
    book.draw(leaf.g, page, T); glass.g.drawImage(leaf.c, PW * K * (1 - swipe), 0);
    glass.g.drawImage(this.tray(doing?.ink ?? "navy"), 0, 0);
    glass.g.drawImage(this.light, 0, 0);
    const now = pixels(glass.g, 0, 0, FLAT.pw, FLAT.ph);
    for (let y = 0; y < FLAT.ph; y++) this.plan.set(now.subarray(y * FLAT.pw, (y + 1) * FLAT.pw), (FLAT.y + y) * FLAT.w + FLAT.x);
    this.look(cam);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.putImageData(this.frame, 0, 0);
    this.credit(g);
    // the hand's shadow on the table and the glass: one close under it, one wide
    [{ x: -10 - 14 * h.up, y: 20 + 16 * h.up, o: 0.34 - 0.08 * h.up }, { x: -34, y: 54, o: 0.24 }].forEach((s, k) => {
      g.setTransform(1, 0, 0, 1, s.x, s.y); g.transform(...h.matrix); g.globalAlpha = s.o;
      g.drawImage(this.room.shadows[k], -HAND.pad, -HAND.pad, HAND.w + 2 * HAND.pad, HAND.h + 2 * HAND.pad);
    });
    g.globalAlpha = 1; g.setTransform(...h.matrix);
    g.drawImage(this.room.hand, 0, 0, HAND.w, HAND.h);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.edge, 0, 0);
  }
  /** the agent's own credit line (บัญชีของฉัน), as on every other clip; none when they set none */
  private credit(g: CanvasRenderingContext2D) {
    let line = this.contact.credit?.trim() ?? "";
    if (!line) return;
    g.save();
    g.font = `600 32px ${FONT}, sans-serif`; g.textAlign = "center"; g.fillStyle = "#fff7ea";
    if (g.measureText(line).width > W - 120) { const all = letters(line); while (all.length && g.measureText(`${all.join("")}…`).width > W - 120) all.pop(); line = `${all.join("")}…`; }
    g.shadowColor = "rgba(40,24,10,0.65)"; g.shadowBlur = 6; g.shadowOffsetY = 2;
    g.fillText(line, W / 2, 1838 + g.measureText(line).fontBoundingBoxAscent);
    g.restore();
  }
}

/** the frame at clip time T */
export function IpadFrame({ painter, T }: { painter: IpadPainter; T: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { const g = ref.current?.getContext("2d", { willReadFrequently: true }); if (g) painter.draw(g, T); }, [painter, T]);
  return <canvas ref={ref} width={W} height={H} style={{ position: "absolute", left: 0, top: 0, width: W, height: H }} />;
}
