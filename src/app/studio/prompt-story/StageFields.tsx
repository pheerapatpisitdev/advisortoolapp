import type { ReactNode } from "react";
import { MOTION_GAP, stageGaps } from "@/lib/prompt-story/editor-state";
import {
  HELP_NAMES, STAGE_HELPS, STAGE_KINDS, STAGE_LIMITS as L, STAGE_TROUBLES, TROUBLE_NAMES, type PromptScene, type StageHelp, type StageKind, type StageLayout, type StageTrouble,
} from "@/lib/prompt-story/types";
import { chip, field } from "./editor-ui";

/**
 * A ละครตัวเส้น scene's props and words, as its kind holds them: every box at STAGE_LIMITS, the big number shown and never
 * typed (it is a figure of the brief or the plan), the trouble and the help picked from a row of chips (TROUBLE_NAMES,
 * HELP_NAMES). No picture words: the system draws every scene. The server checks it all again when the clip is made (checkStage).
 */

const KIND_NAME = Object.fromEntries(STAGE_KINDS.map((k) => [k.id, k.name])) as Record<StageKind, string>;
const label = "mb-0.5 block text-xs text-[var(--ct-mute)]";
const grid2 = "grid grid-cols-1 gap-2 sm:grid-cols-2";

export function StageFields({ scene, n, onEdit }: {
  scene: PromptScene & { stage: StageLayout };
  /** the scene's number, from 1 */
  n: number;
  /** the layout with one field changed */
  onEdit: (m: StageLayout) => void;
}) {
  const m = scene.stage;
  const at = (what: string) => `${what} ฉาก ${n}`;
  const box = (name: string, value: string, max: number, set: (v: string) => void) => (
    <label className="block min-w-0">
      <span className={label}>{name}</span>
      <input aria-label={at(name)} className={field} maxLength={max} value={value} onChange={(e) => set(e.target.value)} />
    </label>
  );
  const pick = <T extends string>(name: string, ids: readonly T[], names: Record<T, string>, on: T, set: (id: T) => void) => (
    <div className="space-y-1">
      <span className={label}>{name}</span>
      <div role="radiogroup" aria-label={at(name)} className="flex flex-wrap gap-2">
        {ids.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={on === id} className={chip(on === id)} onClick={() => { if (on !== id) set(id); }}>{names[id]}</button>
        ))}
      </div>
    </div>
  );
  const trouble = (on: StageTrouble, set: (t: StageTrouble) => void) => pick("เรื่องร้าย", STAGE_TROUBLES, TROUBLE_NAMES, on, set);
  const help = (on: StageHelp, set: (h: StageHelp) => void) => pick("ของช่วย", STAGE_HELPS, HELP_NAMES, on, set);

  let body: ReactNode;
  switch (m.kind) {
    case "hook":
      body = (
        <>
          {box("บรรทัดบน", m.lines[0], L.small, (x) => onEdit({ ...m, lines: [x, m.lines[1]] }))}
          {box("คำถามใหญ่", m.lines[1], L.big, (x) => onEdit({ ...m, lines: [m.lines[0], x] }))}
        </>
      );
      break;
    case "split":
      body = (
        <>
          <div className={grid2}>
            {box("ป้ายคนไม่เตรียม", m.bad, L.pill, (bad) => onEdit({ ...m, bad }))}
            {box("ป้ายคนเตรียมไว้", m.good, L.pill, (good) => onEdit({ ...m, good }))}
          </div>
          {trouble(m.trouble, (t) => onEdit({ ...m, trouble: t }))}
          {box("คำบนเรื่องร้าย", m.troubleWord, L.word, (troubleWord) => onEdit({ ...m, troubleWord }))}
          {help(m.help, (h) => onEdit({ ...m, help: h }))}
          {box("คำบนของช่วย", m.helpWord, L.word, (helpWord) => onEdit({ ...m, helpWord }))}
        </>
      );
      break;
    case "number":
      body = (
        <>
          {box("ตัวเลขนี้คือ", m.tag, L.tag, (tag) => onEdit({ ...m, tag }))}
          <div className={grid2}>
            <label className="block min-w-0">
              <span className={label}>ตัวเลข (มาจากโจทย์ แก้ไม่ได้)</span>
              <input aria-label={at("ตัวเลข (มาจากโจทย์ แก้ไม่ได้)")} className={`${field} bg-[var(--ct-ground)] tabular-nums text-[var(--ct-mute)]`} readOnly value={m.value.toLocaleString("en-US")} />
            </label>
            {box("หน่วย", m.unit, L.unit, (unit) => onEdit({ ...m, unit }))}
          </div>
          {box("ป้ายคน", m.who, L.pill, (who) => onEdit({ ...m, who }))}
          {trouble(m.trouble, (t) => onEdit({ ...m, trouble: t }))}
        </>
      );
      break;
    case "rescue":
      body = (
        <>
          {box("ป้ายคน", m.who, L.pill, (who) => onEdit({ ...m, who }))}
          {help(m.help, (h) => onEdit({ ...m, help: h }))}
          {box("คำบนของช่วย", m.helpWord, L.word, (helpWord) => onEdit({ ...m, helpWord }))}
          <div className={grid2}>
            {box("ติ๊กที่ 1", m.ticks[0], L.tick, (x) => onEdit({ ...m, ticks: [x, m.ticks[1]] }))}
            {box("ติ๊กที่ 2", m.ticks[1], L.tick, (x) => onEdit({ ...m, ticks: [m.ticks[0], x] }))}
          </div>
        </>
      );
      break;
    case "alone":
      body = (
        <>
          {box("ป้ายคน", m.who, L.pill, (who) => onEdit({ ...m, who }))}
          {trouble(m.trouble, (t) => onEdit({ ...m, trouble: t }))}
          {box("คำบนเรื่องร้าย", m.troubleWord, L.word, (troubleWord) => onEdit({ ...m, troubleWord }))}
        </>
      );
      break;
    case "end":
      body = (
        <>
          <div className={grid2}>
            {box("บรรทัดเล็ก", m.lines[0], L.endSmall, (x) => onEdit({ ...m, lines: [x, m.lines[1], m.lines[2]] }))}
            {box("คำใหญ่", m.lines[1], L.endBig, (x) => onEdit({ ...m, lines: [m.lines[0], x, m.lines[2]] }))}
          </div>
          {box("บรรทัดล่าง", m.lines[2], L.endBottom, (x) => onEdit({ ...m, lines: [m.lines[0], m.lines[1], x] }))}
        </>
      );
      break;
  }

  return (
    <div className="space-y-1.5 rounded-lg border border-dashed border-[var(--ct-line)] p-2">
      <p className="text-xs font-medium text-[var(--ct-accent)]">{KIND_NAME[m.kind]} · ระบบวาด ไม่คิดค่ารูป</p>
      {body}
      {stageGaps(m) > 0 && <p className="text-xs text-[var(--ct-alert)]">{MOTION_GAP}</p>}
    </div>
  );
}
