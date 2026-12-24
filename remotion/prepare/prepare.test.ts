import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { it } from "vitest";
import type { PromptStoryInput } from "@/lib/prompt-story/types";
import type { VideoInput } from "@/lib/quote-video/script";

/**
 * The Remotion trial's prepare step (owner, 2026-10-17: "ย้ายทั้งหมดเลย"). Everything the clip shows
 * comes from the app's own functions, here in Node: the quote's facts, the spoken lines, each
 * scene's start and length (quotePartsFor's plans), the narration laid out (job.ts). They are
 * written as each theme's inputProps for the Remotion composition, which draws the frames with
 * motion.tsx and themes.tsx themselves.
 *
 * The voice is the Mac's Narisa; no paid call is made and no database is read. (The OLD=1
 * comparison with the satori engine went with it, 2026-10-20.)
 *
 *   npx vitest run --config remotion/prepare/vitest.config.ts       (THEMES=navy,paper,cinematic)
 *
 * IHEALTHY=th:paper,zh:navy,ru:paper,my:navy writes iHealthy clips instead (props/ih-<lang>.json),
 * each language in the theme named, with the Chinese, Russian or Burmese face cut down by the app's
 * own googleFontSubset, as make.ts sends it. The Mac has no Burmese voice: those lines are silence of
 * about the length they would take. ALL4=annual makes them วิดีโอเทียบ 4 แผน clips instead.
 */

const ROOT = join(__dirname, "..");
const PUB = join(ROOT, "public");
const OUT = join(ROOT, "out");
const APP = join(ROOT, "..");

const TODAY = new Date("2026-10-17T12:00:00+07:00");
const CONTACT = { name: "ภีรพัฒน์ ตัวอย่าง", phone: "081-234-5678", line: "@unitclub" };
const THEMES = (process.env.THEMES ?? "navy,paper,cinematic").split(",") as NonNullable<VideoInput["theme"]>[];

