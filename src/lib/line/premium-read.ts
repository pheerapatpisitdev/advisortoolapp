import { ageAlone, ageIn, budgetIn, coverIn, peopleIn, saysUnwell, sexIn } from "@/lib/assistant/common";
import { dailyCashSaid } from "@/lib/daily-cash-said";
import { iHealthyCard } from "@/lib/ihealthy-card";
import { customerIn, ihPlanIn, productIn, sumIn, tierIn, type OrderProduct } from "@/lib/line/clip-order";
import { thaiNumbers } from "@/lib/line/thai-numbers";
import { setupQuery } from "@/lib/quote-video/ihealthy-setup";
import { iHealthyPlanCodes } from "@/lib/quote-video/script";

/**
 * คิดเบี้ยในแชท LINE (owner, 2026-12-24): what a linked agent typed, read into a quote. Plain words —
 * "หญิง 42 สุขภาพ งบเดือนละสามพัน" — for the four plans a clip can already be ordered for. Pure: the
 * words and the draft only; premium-cards.ts is what the bot says, premium-chat.ts does the work.
 * Every figure comes from the calculators; nothing here works out a premium.
 */

export interface QuoteDraft {
  product?: OrderProduct;
  sex?: "M" | "F";
  age?: number;
  /** Life Protect and iShield: the sum, whole baht */
  sum?: number;
  /** their paying term, as the calculators name it */
  variant?: string;
  /** iHealthy's plan code */
  plan?: string;
  /** iHealthy without the daily cash every quote carries: only when it was said (daily-cash-said.ts) */
  noDailyCash?: true;
  /** มรดก: millions the family receives */
  tier?: number;
  /** what the customer can pay, in place of a sum or a plan */
  budget?: { baht: number; per: "month" | "year" };
  /** the customer's name, without คุณ, for the picture; kept as long as the draft, as the clip order's is */
  customer?: string;
  /** เทียบทุกแผน was asked for and waits on who it is for */
  comparing?: boolean;
  /** a picture with a background drawn for this quote (fancy-quote.ts) */
  fancy?: { state: "drawing" | "done" | "failed"; bg?: string; why?: string; at: string };
  /** when the chat last touched it, ISO */
  at: string;
}

/** a quote left this long is forgotten */
export const QUOTE_MINUTES = 30;

export function freshQuote(raw: unknown, now = Date.now()): QuoteDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const at = Date.parse(String((raw as QuoteDraft).at ?? ""));
  if (!Number.isFinite(at) || now - at > QUOTE_MINUTES * 60_000) return null;
  return { ...(raw as QuoteDraft) };
}

/* ── the buttons' own words ───────────────────────────────────────────────────────────── */

export const SAY = {
  begin: "คิดเบี้ย",
  picture: "ขอรูปใบเสนอ",
  otherPlan: "ลองแผนอื่น",
  next: "คิดคนต่อไป",
  fancy: "ใบเสนอแบบสวย",
  fancyAi: "ให้ AI วาดพื้นหลัง",
  fancyGet: "รับใบเสนอแบบสวย",
} as const;

export const comparesAll = (text: string) => /^\s*(?:ขอ|อยาก|ช่วย)?\s*(?:เทียบ|เปรียบเทียบ)\s*(?:ทั้ง|ทุก|ดู)?\s*(?:\d\s*|หก\s*)?แผน/.test(text)
  // "เทียบสุขภาพทุกแผน", "เทียบ iHealthy ทั้ง 6": the plan's name may stand between
  || /เทียบ[^\n]{0,16}?(?:ทั้งหมด|ทุกแผน|ทั้ง\s*(?:\d|หก)|(?:\d|หก)\s*แผน)/.test(text);

/* ── reading ─────────────────────────────────────────────────────────────────────────── */

