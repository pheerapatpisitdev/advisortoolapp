// มือเขียนบน iPad (owner, 2026-12-24): the two pictures that never change from clip to clip, made here in code, no AI
// picture bought: the table with the tablet lying on it (table.jpg, screen left blank) and the writing hand
// (hand.webp): ไวท์บอร์ด's own hand (../whiteboard/hand-src.png) with its marker swapped for a plain white stylus.
//   node remotion/ipad/scene.mjs        (from the app's folder)
import sharp from "sharp";
import { fileURLToPath } from "node:url";

const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** a seeded normal number, so the wood is the same every time */
function rngOf(seed) {
  let a = seed >>> 0;
  const u = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => Math.sqrt(-2 * Math.log(u() + 1e-9)) * Math.cos(2 * Math.PI * u());
}
/** smooth noise: a small grid of random numbers stretched over w by h (cubic) */
function noise(w, h, cx, cy, r) {
  const g = Float32Array.from({ length: (cx + 3) * (cy + 3) }, () => r());
  const cub = (t) => [((-t + 2) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((-3 * t + 4) * t + 1) * t / 2, ((t - 1) * t * t) / 2];
  const out = new Float32Array(w * h);
  const xs = Array.from({ length: w }, (_, x) => { const p = (x / w) * cx, i = Math.floor(p); return [i, cub(p - i)]; });
  for (let y = 0; y < h; y++) {
    const p = (y / h) * cy, j = Math.floor(p), wy = cub(p - j);
    const row = new Float32Array(cx + 3);
    for (let k = 0; k < 4; k++) for (let i = 0; i < cx + 3; i++) row[i] += wy[k] * g[Math.min(cy + 2, j + k) * (cx + 3) + i];
    for (let x = 0; x < w; x++) { const [i, wx] = xs[x]; out[y * w + x] = wx[0] * row[i] + wx[1] * row[i + 1] + wx[2] * row[i + 2] + wx[3] * (row[i + 3] ?? row[i + 2]); }
  }
  return out;
}
/** a gaussian blur of one plane of floats 0..1 (three box passes) */
function blur(src, w, h, sigma) {
  const a = Float32Array.from(src), b = new Float32Array(w * h);
  const r = Math.max(1, Math.round((Math.sqrt((12 * sigma * sigma) / 3 + 1) - 1) / 2)), n = 2 * r + 1;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) { let s = 0; for (let k = -r; k <= r; k++) s += a[y * w + clamp(k, 0, w - 1)]; for (let x = 0; x < w; x++) { b[y * w + x] = s / n; s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let k = -r; k <= r; k++) s += b[clamp(k, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / n; s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
  }
  return a;
}
function morph(m, w, h, r, grow) {
  const t = new Uint8Array(w * h), o = new Uint8Array(w * h), hit = grow ? 1 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 1 - hit; for (let k = -r; k <= r; k++) if (m[y * w + clamp(x + k, 0, w - 1)] === hit) { v = hit; break; } t[y * w + x] = v; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 1 - hit; for (let k = -r; k <= r; k++) if (t[clamp(y + k, 0, h - 1) * w + x] === hit) { v = hit; break; } o[y * w + x] = v; }
  return o;
}
const opened = (m, w, h, r) => morph(morph(m, w, h, r, false), w, h, r, true);
const closed = (m, w, h, r) => morph(morph(m, w, h, r, true), w, h, r, false);
/** a hole filled from its edge inwards with the colours round it, then smoothed */
function fill(rgb, hole, w, h) {
  const out = Float32Array.from(rgb), todo = Uint8Array.from(hole);
  let edge = [];
  for (let i = 0; i < w * h; i++) if (todo[i]) edge.push(i);
  const cells = edge.filter((i) => { const x = i % w, y = (i / w) | 0; return x > 0 && y > 0 && x < w - 1 && y < h - 1; });
  while (edge.length) {
    const next = [], done = [];
    for (const i of edge) {
      const x = i % w, y = (i / w) | 0; let n = 0, R = 0, G = 0, B = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= w || v >= h) continue; const j = v * w + u; if (todo[j]) continue; n++; R += out[j * 3]; G += out[j * 3 + 1]; B += out[j * 3 + 2]; }
      if (n) { out[i * 3] = R / n; out[i * 3 + 1] = G / n; out[i * 3 + 2] = B / n; done.push(i); } else next.push(i);
    }
    if (!done.length) break;
    for (const i of done) todo[i] = 0;
    edge = next;
  }
  for (let it = 0; it < 30; it++) for (const i of cells) for (let c = 0; c < 3; c++) out[i * 3 + c] = (out[(i - 1) * 3 + c] + out[(i + 1) * 3 + c] + out[(i - w) * 3 + c] + out[(i + w) * 3 + c]) / 4;
  return out;
}

