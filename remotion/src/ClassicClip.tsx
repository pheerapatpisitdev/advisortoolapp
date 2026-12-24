import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, Img, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { sceneLayer, tableImage, type DrawContext, type Layer } from "@/lib/quote-video/draw";
import { wideSceneLayer } from "@/lib/quote-video/classic-wide";
import { pensionTableImage } from "@/lib/quote-video/pension-table";
import { gsTableImage } from "@/lib/quote-video/gsaving-table";
import { noteDrawing } from "@/lib/quote-video/table-pen";
import { CLASSIC_BOXES } from "@/lib/quote-video/table-geo";
import { TRANSITIONS } from "@/lib/quote-video/job";
import { XFADE, type OverlayState, type TableMove } from "@/lib/quote-video/timeline";
import type { ClassicClipProps } from "@/lib/quote-video/remotion";
import { crossing, loadFonts, loadScriptFonts, SATORI_CSS } from "./Clip";
import { FxSound } from "./Fx";
import { transitionOf } from "@/lib/quote-video/fx";
import { classicCues } from "@/lib/quote-video/fx-cues";
import { KeepWords } from "./KeepWords";
import { StickClip } from "./StickClip";
import { WhiteboardClip } from "./WhiteboardClip";
import { IpadClip } from "./IpadClip";
import { insuredPortrait } from "./insured-portrait";
import { BAND_GAP, CARD_H, FigureCards, LifeRoad, ROAD_H, roadOf, spokenFigures, type Road, type SpokenFigure } from "@/lib/quote-video/classic-fill";

/**
 * A แบบปกติ clip drawn by Remotion (src/lib/quote-video/remotion.ts ClassicClipProps), layer for layer as buildJob
 * lays it in ffmpeg: the scene's base; the insured's age-group portrait or the family photo, pushed in
 * 1.00 → 1.12 as the zoompan does, or the value table in its window, moved as tableY says, with each finished pen
 * note on it from when it is done; then the overlay of the moment, each frame's state held until the next.
 */

export type { ClassicClipProps };

/** how far down the table stands at t: as the old ffmpeg cut moved it (tableY), each move eased in and out from where the last left it */
export function tableAt(moves: TableMove[], t: number): number {
  let from = 0;
  let y = 0;
  for (const m of moves) {
    const q = Math.min(1, Math.max(0, (t - m.at) / m.dur));
    y += (m.to - from) * (3 * q * q - 2 * q * q * q);
    from = m.to;
  }
  return y;
}

/** the overlay frame shown at scene time t: the last whose time has come (concatList holds each to the next) */
function stateAt(frames: { t: number; state: OverlayState }[], t: number): OverlayState | undefined {
  let at: OverlayState | undefined;
  for (const f of frames) if (f.t <= t + 1e-6) at = f.state;
  return at ?? frames[0]?.state;
}

