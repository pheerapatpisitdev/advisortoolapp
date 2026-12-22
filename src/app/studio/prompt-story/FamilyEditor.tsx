"use client";
import { deliveryEvents, itemNames } from "@/lib/prompt-story/stage/deliveries";
import { useEffect, useState } from "react";
import { Acting, Portrait } from "@/lib/prompt-story/stage/Acting";
import { keyTime, swatches, type Person, type Performance } from "@/lib/prompt-story/stage/performance";
import type { Beat } from "@/lib/prompt-story/stage/family";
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

const places = {
  home: "บ้าน",
  office: "สำนักงาน",
  clinic: "คลินิก",
  school: "โรงเรียน",
  park: "สวนสาธารณะ",
  street: "ถนน",
  beach: "ชายหาด",
};
const lights = { morning: "เช้า", sunset: "เย็น", evening: "ค่ำ" };
const travels = {
  walkLeft: "เดินไปทางซ้าย",
  walkRight: "เดินไปทางขวา",
  runLeft: "วิ่งไปทางซ้าย",
  runRight: "วิ่งไปทางขวา",
};
const seconds = (n: number) => Number(n.toFixed(1));
function Frame({ beat, u, duration }: { beat: Beat; u: number; duration: number }) {
  return beat.pose === "custom" ? (
    <Acting performance={beat.performance} u={u} seconds={duration} />
  ) : (
    <FamilyArt pose={beat.pose} u={u} seconds={duration} />
  );
}
function Preview({ beat, duration }: { beat: Beat; duration: number }) {
  const [playing, setPlaying] = useState(false);
  const play = beat.pose === "custom" ? beat.performance : null;
  const events = play?.deliveries
    ?.flatMap((d, i) =>
      deliveryEvents(d).map((h) => ({
        ...h,
        label: i + 1 + " · " + itemNames[d.item] + " → " + play.cast[h.to].person.name,
      })),
    )
    .sort((a, b) => a.at - b.at);
  const points =
    play && events?.length
      ? [0, ...events.map((h) => keyTime(play, h.at / 100, duration)), keyTime(play, 1, duration)]
      : play?.relay
        ? [0, ...play.relay.map((h) => keyTime(play, h.at / 100, duration)), keyTime(play, 1, duration)]
        : play
          ? [0, keyTime(play, (play.pass || play.interaction?.at || 50) / 100, duration), keyTime(play, 1, duration)]
          : [];
  const [progress, setProgress] = useState(points[1] ?? 0.45);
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
    <div>
      <button
        type="button"
        className="w-full"
        onClick={() => {
          if (!playing) setProgress(0);
          setPlaying(!playing);
        }}
      >
        <span className="mx-auto block aspect-[9/16] w-full max-w-48 overflow-hidden rounded-xl sm:max-w-full">
          <Frame beat={beat} u={progress} duration={duration} />
        </span>
        <span className="block py-2">{playing ? "หยุด" : "▶ ดูท่าทาง"}</span>
      </button>
      {beat.pose === "custom" && (
        <input
          aria-label="เลื่อนดูจังหวะ"
          type="range"
          className="w-full"
          min={0}
          max={1}
          step={0.005}
          value={progress}
          onChange={(e) => {
            setPlaying(false);
            setProgress(Number(e.target.value));
          }}
        />
      )}
      {play && (
        <div className="mt-2 flex flex-wrap justify-center gap-1">
          {(events?.length
            ? ["เริ่ม", ...events.map((h) => h.label), "จบ"]
            : play.relay
              ? ["เริ่ม", ...play.relay.map((h, i) => i + 1 + " · " + play.cast[h.to].person.name + " รับ"), "จบ"]
              : play.pass
                ? ["ยื่นของ", "จับพร้อมกัน", "รับไว้"]
                : ["เริ่ม", "กลางท่า", "จบ"]
          ).map((name, k) => (
            <button
              key={name + k}
              type="button"
              className={small}
              onClick={() => {
                setPlaying(false);
                setProgress(points[k]);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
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
  const people = new Map<string, Person>();
  for (const s of scenes)
    for (const x of s.shots ?? [])
      if (x.family?.pose === "custom") for (const a of x.family.performance.cast) people.set(a.person.id, a.person);
  function recolor(id: string, tone: number) {
    onChange(
      scenes.map((s) => ({
        ...s,
        shots: s.shots?.map((x) => {
          const b = x.family;
          if (b?.pose !== "custom") return x;
          return animate({
            ...b,
            performance: {
              ...b.performance,
              cast: b.performance.cast.map((a) => (a.person.id === id ? { ...a, person: { ...a.person, tone } } : a)),
            },
          });
        }),
      })),
    );
  }
  const pending = board.dynamic && approved === 0;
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
              board.dynamic
                ? "อนุมัติบทเพื่อให้ AI สร้างตัวละครและท่าทางตามเรื่อง"
                : "ตรวจบทพากย์ทีละฉาก ภาพขณะนี้เป็นท่าตัวอย่าง",
              board.dynamic
                ? "ตรวจตัวละครและสีประจำตัวก่อนยืนยันสไตล์ A"
                : "ตรวจสไตล์พ่อกับลูกสาว เมื่อยืนยันแล้ว AI จะจัดช็อตตามบท",
              "ตรวจท่าและจังหวะ เวลาจะปรับตามเสียงพากย์จริงโดยคงสัดส่วนที่เลือก",
              "อนุมัติครบแล้ว ตรวจเสียงและยอดก่อนกดสร้างคลิป",
            ][approved]}
      </p>
      {board.notes.length > 0 && <p>ตรวจบทสำรองในฉาก {board.notes.map((n) => n + 1).join(", ")}</p>}
      {board.warning && (approved === 2 || pending) && <p role="alert">{board.warning}</p>}
      {board.dynamic && !pending && (
        <section>
          <h3 className="mb-2 font-semibold">ตัวละครจากบท · ใช้สีเดียวกันทุกฉาก</h3>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
            {Array.from(people.values()).map((p) => (
              <div className="min-w-0 rounded-lg bg-[var(--ct-soft)] p-2 text-center break-words" key={p.id}>
                <svg className="mx-auto w-16" viewBox="-60 -58 120 110">
                  <Portrait person={p} />
                </svg>
                <b>{p.name}</b>
                <p className="text-xs">
                  {p.role} · {p.age} ปี
                </p>
                <div className="flex flex-wrap justify-center gap-2 py-2">
                  {swatches.map((c, n) => (
                    <button
                      type="button"
                      key={c}
                      aria-label={p.name + " สี " + (n + 1)}
                      aria-pressed={n === p.tone}
                      className={
                        "size-5 rounded-full " +
                        (p.tone === n ? "outline-2 outline-offset-2 outline-[var(--ct-solid)]" : "")
                      }
                      style={{ background: c }}
                      onClick={() => recolor(p.id, n)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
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
              {pending ? (
                <span className="block p-1 text-xs">{s.screen}</span>
              ) : (
                <Frame beat={s.shots![0].family!} u={0.45} duration={estimatedSeconds(s.voice)} />
              )}
            </div>
            ฉาก {n + 1}
          </button>
        ))}
      </div>
      <div className="grid items-start gap-4 sm:grid-cols-[36%_1fr]">
        {pending ? (
          <p className="rounded-lg bg-[var(--ct-soft)] p-3">รออนุมัติบท</p>
        ) : (
          <Preview
            key={[
              i,
              j,
              shot.pose,
              times[j].dur,
              shot.pose === "custom" ? shot.performance.pace + shot.performance.duration : "",
            ].join("-")}
            beat={shot}
            duration={times[j].dur}
          />
        )}
        <div className="min-w-0 space-y-3">
          <h3 className="font-semibold">
            ฉากที่ {i + 1} · {pending ? "ร่างบท" : shot.pose === "custom" ? shot.performance.label : poses[shot.pose]} ·
            ประมาณ {duration} วิ
          </h3>
          {!pending && shot.pose === "custom" && (
            <div className="text-sm text-[var(--ct-mute)]">
              {shot.performance.setting && (
                <p>
                  {shot.performance.setting.place === "custom"
                    ? shot.performance.setting.landscape?.name
                    : places[shot.performance.setting.place]}{" "}
                  · ช่วง{lights[shot.performance.setting.light]}
                </p>
              )}
              {shot.performance.deliveries?.map((track, n) => (
                <p key={track.id}>
                  {n + 1} · {itemNames[track.item]} ·{" "}
                  {shot.pose === "custom" && shot.performance.cast[track.holder].person.name}
                  {deliveryEvents(track).map((h, k) => (
                    <span key={k}>
                      {h.air ? " ↗ โยนให้ " : " → "}
                      {shot.pose === "custom" && shot.performance.cast[h.to].person.name}
                    </span>
                  ))}
                </p>
              ))}
              {shot.performance.relay && (
                <p>
                  ส่งต่อ
                  {
                    { none: "", book: "หนังสือ", envelope: "ซอง", cup: "แก้ว", heart: "หัวใจ" }[shot.performance.item]
                  } · {shot.performance.cast[shot.performance.holder].person.name}
                  {shot.performance.relay.map((h, i) => (
                    <span key={i}> → {shot.pose === "custom" && shot.performance.cast[h.to].person.name}</span>
                  ))}
                </p>
              )}
              {shot.performance.interaction && (
                <p>
                  {shot.performance.cast[shot.performance.interaction.lead].person.name} →{" "}
                  {shot.performance.interaction.target !== undefined
                    ? shot.performance.cast[shot.performance.interaction.target].person.name
                    : shot.performance.cast.length > 2
                      ? "ทุกคน"
                      : shot.performance.cast[1 - shot.performance.interaction.lead].person.name}{" "}
                  ·{" "}
                  {
                    {
                      wave: "โบกมือทักทาย",
                      listen: "พูดคุยและพยักหน้ารับ",
                      handshake: "ยื่นมือทักทาย",
                      highFive: "ชวนแตะมือฉลอง",
                    }[shot.performance.interaction.kind]
                  }
                </p>
              )}
              {shot.performance.crossings?.map((c, n) => (
                <p key={n}>
                  {c.kind === "ball" ? "ลูกบอล" : "รถเข็น"} · {c.toX > c.x ? "เคลื่อนไปทางขวา" : "เคลื่อนไปทางซ้าย"}
                </p>
              ))}
              {shot.performance.turn && (
                <p>
                  {
                    { near: "เลี้ยวเข้าหากล้อง", far: "เลี้ยวออกจากกล้อง", weave: "เดินทางคดเคี้ยว" }[
                      shot.performance.turn
                    ]
                  }
                </p>
              )}
              {!!shot.performance.setting?.obstacles?.length && (
                <p>
                  สิ่งกีดขวาง ·{" "}
                  {shot.performance.setting.obstacles
                    .map(
                      (o) =>
                        ({ crate: "ลัง", rock: "ก้อนหิน", cone: "กรวย", puddle: "แอ่งน้ำ", pot: "กระถางต้นไม้" })[
                          o.kind
                        ],
                    )
                    .join(" · ")}
                </p>
              )}
              {shot.performance.cast.map(
                ({ person, move }) =>
                  move && (
                    <p key={person.id}>
                      {person.name} · {travels[move]}
                    </p>
                  ),
              )}
            </div>
          )}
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
                      "min-h-11 min-w-14 rounded-lg " +
                      (j === k ? "bg-[var(--ct-solid)] text-[var(--ct-solid-ink)]" : "bg-[var(--ct-soft)]")
                    }
                  >
                    {seconds(t.dur)} วิ
                  </button>
                ))}
              </div>
              {shot.pose === "custom" ? (
                <label className="block">
                  จังหวะการเคลื่อนไหว
                  <select
                    className={field}
                    value={shot.performance.pace}
                    onChange={(e) =>
                      replace(
                        animate({
                          ...shot,
                          performance: { ...shot.performance, pace: e.target.value as Performance["pace"] },
                        }),
                      )
                    }
                  >
                    <option value="even">ตามที่ AI ออกแบบ</option>
                    <option value="pause">ชะงักก่อนลงมือ</option>
                    <option value="early">เริ่มเร็วแล้วผ่อนลง</option>
                  </select>
                </label>
              ) : (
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
              )}
              {shot.pose === "custom" && (
                <label className="block">
                  ความยาวท่า · {seconds(Math.min(shot.performance.duration, times[j].dur))} วินาที
                  <input
                    type="range"
                    className="w-full"
                    min={1}
                    max={Math.max(1, Math.floor(times[j].dur * 2) / 2)}
                    step={0.5}
                    value={Math.min(shot.performance.duration, times[j].dur)}
                    onChange={(e) =>
                      replace(
                        animate({ ...shot, performance: { ...shot.performance, duration: Number(e.target.value) } }),
                      )
                    }
                  />
                  <span className="text-xs text-[var(--ct-mute)]">เมื่อจบท่า ตัวละครจะพักจนจบเสียงพากย์ของช็อต</span>
                </label>
              )}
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
                  {!board.dynamic && (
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
                  )}
                </>
              ) : board.dynamic ? null : (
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
              <button
                type="button"
                disabled={!reset}
                className={small}
                onClick={() => {
                  if (!reset) return;
                  if (shot.pose === "custom")
                    replace(
                      animate({
                        ...shot,
                        weight: reset.family!.weight,
                        performance: {
                          ...shot.performance,
                          duration:
                            reset.family?.pose === "custom"
                              ? reset.family.performance.duration
                              : shot.performance.duration,
                          pace: "even",
                        },
                      }),
                    );
                  else replace(reset);
                }}
              >
                คืนค่าช็อตนี้
              </button>
              <p role="status" className="rounded-lg bg-[var(--ct-soft)] p-3">
                {issue || (board.dynamic ? "✓ ตรวจตัวละครและจังหวะท่าครบแล้ว" : "✓ บทครบและไม่มีท่าซ้ำติดกัน")}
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
