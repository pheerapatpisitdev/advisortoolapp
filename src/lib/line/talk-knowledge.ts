import { benefitSheet } from "@/lib/chat/plan-documents";
import { sourceOn } from "@/lib/bots/sources";
import { pageAnswer } from "@/lib/assistant/ishield/faq";
import { plbFaqAnswer } from "@/lib/assistant/plb/faq";
import { CPR_STAGES } from "@/lib/cancer-benefits";
import { contentProduct } from "@/lib/content/products";
import { assembleKnowledge } from "@/lib/copilot/knowledge";
import { iHealthyFacts } from "@/lib/ihealthy-facts";
import { iShieldFacts } from "@/lib/ishield-facts";
import { TALK_PLANS, type Line, type TalkPlan } from "@/lib/line/talk-check";

/**
 * What the assistant may answer an agent from (owner, 2026-12-24: "ช่วยตอบข้อมูลในระบบได้ทุกอย่างเลย"): the library
 * the website's ถาม AI already reads, with what only one plan's own bot knew, each line numbered so an answer can say
 * which it used. No premium is in here: those are the calculators'.
 */

/** the plans' own sales pages, whose facts carry no price */
const PAGE: Partial<Record<TalkPlan, string>> = {
  IHEALTHY: "/ihealthy-ultra", LIFEPROTECT: "/lifeprotect", ISHIELD: "/ishield", LEGACY: "/legacy", PLB: "/plb", EASYPROTECT: "/easyprotect",
  LIFETREASURE: "/lifetreasure", PENSION: "/bumnan95", CI123: "/ci123", CANCER: "/cancer",
};
/** the registry's plan behind each, whose rules are the library's own section "(รหัส X)" */
const RULES: Partial<Record<TalkPlan, string>> = {
  LIFEPROTECT: "LIFEPROTECT", ISHIELD: "ISHIELD", LEGACY: "LIFEPROTECT", PLB: "PLB", ISMART: "ISMART", EASYPROTECT: "EASYPROTECT", LIFETREASURE: "LIFETREASURE",
  "12PL": "12PL", CI123: "LIFEPROTECT", CANCER: "LIFEPROTECT", IHEALTHY: "LIFEPROTECT",
};

/** the plans whose waiting period nothing in the system states: said as such, never guessed (owner, 2026-12-24) */
export const NO_WAITING: TalkPlan[] = ["PLB", "ISMART", "EASYPROTECT", "LIFETREASURE", "12PL", "PENSION", "PA"];
/** and the riders */
export const NO_WAITING_RIDERS = ["DCI", "RRSS (โรคร้ายโซชิลด์)", "MEB", "WP", "PB", "PLS", "AP", "ECARE"];

/** every waiting period the system holds, from the sheets themselves, and by name the ones it does not */
export function waitingLines(): string[] {
  const health = iHealthyFacts().terms;
  const shield = iShieldFacts().illness;
  return [
    "## ระยะรอคอยของทุกแบบ",
    `- iHealthy Ultra (ประกันสุขภาพ): ระยะรอคอย ${health.waitingDays} วัน · โรคเหล่านี้รอ ${health.specialWaitingDays} วัน: ${health.specialWaitingDiseases.join(", ")} · อุบัติเหตุคุ้มครองทันที`,
    "- Life Protect: ไม่มีระยะรอคอย คุ้มครองทันทีหลังกรมธรรม์อนุมัติ",
    `- iShield (โรคร้ายแรง): ไม่คุ้มครองโรคร้ายแรงที่เกิดภายใน ${shield.waitingDays} วันแรก · ความคุ้มครองชีวิตมีผลตั้งแต่วันแรก`,
    "- มรดกเพื่อครอบครัว: ส่วนชีวิตคุ้มครองทันทีหลังกรมธรรม์อนุมัติ · ส่วนโรคร้ายแรง (DCI) มีระยะรอคอย แต่ในระบบไม่มีจำนวนวัน",
    "- CI 123 (โรคร้ายแรง): ระยะรอคอย 90 วัน",
    `- ประกันมะเร็ง (CPR): ${CPR_STAGES.map((s) => `${s.label} รอ ${s.waitingDays} วัน`).join(" · ")}`,
    "- MEA Extra (ค่ารักษาพยาบาล เกณฑ์ปี 2566): เจ็บป่วยทั่วไป 30 วัน · บางโรค 120 วัน",
  ];
}

const plansWaiting = () => `ระบบไม่มีข้อมูลระยะรอคอยของ: ${NO_WAITING.map((p) => TALK_PLANS[p].name).join(", ")} และสัญญาเพิ่มเติม ${NO_WAITING_RIDERS.join(", ")}`;

/** a plan's own bot's fixed answers to this question, and its page's facts */
function planExtras(plan: TalkPlan, question: string): string[] {
  const product = PAGE[plan] ? contentProduct(PAGE[plan]) : undefined;
  const own = !sourceOn("standard") ? undefined : plan === "ISHIELD" ? pageAnswer(question) : plan === "PLB" && !/รอคอย|ระยะรอ|ภาษี|ลดหย่อน/.test(question) ? plbFaqAnswer(question) : undefined;
  if (!product && !own) return [];
  return [
    `## ${TALK_PLANS[plan].name} · ข้อมูลจากหน้าแบบประกัน`,
    ...(product ? [`- ${product.name}: ${product.kind}`, ...product.figures(new Date()).facts, ...product.cautions.map((c) => `- ข้อควรรู้: ${c.split(" — โพสต์")[0]}`)] : []),
    ...(own ? [`- ${own.replace(/\n+/g, " ")}`] : []),
  ];
}

