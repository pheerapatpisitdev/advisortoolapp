import { PAY_MODES, parseFigures, type Figures, type GrowthRule, type PayMode, type Tier } from "./figures";
import { cleanInput, monthIncome, type MonthIncome } from "./income";

/**
 * A year's rates as they are typed (owner, 2026-12-25): every number a string, so a half-filled year can be
 * put away as a draft. Pure, with NO RATE IN IT (./figures.ts says why); the Super Admin's browser reads it,
 * the server checks with it again before a year is used.
 */

export type RuleKind = GrowthRule["kind"];
export interface RuleForm { id: string; label: string; kind: RuleKind; target: string; hint: string; of: { id: string; cap: string }[] }
export type TierForm = [min: string, rate: string];
export interface RatesForm {
  mode: Record<PayMode, string>;
  quarter: TierForm[];
  year: TierForm[];
  base: "" | Figures["yearEndBase"];
  cap: string;
  title: string;
  rounds: number[];
  rules: RuleForm[];
  /** where the numbers came from, in words */
  source: string;
}

export const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
export const KINDS: Record<RuleKind, { label: string; unit: string }> = {
  baht: { label: "ยอดเงิน", unit: "บาท" }, people: { label: "จำนวนคน", unit: "คน" }, percent: { label: "เปอร์เซ็นต์", unit: "%" },
  months: { label: "จำนวนเดือน", unit: "เดือน" }, done: { label: "ทำแล้วหรือยัง", unit: "" }, sum: { label: "ยอดรวม", unit: "บาท" },
};
export const BASES: { id: Figures["yearEndBase"]; label: string }[] = [{ id: "commission", label: "ค่าคอมปีแรก" }, { id: "credit", label: "ผลงานที่ปรับตามงวดชำระแล้ว" }];
export const TIERS_MAX = 12;
export const RULES_MAX = 30;

export const blankForm = (): RatesForm => ({ mode: { annual: "", semi: "", monthly: "" }, quarter: [["", ""]], year: [["", ""]], base: "", cap: "", title: "", rounds: [], rules: [], source: "" });

/** a typed number, commas and all; null when it is not one */
export function numberIn(typed: string): number | null {
  const t = typed.replace(/,/g, "").trim();
  return /^\d+(\.\d*)?$|^\.\d+$/.test(t) ? Number(t) : null;
}
export const tidyNumber = (typed: string): string => {
  const n = numberIn(typed);
  return n === null ? typed.trim() : n.toLocaleString("en-US", { maximumFractionDigits: 4 });
};
const within = (typed: string, lo: number, hi: number) => { const n = numberIn(typed); return n !== null && n >= lo && n <= hi; };
const BAHT_MAX = 1e9;

export interface TierGap { row: number; col: 0 | 1; say: string }

export function tierGaps(rows: TierForm[]): TierGap[] {
  return rows.flatMap(([min, rate], row) => {
    const out: TierGap[] = [];
    const before = row ? numberIn(rows[row - 1][0]) : null;
    if (!within(min, 0, BAHT_MAX)) out.push({ row, col: 0, say: "ใส่ยอดเริ่มต้นเป็นตัวเลข" });
    else if (before !== null && numberIn(min)! <= before) out.push({ row, col: 0, say: `ต้องมากกว่า ${tidyNumber(rows[row - 1][0])} บาท` });
    if (!within(rate, 0, 100)) out.push({ row, col: 1, say: "ใส่ % ระหว่าง 0–100" });
    return out;
  });
}

/** what a line of the promotion list still needs, or "" */
export function ruleGap(r: RuleForm): string {
  if (!r.label.trim()) return "ใส่ชื่อเกณฑ์";
  if (r.kind !== "done" && !within(r.target, 0, BAHT_MAX)) return "ใส่เป้า";
  if (r.kind === "sum" && !r.of.length) return "เลือกเกณฑ์ที่นำมารวม";
  if (r.of.some((o) => o.cap.trim() && !within(o.cap, 0, BAHT_MAX))) return "ยอดสูงสุดต้องเป็นตัวเลข";
  return "";
}

export const SECTIONS = [
  { id: "mode", label: "ผลงานตามงวดชำระ" }, { id: "quarter", label: "โบนัสไตรมาส" }, { id: "year", label: "โบนัสสิ้นปี" },
  { id: "keep", label: "ความยั่งยืน" }, { id: "promotion", label: "เกณฑ์เลื่อนตำแหน่ง" }, { id: "source", label: "ที่มาของอัตรา" },
] as const;
export type SectionId = (typeof SECTIONS)[number]["id"];

