import type { Figures } from "./figures";

/**
 * MADE-UP numbers, for trying the screens and for the tests. They are round on purpose and are not the
 * company's: this repository is public and the real ones may not be in it (./figures.ts). Shown only in
 * the trial (./test-mode.ts), where every screen that carries them says they are made up.
 */
export const SAMPLE_FIGURES: Figures = {
  year: 2569,
  sample: true,
  confirmed: false,
  modeFactor: { annual: 1, semi: 0.9, monthly: 0.8 },
  quarterTiers: [{ min: 20_000, rate: 0.1 }, { min: 40_000, rate: 0.2 }, { min: 80_000, rate: 0.3 }],
  yearTiers: [{ min: 50_000, rate: 0.02 }, { min: 150_000, rate: 0.05 }, { min: 300_000, rate: 0.08 }],
  yearEndBase: "commission",
  persistencyCapPct: 100,
  promotion: {
    title: "ผู้จัดการตัวแทน",
    rounds: [1, 7],
    rules: [
      { id: "own", label: "เบี้ยปีแรกของตัวเอง", kind: "baht", target: 600_000, hint: "รวม 12 เดือนล่าสุด" },
      { id: "team", label: "เบี้ยปีแรกของทีม", kind: "baht", target: 400_000, hint: "รวม 12 เดือนล่าสุด" },
      { id: "both", label: "เบี้ยปีแรกรวม", kind: "sum", target: 1_000_000, of: [{ id: "own", cap: 600_000 }, { id: "team" }], hint: "นับของตัวเองไม่เกิน 600,000 บาท" },
      { id: "agents", label: "ตัวแทนในทีม", kind: "people", target: 3, hint: "ไม่รวมตัวเอง" },
      { id: "active", label: "ตัวแทนที่มีผลงาน", kind: "people", target: 3 },
      { id: "keep", label: "ความยั่งยืนของกรมธรรม์", kind: "percent", target: 70 },
      { id: "license", label: "อายุใบอนุญาต", kind: "months", target: 9 },
      { id: "course1", label: "อบรมผู้จัดการ ขั้นที่ 1", kind: "done", target: 1 },
      { id: "course2", label: "อบรมผู้จัดการ ขั้นที่ 2", kind: "done", target: 1 },
      { id: "course3", label: "อบรมผู้จัดการ ขั้นที่ 3", kind: "done", target: 1 },
    ],
  },
};