// ---------------------------------------------------------------- the hand
async function hand() {
  const { data: px, info: { width: w, height: h } } = await sharp(here("../whiteboard/hand-src.png")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const N = w * h;
  // the white round the hand, reached from the edges
  const near = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const a = px[i * 3], b = px[i * 3 + 1], c = px[i * 3 + 2], lo = Math.min(a, b, c), hi = Math.max(a, b, c); near[i] = lo > 225 && hi - lo < 16 ? 1 : 0; }
  const bg = new Uint8Array(N), st = [];
  for (let x = 0; x < w; x++) st.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) st.push(y * w, y * w + w - 1);
  while (st.length) { const i = st.pop(); if (bg[i] || !near[i]) continue; bg[i] = 1; const x = i % w; if (x) st.push(i - 1); if (x < w - 1) st.push(i + 1); if (i >= w) st.push(i - w); if (i < N - w) st.push(i + w); }
  let a = opened(bg.map((v) => 1 - v), w, h, 1);
  { // the largest piece only
    const seen = new Int32Array(N); let best = 0, size = 0, id = 0;
    for (let s = 0; s < N; s++) if (a[s] && !seen[s]) { id++; let n = 0; const q = [s]; seen[s] = id; while (q.length) { const i = q.pop(); n++; const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < N && a[j] && !seen[j]) { seen[j] = id; q.push(j); } } if (n > size) { size = n; best = id; } }
    a = a.map((_, i) => (seen[i] === best ? 1 : 0));
  }
  const tip = [35, 33], L = Math.hypot(262, 297), d = [262 / L, 297 / L];
  const S = new Float32Array(N), Q = new Float32Array(N), HALF = new Float32Array(N), chroma = new Float32Array(N), light = new Float32Array(N);
  const lin = (v) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; }, f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  for (let i = 0; i < N; i++) {
    const x = i % w, y = (i / w) | 0;
    const s = (x - tip[0]) * d[0] + (y - tip[1]) * d[1];
    S[i] = s; Q[i] = (x - tip[0]) * -d[1] + (y - tip[1]) * d[0] + clamp((s - 60) / 240, 0, 1) * 2.6;
    HALF[i] = s < 10 ? 2 + s * 0.25 : s < 62 ? 4.5 + (s - 10) * 0.24 : 17 + (s - 62) * 0.0125;
    const r = lin(px[i * 3]), g = lin(px[i * 3 + 1]), b = lin(px[i * 3 + 2]);
    const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
    light[i] = 116 * Y - 16; chroma[i] = Math.hypot(500 * (X - Y), 200 * (Y - Z));
  }
  const skin = closed(opened(Uint8Array.from(chroma, (c, i) => (c > 13 && light[i] > 28 ? 1 : 0)), w, h, 2), w, h, 2);
  const END = 640;
  const al = Float32Array.from(a);
  // what is left of the marker: off the hand it goes, on the hand the skin round it is drawn over it
  const old = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (S[i] > -12 && S[i] < 70 && Math.abs(Q[i]) < 34 && !skin[i]) al[i] = 0;
    old[i] = S[i] >= 52 && S[i] < 415 && Math.abs(Q[i]) < 62 && (chroma[i] < 15 || light[i] < 24) && a[i] ? 1 : 0;
  }
  const hole = morph(opened(old, w, h, 1), w, h, 4, true);
  for (let i = 0; i < N; i++) {
    if (S[i] > 52 && S[i] < 415 && Math.abs(Q[i]) < HALF[i] + 3) hole[i] = 1;
    if ((S[i] < 118 && Q[i] < 4 && skin[i]) || !a[i]) hole[i] = 0;
  }
  const ip = fill(px, hole, w, h), g = blur(hole, w, h, 1.5);
  let out = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const dark = 1 - 0.38 * (S[i] > 60 && S[i] < 300 ? clamp(1 - (Math.abs(Q[i]) - HALF[i]) / 26, 0, 1) : 0);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = px[i * 3 + c] * (1 - g[i]) + ip[i * 3 + c] * dark * g[i];
  }
  // the stylus's shadow on the back of the hand
  const sh = blur(Float32Array.from(S, (s, i) => (s > 200 && s < END + 10 ? clamp(HALF[i] + 4 - Math.abs(Q[i] - 16), 0, 1) : 0)), w, h, 9);
  for (let i = 0; i < N; i++) { const k = 1 - sh[i] * 0.42 * clamp((S[i] - 190) / 120, 0, 1) * al[i]; out[i * 3] *= k; out[i * 3 + 1] *= k; out[i * 3 + 2] *= k; }
  // the skin's own colour pulled out to its edge, so no white rim shows on the wood
  const solid = morph(Uint8Array.from(al, (v) => (v > 0.98 ? 1 : 0)), w, h, 3, false);
  const under = blur(Float32Array.from(S, (s, i) => (s < 118 && Q[i] < 4 ? 1 - skin[i] : 1)), w, h, 1.1);
  const soft = blur(Float32Array.from(morph(Uint8Array.from(al, (v) => (v > 0.5 ? 1 : 0)), w, h, 1, false)), w, h, 1);
  const rim = Uint8Array.from(solid, (v, i) => (!v && (soft[i] > 0 || al[i] > 0) ? 1 : 0));
  // the ground beyond the rim must not bleed into it: the fill reads only solid skin
  const ring = morph(rim, w, h, 2, true).map((v, i) => (v && !solid[i] ? 1 : 0));
  out = fill(out, ring, w, h);
  const rgba = Buffer.alloc(N * 4);
  for (let i = 0; i < N; i++) {
    const s = S[i], q = Q[i], hf = HALF[i];
    let body = s > -1 && s <= END ? clamp(hf - Math.abs(q) + 0.5, 0, 1) : 0;
    if (s > END - 20 && s <= END) body = Math.min(body, clamp(Math.sqrt(Math.max(0, 1 - ((s - END + 20) / 20) ** 2)) * hf - Math.abs(q) + 0.5, 0, 1));
    const u = clamp(q / Math.max(hf, 1), -1, 1);
    let t = 0.965 - 0.05 * u - 0.42 * clamp(u - 0.15, 0, 1) ** 1.7 - 0.16 * clamp(-u - 0.55, 0, 1) ** 1.2 + 0.05 * Math.exp(-(((u + 0.35) / 0.2) ** 2));
    if (s < 14) t *= 0.93;
    for (const [c, k] of [[63, 0.22], [END - 60, 0.18]]) t *= 1 - k * Math.exp(-(((s - c) / 1.6) ** 2));
    const v = body * under[i];
    // the hand toned down to the room's light; the stylus a warm white
    const tone = [0.975, 0.955, 0.93], white = [246, 240, 232];
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = clamp(Math.round((out[i * 3 + c] * (1 - v) + white[c] * t * v) * tone[c]), 0, 255);
    rgba[i * 4 + 3] = Math.round(255 * Math.max(soft[i], v));
  }
  await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 90, alphaQuality: 95 }).toFile(here("hand.webp"));
}