/** how many places of each section are empty or wrong */
export function gaps(f: RatesForm): Record<SectionId, number> {
  return {
    mode: PAY_MODES.filter((m) => !within(f.mode[m.id], 0, 200)).length,
    quarter: tierGaps(f.quarter).length + (f.quarter.length ? 0 : 1),
    year: tierGaps(f.year).length + (f.year.length ? 0 : 1) + (f.base ? 0 : 1),
    keep: within(f.cap, 1, 200) ? 0 : 1,
    promotion: (f.title.trim() ? 0 : 1) + (f.rounds.length ? 0 : 1) + (f.rules.length ? f.rules.filter(ruleGap).length : 1),
    source: f.source.trim() ? 0 : 1,
  };
}
export const gapsLeft = (f: RatesForm): number => Object.values(gaps(f)).reduce((a, b) => a + b, 0);

/** 12.5 typed is 0.125 kept, without the crumbs of dividing in binary */
const part = (typed: string) => Number((numberIn(typed)! / 100).toFixed(8));
const whole = (n: number) => (Math.round(n * 1e6) / 1e4).toLocaleString("en-US", { maximumFractionDigits: 4 });
const money = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 4 });
const tiersOf = (rows: TierForm[]): Tier[] => rows.map(([min, rate]) => ({ min: numberIn(min)!, rate: part(rate) }));

/** what is written in the year's row; null while anything is missing or parseFigures would refuse it */
export function toData(year: number, f: RatesForm): Omit<Figures, "year" | "sample" | "confirmed"> | null {
  if (gapsLeft(f)) return null;
  const rules: GrowthRule[] = f.rules.map((r) => ({
    id: r.id, label: r.label.trim(), kind: r.kind, target: r.kind === "done" ? 1 : numberIn(r.target)!,
    ...(r.hint.trim() ? { hint: r.hint.trim() } : {}),
    ...(r.kind === "sum" ? { of: r.of.map((o) => ({ id: o.id, ...(o.cap.trim() ? { cap: numberIn(o.cap)! } : {}) })) } : {}),
  }));
  const data = {
    modeFactor: { annual: part(f.mode.annual), semi: part(f.mode.semi), monthly: part(f.mode.monthly) },
    quarterTiers: tiersOf(f.quarter), yearTiers: tiersOf(f.year), yearEndBase: f.base as Figures["yearEndBase"], persistencyCapPct: numberIn(f.cap)!,
    promotion: { title: f.title.trim(), rules, rounds: [...f.rounds] },
  };
  return parseFigures(year, true, data) ? data : null;
}

export function toForm(f: Figures, source: string): RatesForm {
  const tiers = (rows: Tier[]): TierForm[] => rows.map((t) => [money(t.min), whole(t.rate)]);
  return {
    mode: { annual: whole(f.modeFactor.annual), semi: whole(f.modeFactor.semi), monthly: whole(f.modeFactor.monthly) },
    quarter: tiers(f.quarterTiers), year: tiers(f.yearTiers), base: f.yearEndBase, cap: money(f.persistencyCapPct),
    title: f.promotion.title, rounds: [...f.promotion.rounds], source,
    rules: f.promotion.rules.map((r) => ({ id: r.id, label: r.label, kind: r.kind, target: money(r.target), hint: r.hint ?? "", of: (r.of ?? []).map((o) => ({ id: o.id, cap: o.cap === undefined ? "" : money(o.cap) })) })),
  };
}

const text = (v: unknown, max: number) => (typeof v === "string" ? [...v.replace(/[\p{Cc}\s]+/gu, " ")].slice(0, max).join("") : "");
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);

/** whatever a browser sent or a row held, made into a form; a sum keeps only money lines above it */
export function cleanForm(raw: unknown): RatesForm {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof RatesForm, unknown>>;
  const mode = (d.mode ?? {}) as Record<string, unknown>;
  const tiers = (v: unknown): TierForm[] => {
    const rows = list(v, TIERS_MAX).map((t): TierForm => [text((t as unknown[])?.[0], 20), text((t as unknown[])?.[1], 20)]);
    return rows.length ? rows : [["", ""]];
  };
  const money = new Set<string>();
  const seen = new Set<string>();
  const rules: RuleForm[] = [];
  for (const r of list(d.rules, RULES_MAX) as Partial<RuleForm>[]) {
    const id = text(r?.id, 40).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const kind = r.kind && Object.hasOwn(KINDS, r.kind) ? r.kind : "baht";
    const of = kind === "sum" ? (list(r.of, RULES_MAX) as { id?: unknown; cap?: unknown }[]).map((o) => ({ id: text(o?.id, 40), cap: text(o?.cap, 20) })).filter((o, i, all) => money.has(o.id) && all.findIndex((x) => x.id === o.id) === i) : [];
    if (kind === "baht") money.add(id);
    rules.push({ id, label: text(r.label, 60), kind, target: kind === "done" ? "1" : text(r.target, 20), hint: text(r.hint, 80), of });
  }
  return {
    mode: { annual: text(mode.annual, 20), semi: text(mode.semi, 20), monthly: text(mode.monthly, 20) },
    quarter: tiers(d.quarter), year: tiers(d.year), base: d.base === "commission" || d.base === "credit" ? d.base : "",
    cap: text(d.cap, 20), title: text(d.title, 40), source: text(d.source, 200), rules,
    rounds: [...new Set(list(d.rounds, 12).filter((m): m is number => Number.isInteger(m) && (m as number) >= 1 && (m as number) <= 12))].sort((a, b) => a - b),
  };
}

