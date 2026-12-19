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
export type Beat = { pose: Pose; weight: number };
export type Board = {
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
  return (
    typeof b?.pose === "string" &&
    Object.hasOwn(poses, b.pose) &&
    Number.isInteger(b.weight) &&
    b.weight >= 2 &&
    b.weight <= 60
  );
}

// Each key selects a fixed cast, camera and contact rig. Never accept drawing instructions from the model.
export function animate({ pose, weight }: Beat): ActShot {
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
  for (const [i, s] of scenes.entries()) {
    const at = "ฉากที่ " + (i + 1);
    if (!s.voice.trim() || !s.screen.trim()) return at + " กรุณาใส่บทและข้อความให้ครบ";
    if (!s.shots?.length || s.shots.length > 2) return at + " ต้องมี 1–2 ช็อต";
    for (const shot of s.shots) {
      if (!isBeat(shot.family)) return at + " เลือกท่าและเวลาอีกครั้ง";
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
      s.shots?.some(({family},j)=>{
        const prev=board.scenes[i]?.shots?.[j]?.family;
        return family?.pose!==prev?.pose || family?.weight!==prev?.weight;
      }),
  );
  return {
    ...board,
    scenes,
    approved: scriptChanged ? 0 : shotsChanged ? Math.min(2, board.approved) : board.approved,
  };
}