const VIDEO_WORD = /วิดีโอ|วีดีโอ|วิดิโอ|วีดิโอ|คลิป|video|clip/i;
/** plans this chat does not price yet: left to the bot that answers today */
const OTHER_PLANS = /บำนาญ|เกษียณ|สะสมทรัพย์|ออมทรัพย์|อุบัติเหตุ|กลุ่ม|พนักงาน|มะเร็ง|(?<![a-z])(?:pa|plb|12\s*pl|ci\s*123|global|gs)(?![a-z])|โพรเทคชั่น|พีแอล|อีซี่|easy|เทรเชอร์|treasure|รถ|บ้าน|เดินทาง|สมาร์ท\s*95/i;
const CATEGORY: [OrderProduct, RegExp][] = [
  ["IHEALTHY", /สุขภาพ|ค่ารักษา|เหมาจ่าย|ค่าห้อง|health/i],
  ["ISHIELD", /โรคร้าย/],
  ["LEGACY", /มรดก/],
  ["LIFEPROTECT", /ประกัน\s*ชีวิต|คุ้มครองชีวิต|(?:แบบ|แผน|เบี้ย)\s*ชีวิต|ทุนชีวิต/],
];
const PREMIUM_WORD = /เบี้ย|คิดให้|คำนวณ|คํานวณ|ใบเสนอ|กี่บาท|เท่าไห?ร่|เท่าไร|ราคา|งบ|จ่ายไหว|อยากได้|สนใจ|ขอแผน|แผน(?:ไหน|อะไร|ไร)/;
/** a question about the contract, for the bot that knows the plans */
const ABOUT_CONTRACT = /คืออะไร|คุ้มครองอะไร|คุ้มครอง.{0,24}(?:ไหม|มั้ย|หรือเปล่า|รึเปล่า|บ้าง)|ต่างกัน|ต่างจาก|เคลม|รอคอย|ลดหย่อน|เวนคืน|ยกเลิก.{0,10}(?:ไหม|ได้)|ข้อยกเว้น|โรคอะไร|กี่โรค|เงื่อนไข|สมัคร.{0,8}(?:ไหม|ยังไง|อย่างไร)|รับ(?:ทำ)?ไหม|(?:ทำ|ซื้อ|สมัคร).{0,16}ได้(?:ไหม|มั้ย|หรือเปล่า|รึเปล่า)/;

const HE = /(?:สามี|แฟนหนุ่ม|ลูกชาย|น้องชาย|พี่ชาย|หลานชาย|คุณพ่อ|พ่อ|คุณลุง|ลุง|คุณปู่|ปู่)(?!ค้า|บ้าน|แม่)/;
const SHE = /(?:ภรรยา|เมีย|ลูกสาว|น้องสาว|พี่สาว|หลานสาว|พี่ผู้หญิง|น้องผู้หญิง|คุณแม่|แม่(?!น|ค้า|บ้าน|ง)|คุณป้า|ป้า(?!ย)|คุณยาย|ยาย|คุณย่า|ย่า(?!ง|น|ม))/;

/** an age beside who the customer is: "แม่ 55", "ลูกสาว 8 ขวบ" */
const KIN_AGE = /(?:พ่อ|แม่|ลุง|ป้า|ปู่|ย่า|ยาย|สามี|ภรรยา|เมีย|แฟน|พี่สาว|พี่ชาย|น้องสาว|น้องชาย|ลูกสาว|ลูกชาย|หลานสาว|หลานชาย|ลูก|ลูกค้า)\s*(?:อายุ\s*)?(\d{1,2})(?!\d|[,.]\d|\s*(?:ล้าน|แสน|หมื่น|พัน|บาท|คน|แผน))|(?<!\d)(\d{1,2})\s*ขวบ/;
function kinAge(t: string): number | undefined {
  const m = KIN_AGE.exec(t);
  return m ? Number(m[1] ?? m[2]) : undefined;
}

function sexSaid(t: string): "M" | "F" | undefined {
  const plain = sexIn(t);
  if (plain) return plain;
  const he = HE.test(t);
  const she = SHE.test(t);
  if (he !== she) return he ? "M" : "F";
  return undefined;
}