export const ruleTarget = (r: RuleForm): string => (r.kind === "done" ? "ต้องทำแล้ว" : r.kind === "percent" ? `${tidyNumber(r.target)}%` : `${tidyNumber(r.target)} ${KINDS[r.kind].unit}`);

export interface Difference { what: string; was: string; now: string }

/** what an edit of a year in use changes, in words, for the owner to read before it is used */
export function differences(a: RatesForm, b: RatesForm): Difference[] {
  const out: Difference[] = [];
  const put = (what: string, was: string, now: string) => { if (was !== now) out.push({ what, was: was || "ไม่มี", now: now || "ลบออก" }); };
  const pct = (v: string) => `${tidyNumber(v)}%`;
  for (const m of PAY_MODES) put(`ผลงานงวด${m.label}`, pct(a.mode[m.id]), pct(b.mode[m.id]));
  for (const k of ["quarter", "year"] as const) {
    const say = (t?: TierForm) => (t ? `ตั้งแต่ ${tidyNumber(t[0])} บาท ได้ ${pct(t[1])}` : "");
    for (let i = 0; i < Math.max(a[k].length, b[k].length); i++) put(`${k === "quarter" ? "โบนัสไตรมาส" : "โบนัสสิ้นปี"} ขั้นที่ ${i + 1}`, say(a[k][i]), say(b[k][i]));
  }
  const base = (f: RatesForm) => BASES.find((x) => x.id === f.base)?.label ?? "";
  put("โบนัสสิ้นปี คิดจาก", base(a), base(b));
  put("ความยั่งยืนสูงสุด", pct(a.cap), pct(b.cap));
  put("ตำแหน่งถัดไป", a.title.trim(), b.title.trim());
  const rounds = (f: RatesForm) => f.rounds.map((m) => MONTHS[m - 1]).join(", ");
  put("รอบเลื่อนตำแหน่ง", rounds(a), rounds(b));
  const rule = (f: RatesForm, r?: RuleForm) => (r ? [
    r.label.trim(), ruleTarget(r),
    r.kind === "sum" ? `รวมจาก ${r.of.map((o) => `${f.rules.find((x) => x.id === o.id)?.label ?? ""}${o.cap.trim() ? ` ไม่เกิน ${tidyNumber(o.cap)}` : ""}`).join(" + ")}` : "",
    r.hint.trim() && `(${r.hint.trim()})`,
  ].filter(Boolean).join(" ") : "");
  for (const id of new Set([...a.rules, ...b.rules].map((r) => r.id))) {
    const was = a.rules.find((r) => r.id === id);
    const now = b.rules.find((r) => r.id === id);
    put(`เกณฑ์ ${(now ?? was)!.label.trim()}`, rule(a, was), rule(b, now));
  }
  const order = (f: RatesForm, other: RatesForm) => f.rules.filter((r) => other.rules.some((x) => x.id === r.id)).map((r) => r.id).join();
  if (order(a, b) !== order(b, a)) put("ลำดับเกณฑ์", a.rules.map((r) => r.label).join(", "), b.rules.map((r) => r.label).join(", "));
  put("ที่มาของอัตรา", a.source.trim(), b.source.trim());
  return out;
}

export interface Trying { cases: string; premium: string; rate: string; mode: PayMode }

/** a month worked out with what is typed, by the calculator the agents use; null until enough is there */
export function tryRates(f: RatesForm, t: Trying): MonthIncome | null {
  const g = gaps(f);
  if (g.mode + g.quarter + g.year + g.keep) return null;
  const [cases, premium, ratePct] = [t.cases, t.premium, t.rate].map(numberIn);
  if (cases === null || premium === null || ratePct === null || ratePct > 100) return null;
  return monthIncome({ ...cleanInput(null), cases, premium, ratePct, mode: t.mode, persistencyPct: 100 }, {
    year: 0, sample: false, confirmed: false, quarterTiers: tiersOf(f.quarter), yearTiers: tiersOf(f.year), yearEndBase: f.base as Figures["yearEndBase"], persistencyCapPct: numberIn(f.cap)!,
    modeFactor: { annual: part(f.mode.annual), semi: part(f.mode.semi), monthly: part(f.mode.monthly) }, promotion: { title: "", rules: [], rounds: [] },
  });
}

/** one year as the page has it: what agents' figures come from now, and what is being typed */
export interface RatesYear { year: number; live: RatesForm | null; draft: RatesForm | null }