function useReady(p: ClassicClipProps): { ready: boolean; photo?: string } {
  const [handle] = useState(() => delayRender("fonts and pictures"));
  const [ready, setReady] = useState(false);
  const [photo, setPhoto] = useState<string>();
  useEffect(() => {
    (async () => {
      await loadFonts();
      await loadScriptFonts(p.scriptFont);
      // the agent's photo on the card is drawn with a plain <img>: decoded before the first frame
      if (p.contact.photo) {
        const img = new Image();
        img.src = p.contact.photo;
        await img.decode();
      }
      // รูปลูกค้า (customer-photo.ts): decoded first too; one that will not load leaves the age-group portrait, no failed clip
      if (p.customerPhoto) {
        const img = new Image();
        img.src = p.customerPhoto;
        if (await img.decode().then(() => true, () => false)) setPhoto(p.customerPhoto);
      }
      setReady(true);
      continueRender(handle);
    })().catch((e) => { console.error(e); throw e; });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { ready, photo };
}

/** when each word of a scene is first lit, in scene time, from its overlay frames: Infinity for a word never reached */
function wordStarts(frames: { t: number; state: OverlayState }[], n: number): number[] {
  const at = Array.from({ length: n }, () => Infinity);
  for (const f of frames) for (let k = 0; k <= Math.min(f.state.word, n - 1); k++) if (at[k] === Infinity) at[k] = f.t;
  return at;
}

const clip01 = (x: number) => Math.max(0, Math.min(1, x));
/** the subtitle's band, and the foot line over it on a plan that has one: the lower band stops above them */
const SUBTITLE_TOP = 1920 - 120 - 110;
const NOTE_TOP = 1920 - 232 - 96;
/** the header row: nothing above this is the scene's own content */
const HEADER_FOOT = 220;
/** the most a scene's content is moved down to stand in the middle of the room */
const MAX_SHIFT = 220;

/** a figure written on the scene, where it stands */
/** header: on screen but not to be lit — in the header, or a figure that moves by itself */
interface Spot { value: number; x: number; y: number; w: number; h: number; header?: boolean }
/** where a portrait scene's own content starts and ends, and the figures written on it */
interface Measured { top: number; foot: number; spots: Spot[] }

/**
 * Where each portrait scene's own content stands (owner, 2026-12-17: "ใช้จอแนวตั้งให้เต็ม"): every scene's still layer
 * is laid out once, unseen, and the highest and lowest text, picture or filled box under the header are found, with
 * every figure written in it. The photo's box and the value table's window count too.
 */
function useMeasured(p: ClassicClipProps, ready: boolean, contexts: DrawContext[]): { measured: Measured[] | null; measure: ReactElement | null } {
  const portrait = p.size === "portrait";
  const [measured, setMeasured] = useState<Measured[] | null>(portrait ? null : []);
  const [handle] = useState(() => (portrait ? delayRender("lower band") : null));
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!portrait || !ready || measured || !root.current) return;
    const out: Measured[] = [];
    root.current.querySelectorAll<HTMLElement>(":scope > [data-scene]").forEach((el) => {
      const r0 = el.getBoundingClientRect();
      const k = r0.height / 1920 || 1;
      let top = Infinity;
      let foot = 0;
      const spots: Spot[] = [];
      const inside = (r: DOMRect) => {
        const y0 = (r.top - r0.top) / k;
        return r.height > 0 && y0 >= HEADER_FOOT && y0 < NOTE_TOP - 4 && r.height / k <= 1400;
      };
      const see = (r: DOMRect) => {
        if (!inside(r)) return;
        top = Math.min(top, (r.top - r0.top) / k);
        foot = Math.max(foot, (r.bottom - r0.top) / k);
      };
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (n.nodeType === Node.TEXT_NODE) {
          const text = n.textContent ?? "";
          if (!text.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          see(range.getBoundingClientRect());
          // a figure drawn only as its part grows in (a bar of a chart laid over the whole scene, unseen on this layer)
          // may not be there yet when it is said: it is not lit
          let still = true;
          for (let a = n.parentElement; a && a !== el; a = a.parentElement) {
            if (getComputedStyle(a).opacity === "0" && a.getBoundingClientRect().height / k > 1400) { still = false; break; }
          }
          for (const m of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
            const fig = document.createRange();
            fig.setStart(n, m.index ?? 0);
            fig.setEnd(n, (m.index ?? 0) + m[0].length);
            const r = fig.getBoundingClientRect();
            const y0 = (r.top - r0.top) / k;
            // a figure in the header (the insured's age, the sum) is on screen already: no card for it, nothing lit
            const header = r.height > 0 && y0 < HEADER_FOOT;
            if (!inside(r) && !header) continue;
            spots.push({ value: Number(m[0].replace(/,/g, "")), x: (r.left - r0.left) / k, y: y0, w: r.width / k, h: r.height / k, ...(header || !still ? { header: true } : {}) });
          }
          continue;
        }
        const e = n as HTMLElement;
        const cs = getComputedStyle(e);
        const tag = e.tagName.toLowerCase();
        const filled = (cs.backgroundColor && !/rgba\(.*,\s*0\)|transparent/.test(cs.backgroundColor)) || cs.backgroundImage !== "none"
          || parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderBottomWidth) > 0;
        if (tag === "img" || tag === "svg" || filled) see(e.getBoundingClientRect());
      }
      const s = Number(el.dataset.scene);
      const sc = p.scenes[s];
      const boxes = CLASSIC_BOXES.portrait;
      if (sc.layer === "photo") { top = Math.min(top, boxes.photo.y); foot = Math.max(foot, boxes.photo.y + boxes.photo.h); }
      if (sc.layer === "table") { top = Math.min(top, boxes.table.y); foot = Math.max(foot, boxes.table.y + boxes.table.h); }
      out[s] = { top: Number.isFinite(top) ? top : HEADER_FOOT, foot, spots };
    });
    setMeasured(out);
  }, [ready, measured]); // eslint-disable-line react-hooks/exhaustive-deps
  // the frame is taken once the scene has been laid out with what was measured
  useEffect(() => {
    if (measured && handle !== null) continueRender(handle);
  }, [measured, handle]);
  const measure = portrait && ready && !measured ? (
    <div ref={root} style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, visibility: "hidden", overflow: "hidden" }}>
      {p.scenes.map((sc, s) => (
        <div key={s} data-scene={s} style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, display: "flex" }}>
          {sceneLayer(sc.key, contexts[s], "base")}
        </div>
      ))}
    </div>
  ) : null;
  return { measured, measure };
}

