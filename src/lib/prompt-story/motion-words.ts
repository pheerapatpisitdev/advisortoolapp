import type { MotionKind } from "./types";

/**
 * A โมชันกราฟิก layout's reasons (checkMotion's "motion.bad.head: ว่างอยู่") in the words of the editor's boxes
 * (MotionFields): "แบบฉาก ฝั่งแรก (✕): ว่างอยู่", so the agent finds the box to fix. Read by the server's refusals
 * (checked.ts, make.ts) only: never by check.ts nor the drawing, which the Remotion image carries.
 */

const SIDE: Record<string, string> = { bad: "ฝั่งแรก (✕)", good: "ฝั่งสอง (✓)" };
const ONE: Record<string, string> = {
  tag: "ป้ายบน", chips: "ป้าย", value: "ตัวเลข", unit: "หน่วย", bill: "หัวใบเสร็จ", title: "หัวข้อ", ticks: "ข้อ",
  photo: "ภาพวงกลม", key: "คำเน้น", icon: "ไอคอน",
};

/** the box a reason's path names ("bad.lines[1]", "chips[0]"), as MotionFields labels it; "" when it names none (the kind, the whole layout) */
export function motionFieldLabel(path: string, kind?: MotionKind): string {
  const m = /^(\w+)(?:\.(\w+))?(?:\[(\d+)\])?$/.exec(path);
  if (!m) return "";
  const [, head, sub, at] = m;
  const n = at === undefined ? undefined : Number(at) + 1;
  if (SIDE[head]) {
    if (sub === "lines") return n ? `${SIDE[head]} บรรทัด ${n}` : `${SIDE[head]} บรรทัด`;
    return SIDE[head];
  }
  if (sub) return "";
  if (head === "lines") {
    if (kind === "check") return n ? `หัวข้อบรรทัด ${n}` : "หัวข้อ";
    return n ? `บรรทัดที่ ${n}` : "บรรทัด";
  }
  if (head === "chips") return n ? `ป้ายที่ ${n}` : ONE.chips;
  if (head === "ticks") return n ? `ข้อ ${n}` : ONE.ticks;
  return ONE[head] ?? "";
}

/** "motion.<path>: why" as "แบบฉาก <box>: why"; any other reason as it is */
export function motionReason(reason: string, kind?: MotionKind): string {
  const m = /^motion(?:\.([^:]+))?: ([\s\S]*)$/.exec(reason);
  if (!m) return reason;
  const label = m[1] ? motionFieldLabel(m[1], kind) : "";
  return `แบบฉาก${label ? ` ${label}` : ""}: ${m[2]}`;
}

/** every failing box of a scene's layout, each once, joined with " · " */
export const motionReasons = (reasons: string[], kind?: MotionKind): string => [...new Set(reasons.map((r) => motionReason(r, kind)))].join(" · ");

const STAGE_ONE: Record<string, string> = {
  bad: "คนแรก", good: "คนที่สอง", trouble: "เรื่องที่เจอ", troubleWord: "คำของเรื่องที่เจอ", help: "ของที่มาช่วย", helpWord: "คำของที่มาช่วย",
  value: "ตัวเลข", unit: "หน่วย", tag: "ป้าย", who: "ชื่อคน", kind: "",
};

/** "stage.<path>: why" (checkStage) as "แบบฉาก <box>: why", the box named for the agent; any other reason as it is */
export function stageReason(reason: string): string {
  const m = /^stage(?:\.([^:]+))?: ([\s\S]*)$/.exec(reason);
  if (!m) return reason;
  const p = /^(\w+)(?:\[(\d+)\])?$/.exec(m[1] ?? "");
  const n = p?.[2] === undefined ? undefined : Number(p[2]) + 1;
  const label = !p ? "" : p[1] === "lines" ? (n ? `บรรทัดที่ ${n}` : "บรรทัด") : p[1] === "ticks" ? (n ? `ข้อ ${n}` : "ข้อ") : (STAGE_ONE[p[1]] ?? "");
  return `แบบฉาก${label ? ` ${label}` : ""}: ${m[2]}`;
}

const SHOT_ONE: Record<string, string> = {
  place: "สถานที่", camera: "กล้อง", cast: "ตัวละคร", props: "ของประกอบฉาก", words: "หัวข้อ",
  action: "ท่าทาง", then: "ท่าทางต่อมา", label: "ชื่อคน", kind: "ของประกอบฉาก", word: "คำ", value: "ตัวเลข", unit: "หน่วย",
};

/**
 * "shots[i].<path>: why" or "shot.<path>: why" (checkShots / checkShot) as "ช็อตที่ k <box>: why", the box named for
 * the agent ("ท่าทาง", "ตัวเลข"…); the count's "shots: why" as "ช็อต: why"; any other reason as it is
 */
export function shotReason(reason: string): string {
  const m = /^shots?(?:\[(\d+)\])?(?:\.([^:]+))?: ([\s\S]*)$/.exec(reason);
  if (!m) return reason;
  const where = m[1] === undefined ? "ช็อต" : `ช็อตที่ ${Number(m[1]) + 1}`;
  // "cast[0].action" as "ตัวละคร 1 ท่าทาง", "props[1].value" as "ของประกอบฉาก 2 ตัวเลข", "words[1]" as "หัวข้อใหญ่"
  const p = /^(\w+)(?:\[(\d+)\])?(?:\.(\w+))?$/.exec(m[2] ?? "");
  const n = p?.[2] === undefined ? undefined : Number(p[2]) + 1;
  const sub = p?.[3] ? SHOT_ONE[p[3]] ?? "" : "";
  const head = !p ? "" : p[1] === "words" && n ? (n === 1 ? "หัวข้อเล็ก" : "หัวข้อใหญ่") : `${SHOT_ONE[p[1]] ?? ""}${n ? ` ${n}` : ""}`;
  const label = [head, sub].filter(Boolean).join(" ");
  return `${where}${label ? ` ${label}` : ""}: ${m[3]}`;
}
