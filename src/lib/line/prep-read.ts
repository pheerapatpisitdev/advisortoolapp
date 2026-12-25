import { saysUnwell } from "@/lib/assistant/common";
import { PRESSED } from "@/lib/line/rich-menu";
import { asksForClip, customerIn, productIn, startsClip, swapsStyle } from "@/lib/line/clip-order";
import { budgetSaid, planKindIn, readQuote, startsQuote, type QuoteDraft } from "@/lib/line/premium-read";
import type { Budget, Focus } from "@/lib/line/prep-plan";
import type { PrepJob, PrepNeed } from "@/lib/line/prep-store";
import { thaiNumbers } from "@/lib/line/thai-numbers";

/** เตรียมนัดในแชท LINE: what an agent's words say, read by rule. Pure. */

/* ── the buttons' own words ─────────────────────────────────────────────────────────── */

export const PREP_SAY = {
  less: "ลดงบลง", health: "เน้นสุขภาพ", family: "เน้นครอบครัว", clip: "ทำคลิปให้ลูกค้าคนนี้", pdf: "ขอ PDF", redraft: "ร่างข้อความใหม่",
  end: "จบงานนี้", notNow: "ยังไม่ทำ", year: "ต่อปี", month: "ต่อเดือน",
} as const;
/** reads ทำคลิป, and sends more: the menu's own ทำคลิป starts an order for anybody (rich-menu.ts PRESSED) */
export const CLIP_BUTTON = { label: "ทำคลิป", text: PREP_SAY.clip };

export type PrepPress =
  | { kind: "less" | "clip" | "pdf" | "redraft" | "end" | "notNow" }
  | { kind: "focus"; focus: Focus }
  | { kind: "use" | "see"; no?: number; product?: string };

const POLITE = /\s*(?:หน่อย|ให้หน่อย|ให้ที|ครับ|ค่ะ|คะ|นะครับ|นะคะ)+\s*$/;

export function pressed(raw: string): PrepPress | null {
  const t = raw.trim().replace(POLITE, "");
  switch (t) {
    case PREP_SAY.less: return { kind: "less" };
    case PREP_SAY.health: return { kind: "focus", focus: "health" };
    case PREP_SAY.family: return { kind: "focus", focus: "family" };
    case PREP_SAY.clip: return { kind: "clip" };
    case PREP_SAY.pdf: case "ขอPDF": case "ขอ pdf": return { kind: "pdf" };
    case PREP_SAY.redraft: return { kind: "redraft" };
    case PREP_SAY.end: return { kind: "end" };
    case PREP_SAY.notNow: return { kind: "notNow" };
  }
  const n = /^(ใช้|เอา|เลือก|ดูใบเสนอ|ขอดู|ดู)\s*แบบ(?:ที่)?\s*([1-9])$/.exec(t);
  if (n) return { kind: /ดู/.test(n[1]) ? "see" : "use", no: Number(n[2]) };
  if (/^(?:ใช้|เอา)\s*\S/.test(t) && Array.from(t).length <= 26) {
    const product = productIn(t);
    if (product && product !== "other") return { kind: "use", product };
  }
  return null;
}

/* ── a job begun ────────────────────────────────────────────────────────────────────── */

const READY = /เตรียม|จัด(?:แผน|ชุด|แบบ|ทางเลือก|พอร์ต)?\s*ให้|ช่วยจัด|เสนอ(?:แบบ)?(?:ไหน|อะไร)|แนะนำแบบ|ทำการบ้าน/;
const MEETING = /นัด(?!หมายแพทย์)|(?:จะ|ต้อง|ได้|กำลัง)?\s*ไป\s*(?:เจอ|พบ|หา)|เจอลูกค้า|พบลูกค้า|เข้าพบ/;
/** papers and exams are got ready too, and are not this */
const NOT_PREP = /เอกสาร|สอบ|ใบอนุญาต|วางบิล|เคลม|ยกเลิก|เลื่อน/;

