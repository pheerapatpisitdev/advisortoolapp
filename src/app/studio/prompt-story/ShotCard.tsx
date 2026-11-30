"use client";
import { memo, useMemo, useState } from "react";
import { MOTION_GAP, setCamera, setPropKind, shotGaps, shotWords, type Dir } from "@/lib/prompt-story/editor-state";
import {
  ACTION_NAMES, CAMERA_NAMES, PLACE_NAMES, PROP_NAMES, SHOT_LIMITS as L, STAGE_ACTIONS, STAGE_CAMERAS, STAGE_PLACES, STAGE_PROPS, WORD_PROPS, type ActShot,
  type PromptScene, type StageAction, type StageActor, type StageCamera, type StageLook, type StagePlace, type StagePropKind,
} from "@/lib/prompt-story/types";
import type { VideoSize } from "@/lib/quote-video/timeline";
import { field, small as mini } from "./editor-ui";
import { StagePreview, PREVIEW_W } from "./StagePreview";

/**
 * One story shot of a ละครตัวเส้น scene as a storyboard card (owner's mockup, 2026-11-30, ก ทุกข้อ): its own preview (the
 * scene with this shot alone, in the clip's look), then lists to pick from: สถานที่ and มุมกล้อง, each actor's ท่าทางตัวละคร, the
 * action it turns into and its pill (1–2 actors), ของในฉาก (0–2, a word on umbrella, shield, closed sign and cloud; a big number's
 * figure shown, never typed: it is one of the brief's or the plan's), and คำบนจอ, the heading's two lines. Every box at
 * SHOT_LIMITS. The shot moves up or down in its scene or is removed (never the last). The server checks it all again (checkShot).
 *
 * The preview stands still mid-shot until tapped, then plays (one shot at a time: the editor says which), its subtitle the shot's
 * share of the voice line (shotWords). Memoised, and every change goes through one `onShot` the editor keeps the same, so a word
 * typed in one card draws no other card again.
 */

/** what a shot card asks of its scene: the shot changed, moved, removed, or its preview played or stopped */
export type ShotOp = { edit: ActShot } | { move: Dir } | { drop: true } | { play: true };

