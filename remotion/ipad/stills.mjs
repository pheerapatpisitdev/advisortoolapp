// Stills of a sample clip from the built bundle, side by side on one sheet, to look at every page before a render:
//   (in remotion/) THEME=ip-pension AT=2,5,8 OUT=/tmp/sheet.jpg node ipad/stills.mjs      EVERY=4 for one every 4 s
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { readFileSync } from "node:fs";
import sharp from "sharp";

const serveUrl = new URL("../build", import.meta.url).pathname, theme = process.env.THEME;
const inputProps = JSON.parse(readFileSync(new URL(`../build/public/props/${theme}.json`, import.meta.url), "utf8"));
const W = Number(process.env.W || 360), COLS = Number(process.env.COLS || 5);
const browser = await openBrowser("chrome");
const composition = await selectComposition({ serveUrl, id: inputProps.composition, inputProps, puppeteerInstance: browser });
const every = Number(process.env.EVERY || 0), from = Number(process.env.FROM || 0);
const times = every ? Array.from({ length: Math.ceil((inputProps.total - from) / every) }, (_, i) => from + (i + 0.9) * every).filter((t) => t < inputProps.total) : (process.env.AT || "3").split(",").map(Number);
const shots = [];
const queue = times.map((t, i) => [t, i]);
await Promise.all([0, 1, 2].map(async () => {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const { buffer } = await renderStill({ composition, serveUrl, inputProps, frame: Math.min(composition.durationInFrames - 1, Math.round(job[0] * composition.fps)), imageFormat: "jpeg", jpegQuality: 92, puppeteerInstance: browser, output: null });
    shots[job[1]] = await sharp(buffer).resize(W).toBuffer();
  }
}));
await browser.close({ silent: true });
const h = Math.round((W * 1920) / 1080), rows = Math.ceil(shots.length / COLS);
await sharp({ create: { width: Math.min(COLS, shots.length) * (W + 6), height: rows * (h + 6), channels: 3, background: "#222" } })
  .composite(shots.map((input, i) => ({ input, left: (i % COLS) * (W + 6), top: Math.floor(i / COLS) * (h + 6) }))).jpeg({ quality: 86 }).toFile(process.env.OUT || "/tmp/sheet.jpg");
console.log(theme, times.map((t) => t.toFixed(1)).join(" "));
