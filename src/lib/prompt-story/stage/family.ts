import { performanceOf, type Performance } from "./performance";
import type { ActShot, PromptScene } from "../types";

export const poses = {
  tie: "พ่อผูกเชือกรองเท้า",
  meet: "พ่อสบตาลูก",
  ask: "ลูกเงยหน้าถาม",
  stroke: "ลูบหัวช้า ๆ แบบ A",
  think: "พ่อนั่งคิด",
  photo: "มองภาพถ่าย",
  empty: "เก้าอี้ว่าง",
  alone: "ลูกลองผูกเชือก",
  write: "พ่อเขียนสมุด",
  notes: "ภาพใกล้สมุด",
  walk: "เดินจับมือกัน",
  smile: "ลูกยิ้มตอบ",
} as const;
export type Pose = keyof typeof poses;
export type Beat = { pose: Pose; weight: number } | { pose: "custom"; weight: number; performance: Performance };
export function signature(b?: Beat, core = false) {
  if (b?.pose !== "custom") return [b?.pose, b?.weight];
  const p = performanceOf(b.performance);
  if (core) {
    p.duration = 5;
    p.pace = "even";
    for (const x of p.cast) x.person.tone = 0;
  }
  return [b.pose, core ? 0 : b.weight, p];
}
export type Board = {
  dynamic?: boolean;
  runs?: number;
  warning?: string;
  revision: string;
  approved: number;
  scenes: PromptScene[];
  original: PromptScene[];
  title: string;
  caption: string;
  notes: number[];
};
export function isBeat(v: unknown): v is Beat {
  const b = v as Beat;
  if (b?.pose === "custom") {
    try {
      performanceOf(b.performance);
    } catch {
      return false;
    }
  } else if (typeof b?.pose !== "string" || !Object.hasOwn(poses, b.pose)) return false;
  return Number.isInteger(b.weight) && b.weight >= 2 && b.weight <= 60;
}

// Each key selects a fixed cast, camera and contact rig. Never accept drawing instructions from the model.
export function animate(beat: Beat): ActShot {
  if (beat.pose === "custom") {
    const performance = performanceOf(beat.performance);
    return {
      family: { pose: "custom", weight: beat.weight, performance },
      place: "home",
      camera: "wide",
      props: [],
      cast: performance.cast.map(() => ({ action: "stand" })),
    };
  }
  const { pose, weight } = beat;
  const walking = pose === "walk";
  const pair = ["meet", "stroke", "tie", "smile"].includes(pose);
  return {
    family: { pose, weight },
    place: walking ? "street" : "home",
    camera: walking ? "follow" : "wide",
    props: [],
    cast: walking
      ? [{ action: "walk" }, { action: "walk" }]
      : pair
        ? [{ action: "kneel" }, { action: "sit" }]
        : [{ action: pose === "think" ? "think" : "sit" }],
  };
}
export function estimatedSeconds(voice: string) {
  return Math.min(30, Math.max(4, Math.round([...voice.trim()].length / 3.5) / 2 + 1));
}
export const steps = ["อนุมัติบท", "ยืนยันสไตล์ A", "อนุมัติสตอรีบอร์ด"];
export function continuity(scenes: PromptScene[]) {
  let last: Pose | undefined;
  const people = new Map<string, string>();
  for (const [i, s] of scenes.entries()) {
    const at = "ฉากที่ " + (i + 1);
    if (!s.voice.trim() || !s.screen.trim()) return at + " กรุณาใส่บทและข้อความให้ครบ";
    if (!s.shots?.length || s.shots.length > 2) return at + " ต้องมี 1–2 ช็อต";
    for (const shot of s.shots) {
      if (!isBeat(shot.family)) return at + " เลือกท่าและเวลาอีกครั้ง";
      if (shot.family.pose === "custom") {
        for (const { person } of performanceOf(shot.family.performance).cast) {
          const key = JSON.stringify(person);
          if (people.has(person.id) && people.get(person.id) !== key) return at + " ตัวละครไม่ตรงกับฉากก่อนหน้า";
          people.set(person.id, key);
        }
        continue;
      }
      if (last === shot.family.pose) return at + " ภาพซ้ำกับช็อตก่อนหน้า ลองเปลี่ยนมุมหรือท่าทาง";
      last = shot.family.pose;
    }
  }
  return "";
}
export function revise(board: Board, scenes: PromptScene[]): Board {
  const scriptChanged = scenes.some(
    (s, i) => s.voice !== board.scenes[i]?.voice || s.screen !== board.scenes[i]?.screen,
  );
  const shotsChanged = scenes.some(
    (s, i) =>
      s.shots?.length !== board.scenes[i]?.shots?.length ||
      s.shots?.some(({ family }, j) => {
        const prev = board.scenes[i]?.shots?.[j]?.family;
        return JSON.stringify(signature(family)) !== JSON.stringify(signature(prev));
      }),
  );
  const appearanceChanged = scenes.some((s, i) =>
    s.shots?.some(({ family }, j) => {
      const prev = board.scenes[i]?.shots?.[j]?.family;
      return (
        family?.pose === "custom" &&
        prev?.pose === "custom" &&
        family.performance.cast.some((x, k) => x.person.tone !== prev.performance.cast[k]?.person.tone)
      );
    }),
  );
  return {
    ...board,
    scenes,
    approved: scriptChanged
      ? 0
      : appearanceChanged
        ? Math.min(1, board.approved)
        : shotsChanged
          ? Math.min(2, board.approved)
          : board.approved,
  };
}
