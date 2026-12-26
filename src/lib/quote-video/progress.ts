/**
 * How far along a วิดีโอนำเสนอ clip is, as a bar and a percentage (owner, 2026-10-13; spec
 * docs/superpowers/specs/2026-10-13-video-story-brief-design.md, round 0).
 *
 * The steps before rendering are counted for real: produce (make.ts) writes each line spoken and
 * each scene drawn to the row's `progress`. The Cloud Run render reports nothing back, so its part
 * of the bar runs on the time past clips of the same kind took, and waits at 98% past it. The bar
 * is split by measured time: rendering is most of a clip's making. Pure and browser-safe.
 */

import { readRecipe } from "./recipe-keys";

/** "pictures": a คลิปตามโจทย์'s painted pictures, before its voice */
export type ProgressStep = "pictures" | "voice" | "files" | "draw" | "submit";
/** what produce has done, on the row: `done` of `of` lines spoken or scenes drawn */
export interface ProgressNote { step: ProgressStep; done: number; of: number }

export type ClipKind = `${"classic" | "motion" | "remotion"}-${"short" | "full" | "long" | "max"}` | "fhc" | "story" | "story-remotion";
/** seconds: from asking to the render starting, and the render itself */
export interface Estimate { pre: number; render: number }

/**
 * Medians of the finished clips, measured 2026-10-13 (classic full 13 clips, short 2, Motion 1,
 * FHC 2): the guess for a kind with too few finished clips of its own.
 */
export const DEFAULT_ESTIMATES: Record<ClipKind, Estimate> = {
  "classic-full": { pre: 90, render: 265 },
  "classic-short": { pre: 30, render: 260 },
  "motion-full": { pre: 45, render: 155 },
  "motion-short": { pre: 30, render: 120 },
  // the longer clips (owner, 2026-10-13), guessed from the full ones until they have their own: ~1.8× and ~2.4× the voice and frames
  "classic-long": { pre: 160, render: 470 },
  "classic-max": { pre: 215, render: 640 },
  "motion-long": { pre: 80, render: 280 },
  "motion-max": { pre: 110, render: 370 },
  // Motion Graphic drawn by Remotion (owner, 2026-10-17; remotion.ts): no drawing before the render, which the
  // trial measured at 45–73 s on Cloud Run for a full clip, plus its start; the other lengths scaled as above
  "remotion-full": { pre: 35, render: 90 },
  "remotion-short": { pre: 25, render: 45 },
  "remotion-long": { pre: 60, render: 165 },
  "remotion-max": { pre: 80, render: 220 },
  fhc: { pre: 45, render: 155 },
  // คลิปเล่าเรื่อง (owner, 2026-10-15): guessed as an FHC summary until it has its own
  story: { pre: 60, render: 155 },
  // คลิปเล่าเรื่อง and คลิปตามโจทย์ drawn by Remotion (2026-10-19): the voice up, then the render; a guess until clips are made
  "story-remotion": { pre: 30, render: 75 },
};
/** fewer finished clips of a kind than this, and its default stands */
export const MIN_SAMPLES = 3;
/** of each kind, only this many of the latest finished clips count */
export const RECENT = 20;
/** a render longer than this is a clip that hung, not a measure */
export const MAX_RENDER_SEC = 15 * 60;