/** the library's text without the rule sections of plans nobody asked about; whole where none was named */
export function onlyPlans(library: string, plans: TalkPlan[]): string {
  const keep = new Set(plans.map((p) => RULES[p]).filter(Boolean));
  if (!plans.length) return library;
  const out: string[] = [];
  let skipping = false;
  for (const l of library.split("\n")) {
    if (/^## /.test(l)) {
      const code = /\(รหัส ([A-Z0-9]+)\)\s*$/.exec(l)?.[1];
      skipping = Boolean(code) && !keep.has(code);
    }
    if (!skipping) out.push(l);
  }
  return out.join("\n");
}

const NOTES = "## บันทึกของตัวแทนเอง";
/** pieces of three letters: Thai has no spaces to split words at */
const pieces = (t: string): Set<string> => {
  const c = Array.from(t.toLowerCase().replace(/[\s"'“”().,:;!?*•·-]+/g, ""));
  return new Set(c.slice(0, -2).map((_, i) => c.slice(i, i + 3).join("")));
};
/**
 * The back office's notes, only those closest to the question: they are three quarters of the library, and nearly all of
 * them about something else. A piece few notes hold counts for more than one they all do.
 */
export function nearNotes(library: string, question: string, most = 14): string {
  const at = library.indexOf(NOTES);
  if (at < 0) return library;
  const end = library.indexOf("\n## ", at + NOTES.length);
  const section = library.slice(at, end < 0 ? undefined : end);
  const [head, ...rest] = section.split(/\n(?=- ถาม: )/);
  const notes = rest.map((n) => ({ text: n.replace(/\n\s*ตอบ: /, " ตอบ: "), has: pieces(n) }));
  const held = new Map<string, number>();
  for (const n of notes) for (const p of n.has) held.set(p, (held.get(p) ?? 0) + 1);
  const want = [...pieces(question)];
  const near = notes.map((n) => ({ ...n, score: want.reduce((s, p) => s + (n.has.has(p) ? Math.log(1 + notes.length / held.get(p)!) : 0), 0) }))
    .filter((n) => n.score > 0).sort((a, b) => b.score - a.score).slice(0, most);
  return `${library.slice(0, at)}${near.length ? [head, ...near.map((n) => n.text)].join("\n") : ""}${end < 0 ? "" : library.slice(end)}`;
}

/** a note was written to a customer: its promise that a person will write back is not this chat's to repeat */
const PROMISE = /(?:เดี๋ยว)?(?:ทาง)?แอดมิน[^.\n]*?(?:(?:กลับมาตอบ|ติดต่อกลับ)(?:ให้|กลับไป)?(?:ในแชทนี้)?|ในแชทนี้)\s*(?:นะ)?(?:ครับ|ค่ะ|คะ)?|\p{Extended_Pictographic}\uFE0F?/gu;

/** Each line numbered, with the headings it stands under. */
export function numbered(text: string): Line[] {
  const lines: Line[] = [];
  let h2 = "";
  let h3 = "";
  for (const raw of text.split("\n")) {
    const l = raw.trim();
    if (!l) continue;
    if (/^#{1,2} /.test(l)) { h2 = l.replace(/^#+ /, ""); h3 = ""; continue; }
    if (/^### /.test(l)) { h3 = l.replace(/^#+ /, ""); continue; }
    lines.push({ id: lines.length + 1, text: l.replace(/^- /, "").replace(PROMISE, "").replace(/ {2,}/g, " ").trim(), under: h3 ? `${h2} › ${h3}` : h2 });
  }
  return lines;
}

/** the lines as the model is shown them: headings once, every line with its number */
export function shown(lines: Line[]): string {
  let under = "";
  return lines.map((l) => {
    const head = l.under !== under ? `\n# ${l.under}\n` : "";
    under = l.under;
    return `${head}[${l.id}] ${l.text}`;
  }).join("\n").trim();
}

export async function talkKnowledge(question: string, plans: TalkPlan[], extra: string[] = [], whole = false): Promise<Line[]> {
  const named = `${question} ${plans.map((p) => TALK_PLANS[p].name).join(" ")}`;
  const library = await assembleKnowledge(named, { agent: true, lifeProtect: plans.includes("LIFEPROTECT") });
  const waiting = /รอคอย|ระยะรอ|คุ้มครอง(?:เลย|ทันที|เมื่อไ)|เริ่มคุ้มครอง|กี่วัน/.test(question);
  return numbered([
    ...extra,
    ...(waiting || plans.length ? [...waitingLines(), `- ${plansWaiting()}`] : []),
    ...plans.flatMap((p) => planExtras(p, question)),
    ...(plans.includes("IHEALTHY") && sourceOn("health") ? [benefitSheet()] : []),
    whole ? library : nearNotes(onlyPlans(library, plans), question),
  ].join("\n"));
}
