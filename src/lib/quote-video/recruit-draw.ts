import type { ClipScene } from "@/lib/recruit/clip";
import { textWidth, wbPages, wrap, type WbArt, type WbContact } from "./whiteboard";
import { timed, type Draft, type IpadInk, type IpadPage } from "./ipad";
import { smoothLine } from "./ipad-ink";

/**
 * คลิปชวนคน's pages laid out once and drawn two ways: on the whiteboard (whiteboard.tsx draws the marks) and on the
 * iPad (ipad.tsx). Runs in the renderer's browser: it measures its words. Each thing said is put down as it is said.
 */
export interface Beat { start: number; end: number; /** when each phrase starts */ at: number[] }

type Tone = "title" | "main" | "key" | "soft";
type Pt = [number, number];
/** what a page is made of, the same for both looks; g: the phrase it is written at, 0 when it only fills the page */
type Part =
  | { k: "text"; text: string; x: number; y: number; size: number; tone: Tone; g: number; n: number }
  | { k: "line"; pts: Pt[]; tone: "main" | "key"; g: number }
  | { k: "fill"; pts: Pt[]; g: number; n: number }
  | { k: "art"; art: WbArt; x: number; y: number; w: number; h: number; g: number };
/** the sheet: its width, the writing's left and right, the title's line and size, the lowest line, a scale, and the pen's own measure */
interface Sheet { W: number; L: number; R: number; ty: number; ts: number; bottom: number; s: number; wide: (t: string, z: number) => number }

const letters = (s: string) => [...new Intl.Segmenter("th", { granularity: "grapheme" }).segment(s)].length;

/** the pictures these pages draw, each from the library; a picture that is not there stops the clip rather than leave a hole */
export function recruitArts(scenes: ClipScene[], board: WbArt[]): WbArt[] {
  return [...new Set(scenes.flatMap((s) => (s.art ? [s.art] : [])))].map((id) => {
    const art = board.find((a) => a.id === id);
    if (!art) throw new Error(`picture ${id} is not in the library`);
    return art;
  });
}

