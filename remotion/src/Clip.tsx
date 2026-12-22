import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { motionBackground, motionBgHeight, motionFrame, type MotionContext } from "@/lib/quote-video/motion";
import { cinematicHero } from "@/lib/quote-video/cinematic";
import { wideQuoteFrame } from "@/lib/quote-video/wide";
import { lookFill, lookOf, mineFront, themeBack, themeBackground, themed } from "@/lib/quote-video/themes";
import { TRANSITIONS } from "@/lib/quote-video/job";
import { XFADE } from "@/lib/quote-video/timeline";
import { festivalBack, festivalFront } from "@/lib/quote-video/festival-decor";
import { kineticFrame } from "@/lib/quote-video/kinetic";
import { mascotFront } from "@/lib/quote-video/mascot";
import { carryFront } from "@/lib/quote-video/carry";
import { chatFrame } from "@/lib/quote-video/chat";
import { SCRIPT_RANGE, type ClipProps } from "@/lib/quote-video/remotion";
import { KeepWords } from "./KeepWords";
import { FxSound } from "./Fx";
import { setFxBlur } from "@/lib/quote-video/motion";
import { transitionOf } from "@/lib/quote-video/fx";
import { quoteCues } from "@/lib/quote-video/fx-cues";
import { fxIcon, iconFor } from "@/lib/quote-video/fx-icons";
import { recipeFigures } from "@/lib/quote-video/recipes";
import { recipeFrame, recipeJoin } from "@/lib/quote-video/recipes-draw";
import type { RecipeClip } from "@/lib/quote-video/recipe-blocks";
import { AdDisclaimer, AdPhotoScene, bodyFigure, ctaTitle } from "@/lib/ad-video/draw";
import type { AdBodyKey } from "@/lib/ad-video/keys";

/**
 * วิดีโอนำเสนอ's Motion Graphic clip drawn by Remotion (owner 2026-10-17; src/lib/quote-video/remotion.ts). The frames are
 * the app's own: motionFrame (motion.tsx) at the scene's time, repainted by themed (themes.tsx),
 * with the theme's hero and ground from the same functions. What the current engine
 * does in ffmpeg — the ground drifting under each scene, the cross-fades — is done here, at every
 * one of the 30 frames a second rather than 12.
 */

export type { ClipProps };

/** satori lays every box out as a flex box (yoga): Chrome is told the same, so the positions match */
export const SATORI_CSS = `
.sat div, .sat span { display: flex; position: relative; box-sizing: border-box; min-width: 0; min-height: 0; }
.sat { font-synthesis: none; -webkit-font-smoothing: antialiased; }
`;
export const FONTS: [string, string, number][] = [
  ["Plex", "fonts/IBMPlexSansThai-Regular.ttf", 400], ["Plex", "fonts/IBMPlexSansThai-SemiBold.ttf", 600],
  ["Mali", "fonts/Mali-400.ttf", 400], ["Mali", "fonts/Mali-600.ttf", 600], ["Sriracha", "fonts/Sriracha-400.ttf", 400],
  // สูตรคลิป Motion (recipes-draw.tsx): เปิดด้วยคำถาม's heavy Kanit, เส้นชีวิต's Trirong, at the weights their frames use
  ["Kanit", "fonts/Kanit-500.ttf", 500], ["Kanit", "fonts/Kanit-800.ttf", 800], ["Kanit", "fonts/Kanit-900.ttf", 900],
  // โมชันกราฟิก (prompt-story design "motion"): Prompt for every word of the look
  ["Prompt", "fonts/Prompt-400.ttf", 400], ["Prompt", "fonts/Prompt-600.ttf", 600], ["Prompt", "fonts/Prompt-800.ttf", 800],
  ["Trirong", "fonts/Trirong-400.ttf", 400], ["Trirong", "fonts/Trirong-600.ttf", 600], ["Trirong", "fonts/Trirong-700.ttf", 700],
];

