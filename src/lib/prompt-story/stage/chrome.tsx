import type { JSX } from "react";
import { STORY_CLIP_COLORS } from "@/lib/card-theme";
import { captionShown, wordAt } from "@/lib/quote-video/caption";
import type { StoryContext } from "@/lib/quote-video/story-motion";
import { LEAD, SIZES, wordTimes, type VideoSize } from "@/lib/quote-video/timeline";
import { VIDEO_WORDS } from "@/lib/quote-video/video-words";
import { SMALL_PRINT } from "../motion/chrome";
import { abs, box } from "../motion/css";
import { ease, r2, rise } from "../motion/ease";
import { fitSize } from "../motion/fit";
import { frameAir, frameDust, SheetSvg } from "./layouts";
import type { StageAir } from "./air";
import { Cone, KANIT, KANIT_LETTER, STAGE_INK, type Light } from "./pieces";
import { pillTop, SHEET, sheetBox, subBox, WHOLE } from "./sheet";

/**
 * What runs over ละครตัวเส้น's scenes (owner, 2026-11-29, mockup v2's bottom third): the voice's subtitle on faint
 * pills, the agent's name and LINE in a pill under it, and the agent's card that closes the clip on the stage.
 * Pure functions of time.
 */

const C = STORY_CLIP_COLORS;
/** Kanit's letters against the ones caption.ts measures (Plex's): a little wider, so fewer fit the band */
const KANIT_WIDE = 1.1;
/** the subtitle band's widest, so a landscape line stays a line a viewer reads at a glance */
const SUB_MAX = 1400;
const SUB_BACK = "rgba(255,255,255,0.08)";
/** the subtitle pill's line: its type's line height and its padding above and below, in type sizes */
const SUB_LINE = 1.35 + 0.4;

/**
 * the voice's words a line-sized piece at a time (caption.ts), white on a faint pill, the word being spoken in gold.
 * A one-line piece sits at subBox's top; the pill is held by its foot, so a piece that wraps grows upward, never into
 * the agent's pill below.
 */
export function StageSubtitle({ words, voiceSec, size, t }: { words: string[]; voiceSec: number; size: VideoSize; t: number }): JSX.Element {
  const { w, h } = SIZES[size];
  const { top, fs } = subBox(size);
  const bottom = r2(h - top - SUB_LINE * fs);
  const maxWidth = Math.min(w - 120, SUB_MAX);
  const times = wordTimes(words.join(" "), voiceSec, LEAD);
  const shown = captionShown(words, (maxWidth - 1.2 * fs) / (fs * KANIT_WIDE), wordAt(words, t, voiceSec, LEAD));
  return (
    <div style={abs({ left: 60, width: w - 120, bottom, justifyContent: "center", alignItems: "flex-end", fontFamily: KANIT })}>
      <div style={box({ flexWrap: "wrap", justifyContent: "center", maxWidth, background: SUB_BACK, color: C.white, borderRadius: r2(0.3 * fs), padding: `${r2(0.2 * fs)}px ${r2(0.6 * fs)}px`, fontSize: fs, fontWeight: 500, lineHeight: 1.35, columnGap: r2(0.3 * fs) })}>
        {shown.map((i) => {
          const at = times[i];
          if (t >= at.from && t < at.to) return <div key={i} style={box({ color: C.stGoldTop })}>{words[i]}</div>;
          return <div key={i} style={box(t < at.from ? { opacity: 0.5 } : {})}>{words[i]}</div>;
        })}
      </div>
    </div>
  );
}

/** the agent's name and LINE (the name alone without one) in a pill at the frame's foot, on every scene but the card */
export function stagePill({ contact, size }: { contact: StoryContext["contact"]; size: VideoSize }): JSX.Element {
  const { w } = SIZES[size];
  const text = contact.line ? `${contact.name} · LINE ${contact.line}` : contact.name;
  const portrait = size === "portrait";
  const padX = portrait ? 44 : 24;
  const fs = fitSize(text, w - 120 - padX * 2, portrait ? 40 : 22, KANIT_LETTER);
  return (
    <div style={abs({ left: 0, width: w, top: pillTop(size), justifyContent: "center", fontFamily: KANIT })}>
      <div style={box({ fontSize: fs, fontWeight: 500, lineHeight: 1.3, whiteSpace: "nowrap", color: C.stContact, background: "rgba(255,255,255,0.06)", border: `${portrait ? 3 : 1.5}px solid rgba(${C.stGold},0.5)`, borderRadius: 999, padding: `${portrait ? 16 : 6}px ${padX}px` })}>{text}</div>
    </div>
  );
}

/**
 * The clip's last scene on the stage: a gold light, the agent's photo or initial, name and own lines, the kicker for
 * the customer or the general one, the two closing lines in the narrator's voice, phone and LINE, the small print
 * every agent's card carries (motion/chrome.tsx SMALL_PRINT, in its two halves so Thai breaks only at the space), and
 * the footer. Laid out on the sheet's box, in the clip's air (rain when the clip has rain, else dust; none = rain).
 */
