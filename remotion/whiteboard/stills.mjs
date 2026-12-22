// a sample's frames at a few times, from the built bundle, to look at before a whole render:
//   (in remotion/) node whiteboard/stills.mjs wb-pension 2,6,12 /tmp/wb
import { renderStill, selectComposition } from "@remotion/renderer";
import { readFileSync, mkdirSync } from "node:fs";

const [theme = "wb-pension", times = "2,6,12", dir = "/tmp/wb"] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const serveUrl = new URL("../build", import.meta.url).pathname;
const inputProps = JSON.parse(readFileSync(new URL(`../build/public/props/${theme}.json`, import.meta.url), "utf8"));
const composition = await selectComposition({ serveUrl, id: inputProps.composition, inputProps });
for (const t of times.split(",").map(Number)) {
  const frame = Math.min(composition.durationInFrames - 1, Math.round(t * composition.fps));
  await renderStill({ composition, serveUrl, inputProps, frame, output: `${dir}/${theme}-${t}.jpg`, imageFormat: "jpeg", jpegQuality: 80, scale: 0.5 });
  console.log(`${dir}/${theme}-${t}.jpg`);
}