/** the product the words name, by its own name first, then by the kind of cover */
export function planKindIn(text: string): OrderProduct | "other" | undefined {
  const named = productIn(text);
  if (named) return named;
  if (OTHER_PLANS.test(text)) return "other";
  return CATEGORY.find(([, re]) => re.test(text))?.[0];
}

const SCALES: Record<string, number> = { ล้าน: 1_000_000, แสน: 100_000, หมื่น: 10_000, พัน: 1_000 };
/** a budget said without its period: "งบ 3,000", "จ่ายไหวไม่เกิน 2 พัน" */
const BARE_BUDGET = /(?:งบ|จ่ายไหว|จ่ายได้|มีเงิน)\s*(?:ประมาณ|ไม่เกิน|สัก|ราว\s?ๆ?|อยู่ที่|แค่|ได้)?\s*([\d,]+(?:\.\d+)?)\s*(ล้าน|แสน|หมื่น|พัน)?/;
/** over this, a budget with no period is a year's: nobody says "งบ 40,000" of a month */
const MONTH_AT_MOST = 30_000;

export function budgetSaid(text: string, alone = false): QuoteDraft["budget"] {
  const b = budgetIn(text);
  // "ชาย 35 1 ล้าน รายเดือนเท่าไหร่" is a sum and a question, not a million a month
  if (b && !(b.baht === coverIn(text) && !/งบ|จ่ายไหว/.test(text))) return { baht: b.baht, per: b.per };
  const m = BARE_BUDGET.exec(text)
    ?? (alone ? /^\s*(?:ไม่เกิน|ประมาณ|สัก)?\s*([\d,]+(?:\.\d+)?)\s*(หมื่น|พัน)?\s*(?:บาท)?\s*$/.exec(text) : null);
  if (!m) return undefined;
  const baht = Math.round(Number(m[1].replace(/,/g, "")) * (m[2] ? SCALES[m[2]] : 1));
  if (!Number.isFinite(baht) || baht < 300 || baht > 2_000_000) return undefined;
  return { baht, per: baht > MONTH_AT_MOST ? "year" : "month" };
}

/** จ่าย 9 ปี … as the calculators name the term */
const TERMS: Partial<Record<OrderProduct, Record<number, string>>> = {
  LIFEPROTECT: { 9: "WLF09H", 19: "WLF19H", 99: "WLF99H" },
  ISHIELD: { 5: "WLCI05", 10: "WLCI10", 15: "WLCI15", 20: "WLCI20" },
};
function termSaid(text: string, product: OrderProduct): string | undefined {
  const y = /(?:จ่าย|ชำระ|ส่ง)\s*(?:เบี้ย)?\s*(?:ถึงอายุ\s*)?(\d{1,2})(?:\s*ปี|(?!\d))/.exec(text)?.[1] ?? /(?:shield|ชิลด์?)\s*(\d{1,2})(?!\d)/i.exec(text)?.[1];
  return y ? TERMS[product]?.[Number(y)] : undefined;
}

/** the iHealthy plans the company sells at this age, lowest first; every plan while the age is not known */
export function healthPlans(age?: number, today: Date = new Date()): { code: string; no: number; name: string; ceiling: string }[] {
  const codes = iHealthyPlanCodes();
  const card = iHealthyCard(setupQuery({ age: age ?? 35, sex: "F" }), today);
  return card.columns.flatMap((c, i) => (age === undefined || c.sold ? [{ code: codes[i], no: i + 1, name: c.name, ceiling: c.ceiling }] : []));
}

/** "แผนถูกสุด", "ตัวท็อป": the end of the list the agent means */
function planEnd(text: string, age: number | undefined): string | undefined {
  const plans = healthPlans(age);
  if (/ถูก(?:ที่)?สุด|ต่ำ(?:ที่)?สุด|เริ่มต้น|เล็กสุด/.test(text)) return plans[0]?.code;
  if (/สูง(?:ที่)?สุด|แพง(?:ที่)?สุด|ดี(?:ที่)?สุด|ตัวท็อป/.test(text)) return plans.at(-1)?.code;
  return undefined;
}

