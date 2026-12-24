import type { Stroke } from "./whiteboard-trace";

/**
 * หมึกของสไตล์มือเขียนบน iPad (owner, 2026-12-24: "เหมือนกับคนเขียนลงบน iPad อีกทีหนึ่ง แล้วก็เป็นลายมือ"): every mark
 * on the page is an alpha picture with a clock: each pixel holds when the pen reaches it, from the nearest point of
 * the strokes that write it, so the ink comes out from under the stylus's tip, Thai vowels and tone marks each in
 * their turn, and nothing shows before it is written. Pure: pixels and strokes in, pixels out.
 */

export interface Ink {
  /** where its top left corner sits on the page's canvas, and its size, in canvas pixels */
  x: number;
  y: number;
  w: number;
  h: number;
  /** how much ink each pixel holds when written, 0..255 */
  alpha: Uint8ClampedArray;
  /** when the pen reaches each pixel, 0..1 of the mark's time */
  clock: Float32Array;
  /** the pen's way, on the page's canvas: time 0..1, x, y, one after another */
  path: Float32Array;
  /** the length the pen travels, in canvas pixels */
  length: number;
}

const STEP = 1.5;
/** a stroke's points at an even step, so the pen's speed does not depend on how it was traced */
export function evenly(s: Stroke, step = STEP): Stroke {
  const out: Stroke = [s[0]];
  let left = step;
  for (let i = 1; i < s.length; i++) {
    let [ax, ay] = s[i - 1];
    const [bx, by] = s[i];
    let d = Math.hypot(bx - ax, by - ay);
    while (d >= left && d > 0) {
      ax += ((bx - ax) * left) / d; ay += ((by - ay) * left) / d;
      out.push([ax, ay]); d -= left; left = step;
    }
    left -= d;
  }
  const end = s[s.length - 1], last = out[out.length - 1];
  if (Math.hypot(end[0] - last[0], end[1] - last[1]) > 0.5) out.push(end);
  return out;
}

/** a smooth line through points (Catmull–Rom), for shapes drawn in code */
export function smoothLine(pts: Stroke, n = 10): Stroke {
  if (pts.length < 3) return pts;
  const at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  const out: Stroke = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/**
 * The strokes in the order they are written, over the alpha they write: `strokes` in the alpha's own pixels. The pen
 * eases into and out of each stroke and lifts to the next, as a hand does.
 */
export function inkOf(strokes: Stroke[], alpha: Uint8ClampedArray, w: number, h: number, x = 0, y = 0): Ink {
  const pts: number[] = [];
  let acc = 0, prev: [number, number] | null = null;
  for (const raw of strokes) {
    if (!raw.length) continue;
    const s = evenly(raw);
    if (prev) acc += Math.hypot(s[0][0] - prev[0], s[0][1] - prev[1]) * 0.35 + 6;
    const len = Math.max(4, (s.length - 1) * STEP), from = acc;
    s.forEach((p, i) => {
      const u = s.length > 1 ? i / (s.length - 1) : 0;
      pts.push(from + (u - (0.1 * Math.sin(2 * Math.PI * u)) / (2 * Math.PI)) * len, p[0], p[1]);
    });
    acc += len;
    prev = s[s.length - 1];
  }
  const total = Math.max(1, acc);
  const path = Float32Array.from(pts, (v, i) => (i % 3 === 0 ? v / total : i % 3 === 1 ? v + x : v + y));
  return { x, y, w, h, alpha, clock: clockOf(pts, total, w, h), path, length: total };
}

/** when each pixel is reached: the time of the stroke point nearest to it (passes over the picture, each pixel
 * taking its neighbours' nearest point when that is nearer than its own) */
function clockOf(pts: number[], total: number, w: number, h: number): Float32Array {
  const near = new Int32Array(w * h).fill(-1);
  for (let i = pts.length / 3 - 1; i >= 0; i--) {
    const px = Math.round(pts[i * 3 + 1]), py = Math.round(pts[i * 3 + 2]);
    if (px >= 0 && py >= 0 && px < w && py < h) near[py * w + px] = i;
  }
  const d2 = (i: number, px: number, py: number) => (pts[i * 3 + 1] - px) ** 2 + (pts[i * 3 + 2] - py) ** 2;
  const take = (px: number, py: number, qx: number, qy: number) => {
    if (qx < 0 || qy < 0 || qx >= w || qy >= h) return;
    const o = near[qy * w + qx];
    if (o < 0) return;
    const i = py * w + px, mine = near[i];
    if (mine < 0 || d2(o, px, py) < d2(mine, px, py)) near[i] = o;
  };
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) { take(px, py, px - 1, py); take(px, py, px, py - 1); take(px, py, px - 1, py - 1); take(px, py, px + 1, py - 1); }
    for (let px = w - 1; px >= 0; px--) take(px, py, px + 1, py);
  }
  for (let py = h - 1; py >= 0; py--) {
    for (let px = w - 1; px >= 0; px--) { take(px, py, px + 1, py); take(px, py, px, py + 1); take(px, py, px + 1, py + 1); take(px, py, px - 1, py + 1); }
    for (let px = 0; px < w; px++) take(px, py, px - 1, py);
  }
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = near[i] < 0 ? 0 : pts[near[i] * 3] / total;
  return out;
}

