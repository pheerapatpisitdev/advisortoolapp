/**
 * คลังข้อมูล (owner, 2026-12-25): what was read off a website, or typed, as a few short points, with a switch
 * for each part of the system that may use it. Kept by the Super Admin; never the page itself, only the points
 * and its address. This file is the rules, with nothing of the server in it: the browser reads it too.
 */

export const CATEGORIES = ["อาชีพและใบอนุญาต", "ทีมของเรา", "บทความ"] as const;

export const TITLE_MAX = 80;
/** longer than a presentation's line (80, src/lib/recruit/deck.ts), so pasted words fit; AI is asked for 80 */
export const POINT_MAX = 200;
export const POINTS_MAX = 10;
export const URL_MAX = 1000;

/** one point the website no longer says; `now` null when it says nothing about it any more */
export interface Change { was: string; now: string | null }

export interface LibraryItem {
  id: string;
  title: string;
  category: number;
  points: string[];
  /** where it was read, or null when it was typed */
  url: string | null;
  recruit: boolean;
  ai: boolean;
  /** what the last look at the website found, waiting for the owner */
  changes: Change[];
  /** when its points were last read or typed */
  readAt: string;
}

/** what the browser sends to be kept */
export interface ItemDraft { title: string; category: number; points: string[]; recruit: boolean; ai: boolean }

export const oneLine = (v: unknown): string => (typeof v === "string" ? v.replace(/[\p{Cc}\s]+/gu, " ").trim() : "");
const size = (s: string) => [...s].length;
export const cut = (s: string, max: number): string => [...s].slice(0, max).join("").trim();

/** Thai numerals count as figures too */
const DIGIT = "[0-9๐-๙]";
const FIGURE = new RegExp(`${DIGIT}|(?:หมื่น|แสน|ล้าน)`);
const EARNED = /รายได้|เงินเดือน|ค่าคอม|คอมมิช|ค่าตอบแทน|โบนัส|\b(?:income|salary|commission|bonus|earn(?:s|ing|ings)?)\b/i;
const A_MONTH = new RegExp(`(?:${DIGIT}[0-9๐-๙,.]*|หมื่น|แสน|ล้าน)\\s*(?:หมื่น|แสน|ล้าน)?\\s*(?:บาท|baht|thb)?\\s*(?:ต่อ|/|ทุก|per\\s*)\\s*(?:เดือน|ปี|month|year)`, "i");
/** a cost, not an earning: a course's fee, a premium */
const COST = /เบี้ย|ค่า(?!คอม|ตอบแทน)|ราคา|ครั้ง|ชั่วโมง|วันต่อ/;
const MONEY = /บาท|หมื่น|แสน|ล้าน|baht|thb/i;

/**
 * Whether a line puts a figure on what an agent earns. None is ever kept: a presentation's incomes come from
 * the calculator and the owner's own rates, and a figure off a website would be a promise nobody checked.
 */
export function saysIncome(text: string): boolean {
  if (EARNED.test(text) && FIGURE.test(text)) return true;
  return A_MONTH.test(text) && MONEY.test(text) && !COST.test(text);
}

export const INCOME_REFUSAL = "เก็บไม่ได้ มีตัวเลขรายได้ ให้ใช้เครื่องคิดรายได้แทน";

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

/** the points as they may be kept, or why not, said about the line it is about */
export function checkPoints(raw: unknown): Checked<string[]> {
  const points = [...new Set((Array.isArray(raw) ? raw : []).map(oneLine).filter(Boolean))];
  if (!points.length) return { ok: false, error: "ใส่เนื้อหาอย่างน้อย 1 ข้อ" };
  if (points.length > POINTS_MAX) return { ok: false, error: `เก็บได้ไม่เกิน ${POINTS_MAX} ข้อ ตอนนี้มี ${points.length} ข้อ` };
  for (const [i, p] of points.entries()) {
    if (size(p) > POINT_MAX) return { ok: false, error: `ข้อ ${i + 1} ยาวเกินไป ใส่ได้ไม่เกิน ${POINT_MAX} ตัวอักษร` };
    if (saysIncome(p)) return { ok: false, error: `ข้อ ${i + 1} ${INCOME_REFUSAL}` };
  }
  return { ok: true, value: points };
}

export function checkDraft(raw: Partial<ItemDraft> | null | undefined): Checked<ItemDraft> {
  const title = oneLine(raw?.title);
  if (!title) return { ok: false, error: "ใส่ชื่อก่อน" };
  if (size(title) > TITLE_MAX) return { ok: false, error: `ชื่อยาวเกินไป ใส่ได้ไม่เกิน ${TITLE_MAX} ตัวอักษร` };
  if (saysIncome(title)) return { ok: false, error: `ชื่อ${INCOME_REFUSAL}` };
  const points = checkPoints(raw?.points);
  if (!points.ok) return points;
  return { ok: true, value: { title, category: cleanCategory(raw?.category), points: points.value, recruit: raw?.recruit === true, ai: raw?.ai === true } };
}

export const cleanCategory = (v: unknown): number => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < CATEGORIES.length ? (v as number) : CATEGORIES.length - 1);

/** the changes still about a point as it is kept: one the owner has rewritten since is settled */
export function openChanges(points: string[], raw: unknown): Change[] {
  const out: Change[] = [];
  for (const c of Array.isArray(raw) ? (raw as Partial<Change>[]) : []) {
    const was = oneLine(c?.was);
    const now = cut(oneLine(c?.now), POINT_MAX) || null;
    if (points.includes(was) && now !== was && !out.some((o) => o.was === was)) out.push({ was, now });
  }
  return out;
}

/** ใช้ข้อมูลใหม่: each changed point as the website has it now, a point it dropped taken out */
export function takeChanges(points: string[], changes: Change[]): string[] {
  const next = points.flatMap((p) => {
    const c = changes.find((x) => x.was === p);
    if (!c) return [p];
    return c.now === null ? [] : [c.now];
  });
  return [...new Set(next)];
}

/** the site's name as it is shown: no www. */
export function siteOf(url: string | null): string {
  if (!url) return "";
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

export const usedIn = (i: Pick<LibraryItem, "recruit" | "ai">): string => {
  const names = [i.recruit && "Advisor Recruit", i.ai && "ถาม AI และแชตบอต"].filter(Boolean);
  return names.length ? `ใช้ใน ${names.join(", ")}` : "ยังไม่เปิดให้ใช้";
};

export const thaiDay = (iso: string): string =>
  new Date(iso).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" });
