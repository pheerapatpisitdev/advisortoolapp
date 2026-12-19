"use client";
import { useEffect, useState } from "react";
import { FamilyArt } from "@/lib/prompt-story/stage/FamilyArt";
import {
  animate,
  continuity,
  estimatedSeconds,
  poses,
  steps,
  type Board,
  type Pose,
} from "@/lib/prompt-story/stage/family";
import { SCREEN_MAX, shotTimes, type ActShot, type PromptScene } from "@/lib/prompt-story/types";
import { field, small } from "./editor-ui";

const seconds = (n: number) => Number(n.toFixed(1));
function Preview({ pose, duration }: { pose: Pose; duration: number }) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0.45);
  useEffect(() => {
    if (!playing) return;
    const start = performance.now();
    const timer = setInterval(() => {
      const u = (performance.now() - start) / (1000 * duration);
      setProgress(Math.min(1, u));
      if (u >= 1) setPlaying(false);
    }, 1000 / 30);
    return () => clearInterval(timer);
  }, [playing, duration]);
  return (
    <button
      type="button"
      className="w-full"
      onClick={() => {
        if (!playing) setProgress(0);
        setPlaying(!playing);
      }}
    >
      <span className="mx-auto block aspect-[9/16] w-full max-w-48 overflow-hidden rounded-xl sm:max-w-full">
        <FamilyArt pose={pose} u={progress} seconds={duration} />
      </span>
      <span className="block py-2">{playing ? "หยุด" : "▶ ดูท่าทาง"}</span>
    </button>
  );
}
export function FamilyEditor({
  board,
  busy,
  dirty,
  onChange,
  save,
  reload,
}: {
  board: Board;
  busy: boolean;
  dirty: boolean;
  onChange: (scenes: PromptScene[]) => void;
  save: (advance: boolean) => void;
  reload: () => void;
}) {
  const [i, select] = useState(0);
  const [selected, pick] = useState(0);
  const { scenes, approved } = board;
  const scene = scenes[i],
    shots = scene.shots!;
  const j = Math.min(selected, shots.length - 1),
    shot = shots[j].family!;
  const duration = estimatedSeconds(scene.voice);
  const times = shotTimes(shots.length, duration, shots);
  const total = scenes.reduce((n, s) => n + estimatedSeconds(s.voice), 0);
  const issue = continuity(scenes);
  const change = (patch: Partial<PromptScene>) => onChange(scenes.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const replace = (next: ActShot) => change({ shots: shots.map((s, k) => (k === j ? next : s)) });
  function split(value: number) {
    change({
      shots: shots.map((x, k) =>
        animate({ ...x.family!, weight: Math.round(2 * (j === k ? value : duration - value)) }),
      ),
    });
  }
  const reset = board.original[i].shots?.[j];
  return (
    <fieldset
      disabled={busy}
      className="min-w-0 space-y-4 rounded-xl border border-[var(--ct-hair)] bg-[var(--ct-panel)] p-4 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{board.title}</h2>
        <span>
          {dirty ? "มีการแก้ไขที่ยังไม่บันทึก" : "บันทึกแล้ว"} · ประมาณ {total} วินาที
        </span>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {steps.map((label, n) => (
          <button
            key={label}
            type="button"
            disabled={approved !== n || (approved === 2 && !!issue)}
            onClick={() => save(true)}
            className={
              approved === n ? "min-h-11 rounded-lg bg-[var(--ct-solid)] px-2 text-[var(--ct-solid-ink)]" : small
            }
          >
            {approved > n ? "✓ " : ""}
            {label}
          </button>
        ))}
      </div>
      <p role="status" className="rounded-lg bg-[var(--ct-soft)] p-3">
        {busy
          ? "กำลังดำเนินการ…"
          : [
              "ตรวจบทพากย์ทีละฉาก ภาพขณะนี้เป็นท่าตัวอย่าง",
              "ตรวจสไตล์พ่อกับลูกสาว เมื่อยืนยันแล้ว AI จะจัดช็อตตามบท",
              "ตรวจท่าและจังหวะ เวลาจะปรับตามเสียงพากย์จริงโดยคงสัดส่วนที่เลือก",
              "อนุมัติครบแล้ว ตรวจเสียงและยอดก่อนกดสร้างคลิป",
            ][approved]}
      </p>
      {board.notes.length > 0 && <p>ตรวจบทสำรองในฉาก {board.notes.map((n) => n + 1).join(", ")}</p>}
      {board.warning && approved === 2 && <p role="alert">{board.warning}</p>}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {scenes.map((s, n) => (
          <button
            type="button"
            key={n}
            aria-pressed={i === n}
            className={
              "min-w-[70px] flex-1 rounded-lg border p-1 text-xs " +
              (i === n ? "border-[var(--ct-solid)] bg-[var(--ct-soft)]" : "border-[var(--ct-line)]")
            }
            onClick={() => {
              select(n);
              pick(0);
            }}
          >
            <div className="mx-auto mb-1 aspect-[9/16] max-w-20 overflow-hidden rounded">
              <FamilyArt pose={s.shots![0].family!.pose} u={0.45} seconds={estimatedSeconds(s.voice)} />
            </div>
            ฉาก {n + 1}
          </button>
        ))}
      </div>
      <div className="grid items-start gap-4 sm:grid-cols-[36%_1fr]">
        <Preview key={[i, j, shot.pose, times[j].dur].join("-")} pose={shot.pose} duration={times[j].dur} />
        <div className="min-w-0 space-y-3">
          <h3 className="font-semibold">
            ฉากที่ {i + 1} · {poses[shot.pose]} · ประมาณ {duration} วิ
          </h3>
          <label className="block">
            บทพากย์
            <textarea
              className={field}
              rows={3}
              maxLength={400}
              value={scene.voice}
              onChange={(e) => change({ voice: e.target.value })}
            />
          </label>
          <label className="block">
            ใจความของฉาก
            <input
              className={field}
              maxLength={SCREEN_MAX}
              value={scene.screen}
              onChange={(e) => change({ screen: e.target.value })}
            />
          </label>
          {approved >= 2 && (
            <>
              <div>ช็อตเล่าเรื่อง · แตะเพื่อเลือก</div>
              <div className="flex gap-1">
                {times.map((t, k) => (
                  <button
                    type="button"
                    key={k}
                    aria-pressed={j === k}
                    onClick={() => pick(k)}
                    style={{ flex: t.dur }}
                    className={
                      "min-h-11 min-w-14 rounded-lg " + (j === k ? "bg-[var(--ct-solid)] text-[var(--ct-solid-ink)]" : "bg-[var(--ct-soft)]")
                    }
                  >
                    {seconds(t.dur)} วิ
                  </button>
                ))}
              </div>
              <label className="block">
                ท่าทางและภาพ
                <select
                  className={field}
                  value={shot.pose}
                  onChange={(e) => replace(animate({ ...shot, pose: e.target.value as Pose }))}
                >
                  {Object.entries(poses).map(([id, name]) => (
                    <option value={id} key={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {shots.length === 2 ? (
                <>
                  <label className="block">
                    แบ่งเวลาในฉาก · {seconds(times[j].dur)} วินาที
                    <input
                      className="w-full"
                      type="range"
                      min={1}
                      max={duration - 1}
                      step={0.5}
                      value={Math.max(1, Math.min(duration - 1, Math.round(times[j].dur * 2) / 2))}
                      onChange={(e) => split(Number(e.target.value))}
                    />
                  </label>
                  <button
                    type="button"
                    className={small}
                    onClick={() => {
                      change({ shots: shots.filter((_, n) => n !== j) });
                      pick(0);
                    }}
                  >
                    ลบช็อตนี้
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={small}
                  onClick={() => {
                    change({
                      shots: [
                        shots[0],
                        animate({ pose: shot.pose === "photo" ? "think" : "photo", weight: shot.weight }),
                      ],
                    });
                    pick(1);
                  }}
                >
                  + เพิ่มช็อต
                </button>
              )}{" "}
              <button type="button" disabled={!reset} className={small} onClick={() => reset && replace(reset)}>
                คืนค่าช็อตนี้
              </button>
              <p role="status" className="rounded-lg bg-[var(--ct-soft)] p-3">
                {issue || "✓ บทครบและไม่มีท่าซ้ำติดกัน"}
              </p>
            </>
          )}
        </div>
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className={small} onClick={reload}>
          เปิดฉบับล่าสุด
        </button>
        <button type="button" disabled={!dirty} className={small} onClick={() => save(false)}>
          บันทึกร่าง
        </button>
      </div>
    </fieldset>
  );
}
