/**
 * The faces of Advisor Recruit the owner picked, all three (2026-12-25): the same figures, calculator, pages
 * and warnings behind each. ก is built; ข and ค are listed so the choice is there to see, and open when
 * `ready` turns true and src/app/recruit/looks/index.ts has their screens.
 */
export type LookId = "plain" | "stage" | "steps";

export interface Look { id: LookId; label: string; note: string; ready: boolean }

export const LOOKS: readonly Look[] = [
  { id: "plain", label: "เรียบเหมือน Studio", note: "เห็นทุกเมนูในหน้าเดียว เหมาะกับคนใช้ประจำ", ready: true },
  { id: "stage", label: "เวทีมืด", note: "ตัวเลขใหญ่ พื้นมืด เหมาะกับจอทีวีและ iPad", ready: false },
  { id: "steps", label: "เดินทีละก้าว", note: "ระบบพาทำทีละขั้น เหมาะกับคนเริ่มใหม่", ready: false },
];

export const DEFAULT_LOOK: LookId = "plain";