/**
 * How one portrait scene stands (owner, 2026-12-17): each figure the voice says is lit where the scene writes it,
 * or, written nowhere, a card in the band under the content; the price scene adds the road of life; and the
 * content with its band is moved down to stand in the middle of the room between the header and the subtitle.
 */
interface Layout { shift: number; bandTop: number; road: Road | null; cards: SpokenFigure[]; marks: { f: SpokenFigure; spot: Spot }[] }
function layoutOf(p: ClassicClipProps, s: number, m: Measured, words: string[]): Layout {
  const sc = p.scenes[s];
  const none: Layout = { shift: 0, bandTop: 0, road: null, cards: [], marks: [] };
  if (sc.key === "contact") return none;
  const hookWords = sc.key === "lead" ? p.shown.hookWords ?? 0 : 0;
  const used = new Set<Spot>();
  const marks: Layout["marks"] = [];
  const unshown: SpokenFigure[] = [];
  for (const f of spokenFigures(words).filter((x) => x.k >= hookWords)) {
    const millions = f.unit?.startsWith("ล้าน") ? Math.round(f.value * 1_000_000) : undefined;
    const spot = m.spots.find((x) => !used.has(x) && (x.value === f.value || x.value === millions))
      ?? m.spots.find((x) => x.value === f.value || x.value === millions);
    if (spot) { used.add(spot); if (!spot.header) marks.push({ f, spot }); } else unshown.push(f);
  }
  const bottom = p.facts.screenNote ? NOTE_TOP - 16 : SUBTITLE_TOP - 16;
  const room = bottom - (m.foot + BAND_GAP);
  const roadWanted = sc.key === "price" ? roadOf(p.facts) : null;
  const tableScene = sc.layer === "table";
  const road = !tableScene && roadWanted && room >= ROAD_H ? roadWanted : null;
  const cardsFit = !tableScene && unshown.length > 0 && room >= CARD_H + (road ? ROAD_H + BAND_GAP : 0);
  const bandH = (road ? ROAD_H : 0) + (cardsFit ? CARD_H : 0) + (road && cardsFit ? BAND_GAP : 0);
  const block = m.foot - m.top + (bandH ? BAND_GAP + bandH : 0);
  const shift = Math.round(Math.max(0, Math.min(MAX_SHIFT, (bottom - m.top - block) / 2)));
  return { shift, bandTop: m.foot + shift + BAND_GAP, road, cards: cardsFit ? unshown : [], marks };
}

/** a figure the scene writes, lit the moment the voice says it: a gold glow that swells in and fades */
function SpokenMark({ spot, at, t, shift }: { spot: Spot; at: number; t: number; shift: number }) {
  if (t < at || t > at + 1.6) return null;
  const rise = clip01((t - at) / 0.18);
  const glow = rise * clip01(1 - (t - at - 0.6) / 1.0);
  // a pop: past full size and back in the first third of a second
  const q = clip01((t - at) / 0.32);
  const popped = 1 + 0.16 * Math.sin(Math.PI * q) * (1 - q * 0.4);
  const pad = Math.max(10, spot.h * 0.22);
  return (
    <div style={{ position: "absolute", left: spot.x - pad, top: spot.y + shift - pad / 2, width: spot.w + pad * 2, height: spot.h + pad, borderRadius: 18, background: `rgba(255,214,0,${0.6 * glow})`, border: `4px solid rgba(2,33,98,${0.5 * glow})`, transform: `scale(${popped})`, mixBlendMode: "multiply" }} />
  );
}

