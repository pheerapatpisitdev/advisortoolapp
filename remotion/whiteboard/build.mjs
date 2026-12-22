// คลังรูปไวท์บอร์ด (owner, 2026-12-21): turns the AI's raw pictures (raw/<id>.png, raw/sheet-<name>.png) into the
// library the renderer reads: art/<id>.png (white background, trimmed, at most 1024 px) and strokes/<id>.json (the
// pen's path, outline first). Free: no AI, no network. Run from the repo root: node remotion/whiteboard/build.mjs
import sharp from "sharp";
import { mkdirSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const RAW = join(HERE, "raw"), ART = join(HERE, "art"), STROKES = join(HERE, "strokes");
for (const d of [ART, STROKES]) mkdirSync(d, { recursive: true });
const MAX = 1024;

/** near-white to white, the ink kept: the board shows through every gap */
async function clean(input) {
  const { data, info } = await sharp(input).flatten({ background: "#fff" }).greyscale().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i++) data[i] = data[i] > 205 ? 255 : data[i];
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 1 } });
}

async function save(id, img) {
  const trimmed = await img.png().toBuffer();
  const buf = await sharp(trimmed).trim({ background: "#ffffff", threshold: 10 }).extend({ top: 12, bottom: 12, left: 12, right: 12, background: "#ffffff" })
    .resize({ width: MAX, height: MAX, fit: "inside", withoutEnlargement: true }).png().toBuffer();
  await sharp(buf).toFile(join(ART, `${id}.png`));
  const { data, info } = await sharp(buf).greyscale().raw().toBuffer({ resolveWithObject: true });
  const strokes = trace(data, info.width, info.height);
  writeFileSync(join(STROKES, `${id}.json`), JSON.stringify({ w: info.width, h: info.height, strokes }));
  return strokes.length;
}

/** Zhang–Suen thinning: each line one pixel wide, so the pen follows its middle */
function thin(b, W, H) {
  const at = (x, y) => b[y * W + x];
  for (let ch = true; ch;) {
    ch = false;
    for (const step of [0, 1]) {
      const del = [];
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

/** the pen's strokes: long contours first (the outline, as Doodly draws), then the details, each run from the nearest end */
function trace(grey, W, H) {
  const b = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) b[i] = grey[i] < 150 ? 1 : 0;
  thin(b, W, H);
  const NB = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const nb = (x, y) => NB.map(([a, c]) => [x + a, y + c]).filter(([u, v]) => u >= 0 && v >= 0 && u < W && v < H && b[v * W + u]);
  const used = new Uint8Array(W * H);
  const walk = (x, y) => {
    const p = [[x, y]]; used[y * W + x] = 1; let cx = x, cy = y;
    for (;;) {
      const n = nb(cx, cy).filter(([u, v]) => !used[v * W + u]);
      if (!n.length) break;
      if (p.length > 1) { const dx = cx - p[p.length - 2][0], dy = cy - p[p.length - 2][1]; n.sort((A, B) => ((B[0] - cx) * dx + (B[1] - cy) * dy) - ((A[0] - cx) * dx + (A[1] - cy) * dy)); }
      [cx, cy] = n[0]; used[cy * W + cx] = 1; p.push([cx, cy]);
    }
    return p;
  };
  const raw = [], ends = [], rest = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (b[y * W + x]) (nb(x, y).length === 1 ? ends : rest).push([x, y]);
  for (const [x, y] of ends) if (!used[y * W + x]) { const s = walk(x, y); if (s.length >= 6) raw.push(s); }
  for (const [x, y] of rest) if (!used[y * W + x]) { const s = walk(x, y); if (s.length >= 10) raw.push(s); }
  // every third point: small files, the same line
  const all = raw.map((s) => { const r = s.filter((_, i) => i % 3 === 0); r.push(s[s.length - 1]); return r; });
  const chain = (list) => {
    const out = [], left = new Set(list.map((_, i) => i));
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
  };
  const LONG = 20; // points after keeping every third: about 60 px of line
  return [...chain(all.filter((s) => s.length >= LONG)), ...chain(all.filter((s) => s.length < LONG))];
}

/** a props sheet cut into its six cells (3 by 2), each trimmed to its own object */
async function cutSheet(file, ids) {
  const meta = await sharp(file).metadata();
  const cw = Math.floor(meta.width / 3), chh = Math.floor(meta.height / 2);
  for (let cell = 0; cell < ids.length; cell++) {
    const left = (cell % 3) * cw, top = Math.floor(cell / 3) * chh;
    const part = await sharp(file).extract({ left, top, width: cw, height: chh }).png().toBuffer();
    const n = await save(ids[cell], await clean(part));
    console.log(`${ids[cell]}: ${n} strokes`);
  }
}

// a sheet's cells, in order: written by the drawing step (sheets.json), so this file needs no TypeScript
const SHEETS = existsSync(join(HERE, "sheets.json")) ? JSON.parse((await import("node:fs")).readFileSync(join(HERE, "sheets.json"), "utf8")) : {};
if (!existsSync(RAW)) { console.log("no raw/ pictures yet"); process.exit(0); }
const only = process.argv.slice(2);
for (const f of readdirSync(RAW).filter((x) => x.endsWith(".png"))) {
  const id = f.replace(/\.png$/, "");
  if (only.length && !only.includes(id)) continue;
  if (id.startsWith("sheet-")) {
    const ids = SHEETS[id.slice(6)];
    if (!ids) { console.log(`${id}: no cell list in sheets.json, skipped`); continue; }
    await cutSheet(join(RAW, f), ids);
  } else {
    console.log(`${id}: ${await save(id, await clean(join(RAW, f)))} strokes`);
  }
}
