import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "vitest";
import { LIBRARY } from "@/lib/quote-video/whiteboard-library";
import type { WbArt } from "@/lib/quote-video/whiteboard";
import type { VideoInput } from "@/lib/quote-video/script";

/**
 * ไวท์บอร์ด samples (owner, 2026-12-21: บำนาญ 95, Life Protect, iShield), made as the app makes a clip
 * (quotePartsFor on an input that asks for art "whiteboard"), the storyboard the seeded random one (no AI: no key is
 * loaded), the pictures the library's own (art/, strokes/) copied into the bundle, the voice the Mac's Narisa.
 * Free. Writes remotion/public/props/wb-<name>.json and audio/wb-<name>.wav:
 *   WB_SAMPLE=1 npx vitest run --config remotion/whiteboard/vitest.config.ts
 *   (ART=ipad: the same samples written on the tablet, ip-<name>; PADS=lifeprotect:quote,pension:life:dark picks the
 *   plans and the page each is written on, ip-lifeprotect-quote, ip-pension-life-dark)
 *   then (in remotion/) npm run bundle && THEME=wb-pension OUT=$PWD/out/wb-pension.mp4 node render.mjs
 */
const HERE = __dirname;
const PUB = join(HERE, "..", "public");
const OUT = join(HERE, "..", "out");
const CONTACT = { name: "ภีรพัฒน์ ตัวอย่าง", phone: "081-234-5678", line: "@unitclub" };

function narisa(vdir: string, script: { voice: string }[]): Buffer[] {
  mkdirSync(vdir, { recursive: true });
  return script.map((s, i) => {
    const pcm = join(vdir, `${i}.pcm`);
    if (!existsSync(pcm) || readFileSync(join(vdir, `${i}.txt`), "utf8") !== s.voice) {
      execFileSync("say", ["-v", "Narisa", "-o", join(vdir, `${i}.aiff`), s.voice]);
      execFileSync("/opt/homebrew/bin/ffmpeg", ["-y", "-loglevel", "error", "-i", join(vdir, `${i}.aiff`), "-ar", "24000", "-ac", "1", "-f", "s16le", pcm]);
      writeFileSync(join(vdir, `${i}.txt`), s.voice);
    }
    return readFileSync(pcm);
  });
}

const ART = process.env.ART === "ipad" ? "ipad" : "whiteboard", TAG = ART === "ipad" ? "ip" : "wb";
const SAMPLES: [string, VideoInput][] = [
  ["pension", { product: "PENSION", age: 35, sex: "M", annuityAge: 60, pay: "untilAnnuity", sumAssured: 1_000_000, style: "classic", size: "portrait", art: "whiteboard" } as VideoInput],
  ["lifeprotect", { product: "LIFEPROTECT", variant: "WLF19H", age: 35, sex: "M", sumAssured: 1_000_000, style: "classic", size: "portrait", art: "whiteboard" } as VideoInput],
  ["ishield", { product: "ISHIELD", variant: "WLCI10", age: 35, sex: "F", sumAssured: 1_000_000, style: "classic", size: "portrait", art: "whiteboard" } as VideoInput],
];
const MORE: [string, VideoInput][] = [
  ["ihealthy", { product: "IHEALTHY", age: 35, sex: "M", plan: "GOLD", compare: [], style: "classic", size: "portrait", art: "whiteboard" } as unknown as VideoInput],
];
const PICKED: [string, VideoInput][] = process.env.PADS
  ? process.env.PADS.split(",").map((x) => {
      const [name, pad, dark] = x.split(":"), base = [...SAMPLES, ...MORE].find(([n]) => n === name);
      if (!base) throw new Error(`no sample ${name}`);
      return [[name, pad, dark].filter(Boolean).join("-"), { ...base[1], ...(pad && pad !== "book" ? { pad } : {}), ...(dark ? { padDark: true } : {}) } as VideoInput];
    })
  : SAMPLES;