const label = "mb-0.5 block text-xs text-[var(--ct-mute)]";
const grid2 = "grid grid-cols-1 gap-2 sm:grid-cols-2";
/** the shot with its heading typed: two lines, or none when both are cleared (checkShot refuses a heading with an empty big line) */
function withWords(shot: ActShot, small: string, big: string): ActShot {
  const { words: _was, ...rest } = shot;
  void _was;
  return small || big ? { ...rest, words: [small, big] } : rest;
}
function ShotCardBox({ shot, sceneKey, shotKey, k, count, n, voice, screen, numbers, size, look, playing = false, onShot }: {
  shot: ActShot;
  /** the scene's and the shot's keys (SceneKeys): what onShot names, and the move buttons' marks for the focus to follow */
  sceneKey: string;
  shotKey: string;
  /** the shot's place in its scene, from 0 */
  k: number;
  /** how many shots the scene has */
  count: number;
  /** the scene's number, from 1 */
  n: number;
  /** the scene's voice line (the preview's subtitle) and screen words, for the figure a big number takes */
  voice: string;
  screen: string;
  /** the figures a big number may show: the very ones checkShot takes */
  numbers: number[];
  size: VideoSize;
  /** the clip's look; none is white */
  look?: StageLook;
  /** whether this shot's preview is the one playing */
  playing?: boolean;
  /** the one way a card changes its scene: kept the same by the editor */
  onShot: (sceneKey: string, shotKey: string, op: ShotOp) => void;
}) {
  /** why a prop could not be made a big number */
  const [refused, setRefused] = useState("");
  const at = (what: string) => `${what} ช็อตที่ ${k + 1} ฉาก ${n}`;
  const onEdit = (x: ActShot) => onShot(sceneKey, shotKey, { edit: x });
  const scene: PromptScene = { voice, screen, picture: "" };
  // the scene with this shot alone, the same object while the shot and its words are
  const alone = useMemo<PromptScene>(() => ({ voice, screen, picture: "", shots: [shot] }), [voice, screen, shot]);
  const said = useMemo(() => shotWords(voice, k, count), [voice, k, count]);

  const select = <T extends string>(name: string, aria: string, ids: readonly T[], names: Record<T, string>, on: T | "", set: (id: T | "") => void, none?: string) => (
    <label className="block min-w-0">
      <span className={label}>{name}</span>
      <select aria-label={at(aria)} className={field} value={on} onChange={(e) => set(e.target.value as T | "")}>
        {none !== undefined && <option value="">{none}</option>}
        {ids.map((id) => <option key={id} value={id}>{names[id]}</option>)}
      </select>
    </label>
  );
  const box = (name: string, aria: string, value: string, max: number, set: (v: string) => void, placeholder?: string) => (
    <label className="block min-w-0">
      <span className={label}>{name}</span>
      <input aria-label={at(aria)} className={field} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => set(e.target.value)} />
    </label>
  );

  const actor = (j: number, a: StageActor) => {
    const two = shot.cast.length > 1;
    const who = two ? ` ${j + 1}` : "";
    const put = (x: StageActor) => onEdit({ ...shot, cast: shot.cast.map((y, i) => (i === j ? x : y)) });
    return (
      <div key={j} className="space-y-1.5 rounded-lg bg-[var(--ct-ground)] p-2">
        <div className={grid2}>
          {select(`ท่าทางตัวละคร${who}`, `ท่าทางตัวละคร${who}`, STAGE_ACTIONS, ACTION_NAMES, a.action, (v) => { if (v) put({ ...a, action: v as StageAction }); })}
          {select("แล้วเปลี่ยนเป็น", `แล้วเปลี่ยนเป็น${who}`, STAGE_ACTIONS, ACTION_NAMES, a.then ?? "", (v) => {
            const { then: _was, ...kept } = a;
            void _was;
            put(v ? { ...kept, then: v as StageAction } : kept);
          }, "ไม่เปลี่ยนท่า")}
        </div>
        {box("ป้ายชื่อ (ไม่ใส่ก็ได้)", `ป้ายชื่อ${who}`, a.label ?? "", L.label, (v) => {
          const { label: _was, ...kept } = a;
          void _was;
          put(v ? { ...kept, label: v } : kept);
        })}
        {two && j === 1 && (
          <button
            type="button" aria-label={at("ลบตัวละคร 2")} className={mini} disabled={shot.camera === "split"}
            title={shot.camera === "split" ? "กล้องแบ่งจอเทียบต้องมี 2 คน" : undefined}
            onClick={() => onEdit({ ...shot, cast: shot.cast.slice(0, 1) })}
          >
            ลบตัวละคร 2
          </button>
        )}
      </div>
    );
  };

  const prop = (j: number) => {
    const p = shot.props[j];
    const kind = (v: StagePropKind | "") => {
      if (!v) return;
      const r = setPropKind(shot, j, v, scene, numbers);
      setRefused(typeof r === "string" ? r : "");
      if (typeof r !== "string" && r !== shot) onEdit(r);
    };
    const put = (x: typeof p) => onEdit({ ...shot, props: shot.props.map((y, i) => (i === j ? x : y)) });
    return (
      <div key={j} className="space-y-1.5 rounded-lg bg-[var(--ct-ground)] p-2">
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">{select(`ของในฉาก ${j + 1}`, `ของในฉาก ${j + 1}`, STAGE_PROPS, PROP_NAMES, p.kind, kind)}</div>
          <button type="button" aria-label={at(`ลบของ ${j + 1}`)} className={mini} onClick={() => onEdit({ ...shot, props: shot.props.filter((_, i) => i !== j) })}>ลบ</button>
        </div>
        {WORD_PROPS.includes(p.kind) && box("คำบนของ", `คำบนของ ${j + 1}`, p.word ?? "", L.word, (word) => put({ ...p, word }))}
        {p.kind === "number" && (
          <div className={grid2}>
            <label className="block min-w-0">
              <span className={label}>ตัวเลข (มาจากโจทย์ แก้ไม่ได้)</span>
              <input
                aria-label={at(`ตัวเลข (มาจากโจทย์ แก้ไม่ได้) ${j + 1}`)} className={`${field} bg-[var(--ct-ground)] tabular-nums text-[var(--ct-mute)]`} readOnly
                value={p.value ? p.value.toLocaleString("en-US") : ""}
              />
            </label>
            {box("หน่วย", `หน่วย ${j + 1}`, p.unit ?? "", L.unit, (unit) => put({ ...p, unit }))}
          </div>
        )}
      </div>
    );
  };

  const words = shot.words ?? ["", ""];
  return (
    <div className="space-y-2 rounded-xl border border-[var(--ct-hair)] bg-[var(--ct-panel)] p-2">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-sm text-[var(--ct-accent)]">ช็อตที่ {k + 1}</b>
        <div className="ml-auto flex gap-1.5">
          <button type="button" data-move={`${shotKey}:-1`} aria-label={`เลื่อนช็อตที่ ${k + 1} ขึ้น ฉาก ${n}`} className={mini} disabled={k === 0} onClick={() => onShot(sceneKey, shotKey, { move: -1 })}>↑</button>
          <button type="button" data-move={`${shotKey}:1`} aria-label={`เลื่อนช็อตที่ ${k + 1} ลง ฉาก ${n}`} className={mini} disabled={k === count - 1} onClick={() => onShot(sceneKey, shotKey, { move: 1 })}>↓</button>
          <button type="button" aria-label={`ลบช็อตที่ ${k + 1} ฉาก ${n}`} className={mini} disabled={count <= 1} onClick={() => onShot(sceneKey, shotKey, { drop: true })}>ลบช็อต</button>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="shrink-0 space-y-1" style={{ width: PREVIEW_W[size] }}>
          <StagePreview
            scene={alone} size={size} look={look} words={said} label={`ภาพตัวอย่างช็อตที่ ${k + 1} ฉาก ${n}`} playing={playing}
            onPlay={() => onShot(sceneKey, shotKey, { play: true })} playName={`${playing ? "หยุด" : "เล่น"}ช็อตที่ ${k + 1} ฉาก ${n}`}
          />
          <span className="block text-xs text-[var(--ct-mute)]">{playing ? "กำลังเล่น แตะเพื่อหยุด" : "แตะภาพเพื่อเล่น"}</span>
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className={grid2}>
            {select("สถานที่", "สถานที่", STAGE_PLACES, PLACE_NAMES, shot.place, (v) => { if (v) onEdit({ ...shot, place: v as StagePlace }); })}
            {select("มุมกล้อง", "มุมกล้อง", STAGE_CAMERAS, CAMERA_NAMES, shot.camera, (v) => { if (v) onEdit(setCamera(shot, v as StageCamera)); })}
          </div>
          {shot.cast.map((a, j) => actor(j, a))}
          {shot.cast.length < L.cast && (
            <button type="button" aria-label={at("+ เพิ่มตัวละคร")} className={mini} onClick={() => onEdit({ ...shot, cast: [...shot.cast, { action: "stand" }] })}>+ เพิ่มตัวละคร</button>
          )}
          {shot.props.map((_, j) => prop(j))}
          {shot.props.length < L.props && (
            <button type="button" aria-label={at("+ เพิ่มของในฉาก")} className={mini} onClick={() => onEdit({ ...shot, props: [...shot.props, { kind: "box" }] })}>+ เพิ่มของในฉาก</button>
          )}
          {refused && <p role="status" className="text-xs text-[var(--ct-mute)]">{refused}</p>}
          <div className={grid2}>
            {box("คำบนจอ บรรทัดเล็ก", "คำบนจอ บรรทัดเล็ก", words[0], L.small, (x) => onEdit(withWords(shot, x, words[1])), "ไม่ใส่ก็ได้")}
            {box("คำบนจอ บรรทัดใหญ่", "คำบนจอ บรรทัดใหญ่", words[1], L.big, (x) => onEdit(withWords(shot, words[0], x)))}
          </div>
          {shotGaps(shot) > 0 && <p role="status" className="text-xs text-[var(--ct-alert)]">{MOTION_GAP}</p>}
        </div>
      </div>
    </div>
  );
}

/** memoised: only a card whose own shot, words or place changed is drawn again */
export const ShotCard = memo(ShotCardBox);