/** the band under one portrait scene's content at scene time t: the figures written nowhere as cards, the road of life */
function LowerBand({ lay, t, starts }: { lay: Layout; t: number; starts: number[] }) {
  if (!lay.cards.length && !lay.road) return null;
  const roadAt = Math.max(0.5, Number.isFinite(starts[0]) ? starts[0] + 0.3 : 0.5);
  return (
    <div style={{ position: "absolute", left: 70, top: lay.bandTop, width: 940, display: "flex", flexDirection: "column", alignItems: "center", fontFamily: "Plex", opacity: clip01(t / 0.3) }}>
      {lay.cards.length ? <FigureCards figures={lay.cards} saidAt={(k) => starts[k] ?? Infinity} t={t} /> : null}
      {lay.cards.length && lay.road ? <div style={{ height: BAND_GAP }} /> : null}
      {lay.road ? <LifeRoad road={lay.road} t={t} at={roadAt} /> : null}
    </div>
  );
}

/**
 * แบบปกติ as the card, แอนิเมชันแบบใหม่ (owner, 2026-12-17) when the props say art "stick", or ไวท์บอร์ด (owner,
 * 2026-12-21) when they say "whiteboard": the same scenes and voice
 */
export function ClassicClip(p: ClassicClipProps) {
  return p.art === "stick" ? <StickClip {...p} /> : p.art === "whiteboard" ? <WhiteboardClip {...p} /> : p.art === "ipad" ? <IpadClip {...p} /> : <CardClip {...p} />;
}