/** "แผน 3 หญิง 35": the plan's number, moved from beside the sex, where it would read as an age of three */
export const planLast = (text: string): string => {
  const plan = /แผน(?:ที่)?\s*\d(?!\d)/.exec(text)?.[0];
  return plan ? `${text.replace(plan, " ")} ${plan}` : text;
};

export type QuoteNeed = "product" | "plan" | "person" | "sex" | "age" | "sum" | "tier";

/**
 * What the quote still lacks. The health plan is asked before the person (owner, 2026-12-24: "ให้บอตถาม
 * ตัวแทนกลับว่าจะเลือกแผนไหนหรือว่าเปรียบเทียบทั้ง 6 แผน"); a budget stands for the plan or the sum it buys.
 */
export function quoteNeed(d: QuoteDraft): QuoteNeed | null {
  if (!d.product) return "product";
  if (d.product === "IHEALTHY" && !d.plan && !d.budget) return "plan";
  if (!d.sex && d.age === undefined) return "person";
  if (!d.sex) return "sex";
  if (d.age === undefined) return "age";
  if ((d.product === "LIFEPROTECT" || d.product === "ISHIELD") && !d.sum && !d.budget) return "sum";
  if (d.product === "LEGACY" && !d.tier && !d.budget) return "tier";
  return null;
}

export interface Read {
  draft: QuoteDraft;
  /** whether the message gave the quote anything */
  took: boolean;
  /** more than one person named: the first is priced, the others offered as buttons */
  others: { sex: "M" | "F"; age: number }[];
  /** the message speaks of an illness: the card says the company decides (never kept) */
  unwell: boolean;
}

/**
 * The draft with what this message adds. `asked`: what the bot has just asked, so that a bare number
 * answers it. A plan or a sum said now replaces a budget said before, and the other way round.
 */
export function readQuote(d: QuoteDraft, raw: string, asked: QuoteNeed | null, now = new Date()): Read {
  const text = thaiNumbers(raw);
  const out: QuoteDraft = { ...d, at: now.toISOString() };
  const kind = planKindIn(text);
  if (kind && kind !== "other" && kind !== d.product) {
    out.product = kind;
    // another plan starts its own figures over; the first plan named keeps what was said before it
    if (d.product || kind === "IHEALTHY") { delete out.sum; delete out.tier; }
    if (kind === "LEGACY") delete out.sum;
    else delete out.tier;
    delete out.variant; delete out.plan;
  }
  const people = peopleIn(planLast(text));
  if (people.length) { out.sex = people[0].sex; out.age = people[0].age; }
  else {
    const sex = sexSaid(text);
    if (sex) out.sex = sex;
    const age = ageIn(text) ?? kinAge(text) ?? ageAlone(text) ?? (asked === "age" || asked === "person" ? Number(/^\s*(\d{1,2})\s*(?:ปี|ขวบ)?\s*$/.exec(text)?.[1] ?? NaN) : NaN);
    if (Number.isInteger(age)) out.age = age as number;
  }
  const customer = customerIn(raw);
  // "คุณแม่", "คุณพ่อ" is who the customer is to the agent, not a name to print
  if (customer && !/^(?:แม่|พ่อ|ลุง|ป้า|น้า|อา|ยาย|ย่า|ปู่|ตา|ผู้|ลูกค้า|พี่|น้อง|หมอ|ครู)/.test(customer)) out.customer = customer;

  // the age the bot has just asked for is not a budget; nor is a sum
  const answersPerson = asked === "person" || asked === "age" || asked === "sex";
  const budget = budgetSaid(text, !answersPerson && (asked === "sum" || asked === "tier" || asked === "plan"));
  const product = out.product;
  if (product === "IHEALTHY") {
    const cash = dailyCashSaid(text);
    if (cash === false) out.noDailyCash = true;
    else if (cash) delete out.noDailyCash;
    const plan = ihPlanIn(text, asked === "plan") ?? planEnd(text, out.age);
    if (plan) { out.plan = plan; delete out.budget; }
    else if (budget && !(asked === "plan" && budget.baht < 300)) { out.budget = budget; delete out.plan; }
  } else if (product === "LIFEPROTECT" || product === "ISHIELD") {
    const term = termSaid(text, product);
    if (term) out.variant = term;
    if (budget) { out.budget = budget; delete out.sum; }
    else {
      const sum = sumIn(text, asked === "sum");
      if (sum) { out.sum = sum; delete out.budget; }
    }
  } else if (product === "LEGACY") {
    if (budget) { out.budget = budget; delete out.tier; }
    else {
      const tier = tierIn(text, asked === "tier");
      if (tier) { out.tier = tier; delete out.budget; }
    }
  } else {
    // no plan yet: what was said is kept for when there is one
    if (budget) out.budget = budget;
    const sum = coverIn(text);
    if (sum && !budget) { out.sum = sum; if (sum % 1_000_000 === 0 && sum <= 10_000_000) out.tier = sum / 1_000_000; }
  }
  const { at: _a, fancy: _f, ...was } = d;
  const { at: _b, fancy: _g, ...is } = out;
  void _a; void _b; void _f; void _g;
  const took = JSON.stringify(sorted(was)) !== JSON.stringify(sorted(is));
  return { draft: out, took, others: people.slice(1, 5), unwell: saysUnwell(text) };
}