function layout(c: ClipScene, contact: WbContact, arts: WbArt[], o: Sheet): Part[] {
  const out: Part[] = [], cx = o.W / 2, room = o.R - o.L, s = o.s;
  const artOf = (id: string) => arts.find((a) => a.id === id)!;
  const fit = (t: string, z: number, w = room) => Math.min(z, (z * w) / Math.max(1, o.wide(t, z)));
  const mid = (text: string, y: number, z: number, tone: Tone, g = 0, n = 0) => out.push({ k: "text", text, x: cx, y, size: fit(text, z), tone, g, n });
  const pic = (id: string, x: number, y: number, w: number, h: number) => {
    const a = artOf(id), k = Math.min(w / a.w, h / a.h);
    out.push({ k: "art", art: a, x: x + (w - a.w * k) / 2, y: y + (h - a.h * k) / 2, w: a.w * k, h: a.h * k, g: 0 });
  };
  c.t.forEach((t, i) => mid(t, o.ty + i * o.ts * 1.34, o.ts, "title", 0, i === c.t.length - 1 ? 1 : 0));
  const top = o.ty + (c.t.length - 1) * o.ts * 1.34 + 80 * s, bottom = o.bottom - (c.foot ? 80 * s : 0);
  if (c.contact) {
    const line = contact.line?.trim();
    let y = bottom - (line ? 390 : 290) * s;
    if (c.art) pic(c.art, o.L + 40, top, room - 80, y - 90 * s - top);
    mid("สนใจ ทักมาคุยกันได้", y, 50 * s, "soft");
    mid(contact.name, (y += 112 * s), 74 * s, "main");
    mid(contact.phone, (y += 112 * s), 78 * s, "key");
    if (line) mid(`LINE ${line}`, (y += 100 * s), 60 * s, "main");
  } else if (c.stairs) {
    const n = c.stairs.length, h = (bottom - top - 20) / (n + 0.25), dx = 112 * s, x = (i: number) => o.L + 10 + i * dx, y = (i: number) => bottom - (i + 1) * h;
    c.stairs.forEach((t, i) => {
      out.push({ k: "line", pts: [[x(i), i ? y(i - 1) : bottom], [x(i), y(i)], [i < n - 1 ? x(i + 1) : o.R, y(i)]], tone: "main", g: i + 1 });
      const z = fit(t, 66 * s, o.R - x(i) - 40);
      out.push({ k: "text", text: t, x: x(i) + 34 * s + o.wide(t, z) / 2, y: y(i) + h * 0.62, size: z, tone: "key", g: i + 1, n: i });
    });
    if (c.art) {
      const a = artOf(c.art), hh = Math.min(y(2) - top - 16, ((x(3) - o.L - 16) * a.h) / a.w), ww = (hh * a.w) / a.h;
      pic(c.art, x(2) - ww / 2 + 20, y(2) - 8 - hh, ww, hh);
    }
  } else if (c.years) {
    mid("ถ้าลูกค้าทำต่อ", top + 40 * s, 48 * s, "soft");
    const base = bottom - 110 * s, tall = base - top - 270 * s, gap = 34, w = (room - gap * 2) / 3;
    out.push({ k: "line", pts: [[o.L, base], [o.R, base]], tone: "main", g: 0 });
    c.years.forEach((t, i) => {
      const x = o.L + i * (w + gap), h = tall * (i ? 0.42 : 1), m = x + w / 2, a = x + w * 0.14, b = x + w * 0.86, yy = base - h;
      const box: Pt[] = [[a, base], [a, yy], [b, yy], [b, base]];
      out.push({ k: "fill", pts: box, g: i + 1, n: i ? 2 : 0 }, { k: "line", pts: box, tone: "main", g: i + 1 });
      const say = (text: string, y: number, z: number, tone: Tone) => out.push({ k: "text", text, x: m, y, size: fit(text, z, w), tone, g: i + 1, n: i ? 2 : 0 });
      say(i ? `ปีที่ ${i + 1}` : "ปีแรก", base + 72 * s, 52 * s, "main");
      say(t, yy - 34 * s, 50 * s, "key");
    });
  } else if (c.list) {
    const n = c.list.length, h = Math.min(330 * s, (bottom - top - 40) / n), y0 = top + 60 * s, bar = o.L + 220 * s;
    out.push({ k: "line", pts: [[bar, y0], [bar, y0 + h * n - 60 * s]], tone: "main", g: 0 });
    c.list.forEach(([tag, t], i) => {
      const y = y0 + i * h + h * 0.5, z = fit(t, 62 * s, o.R - bar - 60);
      out.push({ k: "text", text: tag, x: (o.L + bar) / 2 - 6, y, size: 78 * s, tone: "key", g: i + 1, n: i });
      out.push({ k: "line", pts: [[bar - 16, y - 24 * s], [bar + 16, y - 24 * s]], tone: "key", g: i + 1 });
      out.push({ k: "text", text: t, x: bar + 50 + o.wide(t, z) / 2, y, size: z, tone: "main", g: i + 1, n: 0 });
    });
  } else if (c.tale) {
    const t = wrap(c.tale, 72 * s, room * 0.96, 4), lh = t.size * 1.45, y = bottom - lh * (t.lines.length - 1) - 30 * s;
    if (c.art) pic(c.art, o.L + 20, top, room - 40, y - t.size * 1.3 - top);
    t.lines.forEach((l, i) => mid(l.trim(), y + i * lh, t.size, "main", 1));
  } else {
    const items = c.items ?? [], hs = items.map((i) => (i.sub ? 235 : 165) * s), H = hs.reduce((a, b) => a + b, 0), ab = bottom - H - (items.length ? 30 : 0);
    if (c.art) pic(c.art, o.L + 20, top, room - 40, ab - top);
    let y = ab + 30;
    items.forEach((it, i) => {
      if (it.sub) mid(it.sub, y + 66 * s, 48 * s, "soft", i + 1);
      mid(it.big, y + hs[i] - 50 * s, 82 * s, "key", i + 1, i);
      y += hs[i];
    });
  }
  if (c.foot) mid(c.foot, o.bottom - 6, 38 * s, "soft");
  return out;
}

/** a list whose first line is also the page's first words (หนึ่งวันของตัวแทน, เริ่มทีละขั้น) goes down a phrase earlier than the rest */
const beatOf = (c: ClipScene, b: Beat) => {
  const early = c.list && b.at.length === c.list.length ? 1 : 0;
  return (g: number) => b.at[Math.max(0, Math.min(g - early, b.at.length - 1))] - 0.1;
};
/** only a page of one or two short answers has them underlined or highlighted: a ladder's or a list's would be all marks */
const answers = (c: ClipScene) => !c.stairs && !c.list && !c.years && !c.contact;

