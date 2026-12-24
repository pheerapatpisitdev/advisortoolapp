import { thaiNumbers } from "@/lib/line/thai-numbers";

/**
 * คุยเป็นธรรมชาติ (owner, 2026-12-24: "ดึงจากระบบได้เลยจะได้ไม่เพี้ยน"): what a model wrote is sent only when
 * every figure in it stands in the lines it was written from, with the same unit. Pure.
 */

const SCALES: Record<string, number> = { ล้าน: 1_000_000, แสน: 100_000, หมื่น: 10_000, พัน: 1_000 };
const UNIT = /^\s*(%|เปอร์เซ็นต์|วัน|เดือน|ปี|ขวบ|บาท|โรค|ครั้ง|เท่า|แผน|คน|ชั่วโมง|ชม|สัปดาห์|คลิป|รูป|รายการ|โพสต์)/;
const SAME: Record<string, string> = { "เปอร์เซ็นต์": "%", ขวบ: "ปี", ชม: "ชั่วโมง" };

/** the plans a reply can name, with the words for each; a digit inside a name is not a figure */
export const TALK_PLANS = {
  IHEALTHY: { name: "iHealthy Ultra", re: /i\s*-?\s*healthy(?:\s*ultra)?|ไอ\s*เฮลท์ตี้/i },
  LIFEPROTECT: { name: "Life Protect", re: /life\s*protect(?:\s*x?\s*[\d.]+)?|ไลฟ์\s*โพรเท[คก]t?\+?/i },
  ISHIELD: { name: "iShield", re: /i\s*-?\s*shield|ไอ\s*ชิลด์/i },
  LEGACY: { name: "มรดกเพื่อครอบครัว", re: /มรดก(?:เพื่อครอบครัว)?|family\s*legacy/i },
  PLB: { name: "Protection Life", re: /protection\s*life(?!\s*rider)|\bplb\b|โพรเทคชั่น\s*ไลฟ์/i },
  ISMART: { name: "iSmart 80/6", re: /i\s*-?\s*smart(?:\s*80\s*\/\s*6)?|ไอ\s*สมาร์ท/i },
  EASYPROTECT: { name: "อีซี่ โพรเทค 6", re: /easy\s*protect(?:\s*6)?|อีซี่\s*โ[พป]รเท[คก](?:\s*6)?/i },
  LIFETREASURE: { name: "Life Treasure", re: /life\s*treasure|ไลฟ์\s*(?:เทรเชอร์|ทรีเชอร์|เทรชเชอร์)/i },
  "12PL": { name: "12PL", re: /12\s*-?\s*(?:pl\b|พีแอล)(?:\s*\(12PL\))?/i },
  PENSION: { name: "บำนาญ 95", re: /(?:ประกัน)?บำนาญ(?:\s*(?:สมาร์ท)?\s*95)?|bumnan\s*95/i },
  CI123: { name: "CI 123", re: /\bci\s*-?\s*123\b|ซีไอ\s*123/i },
  CANCER: { name: "ประกันมะเร็ง", re: /(?:ชุด)?ประกันมะเร็ง|แพ็กเกจมะเร็ง/i },
  PA: { name: "PA อุบัติเหตุ", re: /\bpa\b|พีเอ|ประกันอุบัติเหตุ(?:ส่วนบุคคล)?/i },
} as const;
export type TalkPlan = keyof typeof TALK_PLANS;
export const isTalkPlan = (v: unknown): v is TalkPlan => typeof v === "string" && Object.hasOwn(TALK_PLANS, v);
export const plansNamed = (text: string): TalkPlan[] => (Object.keys(TALK_PLANS) as TalkPlan[]).filter((k) => TALK_PLANS[k].re.test(text));

const bare = (text: string): string => {
  let t = text;
  for (const { re } of Object.values(TALK_PLANS)) t = t.replace(new RegExp(re.source, "gi"), " ◦ ");
  // the health plans' own numbers ("แผน 3 Silver") and codes of a rider or a paying term are names as well
  return t.replace(/\b[A-Z]{1,5}\d{1,3}[A-Z]?\b/g, " ◦ ").replace(/\bx\s*[12](?:\.5)?\b/gi, " ◦ ");
};

const LONE: Record<string, number> = { หนึ่ง: 1, สอง: 2, สาม: 3, สี่: 4, ห้า: 5, หก: 6, เจ็ด: 7, แปด: 8, เก้า: 9 };
/** "ห้าปี", "สองเท่า": a small count in words is a figure too, where a unit follows it */
const lone = (text: string): string => text.replace(
  new RegExp(`(?<!สิบ|ร้อย|พัน|หมื่น|แสน|ล้าน)(${Object.keys(LONE).join("|")})\\s?(?=วัน|เดือน|ปี|ขวบ|บาท|โรค|ครั้ง|เท่า|แผน|คน|ชั่วโมง|สัปดาห์|เปอร์เซ็นต์)`, "g"), (_a, w: string) => ` ${LONE[w]} `);