export function stageContact({ contact, customer, narrator, size, t, clipT, air = "rain" }: {
  contact: StoryContext["contact"]; customer: string; narrator: "F" | "M"; size: VideoSize; t: number; clipT?: number; air?: StageAir;
}): JSX.Element {
  const { w, h } = SIZES[size];
  const b = sheetBox(size);
  const s = b.scale;
  const u = (n: number) => r2(n * s);
  const vw = VIDEO_WORDS.th;
  const kicker = customer ? vw.contactFor(customer) : vw.contactMore;
  const lines = vw.contactLines(narrator);
  const initial = [...contact.name.trim()][0] ?? "?";
  const more = contact.more ? contact.more.split("\n").filter(Boolean).slice(0, 2) : [];
  const inner = 480 * s;
  const face = u(136);
  const fit = (text: string, px: number) => fitSize(text, inner, u(px), KANIT_LETTER);
  const light: Light = { stage: WHOLE, x: SHEET.w / 2, spread: 170, opacity: 0.6 * ease(t / 0.7) };
  const tag = { fontSize: u(22), fontWeight: 500, lineHeight: 1.3, whiteSpace: "nowrap", borderRadius: 999, padding: `${u(6)}px ${u(16)}px` } as const;
  return (
    <div style={{ display: "flex", position: "relative", width: w, height: h, overflow: "hidden", background: C.stGround, fontFamily: KANIT }}>
      {frameAir({ size, t: clipT ?? t, air, amount: 0.3 })}
      <SheetSvg size={size}>
        <Cone {...light} rgb={C.stGold} />
      </SheetSvg>
      {air === "dust" ? frameDust({ size, t: clipT ?? t, lights: [light] }) : null}
      <div style={abs({ left: b.x, top: b.y, width: u(SHEET.w), height: u(SHEET.h), flexDirection: "column", alignItems: "center", justifyContent: "center" })}>
        <div style={box({ fontSize: fit(kicker, 24), fontWeight: 500, lineHeight: 1.3, whiteSpace: "nowrap", color: C.stContact, ...rise(t, 0.15, u(12)) })}>{kicker}</div>
        <div style={box({ fontSize: fit(lines[0], 32), fontWeight: 800, lineHeight: 1.25, whiteSpace: "nowrap", color: STAGE_INK.words, marginTop: u(8), ...rise(t, 0.33, u(16)) })}>{lines[0]}</div>
        <div style={box({ fontSize: fit(lines[1], 32), fontWeight: 800, lineHeight: 1.25, whiteSpace: "nowrap", color: C.stGoldTop, ...rise(t, 0.51, u(16)) })}>{lines[1]}</div>
        <div style={box({ width: face, height: face, flexShrink: 0, borderRadius: face / 2, overflow: "hidden", marginTop: u(26), border: `${u(4)}px solid ${C.stGoldTop}`, background: C.stGoldBottom, alignItems: "center", justifyContent: "center", ...rise(t, 0.7, u(20), 0.8) })}>
          {contact.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={contact.photo} width={face} height={face} alt="" style={{ width: face, height: face, objectFit: "cover" }} />
          ) : (
            <div style={box({ fontSize: u(64), fontWeight: 800, lineHeight: 1, color: STAGE_INK.onGold })}>{initial}</div>
          )}
        </div>
        <div style={box({ flexDirection: "column", alignItems: "center", marginTop: u(14), ...rise(t, 0.85, u(16)) })}>
          <div style={box({ fontSize: fit(contact.name, 40), fontWeight: 800, lineHeight: 1.25, whiteSpace: "nowrap", color: STAGE_INK.words })}>{contact.name}</div>
          {more.map((l, i) => <div key={i} style={box({ fontSize: fit(l, 20), fontWeight: 500, lineHeight: 1.3, whiteSpace: "nowrap", color: C.stContact })}>{l}</div>)}
        </div>
        <div style={box({ flexWrap: "wrap", justifyContent: "center", gap: u(10), marginTop: u(16), ...rise(t, 1, u(16)) })}>
          <div style={box({ ...tag, color: C.stContact, border: `${u(1.5)}px solid rgba(${C.stGold},0.5)` })}>{`${vw.phone} ${contact.phone}`}</div>
          {contact.line ? <div style={box({ ...tag, color: STAGE_INK.onGold, background: C.stGoldPill })}>{`LINE ${contact.line}`}</div> : null}
        </div>
        <div style={box({ flexWrap: "wrap", justifyContent: "center", width: inner, fontSize: u(14), fontWeight: 500, lineHeight: 1.4, color: C.stContact, columnGap: u(5), marginTop: u(16), opacity: r2(0.7 * ease((t - 1.4) / 0.4)) })}>
          {SMALL_PRINT.map((l) => <div key={l} style={box({ whiteSpace: "nowrap" })}>{l}</div>)}
        </div>
      </div>
      <div style={abs({ left: 0, width: w, bottom: 27, justifyContent: "center", fontSize: 24, fontWeight: 500, opacity: 0.55, color: C.stContact })}>Application by www.advisortool.app</div>
    </div>
  );
}