it("prepares the whiteboard samples", async () => {
  if (process.env.WB_SAMPLE !== "1") return;
  const { quotePartsFor } = await import("@/lib/quote-video/make");
  const { mixNarration, pcmSeconds } = await import("@/lib/quote-video/job");
  const { quoteVideoFacts, quoteVideoScript } = await import("@/lib/quote-video/script");
  const { clipLength } = await import("@/lib/quote-video/timeline");
  const { REMOTION_DRAWING } = await import("@/lib/quote-video/remotion");
  const { directStick } = await import("@/lib/quote-video/stick-director");
  for (const d of ["audio", "props", "whiteboard/art", "whiteboard/strokes"]) mkdirSync(join(PUB, d), { recursive: true });
  // the hands and the library, as the bundle carries them for a sample
  for (const ink of ["black", "blue", "red"]) copyFileSync(join(HERE, `hand-${ink}.png`), join(PUB, "whiteboard", `hand-${ink}.png`));
  mkdirSync(join(PUB, "ipad"), { recursive: true });
  for (const f of ["table.jpg", "hand.webp", "shadow-near.webp", "shadow-far.webp"]) copyFileSync(join(HERE, "../ipad", f), join(PUB, "ipad", f));
  copyFileSync(join(HERE, "pen.mp3"), join(PUB, "whiteboard", "pen.mp3"));
  const board: WbArt[] = [];
  for (const f of (existsSync(join(HERE, "art")) ? readdirSync(join(HERE, "art")) : []).filter((x) => x.endsWith(".png"))) {
    const id = f.replace(/\.png$/, "");
    const meta = LIBRARY.find((a) => a.id === id);
    if (!meta) continue;
    copyFileSync(join(HERE, "art", f), join(PUB, "whiteboard/art", f));
    copyFileSync(join(HERE, "strokes", `${id}.json`), join(PUB, "whiteboard/strokes", `${id}.json`));
    const { w, h } = JSON.parse(readFileSync(join(HERE, "strokes", `${id}.json`), "utf8")) as { w: number; h: number };
    board.push({ id, kind: meta.kind, fits: meta.fits, plans: meta.plans ?? [], w, h, url: `whiteboard/art/${f}`, strokesUrl: `whiteboard/strokes/${id}.json` });
  }
  // every storyboard is made before any key is loaded: the seeded random one, never the paid one
  const made = new Map<string, Awaited<ReturnType<typeof directStick>>["story"]>();
  for (const [name, asked] of PICKED) {
    const facts = quoteVideoFacts({ ...asked, art: ART } as VideoInput, new Date("2026-12-21T12:00:00+07:00"));
    if (!facts) throw new Error(`${name}: no facts for this input`);
    made.set(name, (await directStick(facts, quoteVideoScript(facts, "", "F", "full", {}), 0, undefined, 1234)).story);
  }
  // WB_LIVE=1: the live library as a clip gets it (whiteboard-store.ts clipLibrary: signed links to the bucket)
  let live: WbArt[] | undefined;
  if (process.env.WB_LIVE === "1") {
    process.loadEnvFile(existsSync(".env.local") ? ".env.local" : "../Advisortoolapp/.env.local");
    live = await (await import("@/lib/quote-video/whiteboard-store")).clipLibrary();
    console.log(`live library: ${live.length} pictures`);
  }
  for (const [name, asked] of PICKED) {
    const input = { ...asked, art: ART } as VideoInput;
    const facts = quoteVideoFacts(input, new Date("2026-12-21T12:00:00+07:00"));
    if (!facts) throw new Error(`${name}: no facts for this input`);
    const script = quoteVideoScript(facts, "", "F", "full", {});
    const pcms = narisa(join(OUT, `voice-wb-${name.split("-")[0]}`), script);
    const secs = pcms.map((p) => pcmSeconds(p));
    const story = made.get(name)!;
    const parts = quotePartsFor({ input: { ...input, stickStory: story } as VideoInput, customer_name: "" }, CONTACT, secs);
    const total = clipLength(parts.plans);
    writeFileSync(join(PUB, `audio/${TAG}-${name}.wav`), mixNarration(pcms.map((pcm, i) => ({ pcm, at: parts.plans[i].voiceAt })), total, 24000));
    const { layers, ...drawn } = parts.classic$!;
    if (drawn.art !== ART) throw new Error(`${name}: drawn as ${drawn.art ?? "the card"}`);
    writeFileSync(join(PUB, `props/${TAG}-${name}.json`), JSON.stringify({
      composition: "ClassicClip", drawing: REMOTION_DRAWING, ...drawn, board: live ?? board, total, audio: `audio/${TAG}-${name}.wav`,
      scenes: parts.plans.map((p, i) => ({ key: p.key, voice: parts.script[i].voice, voiceSec: secs[i], start: p.start, dur: p.dur, frames: p.frames, ...(layers[i] ? { layer: layers[i] } : {}) })),
    }));
    console.log(`${TAG}-${name}: ${total.toFixed(1)} s, ${board.length} pictures in the library, ${story.scenes.reduce((n, x) => n + x.length, 0)} shots`);
  }
});