const bare = (): QuoteDraft => ({ at: "" });
/** a plan this chat does not price, unless the words are of a cover the customer has already */
const otherPlan = (t: string): boolean => /บำนาญ|เกษียณ|สะสมทรัพย์|ออมทรัพย์|ลดหย่อน|(?:ประกัน|แบบ|แผน)\s*(?:อุบัติเหตุ|มะเร็ง)/.test(t);

export function startsPrep(raw: string): boolean {
  const t = thaiNumbers(raw).trim();
  if (t.length < 8 || t.length > 600 || NOT_PREP.test(t) || /คลิป|วิดีโอ|วีดีโอ/.test(t)) return false;
  // a plan asked for by its own name is a quote, as today
  if (productIn(t) || otherPlan(t)) return false;
  const d = readQuote(bare(), t, null).draft;
  const someone = d.age !== undefined || Boolean(d.budget) || Boolean(d.customer) || /ลูกค้า/.test(t);
  if (READY.test(t)) return someone && !/(?:อะไรบ้าง|ยังไง|อย่างไร)\s*(?:ครับ|ค่ะ|คะ|\?)*\s*$/.test(t);
  return MEETING.test(t) && d.age !== undefined && Boolean(d.budget);
}

const PER_YEAR = /ปีละ|ต่อปี|รายปี|\/\s*ปี|ทั้งปี/;
const PER_MONTH = /เดือนละ|ต่อเดือน|รายเดือน|\/\s*เดือน|เดือนนึง|ทุกเดือน/;
export const perSaid = (raw: string): Budget["per"] | undefined => (PER_MONTH.test(raw) ? "month" : PER_YEAR.test(raw) ? "year" : undefined);

/** no premium for a year is this small, and nobody means a month by this much */
const SURELY_MONTH = 5_000;
const SURELY_YEAR = 100_000;

/** the budget said, with its period where it was said or can only be one; `per` absent = ask */
export function budgetOf(raw: string, alone = false): { baht: number; per?: Budget["per"] } | undefined {
  const b = budgetSaid(thaiNumbers(raw), alone);
  if (!b) return undefined;
  const per = perSaid(raw) ?? (b.baht <= SURELY_MONTH ? "month" : b.baht >= SURELY_YEAR ? "year" : undefined);
  return { baht: b.baht, ...(per ? { per } : {}) };
}

const DAY = /พรุ่งนี้|มะรืน(?:นี้)?|เย็นนี้|บ่ายนี้|คืนนี้|วันนี้|(?:วัน)?(?:จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์|อาทิตย์)(?:นี้|หน้า)|(?:อาทิตย์|สัปดาห์)หน้า/;
export const whenSaid = (raw: string): string | undefined => DAY.exec(raw)?.[0];

const KIN = /^(?:แม่|พ่อ|ลุง|ป้า|น้า|อา|ยาย|ย่า|ปู่|ตา|ผู้|ลูกค้า|พี่|น้อง|หมอ|ครู)/;
export function nameIn(raw: string): string | undefined {
  const c = customerIn(raw);
  return c && !KIN.test(c) ? c : undefined;
}

/** what a first message says of the customer, by rule; the AI's reading goes over it (prep-ai.ts) */
export function firstBrief(raw: string): Partial<PrepJob> & { bareBudget?: number } {
  const t = thaiNumbers(raw);
  const d = readQuote(bare(), t, null).draft;
  const b = budgetOf(raw);
  const customer = nameIn(raw);
  const when = whenSaid(raw);
  return {
    ...(customer ? { customer } : {}), ...(d.sex ? { sex: d.sex } : {}), ...(d.age !== undefined ? { age: d.age } : {}),
    ...(b?.per ? { budget: { baht: b.baht, per: b.per } } : b ? { bareBudget: b.baht } : {}),
    ...(when ? { when } : {}),
  };
}

export function prepNeed(j: Pick<PrepJob, "sex" | "age" | "budget">, bareBudget?: number): PrepNeed | null {
  if (!j.sex && j.age === undefined) return "person";
  if (!j.sex) return "sex";
  if (j.age === undefined) return "age";
  if (!j.budget) return bareBudget ? "per" : "budget";
  return null;
}