type BoardPages = ReturnType<typeof wbPages>;
export function recruitBoard(scenes: ClipScene[], beats: Beat[], contact: WbContact, arts: WbArt[]): BoardPages {
  const o: Sheet = { W: 1080, L: 76, R: 1004, ty: 210, ts: 80, bottom: 1780, s: 1, wide: textWidth };
  return scenes.map((c, i) => {
    const b = beats[i], beatAt = beatOf(c, b), parts = layout(c, contact, arts, o), marks: BoardPages[number]["marks"] = [];
    let t = b.start + (i ? 0.6 : 0.15);
    const free = parts.filter((m) => !m.g), said = parts.filter((m) => m.g), firstAt = said.length ? beatAt(1) : b.end - 1;
    const put = (m: Part) => {
      // the board's marker does not colour in
      if (m.k === "fill") return;
      if (m.k === "art") {
        const dur = Math.max(1.1, Math.min(3.4, firstAt - t - 0.1));
        marks.push({ kind: "art", art: m.art, x: m.x, y: m.y, w: m.w, h: m.h, at: t, dur, slide: false });
        t += dur + 0.1;
        return;
      }
      if (m.k === "line") {
        const len = m.pts.slice(1).reduce((n, q, j) => n + Math.hypot(q[0] - m.pts[j][0], q[1] - m.pts[j][1]), 0), dur = Math.min(0.9, 0.2 + len / 2200);
        marks.push({ kind: "line", d: "M" + m.pts.map((q) => q.join(" ")).join(" L"), len, ink: m.tone === "key" ? "red" : "black", width: 7, at: t, dur });
        t += dur + 0.05;
        return;
      }
      const dur = Math.max(0.25, Math.min(letters(m.text) * 0.05, 1)), w = o.wide(m.text, m.size);
      marks.push({ kind: "text", text: m.text, x: m.x, y: m.y, size: m.size, ink: m.tone === "key" ? "blue" : m.tone === "title" && c.opens ? "red" : "black", at: t, dur, ...(m.tone === "soft" ? { weight: 400 } : {}) });
      t += dur + 0.04;
      if (m.tone === "title" ? m.n === 1 : m.tone === "key" && answers(c)) {
        marks.push({ kind: "line", d: `M${m.x - w / 2} ${m.y + 32} q ${w / 2} -10 ${w} 3`, len: w, ink: m.tone === "title" ? "blue" : "red", width: 6, at: t, dur: 0.25 });
        t += 0.3;
      }
    };
    free.forEach(put);
    said.forEach((m) => { t = Math.max(t, beatAt(m.g)); put(m); });
    return { key: `${i}`, start: b.start, end: b.end, marks, ...(c.contact ? { contact: true } : {}) };
  });
}

let ruler: CanvasRenderingContext2D | null = null;
const padWide = (s: string, z: number) => { ruler ??= document.createElement("canvas").getContext("2d")!; ruler.font = `600 ${z}px MaliPen`; return ruler.measureText(s).width; };
const PAIRS: [IpadInk, IpadInk][] = [["blue", "hiBlue"], ["orange", "hiOrange"], ["green", "hiGreen"]];

export function recruitPad(scenes: ClipScene[], beats: Beat[], contact: WbContact, arts: WbArt[]): IpadPage[] {
  const o: Sheet = { W: 1060, L: 64, R: 996, ty: 186, ts: 86, bottom: 1372, s: 0.86, wide: padWide };
  return scenes.map((c, i) => {
    const b = beats[i], beatAt = beatOf(c, b), first = b.start + (i ? 0.6 : 0.4), free: Draft[] = [], groups = new Map<number, Draft[]>();
    for (const m of layout(c, contact, arts, o)) {
      const d: Draft[] = [];
      if (m.k === "fill") d.push({ kind: "fill", pts: m.pts, ink: PAIRS[m.n % 3][1], dur: 0.5 });
      else if (m.k === "art") {
        const a = { art: m.art, x: m.x, y: m.y, w: m.w, h: m.h };
        d.push({ kind: "art", ...a, ink: "navy", dur: 1.9 });
        if (!c.stairs) d.push({ kind: "tint", ...a, ink: i % 2 ? "hiBlue" : "hiYellow", dur: 0.6, spare: true });
      } else if (m.k === "line") d.push({ kind: "line", pts: m.pts.length > 2 ? m.pts : smoothLine(m.pts), ink: m.tone === "key" ? "red" : "navy", width: 7, dur: 0.4 });
      else {
        const pair = PAIRS[m.n % 3], w = padWide(m.text, m.size), lead = m.tone === "title" ? { lead: true as const } : {};
        d.push({ kind: "text", text: m.text, x: m.x, y: m.y, size: m.size, ink: m.tone === "key" ? pair[0] : m.tone === "soft" ? "grey" : "navy", bold: m.tone !== "soft", dur: Math.max(0.25, Math.min(1.1, letters(m.text) * 0.055)), ...lead });
        const hi: IpadInk | null = m.tone === "title" ? (m.n === 1 ? "hiYellow" : null) : m.tone === "key" && answers(c) ? pair[1] : null;
        if (hi) d.push({ kind: "hi", x: m.x - w / 2 - 16, y: m.y - m.size * 0.8, w: w + 32, h: m.size * 1.06, ink: hi, dur: 0.35, ...lead });
      }
      if (m.g) groups.set(m.g, [...(groups.get(m.g) ?? []), ...d]); else free.push(...d);
    }
    const said = [...groups].map(([g, marks]) => ({ at: Math.max(first, beatAt(g)), marks }));
    return { key: `${i}`, start: b.start, end: b.end, marks: timed([{ free, said, from: first }], first, b.end) };
  });
}