export interface Figure { value: number; unit?: string }

/** every number a text says, as a plain value with the unit said after it */
export function figuresIn(raw: string): Figure[] {
  const text = lone(thaiNumbers(bare(raw)));
  const out: Figure[] = [];
  for (const m of text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(ล้าน|แสน|หมื่น|พัน)?/g)) {
    const n = Number(m[1].replace(/,/g, ""));
    if (!Number.isFinite(n)) continue;
    const after = text.slice(m.index + m[0].length);
    const u = UNIT.exec(after)?.[1];
    out.push({ value: m[2] ? Math.round(n * SCALES[m[2]]) : n, ...(u ? { unit: SAME[u] ?? u } : {}) });
  }
  return out;
}

/**
 * The figures of `said` that no source holds. A unit has to match where both say one: "120 วัน" is not vouched for by
 * "120 โรค". A source's number with no unit ("อายุ 0–75 ปี" says it once for two) stands for any.
 */
export function strangers(said: string, sources: string[]): Figure[] {
  const known = sources.flatMap(figuresIn);
  return figuresIn(said).filter((f) => !known.some((k) => k.value === f.value && (!f.unit || !k.unit || k.unit === f.unit)));
}

/** links, promises that a person will write, and markdown a LINE bubble would show as signs */
const NOT_OURS = /https?:|www\.|\.(?:com|co\.th|net|app)\b|line\.me|แอดมิน|ติดต่อกลับ|โทรกลับ|กลับมาตอบ|\*\*|^#|\|.*\|/m;
/** a claim about a contract, or a promise: never in a line written without the documents */
const CLAIMS = /คุ้มครอง|เคลม|รอคอย|ลดหย่อน|การันตี|แน่นอน|รับประกันว่า|ถูกที่สุด|ดีที่สุด|เวนคืน|เงินคืน|อนุมัติ|เบี้ย(?:จะ)?(?:ถูก|แพง|ขึ้น|ลง|คงที่)/;

const tidy = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/[*_`]/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return t && Array.from(t).length <= max && !NOT_OURS.test(t) ? t : null;
};

/** A line said beside a card, or a bit of small talk: no figure the agent did not give, no claim about a plan. */
export function smallWords(raw: unknown, sources: string[], max: number): string | null {
  const t = tidy(raw, max);
  return t && !CLAIMS.test(t) && strangers(t, sources).length === 0 ? t : null;
}

/** what a plan is sold as, where its lines call it by a rider's or the company's name */
const ALIAS: Partial<Record<TalkPlan, RegExp>> = {
  CANCER: /\bCPR\b|\bHIC\b|มะเร็ง/, IHEALTHY: /\bIHU\b|ประกันสุขภาพ/, LIFEPROTECT: /ไลฟ์\s*โพรเท/, LEGACY: /\bDCI\b|life\s*protect/i, LIFETREASURE: /เทรเชอร์|เรดดี้/,
};

export interface Line { id: number; text: string; under: string }

/** as a person types: no "สำหรับ…" to open with, and one ครับ at the end of it all, besides a short "คุ้มครองครับ" to start */
export const spoken = (t: string): string => t.replace(/^สำหรับ\s*/, "").replace(/(?<=[\s\S]{12})(?:นะ)?ครับ(?=[\s\S]*ครับ)/g, "").replace(/[ \t]{2,}/g, " ").replace(/ +\n/g, "\n");

export type Judged = { ok: true; text: string; used: Line[] } | { ok: false; why: "none" | "words" | "figure" | "plan"; used: Line[] };

/**
 * An answer from the documents. The model names the lines it used; every figure must stand in those lines, or in what
 * the agent said, and every plan it names must be what one of those lines is about.
 */
export function judged(reply: unknown, cited: unknown, lines: Line[], said: string[]): Judged {
  const ids = new Set((Array.isArray(cited) ? cited : []).map((x) => Number(String(x).replace(/\D/g, ""))));
  const used = lines.filter((l) => ids.has(l.id) && !l.text.startsWith("ระบบไม่มีข้อมูล"));
  if (!used.length) return { ok: false, why: "none", used };
  const t = tidy(reply, 900);
  if (!t) return { ok: false, why: "words", used };
  if (strangers(t, [...used.map((l) => `${l.under} ${l.text}`), ...said]).length) return { ok: false, why: "figure", used };
  const about = used.map((l) => `${l.under} ${l.text}`).join("\n");
  // lines that name no plan are the rules of them all: papers, tax, the back office's notes
  if (plansNamed(about).length && plansNamed(t).some((p) => !TALK_PLANS[p].re.test(about) && !ALIAS[p]?.test(about))) return { ok: false, why: "plan", used };
  return { ok: true, text: spoken(t), used };
}