/* ── a job under way ────────────────────────────────────────────────────────────────── */

const CUE = /เขา|แก(?=กลัว|ห่วง|มี|เป็น|อยาก|ไม่|บอก|อายุ|เน้น|ชอบ)|กลัว|กังวล|ลูกค้า|ลืมบอก|(?:มี|เลี้ยง|ห่วง|ส่ง)ลูก|ลูก\s*\d|ภรรยา|เมีย|สามี|ประกันกลุ่ม|สวัสดิการ|มีประกัน|มีกรมธรรม์|ไม่มีประกัน|ห่วง|เน้น|งบ|จัด(?:ให้)?ใหม่|ผ่อนบ้าน|หนี้|โสด|เสาหลัก/;

/** the message is of the customer being got ready for, by this chat's own words */
export function aboutJob(raw: string, job: PrepJob): boolean {
  return CUE.test(raw) || Boolean(job.customer && raw.includes(job.customer));
}

/** a new customer or a plan of its own typed over the job: a quote, as today */
export function ownQuote(raw: string): boolean {
  if (/เขา|ลูกค้าคนนี้|คนเดิม|ลืมบอก/.test(raw)) return false;
  const d = readQuote(bare(), raw, null).draft;
  return startsQuote(raw) && (d.age !== undefined || Boolean(productIn(raw)));
}

/** "งบปีละ 24,000" on its own: read without the AI, by the period the job already goes by */
export function onlyBudget(raw: string, job: PrepJob): Budget | undefined {
  if (Array.from(raw.trim()).length > 30 || planKindIn(raw)) return undefined;
  const b = budgetOf(raw, job.asked === "budget");
  if (!b) return undefined;
  const per = perSaid(raw) ?? job.budget?.per ?? b.per;
  return per ? { baht: b.baht, per } : undefined;
}

export const clipAsked = (raw: string): boolean =>
  raw.trim() !== PRESSED.clip && /คลิป|วิดีโอ|วีดีโอ/.test(raw) && /ทำ|สร้าง|ขอ|เอา|อยากได้/.test(raw) && !asksForClip(raw) && !startsClip(raw) && !swapsStyle(raw);
export const sendAsked = (raw: string): boolean => /ส่ง(?:ให้|หา|ไป)\s*(?:ลูกค้า|เขา|คุณ)/.test(raw);

const WELL = /ไม่(?:มี|ได้เป็น|เป็น|เคยเป็น|เคยมี)\s*(?:โรค|เบาหวาน|ความดัน|ไขมัน|อะไร)|สุขภาพ(?:ดี|แข็งแรง)|แข็งแรงดี/;
export const saidWell = (raw: string): boolean => WELL.test(raw);
/** "พ่อเขาเพิ่งเป็นมะเร็ง เลยกลัว": somebody else's illness, up to the end of its clause. พี่ and น้อง may be the customer, so they stay. */
const KIN_ILL = /(?:คุณ)?(?:พ่อ|แม่|ปู่|ย่า|ตา(?=เขา|แก|ของ|เป็น|เพิ่ง|ป่วย)|ยาย|ภรรยา|เมีย|สามี|ลูก(?!ค้า)|ญาติ)\S{0,16}?(?:เป็น|ป่วย|เสีย)\S*/g;
const FEAR = /(?:กลัว|ห่วง|กังวล)\S*/g;
export const saidIll = (raw: string): boolean => !WELL.test(raw) && saysUnwell(raw.replace(KIN_ILL, " ").replace(FEAR, " "));
/** more than the illness was said: the brief has changed too */
export const alsoChanged = (raw: string): boolean => /ห่วง|เน้น|งบ|ประกันกลุ่ม|สวัสดิการ|มีลูก|มีประกัน|จัด(?:ให้)?ใหม่/.test(raw);

/** ค่ะ from the agent's own typing: the message drafted for them to send speaks as they do */
export const speaksKa = (said: string[]): boolean => said.some((t) => /ค่ะ|นะคะ|(?<![ก-๙])คะ/.test(t));