// ---------------------------------------------------------------- the table and the tablet
/** the flat plan the camera looks down on, in the page's own units (src/lib/quote-video/ipad.tsx PLANE) */
const PW = 1060, PH = 1530, BZ = 30, TX = 190, TY = 300, w = PW + 2 * BZ + 2 * TX, h = PH + 2 * BZ + 2 * TY;
async function table() {
  const r = rngOf(11), out = new Float32Array(w * h * 3);
  const dark = [140, 96, 58], lite = [210, 168, 118], ph = 560;
  for (let y0 = -250, n = 0; y0 < h; y0 += ph, n++) {
    const a = Math.max(0, y0), b = Math.min(h, y0 + ph), hh = b - a;
    const n1 = noise(w, hh, 4, 3, r), n2 = noise(w, hh, 7, 8, r), n3 = noise(w, hh, 3, 3, r), waves = [[61, 0.1, 1.5], [23, 0.09, 2.2], [9.5, 0.06, 2]].map((q) => [...q, noise(w, hh, 3, 4, r)]);
    const grain = [[hh >> 1, 9, 0.035], [(hh / 3) | 0, 26, 0.03], [(hh / 5) | 0, 60, 0.025]].map(([cy, cx, k]) => [noise(w, hh, cx, cy, r), k]), tint = 0.05 * r();
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, v = y + n1[i] * 16 + n2[i] * 3.5;
      let g = 0.55 + 0.13 * n3[i] + tint;
      for (const [per, amp, ex, nz] of waves) g -= amp * (0.5 + 0.5 * Math.sin((v * 2 * Math.PI) / per + nz[i] * 1.3 + n)) ** ex;
      for (const [nz, k] of grain) g += k * nz[i];
      g = clamp(g, 0, 1);
      const e = Math.min(y, hh - 1 - y), k = 1.04 * (1 - 0.6 * Math.exp(-((e / 2) ** 2)) - 0.1 * Math.exp(-e / 9));
      for (let c = 0; c < 3; c++) out[((a + y) * w + x) * 3 + c] = (dark[c] * (1 - g) + lite[c] * g) * k;
    }
  }
  // the camera is on the tablet: the wood sits a touch out of focus
  for (let c = 0; c < 3; c++) { const p = blur(Float32Array.from({ length: w * h }, (_, i) => out[i * 3 + c]), w, h, 2.4); for (let i = 0; i < w * h; i++) out[i * 3 + c] = p[i]; }
  const rr = (x0, y0, x1, y1, rad) => { const m = new Float32Array(w * h); for (let y = Math.max(0, Math.floor(y0)); y < Math.min(h, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(w, x1); x++) { const dx = Math.max(x0 + rad - x, x - (x1 - rad), 0), dy = Math.max(y0 + rad - y, y - (y1 - rad), 0); m[y * w + x] = clamp(rad - Math.hypot(dx, dy) + 0.5, 0, 1); } return m; };
  const x0 = TX, y0 = TY, x1 = TX + PW + 2 * BZ, y1 = TY + PH + 2 * BZ;
  const metal = rr(x0 - 7, y0 - 7, x1 + 7, y1 + 7, 62), glass = rr(x0 - 1.5, y0 - 1.5, x1 + 1.5, y1 + 1.5, 57), screen = rr(x0 + BZ, y0 + BZ, x1 - BZ, y1 - BZ, 30);
  for (const [bl, off, k] of [[34, 18, 0.5], [9, 6, 0.45]]) {
    const moved = new Float32Array(w * h), dx = -Math.round(off * 0.6);
    for (let y = off; y < h; y++) for (let x = 0; x < w + dx; x++) moved[y * w + x] = metal[(y - off) * w + x - dx];
    const s = blur(moved, w, h, bl);
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] *= 1 - k * s[i];
  }
  const px = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const y = (i / w) | 0, x = i % w, m = 194 * (1 + 0.1 * (1 - (2 * y) / h)), cam = clamp(5 - Math.hypot(x - (x0 + x1) / 2, y - (y0 + 15)), 0, 1);
    for (let c = 0; c < 3; c++) {
      let v = out[i * 3 + c]; v = v * (1 - metal[i]) + m * metal[i]; v = v * (1 - glass[i]) + [23, 24, 26][c] * glass[i];
      v = v * (1 - cam) + [40, 44, 52][c] * cam; v = v * (1 - screen[i]) + 250 * screen[i];
      px[i * 3 + c] = clamp(Math.round(v), 0, 255);
    }
  }
  await sharp(px, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 88, chromaSubsampling: "4:4:4" }).toFile(here("table.jpg"));
}

/** the hand's shadow, blurred here once: a browser blurring it on every frame made a clip several times slower */
async function shadows() {
  const pad = 160, { width, height } = await sharp(here("hand.webp")).metadata();
  const alpha = await sharp(here("hand.webp")).ensureAlpha().extractChannel(3).extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  const sw = Math.round((width + 2 * pad) / 4), sh = Math.round((height + 2 * pad) / 4);
  for (const [name, sigma] of [["shadow-near.webp", 12 / 4], ["shadow-far.webp", 38 / 4]]) {
    const a = await sharp(alpha).resize(sw, sh, { fit: "fill" }).blur(sigma).extractChannel(0).raw().toBuffer(), px = Buffer.alloc(sw * sh * 4);
    for (let i = 0; i < a.length; i++) px[i * 4 + 3] = a[i];
    await sharp(px, { raw: { width: sw, height: sh, channels: 4 } }).webp({ quality: 90, alphaQuality: 100 }).toFile(here(name));
  }
}

await Promise.all([hand(), table()]);
await shadows();
console.log("hand.webp, its shadows and table.jpg written");