const sorted = (o: object) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

/** what one message says, on its own */
const nothing = (): QuoteDraft => ({ at: new Date(0).toISOString() });

/** the longest message read as an order; past it, it is a question for the bot */
export const LONGEST = 200;

/**
 * Whether a message starts a quote: it names a plan or a kind of cover with something to price it by, or
 * a person with a word that asks for a price. Not a clip order, not a plan this chat does not price, and not a
 * question about the contract — those go on to who answers them today.
 */
export function startsQuote(raw: string): boolean {
  const text = thaiNumbers(raw).trim();
  if (!text || text.length > LONGEST || VIDEO_WORD.test(text)) return false;
  if (new RegExp(`^${SAY.begin}(?:ประกัน)?(?:หน่อย|ให้หน่อย)?(?:ครับ|ค่ะ|คะ)?$`).test(text)) return true;
  const kind = planKindIn(text);
  if (kind === "other") return false;
  const asks = PREMIUM_WORD.test(text);
  if (ABOUT_CONTRACT.test(text) && !/เบี้ย|งบ|กี่บาท|ใบเสนอ/.test(text)) return false;
  const { draft } = readQuote(nothing(), text, null);
  const person = draft.sex !== undefined || draft.age !== undefined;
  const figure = Boolean(draft.budget || draft.sum || draft.plan || draft.tier);
  if (kind) return asks || person || figure || comparesAll(text);
  return person && draft.age !== undefined && (asks || figure);
}

/** a message in the middle of a quote that is a question for the bot, not an answer to it */
export const asksTheBot = (raw: string): boolean => {
  const text = thaiNumbers(raw);
  return text.length > LONGEST || VIDEO_WORD.test(text) || (ABOUT_CONTRACT.test(text) && !/เบี้ย|งบ|กี่บาท|ใบเสนอ/.test(text)) || planKindIn(text) === "other";
};

/** words about insurance the rules did not read: worth one small AI reading (premium-ai.ts) */
export const mayBeQuote = (raw: string): boolean => {
  const text = thaiNumbers(raw);
  return text.length >= 6 && text.length <= LONGEST && !VIDEO_WORD.test(text) && planKindIn(text) !== "other"
    && !ABOUT_CONTRACT.test(text) && PREMIUM_WORD.test(text) && /\d|ลูกค้า|ประกัน|พ่อ|แม่|ลูก|สามี|ภรรยา|แฟน/.test(text);
};