export function clipKind(input: { fhc?: unknown; style?: unknown; length?: unknown; product?: unknown; engine?: unknown; recipe?: unknown }): ClipKind {
  if (input.fhc) return "fhc";
  // คลิปชวนคน is only ever drawn by Remotion
  if (input.product === "RECRUIT") return "story-remotion";
  if (input.product === "STORY" || input.product === "FREESTORY") return input.engine === "remotion" ? "story-remotion" : "story";
  // สูตรคลิป Motion is stored as the 15-second clip but runs about 25 seconds, drawn by Remotion (final review, 2026-11-12)
  if (input.style === "motion" && readRecipe(input.recipe)) return "remotion-full";
  const length = input.length === "short" || input.length === "long" || input.length === "max" ? input.length : "full";
  // แชทถาม-ตอบ is drawn the Motion way (make.ts)
  return `${input.style === "motion" || input.style === "chat" ? (input.engine === "remotion" ? "remotion" : "motion") : "classic"}-${length}`;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Each kind's estimate from finished clips' times (seconds), newest first: the latest RECENT of a
 * kind count. A kind with too few keeps its default.
 */
export function estimatesFrom(samples: { kind: ClipKind; pre: number; render: number }[]): Record<ClipKind, Estimate> {
  const out = { ...DEFAULT_ESTIMATES };
  for (const kind of Object.keys(out) as ClipKind[]) {
    const mine = samples.filter((s) => s.kind === kind && s.pre >= 0 && s.render > 0 && s.render <= MAX_RENDER_SEC).slice(0, RECENT);
    if (mine.length >= MIN_SAMPLES) out[kind] = { pre: median(mine.map((s) => s.pre)), render: median(mine.map((s) => s.render)) };
  }
  return out;
}

/** A clip being made, as the list read it: seconds since it was asked for, and since its render began. */
export interface ProgressState {
  status: "drawing" | "rendering";
  note: ProgressNote | null;
  sinceStart: number;
  sinceRender: number | null;
  est: Estimate;
}
export interface ProgressView { pct: number; text: string; leftSec: number | null }

/** where each step before rendering starts and ends, as a share of that part of the bar */
// a คลิปตามโจทย์'s pictures share the voice's part: the bar counts them, then counts the voice from its start
const SPAN: Record<ProgressStep, [number, number]> = { pictures: [0, 0.35], voice: [0, 0.35], files: [0.35, 0.45], draw: [0.45, 0.9], submit: [0.9, 1] };
/** the most the bar shows before the clip is done */
export const HOLD = 98;

/** the share of the bar before rendering: its share of the time, kept between 15% and 60% */
export const preShare = (e: Estimate) => Math.min(0.6, Math.max(0.15, e.pre / Math.max(1, e.pre + e.render)));

function stepText(n: ProgressNote | null): string {
  if (!n) return "เริ่มทำ…";
  switch (n.step) {
    // no picture to paint (every scene a device) is no picture step to show
    case "pictures": return n.of > 0 ? `วาดรูปประกอบ ${n.done}/${n.of}` : "เริ่มทำ…";
    case "voice": return `ทำเสียงแล้ว ${n.done}/${n.of} ประโยค`;
    case "files": return "เตรียมไฟล์";
    case "draw": return `วาดภาพแล้ว ${n.done}/${n.of} ฉาก`;
    case "submit": return "ส่งไปรวมเป็นวิดีโอ";
  }
}

/** how far a clip being made is: the board runs the bar on from here between its reads */
export function progressAt(v: { status: string; job?: unknown; progress?: unknown; created_at: string; input: unknown }, est: Record<ClipKind, Estimate>, now: number): ProgressState | null {
  if (v.status !== "drawing" && v.status !== "rendering") return null;
  const started = v.status === "rendering" ? Date.parse((v.job as { startedAt?: string } | null)?.startedAt ?? "") : NaN;
  return {
    status: v.status, note: readNote(v.progress),
    sinceStart: Math.max(0, (now - Date.parse(v.created_at)) / 1000),
    sinceRender: Number.isFinite(started) ? Math.max(0, (now - started) / 1000) : null,
    est: est[clipKind(v.input as Parameters<typeof clipKind>[0])],
  };
}

/** The bar for a clip being made, `later` seconds after the list was read. */
export function progressView(s: ProgressState, later = 0): ProgressView {
  const share = preShare(s.est) * 100;
  if (s.status === "rendering") {
    const ran = Math.max(0, (s.sinceRender ?? 0) + later);
    if (ran >= s.est.render) return { pct: HOLD, text: "ใกล้เสร็จแล้ว", leftSec: null };
    return { pct: Math.floor(share + (HOLD - share) * (ran / s.est.render)), text: "กำลังรวมเป็นวิดีโอ", leftSec: Math.round(s.est.render - ran) };
  }
  const n = s.note;
  const [from, to] = n ? SPAN[n.step] : [0, 0];
  const part = n && n.of > 0 ? Math.min(1, Math.max(0, n.done / n.of)) : n?.step === "files" || n?.step === "submit" ? 1 : 0;
  const pct = Math.floor(share * (from + (to - from) * part));
  const left = Math.max(5, s.est.pre - (s.sinceStart + later)) + s.est.render;
  return { pct, text: stepText(n), leftSec: Math.round(left) };
}

/** "อีกประมาณ 1 นาทีครึ่ง", "อีกประมาณ 40 วินาที"; nothing when it cannot be said */
export function leftWords(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return "";
  if (sec < 15) return "อีกไม่กี่วินาที";
  if (sec < 60) return `อีกประมาณ ${Math.round(sec / 10) * 10} วินาที`;
  const halves = Math.round(sec / 30);
  const whole = Math.floor(halves / 2);
  return `อีกประมาณ ${whole} นาที${halves % 2 ? "ครึ่ง" : ""}`;
}

/** reads a row's `progress`: anything else is no note */
export function readNote(v: unknown): ProgressNote | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (o.step !== "pictures" && o.step !== "voice" && o.step !== "files" && o.step !== "draw" && o.step !== "submit") return null;
  const done = Number(o.done);
  const of = Number(o.of);
  return { step: o.step, done: Number.isFinite(done) ? done : 0, of: Number.isFinite(of) ? of : 0 };
}

/** one row of the step list on a clip being made (owner chose ก, 2026-11-18, mockup https://claude.ai/artifact/9myAYjr7t5gxKQYicUEcsz) */
export interface ClipStep { label: string; state: "ok" | "now" | "wait"; count?: string }

const STEP_LABELS = ["ทำเสียงพากย์", "เตรียมไฟล์", "วาดภาพฉาก", "รวมเป็นวิดีโอ"] as const;
const STEP_AT: Record<ProgressStep, number> = { pictures: 0, voice: 0, files: 1, draw: 2, submit: 3 };

/** The four steps of a clip being made: done, in hand (with its count), or still to come. */
export function clipSteps(s: ProgressState, later = 0): ClipStep[] {
  const n = s.status === "rendering" ? null : s.note;
  const at = s.status === "rendering" ? 3 : n ? STEP_AT[n.step] : 0;
  let count: string | undefined;
  if (s.status === "rendering") count = (s.sinceRender ?? 0) + later >= s.est.render ? "ใกล้เสร็จแล้ว" : undefined;
  else if (n && n.of > 0) count = n.step === "voice" ? `${n.done}/${n.of} ประโยค` : n.step === "draw" ? `${n.done}/${n.of} ฉาก` : n.step === "pictures" ? `${n.done}/${n.of} รูป` : undefined;
  return STEP_LABELS.map((label, i) => {
    if (i < at) return { label, state: "ok" };
    if (i > at) return { label, state: "wait" };
    return { label: n?.step === "pictures" && n.of > 0 ? "วาดรูปประกอบ" : label, state: "now", count };
  });
}
