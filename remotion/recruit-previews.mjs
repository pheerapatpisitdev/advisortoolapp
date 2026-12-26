/**
 * The stills on ทำคลิป's page (src/lib/recruit/clip.ts previewScenes): every angle, for each occupation and each
 * choice of คนในภาพ, in both looks, drawn by the clip's own composition into public/recruit/clip/<look>/<name>.webp.
 * A still's name comes from what is on it, so only the missing ones are drawn, and the ones nothing shows are removed.
 *
 *   node recruit-previews.mjs <drawings>   in remotion/, after `npm run prepare`
 *
 * <drawings>: a folder with arts.json ([{ id, w, h }]), art/<id>.png and strokes/<id>.json of the library's pictures.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderFrames, selectComposition } from "@remotion/renderer";
import esbuild from "esbuild";
import sharp from "sharp";
import webpack from "webpack";

const root = path.resolve(process.env.APP_ROOT ?? path.join(import.meta.dirname, "..")), drawings = path.resolve(process.argv[2] ?? "drawings");
const modules = path.join(import.meta.dirname, "node_modules"), work = mkdtempSync(path.join(tmpdir(), "recruit-previews-"));

const code = await esbuild.build({ stdin: { contents: `export * from "@/lib/recruit/clip"; export { QUESTIONS } from "@/lib/recruit/ticks"; export { REMOTION_DRAWING } from "@/lib/quote-video/remotion";`, resolveDir: root, loader: "ts" }, bundle: true, write: false, format: "esm", platform: "node", alias: { "@": path.join(root, "src") } });
writeFileSync(path.join(work, "clip.mjs"), code.outputFiles[0].text);
const C = await import(path.join(work, "clip.mjs"));
const jobs = C.QUESTIONS.find((q) => q.id === "job").options.map((o) => o.id);
const scenes = [...new Map(C.ANGLES.flatMap((a) => jobs.flatMap((j) => C.WHO.flatMap((w) => C.previewScenes(a.id, j, w.id).map((s) => [C.previewName(s), s]))))).entries()];

const assets = path.join(work, "public");
cpSync(path.resolve(process.env.PREPARED ?? path.join(root, "remotion/public")), assets, { recursive: true, dereference: true });
for (const d of ["art", "strokes"]) cpSync(path.join(drawings, d), path.join(assets, d), { recursive: true });
const board = JSON.parse(readFileSync(path.join(drawings, "arts.json"), "utf8")).map((a) => ({ id: a.id, kind: a.kind, w: a.w, h: a.h, fits: [], plans: [], url: `art/${a.id}.png`, strokesUrl: `strokes/${a.id}.json` }));

const serveUrl = await bundle({
  entryPoint: path.join(root, "remotion/src/index.ts"), outDir: path.join(work, "site"), publicDir: assets,
  webpackOverride: (c) => ({
    ...c,
    plugins: [...(c.plugins ?? []), new webpack.NormalModuleReplacementPlugin(/^node:/, (r) => { r.request = r.request.replace(/^node:/, ""); })],
    resolve: { ...c.resolve, modules: [modules, "node_modules"], alias: { ...c.resolve?.alias, "@": path.join(root, "src"), react: path.join(modules, "react"), "react-dom": path.join(modules, "react-dom"), "fs/promises$": path.join(root, "remotion/src/shims/fs.ts"), path$: path.join(root, "remotion/src/shims/path.ts") } },
  }),
});

const EVERY = 12, FPS = 30; // seconds a page is up: long enough for everything on it to be drawn, and the pen away
for (const look of ["board", "pad"]) {
  const dir = path.join(root, "public/recruit/clip", look), names = new Set(scenes.map(([n]) => `${n}.webp`));
  mkdirSync(dir, { recursive: true });
  for (const f of readdirSync(dir)) if (f.endsWith(".webp") && !names.has(f)) rmSync(path.join(dir, f));
  const need = scenes.filter(([n]) => !existsSync(path.join(dir, `${n}.webp`)));
  if (!need.length) continue;
  const inputProps = {
    composition: "RecruitClip", drawing: C.REMOTION_DRAWING, look, board, total: need.length * EVERY, audio: "",
    contact: { name: "ชื่อของคุณ", phone: "เบอร์ของคุณ", line: "ของคุณ" },
    scenes: need.map(([, scene], i) => ({ scene, start: i * EVERY, at: [0, 1, 2, 3, 4, 5].map((n) => i * EVERY + 0.4 + n * 1.2) })),
  };
  const composition = await selectComposition({ serveUrl, id: "RecruitClip", inputProps });
  const saves = [];
  await renderFrames({
    composition, serveUrl, inputProps, imageFormat: "png", scale: 1 / 3, concurrency: 3, outputDir: null, muted: true,
    everyNthFrame: EVERY * FPS, frameRange: [(EVERY - 1) * FPS, need.length * EVERY * FPS - 1],
    onStart: () => {}, onFrameUpdate: () => {},
    onFrameBuffer: (buf, frame) => { saves.push(sharp(buf).webp({ quality: 82 }).toFile(path.join(dir, `${need[Math.floor(frame / (EVERY * FPS))][0]}.webp`))); },
  });
  await Promise.all(saves);
  console.log(look, saves.length, "drawn");
}
rmSync(work, { recursive: true });