/**
 * The symbols satori takes from Noto Sans Symbols 2 for letters the card's fonts lack (draw-png.ts FALLBACK) —
 * ☐ ✓ ✗ ★ and the like: the same face here, under each family's name for those letters only, at both weights,
 * so Chrome draws them as satori does rather than in whatever face the machine has.
 */
const SYMBOLS = { file: "fonts/NotoSansSymbols2-400.ttf", range: "U+2190-21FF, U+2300-23FF, U+2460-24FF, U+25A0-27BF, U+2900-297F, U+2B00-2BFF, U+1F100-1F1FF" };

/**
 * the fonts every Remotion clip draws in, in satori's order of fallback. Chrome tries a family's faces last-added
 * first and moves on when a face lacks the letter, so each family gets, added in this order: Noto Sans Symbols 2 for
 * the symbol ranges (SYMBOLS), then Plex under its name (satori's next font for a letter Mali or Sriracha lacks,
 * such as ✓), then its own faces. A letter the family has is drawn in it, ✓ in a Mali line in Plex, ☐ in Symbols 2.
 */
export async function loadFonts(): Promise<void> {
  const families = [...new Set(FONTS.map(([family]) => family))];
  const plex = FONTS.filter(([family]) => family === "Plex");
  const face = (family: string, file: string, weight: number, unicodeRange?: string) =>
    new FontFace(family, `url(${staticFile(file)})`, { weight: String(weight), ...(unicodeRange ? { unicodeRange } : {}) }).load();
  const symbols = await Promise.all(families.flatMap((family) => [400, 600].map((weight) => face(family, SYMBOLS.file, weight, SYMBOLS.range))));
  const plexUnder = await Promise.all(families.filter((family) => family !== "Plex").flatMap((family) => plex.map(([, file, weight]) => face(family, file, weight))));
  const own = await Promise.all(FONTS.map(([family, file, weight]) => face(family, file, weight)));
  for (const f of [...symbols, ...plexUnder, ...own]) document.fonts.add(f);
}

/**
 * Chinese, Russian, Burmese: the clip's Noto face under each family's own name, for the letters that family has
 * not got, as satori falls back to it; Thai, Latin and the figures stay as they are
 */
export async function loadScriptFonts(scriptFont?: { url: string; weight: number }[]): Promise<void> {
  const families = [...new Set(FONTS.map(([family]) => family))];
  await Promise.all((scriptFont ?? []).flatMap(({ url, weight }) => families.map(async (family) => {
    const f = new FontFace(family, `url(${/^https?:\/\//.test(url) ? url : staticFile(url)})`, { weight: String(weight), unicodeRange: SCRIPT_RANGE });
    document.fonts.add(await f.load());
  })));
}

/**
 * วิดีโอโฆษณา's photos, each as a link or the bundle's file, and null where the scene has none or it would not load;
 * faceless: the agent's own photo would not load, so the ad's cards show their initial instead
 */
interface Loaded { ground: ReactNode; photos: (string | null)[]; faceless?: boolean }

const asUrl = (at: string) => (/^https?:\/\//.test(at) ? at : staticFile(at));

/** pictures already decoded, held so the page keeps them: the frames' plain <img>s then draw at once (as StoryClip's) */
const held: HTMLImageElement[] = [];
async function decoded(src: string): Promise<boolean> {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    held.push(img);
    return true;
  } catch (e) {
    console.error(`picture ${src} did not load`, e);
    return false;
  }
}

/**
 * วิดีโอโฆษณา's photos, and the agent's own photo its closing card shows, decoded before the first frame (the frames
 * draw plain <img>s, which Remotion does not wait for). A photo that will not load leaves its scene on the theme's
 * frame, as a photo that failed to draw does (spec, Photos).
 */
async function adPhotos(p: ClipProps): Promise<{ photos: (string | null)[]; faceless?: boolean }> {
  if (!p.ad) return { photos: [] };
  const faceless = p.contact.photo ? !(await decoded(p.contact.photo)) : false;
  const photos = await Promise.all(p.ad.photos.map(async (at) => (at && (await decoded(asUrl(at))) ? asUrl(at) : null)));
  return { photos, ...(faceless ? { faceless } : {}) };
}

