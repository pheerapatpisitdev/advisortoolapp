import { noteOf, type Figures, type FiguresNote, type GrowthRule } from "./figures";

/**
 * How far an agent is from the next step: each line of the year's promotion list, passed or how much is
 * missing. What the agent types is kept in their own browser and never on the server.
 */

export type GrowthValues = Record<string, number>;

export interface GrowthLine {
  id: string;
  label: string;
  hint: string | null;
  kind: GrowthRule["kind"];
  value: number;
  target: number;
  passed: boolean;
  missing: number;
  /** 0–100, for the bar */
  pct: number;
}

export interface GrowthView {
  title: string;
  lines: GrowthLine[];
  passed: number;
  /** the next day a promotion takes effect, ISO, or null when the year has no rounds written down */
  nextRound: string | null;
  figures: FiguresNote;
}

const clean = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.min(v, 1e9) : 0);

export function growthView(values: GrowthValues, f: Figures, now: Date = new Date()): GrowthView {
  const by: GrowthValues = {};
  const lines = f.promotion.rules.map((r): GrowthLine => {
    const value = r.kind === "sum"
      ? (r.of ?? []).reduce((a, p) => a + Math.min(by[p.id] ?? 0, p.cap ?? Infinity), 0)
      : r.kind === "done" ? (clean(values[r.id]) ? 1 : 0) : clean(values[r.id]);
    by[r.id] = value;
    const passed = value >= r.target;
    return {
      id: r.id, label: r.label, hint: r.hint ?? null, kind: r.kind, value, target: r.target, passed,
      missing: passed ? 0 : r.target - value,
      pct: r.target > 0 ? Math.min(100, Math.floor((value / r.target) * 100)) : 100,
    };
  });
  return { title: f.promotion.title, lines, passed: lines.filter((l) => l.passed).length, nextRound: nextRound(f.promotion.rounds, now), figures: noteOf(f) };
}

/** the 1st of the next round's month after today, in Bangkok */
export function nextRound(rounds: number[], now: Date): string | null {
  if (rounds.length === 0) return null;
  const bkk = new Date(now.getTime() + 7 * 3_600_000);
  const month = bkk.getUTCMonth() + 1;
  const later = rounds.find((m) => m > month);
  const year = later ? bkk.getUTCFullYear() : bkk.getUTCFullYear() + 1;
  return `${year}-${String(later ?? rounds[0]).padStart(2, "0")}-01`;
}

const UNIT: Record<GrowthRule["kind"], string> = { baht: "บาท", sum: "บาท", people: "คน", percent: "%", months: "เดือน", done: "" };

/** "อีก 250,000 บาท", "อีก 5%", "ยังไม่ได้อบรม" */
export function missingWords(line: Pick<GrowthLine, "kind" | "missing" | "passed">): string {
  if (line.passed) return "ผ่านแล้ว";
  if (line.kind === "done") return "ยังไม่ได้อบรม";
  const n = (Math.round(line.missing * 100) / 100).toLocaleString("en-US");
  return line.kind === "percent" ? `อีก ${n}%` : `อีก ${n} ${UNIT[line.kind]}`;
}

export function targetWords(line: Pick<GrowthLine, "kind" | "target">): string {
  if (line.kind === "done") return "อบรมจบ";
  const n = line.target.toLocaleString("en-US");
  return line.kind === "percent" ? `${n}%` : `${n} ${UNIT[line.kind]}`;
}
