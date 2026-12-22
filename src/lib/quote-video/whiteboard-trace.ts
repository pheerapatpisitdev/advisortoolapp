/**
 * คลังรูปไวท์บอร์ด: the pen's path through a line-art picture, so the hand draws it as Doodly does, the long outline
 * first and the small details after (owner, 2026-12-21: "ศึกษาเรื่อง whiteboard"). The same as
 * remotion/whiteboard/build.mjs, here for /admin/whiteboard, which traces a new picture in the owner's browser before
 * it is saved (a Worker has no time for it). Pure: grey pixels in, strokes out.
 */

export type Stroke = [number, number][];
export interface Traced { w: number; h: number; strokes: Stroke[] }

/** Zhang–Suen thinning: each line one pixel wide, so the pen follows its middle */
function thin(b: Uint8Array, W: number, H: number) {
  const at = (x: number, y: number) => b[y * W + x];
  for (let ch = true; ch;) {
    ch = false;
    for (const step of [0, 1]) {
      const del: number[] = [];
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        if (!at(x, y)) continue;
        const p2 = at(x, y - 1), p3 = at(x + 1, y - 1), p4 = at(x + 1, y), p5 = at(x + 1, y + 1), p6 = at(x, y + 1), p7 = at(x - 1, y + 1), p8 = at(x - 1, y), p9 = at(x - 1, y - 1);
        const n = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
        if (n < 2 || n > 6) continue;
        const s = [p2, p3, p4, p5, p6, p7, p8, p9, p2];
        let a = 0; for (let i = 0; i < 8; i++) if (!s[i] && s[i + 1]) a++;
        if (a !== 1) continue;
        if (step === 0 ? (p2 * p4 * p6 || p4 * p6 * p8) : (p2 * p4 * p8 || p2 * p6 * p8)) continue;
        del.push(y * W + x);
      }
      if (del.length) { ch = true; for (const i of del) b[i] = 0; }
    }
  }
}

/** grey: one byte a pixel, 0 black to 255 white */
export function trace(grey: ArrayLike<number>, W: number, H: number): Traced {
  const b = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) b[i] = grey[i] < 150 ? 1 : 0;
  thin(b, W, H);
  const NB = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const nb = (x: number, y: number) => NB.map(([a, c]) => [x + a, y + c] as [number, number]).filter(([u, v]) => u >= 0 && v >= 0 && u < W && v < H && b[v * W + u]);
  const used = new Uint8Array(W * H);
  const walk = (x: number, y: number): Stroke => {
    const p: Stroke = [[x, y]]; used[y * W + x] = 1; let cx = x, cy = y;
    for (;;) {
      const n = nb(cx, cy).filter(([u, v]) => !used[v * W + u]);
      if (!n.length) break;
      if (p.length > 1) { const dx = cx - p[p.length - 2][0], dy = cy - p[p.length - 2][1]; n.sort((A, B) => ((B[0] - cx) * dx + (B[1] - cy) * dy) - ((A[0] - cx) * dx + (A[1] - cy) * dy)); }
      [cx, cy] = n[0]; used[cy * W + cx] = 1; p.push([cx, cy]);
    }
    return p;
  };
  const raw: Stroke[] = [], ends: [number, number][] = [], rest: [number, number][] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (b[y * W + x]) (nb(x, y).length === 1 ? ends : rest).push([x, y]);
  for (const [x, y] of ends) if (!used[y * W + x]) { const s = walk(x, y); if (s.length >= 6) raw.push(s); }
  for (const [x, y] of rest) if (!used[y * W + x]) { const s = walk(x, y); if (s.length >= 10) raw.push(s); }
  // every third point: small rows, the same line
  const all = raw.map((s) => { const r = s.filter((_, i) => i % 3 === 0); r.push(s[s.length - 1]); return r; });
  const LONG = 20; // about 60 px of line
  return { w: W, h: H, strokes: [...chain(all.filter((s) => s.length >= LONG)), ...chain(all.filter((s) => s.length < LONG))] };
}

/** strokes in pen order: from the topmost, each next the one whose end is nearest, turned to start there */
function chain(list: Stroke[]): Stroke[] {
  const out: Stroke[] = [], left = new Set(list.map((_, i) => i));
  if (!left.size) return out;
  let cur = [...left].sort((a, c) => list[a][0][1] - list[c][0][1])[0];
  while (left.size) {
    left.delete(cur); out.push(list[cur]);
    if (!left.size) break;
    const e = list[cur][list[cur].length - 1]; let best = -1, bd = Infinity, rev = false;
    for (const i of left) {
      const a = list[i][0], z = list[i][list[i].length - 1];
      const da = (a[0] - e[0]) ** 2 + (a[1] - e[1]) ** 2, dz = (z[0] - e[0]) ** 2 + (z[1] - e[1]) ** 2;
      if (da < bd) { bd = da; best = i; rev = false; }
      if (dz < bd) { bd = dz; best = i; rev = true; }
    }
    if (rev) list[best] = list[best].slice().reverse();
    cur = best;
  }
  return out;
}

/** how long a stroke is, in pixels: the pen's speed is set by the length it has to cover */
export const strokeLength = (s: Stroke) => s.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - s[i - 1][0], p[1] - s[i - 1][1]) : 0), 0);