function useLoaded(p: ClipProps, w: number, h: number): Loaded | null {
  const [handle] = useState(() => delayRender("fonts and pictures"));
  const [got, setGot] = useState<Loaded | null>(null);
  useEffect(() => {
    (async () => {
      await loadFonts();
      await loadScriptFonts(p.scriptFont);
      // a recipe clip draws its own ground (recipes-draw.tsx): no theme background to fetch
      if (p.recipe) {
        setGot({ ground: null, photos: [] });
        continueRender(handle);
        return;
      }
      const bgH = motionBgHeight({ h });
      // วาดมือบนกระดาษ's opening of hand-drawn faces left with the faces (owner chose ก, 2026-11-17): every theme opens on the shield and the family
      const ground = await themeBackground(p.theme, { w, h }, bgH, lookOf(p));
      setGot({ ground: ground ?? motionBackground({ w, h }), ...(await adPhotos(p)) });
      continueRender(handle);
    })().catch((e) => { console.error(e); throw e; });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return got;
}

/** ffmpeg's xfade, as job.ts names it per scene: how the outgoing and incoming scenes look at q (0 → 1) */
/** ease-in-out (cubic): the join starts and ends softly instead of at one steady speed */
const ease = (x: number) => { const v = Math.min(1, Math.max(0, x)); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };

export function crossing(kind: string, raw: number, w: number): { out: CSSProperties; in: CSSProperties } {
  const q = ease(raw);
  switch (kind) {
    // ลูกเล่นคลิปใหม่'s fourth way in (fx.ts): the scene uncovered from left to right
    case "wipe": return { out: {}, in: { clipPath: `inset(0 ${((1 - q) * 100).toFixed(1)}% 0 0)` } };
    case "slideleft": return { out: { transform: `translateX(${-q * w}px)` }, in: { transform: `translateX(${(1 - q) * w}px)` } };
    case "zoomin": {
      // ffmpeg: the first zooms to 2× over the first half, then the second fades in over it
      const zoom = 1 / Math.max(1 - q, 0.5);
      const x = Math.min(1, Math.max(0, (q - 0.5) / 0.5));
      return { out: { transform: `scale(${zoom})` }, in: { opacity: x * x * (3 - 2 * x) } };
    }
    default: return { out: {}, in: { opacity: q } };
  }
}

export function Clip(p: ClipProps) {
  const frame = useCurrentFrame();
  const { fps, width: w, height: h } = useVideoConfig();
  const got = useLoaded(p, w, h);
  // ลูกเล่นคลิปใหม่ (fx.ts): set for every frame, so a clip without it draws exactly as before
  setFxBlur(Boolean(p.fx));
  if (!got) return null;
  const T = frame / fps;
  const fest = p.theme === "festival" ? p.festival : undefined;
  const now = [...p.scenes].reverse().find((sc) => sc.start <= T);
  // แชทถาม-ตอบ (chat.tsx): one conversation over the whole clip, a ติ๊ง as each question comes in
  if (p.theme === "chat") {
    return (
      <AbsoluteFill className="sat" style={{ background: "#000" }}>
        <style>{SATORI_CSS}</style>
        {chatFrame({ facts: p.facts, sex: p.sex, contact: p.contact, scenes: p.scenes }, T, w, h)}
        <Audio src={/^https?:\/\//.test(p.audio) ? p.audio : staticFile(p.audio)} />
        {/* the conversation keeps its own ติ๊ง: the new look adds the music only */}
        {p.fx ? <FxSound music={p.fx.music} cues={[]} scenes={p.scenes} total={p.total} fps={fps} /> : null}
        {p.scenes.map((sc) => (
          <Sequence key={sc.key + sc.start} from={Math.round(sc.start * fps)} durationInFrames={Math.round(0.6 * fps)}>
            <Audio src={staticFile("video/ding.wav")} volume={0.5} />
          </Sequence>
        ))}
      </AbsoluteFill>
    );
  }
  // สูตรคลิป Motion (recipes-draw.tsx): the whole clip in the recipe's own look, with no theme, ground, hero, festival, mascot,
  // carried figure or icon; its scenes join as the recipe says (a "cut" puts the incoming scene over the outgoing one as it is)
  if (p.recipe) {
    const figures = recipeFigures(p.facts);
    if (!figures) throw new Error("recipe does not fit");
    const clip: RecipeClip = { facts: p.facts, figures, contact: p.contact, total: p.total, scenes: p.scenes };
    const join = recipeJoin(p.recipe);
    const recipe = p.recipe;
    return (
      <AbsoluteFill className="sat" style={{ background: "#000" }}>
        <style>{SATORI_CSS}</style>
        {p.scenes.map((sc, s) => {
          if (T < sc.start || T >= sc.start + sc.dur) return null;
          const t = T - sc.start;
          const next = p.scenes[s + 1];
          let style: CSSProperties = {};
          if (join !== "cut" && t < XFADE && s > 0) style = crossing(join, t / XFADE, w).in;
          else if (join !== "cut" && next && T >= next.start) style = crossing(join, (T - next.start) / XFADE, w).out;
          return (
            <AbsoluteFill key={s} style={{ overflow: "hidden", ...style }}>
              <KeepWords>{recipeFrame(recipe, clip, s, t, T, w, h)}</KeepWords>
            </AbsoluteFill>
          );
        })}
        <Audio src={/^https?:\/\//.test(p.audio) ? p.audio : staticFile(p.audio)} />
        {/* the joins' clicks alone, as ตัวหนังสือเด้ง has them: the recipe's own entrances carry the rest */}
        {p.fx ? <FxSound music={p.fx.music} cues={quoteCues(p.scenes, p.facts, false).filter((c) => c.sound === "click")} scenes={p.scenes} total={p.total} fps={fps} /> : null}
      </AbsoluteFill>
    );
  }
  const drift = motionBgHeight({ h }) - h;
  const layers = p.scenes.map((sc, s) => {
    if (T < sc.start || T >= sc.start + sc.dur) return null;
    const t = T - sc.start;
    // วิดีโอโฆษณา: the agent's photo dropped when it would not load (their initial instead), the closing words as the
    // contact card's title (ad-video/draw.tsx ctaTitle); every other clip's context is exactly as before
    const contact = got.faceless ? { ...p.contact, photo: undefined } : p.contact;
    const c: MotionContext = {
      facts: p.facts, narrator: p.narrator, customer: p.customer, contact,
      words: sc.voice.split(" ").filter(Boolean), voiceSec: sc.voiceSec, ...p.shown,
      ...(p.theme === "cinematic" ? { hero: cinematicHero } : {}),
      ...(p.ad && sc.key === "contact" ? { ctaTitle: ctaTitle(p.ad.cta, w) } : {}),
    };
    // the ground drifts up the scene (down on every other one), as buildJob's crop does
    const y = drift * ease(s % 2 ? 1 - t / sc.dur : t / sc.dur);
    let style: CSSProperties = {};
    const next = p.scenes[s + 1];
    if (t < XFADE && s > 0) style = crossing(transitionOf(sc.key, Boolean(p.fx), TRANSITIONS), t / XFADE, w).in;
    else if (next && T >= next.start) style = crossing(transitionOf(next.key, Boolean(p.fx), TRANSITIONS), (T - next.start) / XFADE, w).out;
    // ตัวหนังสือเด้ง (kinetic.tsx): the scene's spoken words alone, in place of its drawing
    if (p.theme === "kinetic") {
      return (
        <AbsoluteFill key={sc.key} style={{ overflow: "hidden", ...style }}>
          {kineticFrame({ voice: sc.voice, voiceSec: sc.voiceSec, index: s, header: p.facts.planLine, ...(sc.key === "contact" ? { contact: p.contact } : {}), credit: p.contact.credit }, t, w, h)}
        </AbsoluteFill>
      );
    }
    // วิดีโอโฆษณา (ad-video/draw.tsx): a scene with its photo draws on it in place of the theme's frame; the regulator's
    // line on the last scene, outside KeepWords so its one long Thai run can break
    const ad = p.ad;
    const note = ad && s === p.scenes.length - 1 ? AdDisclaimer({ w }) : null;
    const photo = ad ? got.photos[s] : null;
    if (ad && photo) {
      const kind = sc.key === "lead" ? "hook" : sc.key === "contact" ? "close" : "body";
      return (
        <AbsoluteFill key={sc.key} style={{ overflow: "hidden", ...style }}>
          <KeepWords>{AdPhotoScene({
            src: photo, t, dur: sc.dur, w, h, kind, credit: p.contact.credit,
            ...(kind === "hook" ? { headline: p.shown.headline } : kind === "body" ? { line: bodyFigure(p.facts, sc.key as AdBodyKey) } : { cta: ad.cta, contact, footNote: p.facts.footNote }),
          })}</KeepWords>
          {note}
        </AbsoluteFill>
      );
    }
    const portrait = !p.size || p.size === "portrait";
    // ลูกเล่นคลิปใหม่'s icon, in the frame so the theme repaints it with the rest (fx-icons.tsx)
    const icon = p.fx && portrait ? iconFor(p.facts.product, sc.key) : null;
    const frameOf = portrait ? motionFrame(sc.key, c, t) : wideQuoteFrame(sc.key, c, t, p.size as "square" | "landscape");
    const drawn = icon ? <div style={{ display: "flex", position: "relative", width: w, height: h }}>{frameOf}{fxIcon(icon, t)}</div> : frameOf;
    return (
      <AbsoluteFill key={sc.key} style={{ overflow: "hidden", ...style }}>
        <div style={{ position: "absolute", left: 0, top: -y, width: w, display: "flex", transformOrigin: "50% 30%", transform: `scale(${(1 + 0.04 * ease(t / sc.dur)).toFixed(4)})` }}>{got.ground}</div>
        {themeBack(p.theme, w, h, lookOf(p))}
        {fest ? festivalBack(fest.key, T, w, h) : null}
        {/* Thai lines break at spaces only, as satori breaks them (KeepWords; owner chose ก, 2026-10-19) */}
        <KeepWords>{themed(drawn, p.theme, lookOf(p))}</KeepWords>
        {note}
      </AbsoluteFill>
    );
  });
  return (
    <AbsoluteFill className="sat" style={{ background: "#000" }}>
      <style>{SATORI_CSS}</style>
      {/* ธีมเทศกาล (festival-decor.tsx): its decorations go in each scene's layer, its greeting over all */}
      {layers}
      {/* the next scene's figure carried over each join (carry.tsx), and น้องโล่ (mascot.tsx) in the scene now on */}
      {p.carry && p.theme !== "kinetic" ? carryFront(p.scenes, p.facts, T, w, h, lookFill(p.theme, lookOf(p))) : null}
      {p.mascot && p.theme !== "kinetic" && now ? mascotFront(now.key, T - now.start, T, w, h) : null}
      {fest ? festivalFront(fest.key, fest.greeting, w, h) : null}
      {p.theme === "mine" && p.myColor ? mineFront(p.myColor, p.contact, w, h) : null}
      <Audio src={/^https?:\/\//.test(p.audio) ? p.audio : staticFile(p.audio)} />
      {p.fx ? <FxSound music={p.fx.music} cues={p.theme === "kinetic" ? quoteCues(p.scenes, p.facts, false).filter((c) => c.sound === "click") : quoteCues(p.scenes, p.facts, !p.size || p.size === "portrait")} scenes={p.scenes} total={p.total} fps={fps} /> : null}
    </AbsoluteFill>
  );
}