/** how much of a mark's ink shows at p (0..1), written into every `stride`th byte of `out` from `channel` on (a
 * picture's alpha): the edge under the tip is a few pixels soft */
export function shownAlpha(ink: Ink, p: number, out: Uint8ClampedArray, channel = 3, stride = 4): void {
  const soft = ink.length / 4;
  for (let i = 0; i < ink.alpha.length; i++) {
    const a = ink.alpha[i];
    out[i * stride + channel] = a === 0 || p <= 0 ? 0 : p >= 1 ? a : a * Math.max(0, Math.min(1, (p - ink.clock[i]) * soft + 0.5));
  }
}

/** where the pen is at p (0..1) of a mark, on the page's canvas */
export function tipAt(ink: Ink, p: number): [number, number] {
  const { path } = ink, n = path.length / 3;
  if (!n) return [ink.x + ink.w / 2, ink.y + ink.h / 2];
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (path[m * 3] < p) lo = m + 1; else hi = m; }
  if (lo === 0) return [path[1], path[2]];
  const a = lo - 1, t0 = path[a * 3], t1 = path[lo * 3], k = t1 > t0 ? Math.max(0, Math.min(1, (p - t0) / (t1 - t0))) : 1;
  return [path[a * 3 + 1] + (path[lo * 3 + 1] - path[a * 3 + 1]) * k, path[a * 3 + 2] + (path[lo * 3 + 2] - path[a * 3 + 2]) * k];
}

/** a letter's strokes in the order it is written: the consonant first, then what sits under it, then what sits over
 * it, from the lowest up; each stroke from its left, top end. `base` is the writing line, `size` the letter's size */
export function letterOrder(strokes: Stroke[], base: number, size: number): Stroke[] {
  const zone = (s: Stroke) => {
    const ys = s.map((p) => p[1]), lo = Math.min(...ys), hi = Math.max(...ys);
    if (hi > base - size * 0.18 && lo < base - size * 0.05) return 0;
    const mid = (lo + hi) / 2;
    return mid > base ? 1 : mid < base - size * 0.45 ? 2 : 0;
  };
  const mean = (s: Stroke, k: 0 | 1) => s.reduce((n, p) => n + p[k], 0) / s.length;
  return strokes.map((s) => {
    const a = s[0], z = s[s.length - 1];
    return z[0] + 0.4 * z[1] < a[0] + 0.4 * a[1] - 5 ? s.slice().reverse() : s;
  }).map((s) => ({ s, z: zone(s) })).sort((a, b) => a.z - b.z || (a.z === 2 ? mean(b.s, 1) - mean(a.s, 1) : mean(a.s, 0) - mean(b.s, 0))).map((x) => x.s);
}