function CardClip(p: ClassicClipProps) {
  const frame = useCurrentFrame();
  const { fps, width: w } = useVideoConfig();
  const { ready, photo } = useReady(p);
  const table = useMemo(() => (p.facts.pension ? pensionTableImage(p.facts) : p.facts.gsaving ? gsTableImage(p.facts) : tableImage(p.facts)), [p.facts]);
  const contexts = useMemo(() => p.scenes.map((sc): DrawContext => ({
    facts: p.facts, narrator: p.narrator, customer: p.customer, contact: p.contact, ...(p.chart ? { chart: p.chart } : {}),
    words: sc.voice.split(" ").filter(Boolean), ...(p.notes && sc.layer === "table" ? { notes: p.notes } : {}), ...p.shown,
  })), [p]);
  const starts = useMemo(() => p.scenes.map((sc, s) => wordStarts(sc.frames, contexts[s].words.length)), [p, contexts]);
  const { measured, measure } = useMeasured(p, ready, contexts);
  const lays = useMemo(() => (measured && p.size === "portrait" ? p.scenes.map((_, s) => layoutOf(p, s, measured[s], contexts[s].words)) : null), [measured, p, contexts]);
  if (!ready) return null;
  if (measure) return <AbsoluteFill className="sat" style={{ background: "#000" }}><style>{SATORI_CSS}</style>{measure}</AbsoluteFill>;
  const T = frame / fps;
  const boxes = CLASSIC_BOXES[p.size];
  const portrait = insuredPortrait(p.facts);
  // A two-line headline overlays the bottom 190px in portrait videos. Leave room for the chin at full zoom.
  // the photo the AI redrew on white is drawn whole, as the portraits are (customer-photo.ts)
  const cut = Boolean(photo && p.customerPhotoCut);
  const underHeadline = (photo || portrait) && p.size === "portrait" && (p.shown.headline?.length ?? 0) > 1;
  const layers = p.scenes.map((sc, s) => {
    if (T < sc.start || T >= sc.start + sc.dur) return null;
    const t = T - sc.start;
    // the opening question: while the voice is on it the question is the picture; the figure counts up after it
    const hookWords = sc.key === "lead" && p.size === "portrait" ? p.shown.hookWords ?? 0 : 0;
    const hookEnd = hookWords ? starts[s][hookWords] ?? Infinity : 0;
    const hooking = hookWords > 0 && t < hookEnd;
    const lay = lays?.[s];
    const dy = lay?.shift ?? 0;
    const c: DrawContext = { ...contexts[s], ...(hookWords ? { hooking } : {}), ...(dy ? { shift: dy } : {}) };
    const after = (st: OverlayState | undefined): OverlayState | undefined => {
      if (!st || !hookWords || hooking) return st;
      const q = clip01((t - hookEnd - 0.2) / 1.4);
      return { ...st, count: Math.min(st.count, Math.floor(q * 24) / 24), sweep: st.sweep.map((x) => Math.min(x, clip01((t - hookEnd - 0.6) / 0.7))) };
    };
    const draw = (which: Layer, state?: OverlayState) => (p.size === "portrait" ? sceneLayer(sc.key, c, which, state) : wideSceneLayer(sc.key, c, which, p.size, state));
    let style: CSSProperties = {};
    const next = p.scenes[s + 1];
    if (t < XFADE && s > 0) style = crossing(transitionOf(sc.key, Boolean(p.fx), TRANSITIONS), t / XFADE, w).in;
    else if (next && T >= next.start) style = crossing(transitionOf(next.key, Boolean(p.fx), TRANSITIONS), (T - next.start) / XFADE, w).out;
    const win = boxes.table;
    const y = sc.table ? tableAt(sc.table.moves, t) : 0;
    return (
      <AbsoluteFill key={`${sc.key}-${s}`} style={{ overflow: "hidden", ...style }}>
        <KeepWords>{draw("base")}</KeepWords>
        {sc.layer === "photo" ? (
          <div style={{ position: "absolute", left: boxes.photo.x, top: boxes.photo.y + dy, width: boxes.photo.w, height: boxes.photo.h, overflow: "hidden" }}>
            <Img
              src={photo ?? staticFile(portrait ?? "card/family.jpg")}
              style={{
                width: "100%", height: underHeadline ? "86%" : "100%",
                // Keep the hairline in frame through the zoom, even in the wide photo boxes. The customer's own photo
                // fills its box (a phone photo is no cut-out on white), rounded as a card: cut so a face in the upper
                // half of a head-and-shoulders shot stays clear of the headline over the box's foot
                objectFit: (portrait && !photo) || cut ? "contain" : "cover",
                ...(photo && !cut ? { objectPosition: "center 40%", borderRadius: 24 } : {}),
                transformOrigin: photo && !cut ? "center 35%" : portrait || cut ? "center 22%" : "center",
                transform: `scale(${1 + 0.12 * Math.min(1, t / sc.dur)})`,
              }}
            />
          </div>
        ) : null}
        {sc.layer === "table" ? (
          <div style={{ position: "absolute", left: win.x, top: win.y + dy, width: win.w, height: Math.min(win.h, table.height), overflow: "hidden" }}>
            <div style={{ position: "absolute", left: 0, top: -y, width: table.width, height: table.height, display: "flex" }}>
              <KeepWords>{table.el}</KeepWords>
            </div>
            {(p.notes ?? []).map((n, k) => (t >= (sc.table?.shown[k] ?? 0) ? (
              <div key={k} style={{ position: "absolute", left: 0, top: -y, width: table.width, height: table.height, display: "flex" }}>{noteDrawing(n, table.height)}</div>
            ) : null))}
          </div>
        ) : null}
        <KeepWords>{draw("over", after(stateAt(sc.frames, t)))}</KeepWords>
        {lay && !hooking ? lay.marks.map(({ f, spot }, i) => <SpokenMark key={i} spot={spot} at={starts[s][f.k] ?? Infinity} t={t} shift={dy} />) : null}
        {lay && !hooking ? <LowerBand lay={lay} t={t} starts={starts[s]} /> : null}
      </AbsoluteFill>
    );
  });
  return (
    <AbsoluteFill className="sat" style={{ background: "#000" }}>
      <style>{SATORI_CSS}</style>
      {layers}
      <Audio src={/^https?:\/\//.test(p.audio) ? p.audio : staticFile(p.audio)} />
      {p.fx ? <FxSound music={p.fx.music} cues={classicCues(p.scenes)} scenes={p.scenes} total={p.total} fps={fps} /> : null}
    </AbsoluteFill>
  );
}