/** a Google font's whole face (OFL), saved once: Google gives a plain TrueType file to a client that names no browser */
async function googleFont(family: string, weight: number, file: string) {
  if (existsSync(file)) return;
  const css = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}`).then((r) => r.text());
  const url = /url\(([^)]+\.ttf)\)/.exec(css)?.[1];
  if (!url) throw new Error(`${family} ${weight}: no TrueType file`);
  writeFileSync(file, Buffer.from(await fetch(url).then((r) => r.arrayBuffer())));
}

it.skipIf(Boolean(process.env.IHEALTHY))("prepares the Remotion props and assets", async () => {
  const { quoteVideoFacts, quoteVideoScript } = await import("@/lib/quote-video/script");
  const { quotePartsFor } = await import("@/lib/quote-video/make");
  const { mixNarration, pcmSeconds } = await import("@/lib/quote-video/job");
  const { clipLength } = await import("@/lib/quote-video/timeline");
  const { clipProps } = await import("@/lib/quote-video/remotion");

  for (const d of ["fonts", "collage", "story/faces", "audio", "props", "video", "fx"]) mkdirSync(join(PUB, d), { recursive: true });
  mkdirSync(OUT, { recursive: true });
  // the fonts: Plex as the cards have it, Mali (วาดมือบนกระดาษ) and Sriracha (pen notes) from Google
  for (const w of ["Regular", "SemiBold"]) copyFileSync(join(APP, `src/app/api/card/IBMPlexSansThai-${w}.ttf`), join(PUB, `fonts/IBMPlexSansThai-${w}.ttf`));
  await googleFont("Mali", 400, join(PUB, "fonts/Mali-400.ttf"));
  await googleFont("Mali", 600, join(PUB, "fonts/Mali-600.ttf"));
  // มือเขียนบน iPad's pen (IpadClip.tsx MaliPen)
  await googleFont("Mali", 500, join(PUB, "fonts/Mali-500.ttf"));
  await googleFont("Sriracha", 400, join(PUB, "fonts/Sriracha-400.ttf"));
  // สูตรคลิป Motion (recipes-draw.tsx): เปิดด้วยคำถาม's Kanit and เส้นชีวิต's Trirong, at the weights their frames use
  for (const wt of [500, 800, 900]) await googleFont("Kanit", wt, join(PUB, `fonts/Kanit-${wt}.ttf`));
  for (const wt of [400, 600, 700]) await googleFont("Trirong", wt, join(PUB, `fonts/Trirong-${wt}.ttf`));
  // โมชันกราฟิก (prompt-story design "motion"): Prompt at the weights the look draws in (Clip.tsx FONTS)
  for (const wt of [400, 600, 800]) await googleFont("Prompt", wt, join(PUB, `fonts/Prompt-${wt}.ttf`));
  // the symbols satori draws from Noto Sans Symbols 2 (draw-png.ts FALLBACK): ☐ ✓ ✗ (Clip.tsx SYMBOLS)
  await googleFont("Noto Sans Symbols 2", 400, join(PUB, "fonts/NotoSansSymbols2-400.ttf"));
  copyFileSync(join(APP, "public/collage/paper-light.jpg"), join(PUB, "collage/paper-light.jpg"));
  // แชทถาม-ตอบ's ติ๊ง as a customer's message comes in (chat.tsx)
  copyFileSync(join(APP, "public/video/ding.wav"), join(PUB, "video/ding.wav"));
  // ลูกเล่นคลิปใหม่'s music and sound effects (src/lib/quote-video/fx.ts), kept in remotion/sounds
  for (const f of readdirSync(join(ROOT, "sounds"))) copyFileSync(join(ROOT, "sounds", f), join(PUB, "fx", f));
  // ไวท์บอร์ด's drawing hand, one per ink (remotion/whiteboard/hand.mjs)
  mkdirSync(join(PUB, "whiteboard"), { recursive: true });
  for (const ink of ["black", "blue", "red"]) copyFileSync(join(ROOT, "whiteboard", `hand-${ink}.png`), join(PUB, "whiteboard", `hand-${ink}.png`));
  // มือเขียนบน iPad's table and hand (remotion/ipad/scene.mjs)
  mkdirSync(join(PUB, "ipad"), { recursive: true });
  for (const f of ["table.jpg", "hand.webp", "shadow-near.webp", "shadow-far.webp"]) copyFileSync(join(ROOT, "ipad", f), join(PUB, "ipad", f));
  // and its marker's sound on the board (remotion/whiteboard/pen.mp3, made with ffmpeg from filtered noise)
  copyFileSync(join(ROOT, "whiteboard", "pen.mp3"), join(PUB, "whiteboard", "pen.mp3"));

  // every cartoon face: วาดมือบนกระดาษ's opening picks the insured's, their partner's and a child's by sex
  for (const f of readdirSync(join(APP, "public/story/faces"))) copyFileSync(join(APP, "public/story/faces", f), join(PUB, "story/faces", f));
  const sex = "M" as const;

  const inputOf = (theme: NonNullable<VideoInput["theme"]>): VideoInput => ({ product: "LIFEPROTECT", variant: "WLF19H", age: 35, sex, sumAssured: 1_000_000, style: "motion", theme, size: "portrait" });
  const facts = quoteVideoFacts(inputOf("navy"), TODAY)!;
  const script = quoteVideoScript(facts, "", "F", "full", {});

  const pcms = narisa(join(OUT, "voice"), script);
  const secs = pcms.map((p) => pcmSeconds(p, 24000));
  console.log(script.map((s, i) => `${s.key} ${secs[i].toFixed(1)}s: ${s.voice}`).join("\n"));

  const report: Record<string, unknown> = {};
  for (const theme of THEMES) {
    const input = inputOf(theme);
    const row = { input, customer_name: "" };
    const parts = quotePartsFor(row, CONTACT, secs);
    const total = clipLength(parts.plans);
    writeFileSync(join(PUB, `audio/${theme}.wav`), mixNarration(pcms.map((pcm, i) => ({ pcm, at: parts.plans[i].voiceAt })), total, 24000));

    // the props as the app makes them (make.ts cutWithRemotion), with files here in place of its links
    const props = clipProps(parts.motion$!, parts.plans as never, script, secs, total, `audio/${theme}.wav`);
    writeFileSync(join(PUB, `props/${theme}.json`), JSON.stringify(props));
    report[theme] = { total, frames: parts.plans.reduce((n, p) => n + p.frames.length, 0) };

  }
  writeFileSync(join(OUT, "prepare-props.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
});

/**
 * Only a Mac has `say`. On GitHub's Linux (.github/workflows/remotion-job.yml) each line is silence of its length:
 * the samples are for the smoke renders, which need a clip's timing, and no real clip takes its voice from here.
 */
const MAC = process.platform === "darwin";
const silence = (line: string) => Buffer.alloc(Math.round(Math.max(2, [...line].length * 0.07) * 24000) * 2);

/** the voice: the Mac's Narisa, 24 kHz 16-bit mono as Gemini gives it, a line a file in `vdir`; kept while the line is the same */
function narisa(vdir: string, script: { voice: string }[]): Buffer[] {
  mkdirSync(vdir, { recursive: true });
  return script.map((s, i) => {
    const pcm = join(vdir, `${i}.pcm`);
    if (!existsSync(pcm) || readFileSync(join(vdir, `${i}.txt`), "utf8") !== s.voice) {
      if (MAC) {
        execFileSync("say", ["-v", "Narisa", "-o", join(vdir, `${i}.aiff`), s.voice]);
        execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", join(vdir, `${i}.aiff`), "-ar", "24000", "-ac", "1", "-f", "s16le", pcm]);
      } else writeFileSync(pcm, silence(s.voice));
      writeFileSync(join(vdir, `${i}.txt`), s.voice);
    }
    return readFileSync(pcm);
  });
}

/** the Mac's voice for a language, 24 kHz 16-bit mono; null where it has none */
const SAY: Record<string, string | null> = { th: "Narisa", en: "Samantha", zh: "Tingting", ru: "Milena", my: null, fr: "Thomas", de: "Anna" };

it.runIf(Boolean(process.env.IHEALTHY))("prepares iHealthy props in each language, with its script face", async () => {
  const { quoteVideoFacts, quoteVideoScript } = await import("@/lib/quote-video/script");
  const { quotePartsFor } = await import("@/lib/quote-video/make");
  const { mixNarration, pcmSeconds } = await import("@/lib/quote-video/job");
  const { clipLength } = await import("@/lib/quote-video/timeline");
  const { clipProps } = await import("@/lib/quote-video/remotion");
  const { googleFontSubset } = await import("@/lib/google-font");
  for (const d of ["fonts", "audio", "props"]) mkdirSync(join(PUB, d), { recursive: true });

  const report: Record<string, unknown> = {};
  for (const pair of process.env.IHEALTHY!.split(",")) {
    const [lang, theme = "navy"] = pair.split(":") as ["th" | "zh" | "ru" | "my" | "fr" | "de", "navy"];
    // ALL4=annual|semi|monthly: วิดีโอเทียบ 4 แผน (ihealthy-all-plans.ts) for a woman of 35 instead
    const all4 = process.env.ALL4 as "annual" | "semi" | "monthly" | undefined;
    const input = all4 ? {
      product: "IHEALTHY" as const, age: 35, sex: "F" as const, plan: "GOLD", compare: [], allPlans: all4,
      style: "motion" as const, theme, size: "portrait" as const, length: "full" as const, narrator: "F" as const,
      ...(lang !== "th" ? { lang } : {}),
    } : {
      product: "IHEALTHY" as const, age: 40, sex: "F" as const, plan: "BRONZE", compare: ["SILVER", "GOLD"],
      setup: "base=WLF99H&sa=150000&area=&cover=&r=MEB%3A1000&r=DCI%3A%3A200000",
      style: "motion" as const, theme, size: "portrait" as const, length: "full" as const, narrator: "F" as const,
      ...(lang !== "th" ? { lang } : {}),
    };
    const facts = quoteVideoFacts(input as never, TODAY)!;
    const script = quoteVideoScript(facts, "", "F", "full", {});
    const vdir = join(OUT, `voice-ih-${lang}`);
    mkdirSync(vdir, { recursive: true });
    const pcms = script.map((s, i) => {
      const pcm = join(vdir, `${i}.pcm`);
      if (!existsSync(pcm) || readFileSync(join(vdir, `${i}.txt`), "utf8") !== s.voice) {
        const voice = MAC ? SAY[lang] : null;
        if (voice) {
          execFileSync("say", ["-v", voice, "-o", join(vdir, `${i}.aiff`), s.voice]);
          execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", join(vdir, `${i}.aiff`), "-ar", "24000", "-ac", "1", "-f", "s16le", pcm]);
        } else writeFileSync(pcm, silence(s.voice));
        writeFileSync(join(vdir, `${i}.txt`), s.voice);
      }
      return readFileSync(pcm);
    });
    const secs = pcms.map((p) => pcmSeconds(p, 24000));
    const parts = quotePartsFor({ input, customer_name: "" } as never, CONTACT, secs);
    const total = clipLength(parts.plans);
    writeFileSync(join(PUB, `audio/ih-${lang}.wav`), mixNarration(pcms.map((pcm, i) => ({ pcm, at: parts.plans[i].voiceAt })), total, 24000));
    const keys = parts.plans.map((p) => p.key as import("@/lib/quote-video/script").SceneKey);
    // the face as make.ts cutWithRemotion fetches it
    const face = parts.scriptFace;
    const faces = face ? await googleFontSubset(face.family, face.text) : undefined;
    if (face && !faces) throw new Error(`font ${face.family} not loaded`);
    const scriptFont = (faces ?? []).map((f) => {
      const file = `fonts/script-${lang}-${f.weight}.ttf`;
      writeFileSync(join(PUB, file), Buffer.from(f.data));
      return { url: file, weight: f.weight };
    });
    const props = clipProps(parts.motion$!, parts.plans as never, script, secs, total, `audio/ih-${lang}.wav`, scriptFont);
    writeFileSync(join(PUB, `props/ih-${lang}.json`), JSON.stringify(props));
    report[`ih-${lang}`] = { theme, total, scenes: keys, face: face?.family ?? null, faceBytes: (faces ?? []).map((f) => f.data.byteLength) };
  }
  writeFileSync(join(OUT, "prepare-ihealthy.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
});

/** a silent 24 kHz mono WAV as long as a clip: the story samples' voice, for the composition's <Audio> */
function silentWav(sec: number): Buffer {
  const n = Math.ceil(sec * 24000);
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  return b;
}

/**
 * คลิปเล่าเรื่อง and คลิปตามโจทย์ samples for the StoryClip composition (owner chose ก ก ก, 2026-10-19): กองกลาง 48 คน
 * (48 cartoon faces) and a คลิปตามโจทย์ with the app's family photo in place of AI pictures, as props/st-pool48.json and
 * props/st-free.json. A line runs about 9 letters a second; the voice is silence (no Mac voice needed).
 */
it.skipIf(Boolean(process.env.IHEALTHY))("prepares the story clip samples", async () => {
  const { storyScript } = await import("@/lib/quote-video/story");
  const { clipWindows, freeWindows } = await import("@/lib/quote-video/story-frames");
  const { freeTail } = await import("@/lib/prompt-story/frames");
  const { contactSpec } = await import("@/lib/quote-video/story-motion");
  const { planScenes, clipLength } = await import("@/lib/quote-video/timeline");
  const { MOTION_FPS } = await import("@/lib/quote-video/motion");
  const { storyClipProps } = await import("@/lib/quote-video/remotion");
  for (const d of ["audio", "props", "free"]) mkdirSync(join(PUB, d), { recursive: true });
  const secsOf = (voice: string) => Math.max(2.5, [...voice].length / 9);

  const pool = { product: "STORY", topic: "pool48", style: "story", length: "full", palette: "reveal", size: "portrait", narrator: "F", faces: { hero: "w15", narrator: "m03" } } as const;
  const script = storyScript(pool as never, "", "F");
  const secs = script.map((s) => secsOf(s.voice));
  const plans = planScenes(script.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: secs[i], windows: clipWindows(s.key, pool as never, "portrait"), fps: MOTION_FPS })));
  writeFileSync(join(PUB, "audio/st-pool48.wav"), silentWav(clipLength(plans)));
  writeFileSync(join(PUB, "props/st-pool48.json"), JSON.stringify(storyClipProps(pool as never, "portrait", "", "F", CONTACT, plans, script, secs, clipLength(plans), "audio/st-pool48.wav", [])));

  // สต็อปโมชันกระดาษ (owner, 2026-11-12): กองกลาง 48 คน and one ความรู้ประกัน 1 นาที episode as cut paper on the table
  const cuts = [["st-paper", "pool48", "portrait"], ["st-paper-know", "mythclaim", "portrait"], ["st-paper-fam", "prebaby", "portrait"], ["st-paper-life", "firstjob", "portrait"],
    ["st-paper-bday", "birthday", "portrait"], ["st-paper-sq", "pool48", "square"], ["st-paper-wide", "mythclaim", "landscape"]] as const;
  for (const [name, topic, size] of cuts) {
    const cut = { ...pool, topic, size, art: "paper" };
    const pScript = storyScript(cut as never, "", "F");
    const pSecs = pScript.map((s) => secsOf(s.voice));
    const pPlans = planScenes(pScript.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: pSecs[i], windows: clipWindows(s.key, cut as never, size), fps: MOTION_FPS })));
    writeFileSync(join(PUB, `audio/${name}.wav`), silentWav(clipLength(pPlans)));
    writeFileSync(join(PUB, `props/${name}.json`), JSON.stringify(storyClipProps(cut as never, size, "", "F", CONTACT, pPlans, pScript, pSecs, clipLength(pPlans), `audio/${name}.wav`, [])));
  }

  // ฉากกระดาษใต้แสงอุ่น (owner, 2026-11-12): มินิมอล's people, dressed as the form's first cast, under the warm lamp
  const { DEFAULT_CAST } = await import("@/lib/story/figure");
  for (const [name, topic, size] of [["st-warm", "pool48", "portrait"], ["st-warm-know", "declare", "portrait"], ["st-warm-fam", "prebaby", "portrait"], ["st-warm-wide", "mythclaim", "landscape"]] as const) {
    const lit = { ...pool, topic, size, art: "minimal", ground: "warm", cast: { hero: DEFAULT_CAST.hero.F, narrator: DEFAULT_CAST.narrator } };
    const wScript = storyScript(lit as never, "", "F");
    const wSecs = wScript.map((s) => secsOf(s.voice));
    const wPlans = planScenes(wScript.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: wSecs[i], windows: clipWindows(s.key, lit as never, size), fps: MOTION_FPS })));
    writeFileSync(join(PUB, `audio/${name}.wav`), silentWav(clipLength(wPlans)));
    writeFileSync(join(PUB, `props/${name}.json`), JSON.stringify(storyClipProps(lit as never, size, "", "F", CONTACT, wPlans, wScript, wSecs, clipLength(wPlans), `audio/${name}.wav`, [])));
  }

  // ปากกาพล็อตเตอร์ (owner, 2026-11-12): อินโฟกราฟิก's scenes written by one pen on cream paper
  for (const [name, topic, size] of [["st-plot", "mythclaim", "portrait"], ["st-plot-young", "fiverisks", "portrait"], ["st-plot-obj", "welfare", "portrait"], ["st-plot-wide", "declare", "landscape"]] as const) {
    const pen = { ...pool, topic, size, art: "plot" };
    const kScript = storyScript(pen as never, "", "F");
    const kSecs = kScript.map((s) => secsOf(s.voice));
    const kPlans = planScenes(kScript.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: kSecs[i], windows: clipWindows(s.key, pen as never, size), fps: MOTION_FPS })));
    writeFileSync(join(PUB, `audio/${name}.wav`), silentWav(clipLength(kPlans)));
    writeFileSync(join(PUB, `props/${name}.json`), JSON.stringify(storyClipProps(pen as never, size, "", "F", CONTACT, kPlans, kScript, kSecs, clipLength(kPlans), `audio/${name}.wav`, [])));
  }

  // การ์ตูนลายเส้น (owner, 2026-11-12): the inked dolls on white, a fourth look
  for (const [name, topic, size] of [["st-line", "pool48", "portrait"], ["st-line-know", "pricey", "portrait"], ["st-line-fam", "prebaby", "portrait"], ["st-line-sq", "mythclaim", "square"]] as const) {
    const ink = { ...pool, topic, size, art: "line", palette: "color" };
    const lScript = storyScript(ink as never, "", "F");
    const lSecs = lScript.map((s) => secsOf(s.voice));
    const lPlans = planScenes(lScript.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: lSecs[i], windows: clipWindows(s.key, ink as never, size), fps: MOTION_FPS })));
    writeFileSync(join(PUB, `audio/${name}.wav`), silentWav(clipLength(lPlans)));
    writeFileSync(join(PUB, `props/${name}.json`), JSON.stringify(storyClipProps(ink as never, size, "", "F", CONTACT, lPlans, lScript, lSecs, clipLength(lPlans), `audio/${name}.wav`, [])));
  }

  // the app's family photo, as it is and mirrored, in place of the painter's pictures (no one's personal details)
  const fam = join(APP, "public/card/family.jpg");
  await sharp(fam).jpeg({ quality: 88 }).toFile(join(PUB, "free/pic-0.jpg"));
  await sharp(fam).flop().jpeg({ quality: 88 }).toFile(join(PUB, "free/pic-1.jpg"));
  const free = {
    product: "FREESTORY", brief: "", title: "ดูแลคนที่เรารัก", caption: "", style: "flat", painter: "sharp", size: "portrait", narrator: "M", faces: { narrator: "m03" },
    scenes: [
      { voice: "ทุกครอบครัวมีคนที่เรารักและอยากดูแลให้ดีที่สุด", screen: "ดูแลคนที่เรารัก", picture: "" },
      { voice: "วางแผนวันนี้ เพื่อให้คนที่เรารักไม่ต้องกังวลเรื่องค่าใช้จ่ายในวันข้างหน้า", screen: "วางแผนตั้งแต่วันนี้", picture: "" },
    ],
    pictures: ["free/pic-0.jpg", "free/pic-1.jpg"],
  } as const;
  const fScript = [...free.scenes.map((s) => ({ key: "freeScene" as const, voice: s.voice })), { key: "storyContact" as const, voice: "สนใจรายละเอียดเพิ่มเติม ทักมาได้เลยนะครับ" }];
  const fSecs = fScript.map((s) => secsOf(s.voice));
  const card = Object.values(contactSpec()).map((x): [number, number] => [x.at, x.at + x.dur]);
  const fPlans = planScenes(fScript.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: fSecs[i], windows: s.key === "storyContact" ? card : freeWindows(), fps: MOTION_FPS })));
  writeFileSync(join(PUB, "audio/st-free.wav"), silentWav(clipLength(fPlans)));
  writeFileSync(join(PUB, "props/st-free.json"), JSON.stringify(storyClipProps(free as never, "portrait", "", "M", CONTACT, fPlans, fScript, fSecs, clipLength(fPlans), "audio/st-free.wav", [...free.pictures])));
  // the same clip in each look (owner, 2026-11-13; ไวต์บอร์ด นีออน บลูพริ้นท์ 2026-11-14): the photo stands in for the painter's picture
  for (const style of ["paper", "warm", "plot", "line", "board", "neon", "blueprint"] as const) {
    writeFileSync(join(PUB, `props/st-free-${style}.json`), JSON.stringify(storyClipProps({ ...free, style } as never, "portrait", "", "M", CONTACT, fPlans, fScript, fSecs, clipLength(fPlans), "audio/st-free.wav", [...free.pictures])));
  }

  // ประกันสุขภาพ (scene library, 2026-11-13): each of the four episodes in paper, and roomcost in plot, for iHealthy
  // Silver, a man of 35, a 6,000-baht room and an 800,000-baht bill where the episode uses them; each device held
  // whole before the next scene (make.ts storyParts' clipTail). props/st-health-roomcost.json is a ship.sh smoke render
  const { clipTail } = await import("@/lib/quote-video/story-frames");
  const { checkedStory } = await import("@/lib/quote-video/story");
  const health = { plan: "SILVER", sex: "M", age: 35, room: 6000, bill: 800_000 };
  for (const [name, topic, art] of [["st-health-lumpsum", "lumpsum", "paper"], ["st-health-roomcost", "roomcost", "paper"], ["st-health-waiting", "waiting", "paper"],
    ["st-health-agecost", "agecost", "paper"], ["st-health-plot", "roomcost", "plot"]] as const) {
    const h = checkedStory({ topic, faces: { narrator: "w26", hero: "m09" }, art, health } as never, "F");
    if (typeof h === "string") throw new Error(`${name}: ${h}`);
    const hScript = storyScript(h, "", "F");
    const hSecs = hScript.map((s) => secsOf(s.voice));
    const hPlans = planScenes(hScript.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: hSecs[i], windows: clipWindows(s.key, h, "portrait"), fps: MOTION_FPS, ...clipTail(s.key, h, hSecs[i]) })));
    writeFileSync(join(PUB, `audio/${name}.wav`), silentWav(clipLength(hPlans)));
    writeFileSync(join(PUB, `props/${name}.json`), JSON.stringify(storyClipProps(h, "portrait", "", "F", CONTACT, hPlans, hScript, hSecs, clipLength(hPlans), `audio/${name}.wav`, [])));
  }

  // ไวต์บอร์ด นีออน บลูพริ้นท์ (owner, 2026-11-14): อินโฟกราฟิก's route on a whiteboard, in neon tubes and as a blueprint,
  // each a ความรู้ประกัน episode (square) and a ประกันสุขภาพ one with its device (portrait, the figures above), checked as
  // the form checks them so the look is kept. props/st-neon-health.json is a ship.sh smoke render
  for (const [name, topic, art, size] of [["st-board-sq", "fiverisks", "board", "square"], ["st-board-health", "roomcost", "board", "portrait"],
    ["st-neon-sq", "mythclaim", "neon", "square"], ["st-neon-health", "waiting", "neon", "portrait"],
    ["st-blueprint-sq", "declare", "blueprint", "square"], ["st-blueprint-health", "agecost", "blueprint", "portrait"]] as const) {
    const n = checkedStory({ topic, faces: { narrator: "w26", hero: "m09" }, art, size, health } as never, "F");
    if (typeof n === "string") throw new Error(`${name}: ${n}`);
    if (n.art !== art) throw new Error(`${name}: drawn in ${n.art}, not ${art}`);
    const nScript = storyScript(n, "", "F");
    const nSecs = nScript.map((s) => secsOf(s.voice));
    const nPlans = planScenes(nScript.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: nSecs[i], windows: clipWindows(s.key, n, size), fps: MOTION_FPS, ...clipTail(s.key, n, nSecs[i]) })));
    writeFileSync(join(PUB, `audio/${name}.wav`), silentWav(clipLength(nPlans)));
    writeFileSync(join(PUB, `props/${name}.json`), JSON.stringify(storyClipProps(n, size, "", "F", CONTACT, nPlans, nScript, nSecs, clipLength(nPlans), `audio/${name}.wav`, [])));
  }

  // ทุนชีวิต ภาษี มรดก (device round 2, 2026-11-14, spec 2026-11-14-devices-life-tax-design): each new topic in paper and one
  // other look, on numbers an agent types on the form, checked as the form checks them so the look and the figures are kept.
  // props/st-money-lifeneed.json is a ship.sh smoke render
  const money = {
    lifeneed: { debts: 2_000_000, expenses: 300_000, years: 10, education: 800_000, have: 3_000_000 },
    ciincome: { monthly: 30_000, months: 6, ciSum: 1_000_000 },
    taxback: { premium: 50_000, bracket: 20 },
  } as const;
  for (const [name, topic, art] of [["st-money-lifeneed", "lifeneed", "paper"], ["st-money-lifeneed-board", "lifeneed", "board"],
    ["st-money-ciincome", "ciincome", "paper"], ["st-money-ciincome-neon", "ciincome", "neon"],
    ["st-money-taxback", "taxback", "paper"], ["st-money-taxback-blueprint", "taxback", "blueprint"]] as const) {
    const m = checkedStory({ topic, faces: { narrator: "w26", hero: "m09" }, art, money: money[topic] } as never, "F");
    if (typeof m === "string") throw new Error(`${name}: ${m}`);
    if (m.art !== art) throw new Error(`${name}: drawn in ${m.art}, not ${art}`);
    if (JSON.stringify(m.money) !== JSON.stringify(money[topic])) throw new Error(`${name}: figures left off: ${JSON.stringify(m.money)}`);
    const mScript = storyScript(m, "", "F");
    const mSecs = mScript.map((s) => secsOf(s.voice));
    const mPlans = planScenes(mScript.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: mSecs[i], windows: clipWindows(s.key, m, "portrait"), fps: MOTION_FPS, ...clipTail(s.key, m, mSecs[i]) })));
    writeFileSync(join(PUB, `audio/${name}.wav`), silentWav(clipLength(mPlans)));
    writeFileSync(join(PUB, `props/${name}.json`), JSON.stringify(storyClipProps(m, "portrait", "", "F", CONTACT, mPlans, mScript, mSecs, clipLength(mPlans), `audio/${name}.wav`, [])));
  }

  // the same in คลิปตามโจทย์ (device round 2): three of the new devices in place of the painter's pictures, every figure
  // from the brief, each device held to the brief by the app's own check (a device it drops would be a picture scene)
  const { checkDevice, deviceAllowed, checkScript } = await import("@/lib/prompt-story/check");
  const lifeBrief = "หนี้บ้านคงเหลือ 2,000,000 บาท ค่าใช้จ่ายครอบครัวปีละ 300,000 บาท ต้องดูแลอีก 10 ปี ค่าการศึกษาลูก 800,000 บาท "
    + "มีทุนประกันอยู่แล้ว 3,000,000 บาท จ่ายค่าประกันชีวิตปีละ 50,000 บาท ฐานภาษี 20% อยากส่งต่อเงินก้อนให้ลูกหลาน";
  const life = {
    ...free, brief: lifeBrief, title: "ทุนชีวิต ภาษี มรดก", narrator: "F", faces: { narrator: "w26" }, pictures: [null, null, null],
    scenes: [
      { voice: "หนี้บ้าน 2,000,000 บาท ค่าใช้จ่ายครอบครัวปีละ 300,000 บาท อีก 10 ปี ค่าเรียนลูก 800,000 บาท รวมกันคือทุนที่ควรมีค่ะ", screen: "", picture: "",
        device: { layout: "lifeneed", title: ["ทุนชีวิต", "ควรมีเท่าไหร่"], debts: 2_000_000, expenses: 300_000, years: 10, education: 800_000, have: 3_000_000 } },
      { voice: "จ่ายค่าประกันชีวิตปีละ 50,000 บาท นำไปลดหย่อนภาษีได้ ได้ภาษีคืนมากน้อยตามฐานภาษีค่ะ", screen: "", picture: "",
        device: { layout: "taxback", title: ["ลดหย่อนภาษี", "ได้คืนเท่าไหร่"], premium: 50_000, bracket: 20 } },
      { voice: "และเงินก้อนจากประกันชีวิต ส่งต่อให้ลูกหลานได้อีกรุ่นค่ะ", screen: "", picture: "",
        device: { layout: "threegen", title: ["ส่งต่อ", "สามรุ่น"], rows: ["รุ่นปู่ย่า", "รุ่นพ่อแม่", "รุ่นลูก"], note: "ส่งต่อเงินก้อนให้ลูกหลาน" } },
    ],
  } as const;
  const bad = checkScript(life.scenes as never, lifeBrief);
  if (bad.length) throw new Error(`st-free-life: ${JSON.stringify(bad)}`);
  const allowed = deviceAllowed(lifeBrief);
  for (const s of life.scenes) {
    const d = checkDevice(s.device, allowed);
    if (typeof d === "string" || JSON.stringify(d) !== JSON.stringify(s.device)) throw new Error(`st-free-life ${s.device.layout}: ${typeof d === "string" ? d : "changed"}`);
  }
  const lScript = [...life.scenes.map((s) => ({ key: "freeScene" as const, voice: s.voice })), { key: "storyContact" as const, voice: "สนใจรายละเอียดเพิ่มเติม ทักมาได้เลยนะคะ" }];
  const lSecs = lScript.map((s) => secsOf(s.voice));
  const lPlans = planScenes(lScript.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: lSecs[i], windows: s.key === "storyContact" ? card : freeWindows(), fps: MOTION_FPS, ...(s.key === "storyContact" ? {} : freeTail(life.scenes[i], lSecs[i])) })));
  writeFileSync(join(PUB, "audio/st-free-life.wav"), silentWav(clipLength(lPlans)));
  for (const style of ["paper", "neon"] as const) {
    writeFileSync(join(PUB, `props/st-free-life-${style}.json`), JSON.stringify(storyClipProps({ ...life, style } as never, "portrait", "", "F", CONTACT, lPlans, lScript, lSecs, clipLength(lPlans), "audio/st-free-life.wav", [undefined, undefined, undefined])));
  }

  // อุปมาเล่าเรื่อง (device round 3, 2026-11-15, spec 2026-11-15-devices-metaphor-design): four of the eight topics whose
  // opening scene is now a metaphor, each in paper and one other look the topic keeps (เสาหลักหายไป is told with people, so
  // แสงอุ่น; ป่วยหนัก รายได้หายไปไหน on round 2's figures), checked as the form checks them so the look is kept. The voice
  // is the Mac's Narisa, so each scene is as long as its spoken line. props/st-meta-mythjinx.json is a ship.sh smoke render
  const { mixNarration, pcmSeconds } = await import("@/lib/quote-video/job");
  const { knowEpisode } = await import("@/lib/quote-video/story-knowledge");
  const OPENER = { mythjinx: "umbrella", pillar: "housepillar", bank: "balance", ciincome: "lifering" } as const;
  for (const [name, topic, art] of [["st-meta-mythjinx", "mythjinx", "paper"], ["st-meta-mythjinx-neon", "mythjinx", "neon"],
    ["st-meta-pillar", "pillar", "paper"], ["st-meta-pillar-minimal", "pillar", "minimal"],
    ["st-meta-bank", "bank", "paper"], ["st-meta-bank-blueprint", "bank", "blueprint"],
    ["st-meta-ciincome", "ciincome", "paper"], ["st-meta-ciincome-board", "ciincome", "board"]] as const) {
    const look = art === "minimal" ? { art, ground: "warm", cast: { hero: DEFAULT_CAST.hero.M, narrator: DEFAULT_CAST.narrator } } : { art };
    const m = checkedStory({ topic, faces: { narrator: "w26", hero: "m09" }, ...look, ...(topic === "ciincome" ? { money: money.ciincome } : {}) } as never, "F");
    if (typeof m === "string") throw new Error(`${name}: ${m}`);
    if (m.art !== art) throw new Error(`${name}: drawn in ${m.art}, not ${art}`);
    const first = knowEpisode(m).scenes[0].show;
    if (first.layout !== OPENER[topic]) throw new Error(`${name}: opens on ${first.layout}, not ${OPENER[topic]}`);
    const mScript = storyScript(m, "", "F");
    const pcms = narisa(join(OUT, `voice-meta-${topic}`), mScript);
    const mSecs = pcms.map((p) => pcmSeconds(p, 24000));
    const mPlans = planScenes(mScript.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: mSecs[i], windows: clipWindows(s.key, m, "portrait"), fps: MOTION_FPS, ...clipTail(s.key, m, mSecs[i]) })));
    writeFileSync(join(PUB, `audio/${name}.wav`), mixNarration(pcms.map((pcm, i) => ({ pcm, at: mPlans[i].voiceAt })), clipLength(mPlans), 24000));
    writeFileSync(join(PUB, `props/${name}.json`), JSON.stringify(storyClipProps(m, "portrait", "", "F", CONTACT, mPlans, mScript, mSecs, clipLength(mPlans), `audio/${name}.wav`, [])));
  }

  // the same in คลิปตามโจทย์ (device round 3): three metaphors in place of the painter's pictures, each held to the brief
  // by the app's own check (a metaphor it drops would be a picture scene; a digit in any of its words is refused)
  const metaBrief = "อยากอธิบายว่าทำไมต้องมีประกัน ทั้งที่มีเงินออมอยู่แล้ว เตรียมไว้ก่อนเกิดเรื่อง และให้ประกันรับเรื่องใหญ่แทนเรา";
  const meta = {
    ...free, brief: metaBrief, title: "ทำไมต้องมีประกัน", narrator: "F", faces: { narrator: "w26" }, pictures: [null, null, null],
    scenes: [
      { voice: "พกร่มไว้ ไม่ได้ทำให้ฝนตก การเตรียมไว้ก่อน ก็ไม่ได้ทำให้เกิดเรื่องค่ะ", screen: "", picture: "",
        device: { layout: "umbrella", title: ["เตรียมไว้", "ก่อนฝนตก"], note: "พกร่ม ไม่ได้ทำให้ฝนตก" } },
      { voice: "เงินออมไว้ใช้ ประกันไว้กันเรื่องใหญ่ สองอย่างทำหน้าที่ต่างกัน ควรมีทั้งคู่ค่ะ", screen: "", picture: "",
        device: { layout: "balance", title: ["เงินออม", "กับประกัน"], note: "ควรมีทั้งสองข้าง", sides: ["เงินออม", "ประกัน"], tilt: "even" } },
      { voice: "เรื่องใหญ่ที่อาจมาถึง ป่วยหนัก อุบัติเหตุ รายได้หาย ประกันรับไว้แทนเราค่ะ", screen: "", picture: "",
        device: { layout: "shield", title: ["ประกัน", "รับแทนเรา"], note: "โล่ที่รับแทนเรา", arrows: ["ป่วยหนัก", "อุบัติเหตุ", "รายได้หาย"] } },
    ],
  } as const;
  const metaBad = checkScript(meta.scenes as never, metaBrief);
  if (metaBad.length) throw new Error(`st-free-meta: ${JSON.stringify(metaBad)}`);
  const metaAllowed = deviceAllowed(metaBrief);
  for (const s of meta.scenes) {
    const d = checkDevice(s.device, metaAllowed);
    if (typeof d === "string" || JSON.stringify(d) !== JSON.stringify(s.device)) throw new Error(`st-free-meta ${s.device.layout}: ${typeof d === "string" ? d : `changed to ${JSON.stringify(d)}`}`);
  }
  const eScript = [...meta.scenes.map((s) => ({ key: "freeScene" as const, voice: s.voice })), { key: "storyContact" as const, voice: "สนใจรายละเอียดเพิ่มเติม ทักมาได้เลยนะคะ" }];
  const ePcms = narisa(join(OUT, "voice-meta-free"), eScript);
  const eSecs = ePcms.map((p) => pcmSeconds(p, 24000));
  const ePlans = planScenes(eScript.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: eSecs[i], windows: s.key === "storyContact" ? card : freeWindows(), fps: MOTION_FPS, ...(s.key === "storyContact" ? {} : freeTail(meta.scenes[i], eSecs[i])) })));
  writeFileSync(join(PUB, "audio/st-free-meta.wav"), mixNarration(ePcms.map((pcm, i) => ({ pcm, at: ePlans[i].voiceAt })), clipLength(ePlans), 24000));
  for (const style of ["paper", "board"] as const) {
    writeFileSync(join(PUB, `props/st-free-meta-${style}.json`), JSON.stringify(storyClipProps({ ...meta, style } as never, "portrait", "", "F", CONTACT, ePlans, eScript, eSecs, clipLength(ePlans), "audio/st-free-meta.wav", [undefined, undefined, undefined])));
  }

  // ออมเงิน (device round 4, 2026-11-15, spec 2026-11-15-devices-saving-design): เก็บเงินไว้ใช้ตอนเกษียณ in paper and one info look
  // (นีออน), told on the spec's example the form takes (ชาย 40 ปี, บำนาญ 10,000 a month from 60, paid until 60), checked as the form
  // checks it so the look and the pension are kept; the scenes must be the saving devices, whose figures are the engine's.
  // props/st-save-retiresave.json is a ship.sh smoke render. The voice is the Mac's Narisa
  const PENSION = { sex: "M", age: 40, annuityAge: 60, pay: "untilAnnuity", monthly: 10_000 };
  for (const [name, art] of [["st-save-retiresave", "paper"], ["st-save-retiresave-neon", "neon"]] as const) {
    const m = checkedStory({ topic: "retiresave", faces: { narrator: "w26", hero: "w15" }, art, pension: PENSION } as never, "F");
    if (typeof m === "string") throw new Error(`${name}: ${m}`);
    if (m.art !== art) throw new Error(`${name}: drawn in ${m.art}, not ${art}`);
    const layouts = knowEpisode(m).scenes.map((x) => x.show.layout).join(" ");
    if (layouts !== "ask pricerise savejar paidgot recap") throw new Error(`${name}: scenes ${layouts}`);
    const sScript = storyScript(m, "", "F");
    const pcms = narisa(join(OUT, "voice-save-retiresave"), sScript);
    const sSecs = pcms.map((p) => pcmSeconds(p, 24000));
    const sPlans = planScenes(sScript.map((x, i) => ({ key: x.key, voice: x.voice, voiceSec: sSecs[i], windows: clipWindows(x.key, m, "portrait"), fps: MOTION_FPS, ...clipTail(x.key, m, sSecs[i]) })));
    writeFileSync(join(PUB, `audio/${name}.wav`), mixNarration(pcms.map((pcm, i) => ({ pcm, at: sPlans[i].voiceAt })), clipLength(sPlans), 24000));
    writeFileSync(join(PUB, `props/${name}.json`), JSON.stringify(storyClipProps(m, "portrait", "", "F", CONTACT, sPlans, sScript, sSecs, clipLength(sPlans), `audio/${name}.wav`, [])));
  }

  // the same in คลิปตามโจทย์ (device round 4): pricerise, savejar and pensionsteps in place of the painter's pictures, every figure
  // one the brief writes (the example's own, which the retiresave scenes above also draw), held to it by the app's own check
  const saveBrief = "ลูกค้าชาย อายุ 40 ปี อยากมีบำนาญใช้ตอนเกษียณ ส่งเบี้ยทุกปีรวม 20 ปี ส่งไปทั้งหมด 2,724,410 บาท เริ่มรับบำนาญตอนอายุ 60 "
    + "ช่วงอายุ 60 ถึง 75 รับปีละ 118,110 บาท ช่วงอายุ 76 ถึง 80 รับปีละ 157,480 บาท ช่วงอายุ 81 ถึง 85 รับปีละ 196,851 บาท ช่วงอายุ 86 ถึง 95 รับปีละ 236,221 บาท";
  const save = {
    ...free, brief: saveBrief, title: "เก็บไว้ใช้ตอนเกษียณ", narrator: "F", faces: { narrator: "w26" }, pictures: [null, null, null],
    scenes: [
      { voice: "ของที่วันนี้ซื้อได้เต็มตะกร้า ในอนาคตเงินก้อนเดิมซื้อได้น้อยลงค่ะ", screen: "", picture: "",
        device: { layout: "pricerise", title: ["เงินเท่าเดิม", "ซื้อได้น้อยลง"], note: "ราคาของสูงขึ้นทุกปี" } },
      { voice: "ทางหนึ่งคือแบ่งเงินส่งเข้าแผนบำนาญทุกปี จนถึงวันเกษียณค่ะ", screen: "", picture: "",
        device: { layout: "savejar", title: ["ส่งทีละปี", "ก้อนโตขึ้นเรื่อยๆ"], note: "ส่งเงินเข้าแผนบำนาญ", years: 20, paid: 2_724_410 } },
      { voice: "พอเกษียณ บำนาญที่ได้รับแต่ละช่วงอายุ ขยับขึ้นเป็นขั้นบันไดค่ะ", screen: "", picture: "",
        device: { layout: "pensionsteps", title: ["บำนาญ", "ขั้นบันได"], note: "ค่าครองชีพก็สูงขึ้น วางแผนเผื่อไว้",
          rows: [{ from: 60, to: 75, annual: 118_110 }, { from: 76, to: 80, annual: 157_480 }, { from: 81, to: 85, annual: 196_851 }, { from: 86, to: 95, annual: 236_221 }] } },
    ],
  } as const;
  const saveBad = checkScript(save.scenes as never, saveBrief);
  if (saveBad.length) throw new Error(`st-free-save: ${JSON.stringify(saveBad)}`);
  const saveAllowed = deviceAllowed(saveBrief);
  for (const sc of save.scenes) {
    const d = checkDevice(sc.device, saveAllowed);
    if (typeof d === "string" || JSON.stringify(d) !== JSON.stringify(sc.device)) throw new Error(`st-free-save ${sc.device.layout}: ${typeof d === "string" ? d : `changed to ${JSON.stringify(d)}`}`);
  }
  const vScript = [...save.scenes.map((sc) => ({ key: "freeScene" as const, voice: sc.voice })), { key: "storyContact" as const, voice: "สนใจรายละเอียดเพิ่มเติม ทักมาได้เลยนะคะ" }];
  const vPcms = narisa(join(OUT, "voice-save-free"), vScript);
  const vSecs = vPcms.map((p) => pcmSeconds(p, 24000));
  const vPlans = planScenes(vScript.map((x, i) => ({ key: x.key, voice: x.voice, voiceSec: vSecs[i], windows: x.key === "storyContact" ? card : freeWindows(), fps: MOTION_FPS, ...(x.key === "storyContact" ? {} : freeTail(save.scenes[i], vSecs[i])) })));
  writeFileSync(join(PUB, "audio/st-free-save.wav"), mixNarration(vPcms.map((pcm, i) => ({ pcm, at: vPlans[i].voiceAt })), clipLength(vPlans), 24000));
  for (const style of ["paper", "neon"] as const) {
    writeFileSync(join(PUB, `props/st-free-save-${style}.json`), JSON.stringify(storyClipProps({ ...save, style } as never, "portrait", "", "F", CONTACT, vPlans, vScript, vSecs, clipLength(vPlans), "audio/st-free-save.wav", [undefined, undefined, undefined])));
  }

  // สุขภาพเพิ่มเติม (device round 5, 2026-11-15, spec 2026-11-15-devices-health2-design): ผู้ป่วยใน ผู้ป่วยนอก ต่างกันยังไง in paper and one
  // info look (นีออน), told on iHealthy GOLD for a man of 35, checked as the form checks it so the look and the plan are kept; its
  // scenes must be the three health devices, whose figures are the sheet's and the hospital list's. props/st-health2-ipdopd.json is a
  // ship.sh smoke render. The voice is the Mac's Narisa
  for (const [name, art] of [["st-health2-ipdopd", "paper"], ["st-health2-ipdopd-neon", "neon"]] as const) {
    const m = checkedStory({ topic: "ipdopd", faces: { narrator: "w26", hero: "m09" }, art, health: { plan: "GOLD", sex: "M", age: 35 } } as never, "F");
    if (typeof m === "string") throw new Error(`${name}: ${m}`);
    if (m.art !== art) throw new Error(`${name}: drawn in ${m.art}, not ${art}`);
    const layouts = knowEpisode(m).scenes.map((x) => x.show.layout).join(" ");
    if (layouts !== "ask ipdopd renew98 hospitals recap") throw new Error(`${name}: scenes ${layouts}`);
    const iScript = storyScript(m, "", "F");
    const pcms = narisa(join(OUT, "voice-health2-ipdopd"), iScript);
    const iSecs = pcms.map((p) => pcmSeconds(p, 24000));
    const iPlans = planScenes(iScript.map((x, i) => ({ key: x.key, voice: x.voice, voiceSec: iSecs[i], windows: clipWindows(x.key, m, "portrait"), fps: MOTION_FPS, ...clipTail(x.key, m, iSecs[i]) })));
    writeFileSync(join(PUB, `audio/${name}.wav`), mixNarration(pcms.map((pcm, i) => ({ pcm, at: iPlans[i].voiceAt })), clipLength(iPlans), 24000));
    writeFileSync(join(PUB, `props/${name}.json`), JSON.stringify(storyClipProps(m, "portrait", "", "F", CONTACT, iPlans, iScript, iSecs, clipLength(iPlans), `audio/${name}.wav`, [])));
  }

  // the same in คลิปตามโจทย์ (device round 5): deductible, copay, groupcost and paclaim in place of the painter's pictures, every figure
  // one the brief writes or the sheet's, the tables' and the plans' own, held to it by the app's own check
  const h2Brief = "ลูกค้าอายุ 35 ปี ถามเรื่องประกันสุขภาพ แผน iHealthy Gold บิลค่ารักษา 100,000 บาท ส่วนรับผิดชอบแรก 50,000 บาท ร่วมจ่าย 20 เปอร์เซ็นต์ "
    + "แล้วประกันกลุ่มของบริษัทลูกค้า 10 ถึง 25 คน เบี้ยปีละ 2,552 บาท และประกันอุบัติเหตุ ค่ารักษาไม่เกิน 150,000 บาท ชดเชยสัปดาห์ละ 3,000 บาท ไม่เกิน 52 สัปดาห์";
  const h2 = {
    ...free, brief: h2Brief, title: "ประกันสุขภาพและอุบัติเหตุ", narrator: "F", faces: { narrator: "w26" }, pictures: [null, null, null, null],
    scenes: [
      { voice: "บิล 100,000 บาท ส่วนแรก 50,000 บาท เราจ่ายเอง ที่เหลือประกันจ่ายค่ะ", screen: "", picture: "",
        device: { layout: "deductible", title: ["ส่วนรับผิดชอบแรก", "เราจ่ายก่อน"], note: "ตามเงื่อนไขของแผน", deductible: 50_000, bill: 100_000 } },
      { voice: "บิล 100,000 บาท ถ้าแผนมีร่วมจ่าย ส่วนหนึ่งเราจ่าย อีกส่วนประกันจ่ายค่ะ", screen: "", picture: "",
        device: { layout: "copay", title: ["ร่วมจ่าย", "ตามเงื่อนไข"], note: "แบ่งตามส่วน", percent: 20, bill: 100_000 } },
      { voice: "ประกันกลุ่มของบริษัท ต้นทุนต่อคนต่อปี 2,552 บาท หารเป็นเดือนได้เท่าไร ดูในภาพค่ะ", screen: "", picture: "",
        device: { layout: "groupcost", title: ["ต้นทุนต่อหัว", "ประกันกลุ่ม"], note: "ตามตารางประกันกลุ่ม", perYear: 2_552 } },
      { voice: "ประกันอุบัติเหตุ จ่ายค่ารักษาไม่เกิน 150,000 บาท และชดเชยสัปดาห์ละ 3,000 บาท ไม่เกิน 52 สัปดาห์ค่ะ", screen: "", picture: "",
        device: { layout: "paclaim", title: ["อุบัติเหตุ", "หนึ่งครั้ง"], note: "ตามแผนที่เลือก", medical: 150_000, weekly: 3_000, weeks: 52 } },
    ],
  } as const;
  const h2Bad = checkScript(h2.scenes as never, h2Brief);
  if (h2Bad.length) throw new Error(`st-free-health2: ${JSON.stringify(h2Bad)}`);
  const h2Allowed = deviceAllowed(h2Brief);
  for (const sc of h2.scenes) {
    const d = checkDevice(sc.device, h2Allowed);
    if (typeof d === "string" || JSON.stringify(d) !== JSON.stringify(sc.device)) throw new Error(`st-free-health2 ${sc.device.layout}: ${typeof d === "string" ? d : `changed to ${JSON.stringify(d)}`}`);
  }
  const hScript2 = [...h2.scenes.map((sc) => ({ key: "freeScene" as const, voice: sc.voice })), { key: "storyContact" as const, voice: "สนใจรายละเอียดเพิ่มเติม ทักมาได้เลยนะคะ" }];
  const hPcms = narisa(join(OUT, "voice-health2-free"), hScript2);
  const hSecs2 = hPcms.map((p) => pcmSeconds(p, 24000));
  const hPlans2 = planScenes(hScript2.map((x, i) => ({ key: x.key, voice: x.voice, voiceSec: hSecs2[i], windows: x.key === "storyContact" ? card : freeWindows(), fps: MOTION_FPS, ...(x.key === "storyContact" ? {} : freeTail(h2.scenes[i], hSecs2[i])) })));
  writeFileSync(join(PUB, "audio/st-free-health2.wav"), mixNarration(hPcms.map((pcm, i) => ({ pcm, at: hPlans2[i].voiceAt })), clipLength(hPlans2), 24000));
  for (const style of ["paper"] as const) {
    writeFileSync(join(PUB, `props/st-free-health2-${style}.json`), JSON.stringify(storyClipProps({ ...h2, style } as never, "portrait", "", "F", CONTACT, hPlans2, hScript2, hSecs2, clipLength(hPlans2), "audio/st-free-health2.wav", [undefined, undefined, undefined, undefined])));
  }

  // health devices in place of the painter's pictures (scene library, 2026-11-13): a clip of two device scenes in
  // each look, drawn by the system on the look's ground, no picture filed for them
  const devices = {
    ...free, title: "ประกันสุขภาพ", pictures: [null, null],
    scenes: [
      { voice: "เหมาจ่ายกับแยกจ่าย ต่างกันตรงที่แยกจ่ายมีวงเงินของแต่ละหมวด", screen: "", picture: "", device: { layout: "split", title: ["เหมาจ่าย", "ต่างจากแยกจ่ายยังไง"], parts: ["ห้อง", "ยา", "ผ่าตัด", "แพทย์"], whole: "จ่ายตามจริง" } },
      { voice: "วงเงินห้าล้านต่อปี ใช้ไปสามแสนกว่า ยังเหลืออีกมาก", screen: "", picture: "", device: { layout: "limit", title: ["วงเงินต่อปี", "ใช้ไปเท่าไหร่"], limit: 5_000_000, used: 325_000, planName: "iHealthy Silver" } },
    ],
  } as const;
  const dScript = [...devices.scenes.map((s) => ({ key: "freeScene" as const, voice: s.voice })), fScript[fScript.length - 1]];
  const dSecs = dScript.map((s) => secsOf(s.voice));
  // as make.ts freeParts: a device scene held whole before the next comes in
  const dPlans = planScenes(dScript.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: dSecs[i], windows: s.key === "storyContact" ? card : freeWindows(), fps: MOTION_FPS, ...(s.key === "storyContact" ? {} : freeTail(devices.scenes[i], dSecs[i])) })));
  writeFileSync(join(PUB, "audio/st-free-device.wav"), silentWav(clipLength(dPlans)));
  for (const style of ["paper", "warm", "plot", "line", "board", "neon", "blueprint"] as const) {
    writeFileSync(join(PUB, `props/st-free-device-${style}.json`), JSON.stringify(storyClipProps({ ...devices, style } as never, "portrait", "", "M", CONTACT, dPlans, dScript, dSecs, clipLength(dPlans), "audio/st-free-device.wav", [undefined, undefined])));
  }

  // โมชันกราฟิก (design "motion", owner 2026-11-26, mockup ข round 2): a layout a scene, the photo in the card and in the
  // check's circle, a device drawn in the look; every layout and the device held to the brief by the app's own check.
  // props/st-free-motion.json is portrait, props/st-free-motion-wide.json the same clip in landscape
  const { checkMotion, allowedFor } = await import("@/lib/prompt-story/check");
  const { paints, pictureScenes } = await import("@/lib/prompt-story/types");
  const motionBrief = "ลูกป่วยเป็นไข้เลือดออก นอนโรงพยาบาล 5 วัน ค่ารักษา 68,000 บาท มีประกันสุขภาพวงเงินปีละ 5,000,000 บาท";
  const motion: PromptStoryInput = {
    ...free, brief: motionBrief, title: "ลูกป่วยทีเดียว", style: "cartoon3d", design: "motion", narrator: "F", faces: { narrator: "w26" },
    pictures: [null, "free/pic-0.jpg", null, null, "free/pic-1.jpg", null],
    scenes: [
      { voice: "ลูกป่วยทีเดียว ค่ารักษาเท่าไหร่ เคยคิดไว้ไหมคะ", screen: "ลูกป่วยทีเดียว ค่ารักษาเท่าไหร่?", picture: "",
        motion: { kind: "hook", lines: ["ลูกป่วยทีเดียว", "ค่ารักษา", "เท่าไหร่?"], key: 2, icon: "fever" } },
      { voice: "เคสจริงของลูกค้า ลูกเป็นไข้เลือดออก นอนโรงพยาบาล 5 วัน", screen: "เคสจริงของลูกค้า", picture: "เด็กนอนพักบนเตียงโรงพยาบาล แม่นั่งจับมือข้างเตียง",
        motion: { kind: "card", tag: "เคสจริงของลูกค้า", chips: ["ไข้เลือดออก", "นอน รพ. 5 วัน"] } },
      { voice: "ค่ารักษา 5 วัน รวมแล้ว 68,000 บาท", screen: "ค่ารักษา 68,000 บาท", picture: "",
        motion: { kind: "number", value: 68_000, unit: "บาท", tag: "ค่ารักษา 5 วัน", bill: "ใบแจ้งค่ารักษา" } },
      { voice: "ถ้าไม่มีแผนไว้ ต้องควักเงินเก็บจ่ายเอง แต่ถ้าวางแผนไว้ก่อน ก็เบิกตามแผนที่ทำไว้", screen: "ถ้าลูกป่วยแบบนี้", picture: "",
        motion: { kind: "compare", title: "ถ้าลูกป่วยแบบนี้", bad: { head: "ไม่มีแผนไว้", lines: ["ควักเงินเก็บ", "จ่ายเอง 68,000 บาท"] }, good: { head: "วางแผนไว้ก่อน", lines: ["เบิกตามแผน", "ที่ทำไว้"] } } },
      { voice: "วางแผนไว้ก่อน เลือกแผนตามงบ เลือกโรงพยาบาลที่ใช้ประจำ เริ่มได้ตั้งแต่ลูกยังเล็ก", screen: "วางแผนไว้ก่อน ไม่ต้องห่วง", picture: "แม่กอดลูกยิ้มอยู่ในบ้าน แสงอบอุ่น",
        motion: { kind: "check", lines: ["วางแผนไว้ก่อน", "ไม่ต้องห่วง"], ticks: ["เลือกแผนตามงบที่จ่ายไหว", "เลือกโรงพยาบาลที่ใช้ประจำ", "เริ่มได้ตั้งแต่ลูกยังเล็ก"], photo: true } },
      { voice: "วงเงินปีละ 5,000,000 บาท ใช้ไป 68,000 บาท ยังเหลืออีกมากค่ะ", screen: "", picture: "",
        device: { layout: "limit", title: ["วงเงินต่อปี", "ใช้ไปเท่าไหร่"], limit: 5_000_000, used: 68_000, planName: "iHealthy Silver" } },
    ],
  };
  const motionBad = checkScript(motion.scenes, motionBrief);
  if (motionBad.length) throw new Error(`st-free-motion: ${JSON.stringify(motionBad)}`);
  for (const sc of motion.scenes) {
    if (sc.device) {
      const d = checkDevice(sc.device, deviceAllowed(motionBrief));
      if (typeof d === "string" || JSON.stringify(d) !== JSON.stringify(sc.device)) throw new Error(`st-free-motion ${sc.device.layout}: ${typeof d === "string" ? d : `changed to ${JSON.stringify(d)}`}`);
    } else {
      const m = checkMotion(sc.motion, allowedFor(motionBrief), deviceAllowed(motionBrief));
      if (Array.isArray(m) || JSON.stringify(m) !== JSON.stringify(sc.motion)) throw new Error(`st-free-motion ${sc.motion?.kind}: ${Array.isArray(m) ? m.join(", ") : `changed to ${JSON.stringify(m)}`}`);
    }
  }
  // the photo stands in for the painter's picture on exactly the scenes that paint one (types.ts paints)
  const shown = motion.pictures ?? [];
  if (pictureScenes(motion) !== shown.filter(Boolean).length || motion.scenes.some((sc, i) => paints(sc, motion.design) !== Boolean(shown[i]))) {
    throw new Error("st-free-motion: pictures do not match the painted scenes");
  }
  const mgScript = [...motion.scenes.map((sc) => ({ key: "freeScene" as const, voice: sc.voice })), { key: "storyContact" as const, voice: "สนใจรายละเอียดเพิ่มเติม ทักมาได้เลยนะคะ" }];
  const mgSecs = mgScript.map((sc) => secsOf(sc.voice));
  const mgPlans = planScenes(mgScript.map((sc, i) => ({ key: sc.key, voice: sc.voice, voiceSec: mgSecs[i], windows: sc.key === "storyContact" ? card : freeWindows(), fps: MOTION_FPS, ...(sc.key === "storyContact" ? {} : freeTail(motion.scenes[i], mgSecs[i])) })));
  writeFileSync(join(PUB, "audio/st-free-motion.wav"), silentWav(clipLength(mgPlans)));
  for (const [name, size] of [["st-free-motion", "portrait"], ["st-free-motion-wide", "landscape"]] as const) {
    writeFileSync(join(PUB, `props/${name}.json`), JSON.stringify(storyClipProps({ ...motion, size }, size, "", "F", CONTACT, mgPlans, mgScript, mgSecs, clipLength(mgPlans), "audio/st-free-motion.wav", shown.map((x) => x ?? undefined))));
  }

  // ละครตัวเส้น (design "stage", owner 2026-11-29): round 1's two clips, props/st-free-stage.json portrait and
  // st-free-stage-2.json landscape, every kind, trouble and help among them; round 2's (2026-11-30) story-shot clips,
  // props/st-free-stage-white.json portrait in the white look and st-free-stage-mix.json landscape in the dark, every
  // action, place, prop and camera among them (stage-samples.ts). Every layout and shot is held to its brief by the
  // app's own check, no scene painting a picture; their ambience comes from public/fx (remotion/sounds' st-*.mp3)
  const { checkShots, checkStage } = await import("@/lib/prompt-story/check");
  const { STAGE_SAMPLES, STAGE_SHOT_SAMPLES, STAGE_LOOK_SAMPLES } = await import("./stage-samples");
  for (const { name, size, input } of [...STAGE_SAMPLES, ...STAGE_SHOT_SAMPLES, ...STAGE_LOOK_SAMPLES]) {
    const bad = checkScript(input.scenes, input.brief);
    if (bad.length) throw new Error(`${name}: ${JSON.stringify(bad)}`);
    for (const sc of input.scenes) {
      if (sc.shots) {
        const m = checkShots(sc.shots, allowedFor(input.brief), deviceAllowed(input.brief));
        if (typeof m[0] === "string" || JSON.stringify(m) !== JSON.stringify(sc.shots)) throw new Error(`${name} shots: ${typeof m[0] === "string" ? m.join(", ") : `changed to ${JSON.stringify(m)}`}`);
        if (sc.stage) throw new Error(`${name}: a scene with both a layout and shots`);
        continue;
      }
      const m = checkStage(sc.stage, allowedFor(input.brief), deviceAllowed(input.brief));
      if (Array.isArray(m) || JSON.stringify(m) !== JSON.stringify(sc.stage)) throw new Error(`${name} ${sc.stage?.kind}: ${Array.isArray(m) ? m.join(", ") : `changed to ${JSON.stringify(m)}`}`);
    }
    if (pictureScenes(input) !== 0 || input.scenes.some((sc) => paints(sc, input.design))) throw new Error(`${name}: a stage scene paints a picture`);
    const sScript = [...input.scenes.map((sc) => ({ key: "freeScene" as const, voice: sc.voice })), { key: "storyContact" as const, voice: `สนใจรายละเอียดเพิ่มเติม ทักมาได้เลยนะ${input.narrator === "M" ? "ครับ" : "คะ"}` }];
    const sSecs = sScript.map((sc) => secsOf(sc.voice));
    const sPlans = planScenes(sScript.map((sc, i) => ({ key: sc.key, voice: sc.voice, voiceSec: sSecs[i], windows: sc.key === "storyContact" ? card : freeWindows(), fps: MOTION_FPS, ...(sc.key === "storyContact" ? {} : freeTail(input.scenes[i], sSecs[i])) })));
    writeFileSync(join(PUB, `audio/${name}.wav`), silentWav(clipLength(sPlans)));
    writeFileSync(join(PUB, `props/${name}.json`), JSON.stringify(storyClipProps(input, size, "", input.narrator ?? "F", CONTACT, sPlans, sScript, sSecs, clipLength(sPlans), `audio/${name}.wav`, sScript.map(() => undefined))));
  }
});

/**
 * A แบบปกติ sample for the ClassicClip composition (owner, 2026-10-20: "ย้ายที่เหลือเลย"): Life Protect, portrait, its
 * lead's portrait and its value table
 * with the pen notes, as props/c-lp.json. The voice is silence, a line about 9 letters a second.
 */
it.skipIf(Boolean(process.env.IHEALTHY))("prepares the แบบปกติ sample", async () => {
  const { quoteVideoFacts, quoteVideoScript } = await import("@/lib/quote-video/script");
  const { quotePartsFor } = await import("@/lib/quote-video/make");
  const { clipLength } = await import("@/lib/quote-video/timeline");
  const { REMOTION_DRAWING } = await import("@/lib/quote-video/remotion");
  for (const d of ["audio", "props", "card", "portraits"]) mkdirSync(join(PUB, d), { recursive: true });
  copyFileSync(join(APP, "public/card/family.jpg"), join(PUB, "card/family.jpg"));
  for (const file of readdirSync(join(ROOT, "portraits")).filter((f) => f.endsWith(".jpg"))) {
    copyFileSync(join(ROOT, "portraits", file), join(PUB, "portraits", file));
  }
  const input = { product: "LIFEPROTECT" as const, variant: "WLF19H", age: 35, sex: "M" as const, sumAssured: 1_000_000, style: "classic" as const, size: "portrait" as const };
  const script = quoteVideoScript(quoteVideoFacts(input, TODAY)!, "", "F", "full", {});
  const secs = script.map((s) => Math.max(2.5, [...s.voice].length / 9));
  const parts = quotePartsFor({ input, customer_name: "" }, CONTACT, secs);
  const total = clipLength(parts.plans);
  writeFileSync(join(PUB, "audio/c-lp.wav"), silentWav(total));
  const { layers, ...drawn } = parts.classic$!;
  writeFileSync(join(PUB, "props/c-lp.json"), JSON.stringify({
    composition: "ClassicClip", drawing: REMOTION_DRAWING, ...drawn, total, audio: "audio/c-lp.wav",
    scenes: parts.plans.map((p, i) => ({ key: p.key, voice: parts.script[i].voice, voiceSec: secs[i], start: p.start, dur: p.dur, frames: p.frames, ...(layers[i] ? { layer: layers[i] } : {}), ...(p.table ? { table: p.table } : {}) })),
  }));
});

/**
 * เขียนบน iPad samples (2026-12-25), so a release writes one on Google Cloud before any agent asks for it: the quote written
 * over, and a mind map on the black page, as props/ip-smoke-quote.json and ip-smoke-mind.json. The storyboard is the seeded
 * one (no key, no paid call), the voice silence, and the picture library, which only the live app has, is left out.
 */
it.skipIf(Boolean(process.env.IHEALTHY))("prepares the เขียนบน iPad samples", async () => {
  const { quoteVideoFacts, quoteVideoScript } = await import("@/lib/quote-video/script");
  const { quotePartsFor } = await import("@/lib/quote-video/make");
  const { clipLength } = await import("@/lib/quote-video/timeline");
  const { REMOTION_DRAWING } = await import("@/lib/quote-video/remotion");
  const base = { product: "LIFEPROTECT" as const, variant: "WLF19H", age: 35, sex: "M" as const, sumAssured: 1_000_000, style: "classic" as const, size: "portrait" as const, art: "ipad" as const };
  for (const [name, input] of [["quote", { ...base, pad: "quote" as const }], ["mind", { ...base, pad: "mind" as const, padDark: true as const }]] as const) {
    const script = quoteVideoScript(quoteVideoFacts(input, TODAY)!, "", "F", "full", {});
    const secs = script.map((s) => Math.max(2.5, [...s.voice].length / 9));
    const parts = quotePartsFor({ input, customer_name: "" }, CONTACT, secs);
    const total = clipLength(parts.plans);
    writeFileSync(join(PUB, `audio/ip-smoke-${name}.wav`), silentWav(total));
    const { layers, ...drawn } = parts.classic$!;
    if (drawn.art !== "ipad") throw new Error(`the iPad sample is drawn as ${drawn.art ?? "the card"}`);
    writeFileSync(join(PUB, `props/ip-smoke-${name}.json`), JSON.stringify({
      composition: "ClassicClip", drawing: REMOTION_DRAWING, ...drawn, board: [], total, audio: `audio/ip-smoke-${name}.wav`,
      scenes: parts.plans.map((p, i) => ({ key: p.key, voice: parts.script[i].voice, voiceSec: secs[i], start: p.start, dur: p.dur, frames: p.frames, ...(layers[i] ? { layer: layers[i] } : {}) })),
    }));
  }
});

/**
 * สูตรคลิป Motion samples (owner, 2026-11-11, mockup https://claude.ai/artifact/2yaTZU2RVFVmMn9VNi9K88, ก ก ก): the Life
 * Protect quote above (ชาย 35, ทุน 1 ล้าน) told as each recipe, as props/r-ask.json, r-life.json and r-versus.json, made
 * as the app makes a recipe clip (quotePartsFor on an input that asks for the recipe). The voice is the Mac's Narisa, as
 * the navy and paper clips have it, so each scene is as long as its spoken line makes it.
 */
it.skipIf(Boolean(process.env.IHEALTHY))("prepares the สูตรคลิป Motion samples", async () => {
  const { quotePartsFor } = await import("@/lib/quote-video/make");
  const { mixNarration, pcmSeconds } = await import("@/lib/quote-video/job");
  const { RECIPE_KEYS, recipeScript } = await import("@/lib/quote-video/recipes");
  const { quoteVideoFacts } = await import("@/lib/quote-video/script");
  const { clipLength } = await import("@/lib/quote-video/timeline");
  const { clipProps } = await import("@/lib/quote-video/remotion");
  for (const d of ["audio", "props"]) mkdirSync(join(PUB, d), { recursive: true });
  const report: Record<string, unknown> = {};
  for (const recipe of RECIPE_KEYS) {
    const input = { product: "LIFEPROTECT" as const, variant: "WLF19H", age: 35, sex: "M" as const, sumAssured: 1_000_000, style: "motion" as const, size: "portrait" as const, narrator: "F" as const, recipe };
    const pcms = narisa(join(OUT, `voice-r-${recipe}`), recipeScript(recipe, quoteVideoFacts(input)!, "F"));
    const secs = pcms.map((p) => pcmSeconds(p, 24000));
    // with a รายละเอียดเพิ่มเติม, so the closing card shows it as an agent's would (final review, 2026-11-12)
    const parts = quotePartsFor({ input, customer_name: "" }, { ...CONTACT, more: "ตัวแทนประกันชีวิต ใบอนุญาตเลขที่ 6501234567" }, secs);
    if (parts.motion$?.recipe !== recipe) throw new Error(`r-${recipe}: the app did not make it a recipe clip`);
    const total = clipLength(parts.plans);
    writeFileSync(join(PUB, `audio/r-${recipe}.wav`), mixNarration(pcms.map((pcm, i) => ({ pcm, at: parts.plans[i].voiceAt })), total, 24000));
    writeFileSync(join(PUB, `props/r-${recipe}.json`), JSON.stringify(clipProps(parts.motion$, parts.plans as never, parts.script, secs, total, `audio/r-${recipe}.wav`)));
    report[`r-${recipe}`] = { total, scenes: parts.plans.map((p, i) => ({ key: p.key, start: p.start, dur: p.dur, voiceAt: p.voiceAt, voiceSec: secs[i] })) };
  }
  writeFileSync(join(OUT, "prepare-recipes.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
});

/**
 * วิดีโอโฆษณา's sample (owner chose ก ×6 on the mockup, 2026-11-22; src/lib/ad-video): the Life Protect quote above
 * (ชาย 35, ทุน 1 ล้าน) as an ad in ผสม, on ไวท์บอร์ด, bodies ราคา and เงินไม่หาย, closing ทักแชทขอใบเสนอ, as
 * props/ad-lp.json, made as the app makes one (quotePartsFor on an input that carries the plan). Its two photos are
 * stand-ins drawn here (ad/stand-0.png, ad/stand-1.png): no picture AI is called. The voice is the Mac's Narisa.
 */
it.skipIf(Boolean(process.env.IHEALTHY))("prepares the วิดีโอโฆษณา sample", async () => {
  const { quotePartsFor } = await import("@/lib/quote-video/make");
  const { mixNarration, pcmSeconds } = await import("@/lib/quote-video/job");
  const { quoteVideoFacts } = await import("@/lib/quote-video/script");
  const { clipLength } = await import("@/lib/quote-video/timeline");
  const { clipProps } = await import("@/lib/quote-video/remotion");
  const { fixedPlan } = await import("@/lib/ad-video/plan");
  const { adScript } = await import("@/lib/ad-video/make");
  for (const d of ["audio", "props", "ad"]) mkdirSync(join(PUB, d), { recursive: true });
  // two stand-in photos, 9:16: a sky and a dusk, each with a few soft shapes so the slow push shows
  const stand = (top: string, foot: string, spot: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${foot}"/></linearGradient></defs>
    <rect width="1080" height="1920" fill="url(#g)"/>
    <circle cx="760" cy="520" r="210" fill="${spot}" opacity="0.55"/><circle cx="300" cy="980" r="150" fill="${spot}" opacity="0.35"/></svg>`;
  const pictures = ["ad/stand-0.png", null, null, "ad/stand-1.png"];
  await sharp(Buffer.from(stand("#7fb4e6", "#f3d9b1", "#fff3c4"))).png().toFile(join(PUB, pictures[0]!));
  await sharp(Buffer.from(stand("#3b2f63", "#e58a5b", "#ffd18a"))).png().toFile(join(PUB, pictures[3]!));
  const base = { product: "LIFEPROTECT" as const, variant: "WLF19H", age: 35, sex: "M" as const, sumAssured: 1_000_000, style: "motion" as const, size: "portrait" as const, length: "short" as const, narrator: "F" as const, theme: "board" as const };
  const facts = quoteVideoFacts(base, TODAY)!;
  const ad = fixedPlan(facts, { art: "mixed", mode: "pick", body: ["price", "value"], cta: "chat" });
  const input = { ...base, ad, pictures };
  const pcms = narisa(join(OUT, "voice-ad-lp"), adScript(facts, ad, "F"));
  const secs = pcms.map((p) => pcmSeconds(p, 24000));
  // with a รายละเอียดเพิ่มเติม, so the closing photo shows it as an agent's would (fix round 1, 2026-11-22)
  const contact = { ...CONTACT, more: "ตัวแทนประกันชีวิต ใบอนุญาตเลขที่ 6501234567" };
  const parts = quotePartsFor({ input, customer_name: "" }, contact, secs);
  if (!parts.motion$?.ad) throw new Error("ad-lp: the app did not make it an ad clip");
  if (parts.motion$.ad.photos.join() !== pictures.join()) throw new Error(`ad-lp: photos ${JSON.stringify(parts.motion$.ad.photos)}`);
  const total = clipLength(parts.plans);
  writeFileSync(join(PUB, "audio/ad-lp.wav"), mixNarration(pcms.map((pcm, i) => ({ pcm, at: parts.plans[i].voiceAt })), total, 24000));
  writeFileSync(join(PUB, "props/ad-lp.json"), JSON.stringify(clipProps(parts.motion$, parts.plans as never, parts.script, secs, total, "audio/ad-lp.wav")));
  // the same ad in ก (Motion only, no photo): the closing words as the Motion contact card's title, as props/ad-lp-motion.json
  const still = { ...ad, art: "motion" as const };
  const mParts = quotePartsFor({ input: { ...base, ad: still, pictures: [null, null, null, null] }, customer_name: "" }, contact, secs);
  if (mParts.motion$?.ad?.photos.some(Boolean)) throw new Error("ad-lp-motion: a photo in a Motion-only ad");
  writeFileSync(join(PUB, "props/ad-lp-motion.json"), JSON.stringify(clipProps(mParts.motion$!, mParts.plans as never, mParts.script, secs, clipLength(mParts.plans), "audio/ad-lp.wav")));
  console.log(JSON.stringify({ "ad-lp": { total, cta: parts.motion$.ad.cta, scenes: parts.plans.map((p, i) => ({ key: p.key, start: p.start, dur: p.dur, voice: parts.script[i].voice })) } }, null, 2));
});
