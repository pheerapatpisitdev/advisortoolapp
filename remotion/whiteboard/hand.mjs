// ไวท์บอร์ด's drawing hand (owner, 2026-12-21: "ไอตัวที่เป็นปากกาหรือมือวาดเนี่ยอาจจะให้ดูแบบสมจริงนิดหนึ่ง", then "ยังมีเงาดำ"):
// the AI-drawn photo hand (hand-src.png, white marker with a black cap, no shadow) cut from its white background,
// once per ink, its marker's dark parts tinted to the ink it writes in, so the pen is the colour of the line
// (VideoScribe and Doodly switch pens by colour). Writes hand-black.png, hand-blue.png, hand-red.png. Free.
//   node remotion/whiteboard/hand.mjs
import sharp from "sharp";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
// where the pen's tip and the marker's cap end sit in hand-src.png, and the marker's half width (measured by eye)
export const HAND = { tip: [35, 33], cap: [305, 335], halfWidth: 26 };
const INKS = { black: [30, 30, 34], blue: [27, 79, 191], red: [200, 36, 36] };

const { data, info } = await sharp(join(HERE, "hand-src.png")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const [ax, ay] = HAND.tip, [bx, by] = HAND.cap;
const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
/** inside the marker: along its length from the tip, across within its half width (narrower at the nib) */
const onMarker = (x, y) => {
  const t = (x - ax) * ux + (y - ay) * uy, w = Math.abs(-(x - ax) * uy + (y - ay) * ux);
  return t >= -2 && t <= L && w <= (t < 30 ? HAND.halfWidth * 0.55 : HAND.halfWidth);
};
const px = (i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
const isBg = (i) => { const [r, g, b] = px(i); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx - mn < 20 && mn > 225; };
const greyish = (i) => { const [r, g, b] = px(i); return Math.max(r, g, b) - Math.min(r, g, b) < 30 && Math.min(r, g, b) > 200; };

// the background: flood from the edges over near-white, never into the marker (its body is white too)
const bg = new Uint8Array(W * H);
const st = [];
for (let x = 0; x < W; x++) st.push(x, (H - 1) * W + x);
for (let y = 0; y < H; y++) st.push(y * W, y * W + W - 1);
while (st.length) {
  const i = st.pop(); const x = i % W, y = (i / W) | 0;
  if (bg[i] || !isBg(i) || onMarker(x, y)) continue;
  bg[i] = 1;
  if (x > 0) st.push(i - 1); if (x < W - 1) st.push(i + 1); if (y > 0) st.push(i - W); if (y < H - 1) st.push(i + W);
}
// the light grey rim the photo left round the hand, eaten three pixels in
for (let pass = 0; pass < 3; pass++) {
  const add = [];
  for (let i = W; i < W * H - W; i++) if (!bg[i] && !onMarker(i % W, (i / W) | 0) && greyish(i) && (bg[i - 1] || bg[i + 1] || bg[i - W] || bg[i + W])) add.push(i);
  for (const i of add) bg[i] = 1;
}

for (const [name, ink] of Object.entries(INKS)) {
  const out = Buffer.from(data);
  for (let i = 0; i < W * H; i++) {
    if (bg[i]) { out[i * 4 + 3] = 0; continue; }
    if (!bg[i] && (bg[i - 1] || bg[i + 1] || bg[i - W] || bg[i + W])) out[i * 4 + 3] = 150; // a soft edge
    const x = i % W, y = (i / W) | 0;
    const [r, g, b] = px(i);
    const lum = (r + g + b) / 3;
    // the cap and the nib: dark grey to the ink, keeping their light and shade
    if (onMarker(x, y) && lum < 110 && Math.max(r, g, b) - Math.min(r, g, b) < 40) {
      const k = 0.35 + (lum / 110) * 0.65;
      out[i * 4] = Math.round(ink[0] * k); out[i * 4 + 1] = Math.round(ink[1] * k); out[i * 4 + 2] = Math.round(ink[2] * k);
    }
  }
  // 800 wide: the hand is drawn at that size (whiteboard.tsx HAND), and a smaller file renders faster
  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).resize({ width: 800 }).png().toFile(join(HERE, `hand-${name}.png`));
  console.log(`hand-${name}.png ${W}x${H}`);
}
