import type { Audience, HookKind, VideoBrief } from "./brief";
import type { Product, QuoteVideoFacts } from "./script";

/**
 * อ่านลูกค้า, the first of the four roles that write a วิดีโอนำเสนอ clip (owner, 2026-12-20, choice ข, mockup
 * https://claude.ai/artifact/14t7eJq3e117tUQU5X1Lcd: "เด็กชาย 10 ขวบ กันชีวิต การเล่าเรื่องยังเป็นเรื่องราวของซื้อเพื่อคุ้มครอง
 * คนข้างหลัง ... ไม่ได้สอดคล้องกับว่าทำไมเด็ก 10 ขวบถึงซื้อประกัน").
 *
 * Rules, never a model: from the insured's age, sex and plan it says the life stage, who buys and who the clip
 * speaks to, which reasons the story may be told around and which it must not. The planner and the writer (team.ts)
 * choose and write only inside this; the fixed lines (life-stage-lines.ts) are each stage's own, so a child's clip
 * tells no breadwinner's story with the model down either.
 *
 * A plan is told this way once the owner has seen its table (each is shown to him as a mockup, one by one): Life
 * Protect ("ตารางโอเค") and iShield (2026-12-20, https://claude.ai/artifact/W12ZCCy3L9k93EYQanuHPz: "แบบ ก ตามที่แนะนำ ตารางโอเค").
 * Sex sets the word a person is called by and nothing else: no household role is guessed from it. Browser-safe and pure.
 */

export type StageKey = "child" | "starter" | "family" | "settled" | "preretire" | "senior";
/** the plan's own scenes a story is told through, between the opening and the closing */
export type Mid = "price" | "cover" | "value";
export const MIDS: Mid[] = ["price", "cover", "value"];
type Technique = Exclude<HookKind, "plain" | "auto">;
/** a written field a stage's rules read */
export type StageField = "hook" | "headline" | "close" | "loopClose" | "story" | "points" | "why";

/** "เรื่องที่เล่า" left to the planner */
export const AUTO_STORY = "auto";

export interface StageReason {
  key: string;
  /** the form's chip */
  name: string;
  /** what the planner and the writer are told the reason is */
  about: string;
  /** the opening techniques it suits ("ให้ระบบเลือก") */
  hooks: [Technique, Technique];
  /** offered only where the quote backs it */
  when?: (f: QuoteVideoFacts) => boolean;
}

/** what the agent chose that lets a stage's guess through ("ถ้าตัวแทนไม่ได้เลือก") */
export interface StageCtx { audience?: Audience; note?: string }

interface Ban { re: RegExp; why: string; unless?: (c: StageCtx) => boolean }

export interface LifeStage {
  key: StageKey;
  name: string;
  from: number;
  to: number;
  /** who buys, and so who the clip speaks to: a child's clip is its parents' */
  speaksTo: "parents" | "self";
  reasons: StageReason[];
  /** what the story must not be, as the writer and the reviewer are told it */
  avoid: string[];
  /** the same, as wording the rules refuse outright */
  banned: Ban[];
  /** the customers the form offers at this age; none for a child, whose customer is the parents */
  audiences: Audience[];
  /** the middle scenes' standing order */
  order: Mid[];
  /** the words a large sum is said with in this plan (sumProblem); a life plan's where left out */
  whose?: RegExp;
  /** what the reviewer looks for that is this plan's own; a life plan's where left out (team.ts) */
  review?: string;
}

const ends = (f: QuoteVideoFacts) => !f.payToEnd;
const cashBack = (f: QuoteVideoFacts) => Boolean(f.breakEven);
const paidBy = (age: number) => (f: QuoteVideoFacts) => ends(f) && (f.lastPayAge ?? 999) <= age;
/** the agent said the customer has a family or a home loan: the writer may say so too */
const agentSaid = (c: StageCtx) => c.audience === "parents" || /ลูก|บ้าน|ผ่อน|แต่งงาน|ครอบครัว|สามี|ภรรยา/.test(c.note ?? "");
const SMALL_CHILD = /ลูกยังเล็ก|ลูกเล็ก|ลูกยังเรียน/;
const HOME_LOAN = /บ้านยังผ่อน|บ้านที่ยังผ่อน|ผ่อนบ้าน/;
/** past 55 the value passes what was paid only late in life: the money back is never the reason to buy */
const CASH_FIRST: Ban = { re: /ขอคืน|เงินคืน|ได้คืน|คืนทุน/, why: "ชูการขอเงินคืนเป็นจุดขาย (วัยนี้กว่ามูลค่าจะมากกว่าที่ออมใช้เวลานาน)" };

const SAVING: StageReason = {
  key: "saving", name: "เงินออมขอคืนได้", hooks: ["myth", "shock"], when: cashBack,
  about: "เงินที่ออมไว้ไม่หายไปไหน มูลค่าเงินสดโตทุกปี ถึงอายุหนึ่งขอคืนได้มากกว่าที่ออม",
};

export const LIFE_PROTECT_STAGES: LifeStage[] = [
  {
    key: "child", name: "เด็ก", from: 0, to: 19, speaksTo: "parents", audiences: [], order: ["price", "cover", "value"],
    reasons: [
      { key: "gift", name: "ของขวัญให้ลูก", hooks: ["story", "question"], about: "ความคุ้มครองชีวิตที่พ่อแม่ทำให้ลูกตั้งแต่เด็ก ติดตัวลูกไปจนโต เป็นของขวัญที่อยู่กับลูกไปทั้งชีวิต" },
      { key: "paidup", name: "ออมครบก่อนลูกสร้างตัว", hooks: ["shock", "question"], when: paidBy(30), about: "พ่อแม่ออมให้ครบตั้งแต่ลูกยังไม่เริ่มสร้างตัว พอลูกโตก็ไม่ต้องออมต่อเอง แต่ความคุ้มครองยังอยู่" },
      { key: "capital", name: "ทุนตั้งต้นของลูก", hooks: ["question", "story"], when: cashBack, about: "เงินที่พ่อแม่ออมให้มีมูลค่าเงินสดโตทุกปี วันหนึ่งเป็นทุนตั้งต้นของลูกได้" },
      { key: "shortpay", name: "ออมสั้น คุ้มครองยาว", hooks: ["list", "myth"], when: ends, about: "เริ่มให้ลูกตั้งแต่อายุยังน้อย ยอดออมเบา ออมครบตามจำนวนปีแล้วจบ แต่คุ้มครองลูกยาวถึงอายุ 99" },
    ],
    avoid: [
      "ผู้เอาประกันเป็นเด็ก ห้ามเล่าว่าเป็นเสาหลักหรือรายได้หลักของบ้าน หรือมีใครพึ่งพา",
      "ห้ามพูดกับผู้ฟังเหมือนผู้ฟังเป็นผู้เอาประกัน เช่น ถ้าคุณไม่อยู่ ให้พูดกับพ่อแม่ และเรียกผู้เอาประกันว่า ลูก",
      "ห้ามพูดถึงภาระ หนี้ การผ่อนบ้าน มรดก และภาษี",
      "ห้ามพูดถึงการที่ลูกเป็นอะไรไป ใช้คำว่า คุ้มครองชีวิต แทน",
    ],
    banned: [
      { re: /เสาหลัก|รายได้หลัก|หัวหน้าครอบครัว|คนข้างหลัง|พึ่งพา/, why: "เล่าว่าเด็กเป็นเสาหลักของบ้าน" },
      { re: /คุณไม่อยู่|คุณเป็นอะไร|เราไม่อยู่|แทนคุณ/, why: "พูดเหมือนผู้ฟังเป็นผู้เอาประกัน (ผู้เอาประกันเป็นเด็ก ให้พูดกับพ่อแม่)" },
      { re: /ภาระ|หนี้|ผ่อน/, why: "พูดเรื่องภาระหรือหนี้ในคลิปของเด็ก" },
      { re: /ภาษี|ลดหย่อน/, why: "พูดเรื่องภาษีในคลิปของเด็ก" },
      { re: /มรดก/, why: "พูดเรื่องมรดกในคลิปของเด็ก" },
      { re: /เป็นอะไรไป|จากไป|ไม่อยู่แล้ว/, why: "พูดถึงการสูญเสียลูก (ใช้คำว่า คุ้มครองชีวิต)" },
      { re: /คุณผู้ชาย|คุณผู้หญิง/, why: "เรียกเด็กว่าคุณผู้ชายหรือคุณผู้หญิง (ใช้ ลูก)" },
    ],
  },
  {
    key: "starter", name: "เริ่มทำงาน", from: 20, to: 30, speaksTo: "self", audiences: ["parents", "owner", "employee", "single"], order: ["price", "cover", "value"],
    reasons: [
      { key: "light", name: "เริ่มเร็ว ยอดออมเบา", hooks: ["shock", "myth"], about: "เริ่มตอนอายุยังน้อย ยอดออมเบากว่าเริ่มทีหลัง" },
      { key: "parentscare", name: "ดูแลพ่อแม่ที่เลี้ยงเรามา", hooks: ["story", "question"], about: "พ่อแม่ที่เลี้ยงเรามา ถ้าวันหนึ่งเราไม่อยู่ เงินก้อนนี้ดูแลท่านแทนเรา" },
      { key: "paidyoung", name: "ออมครบตั้งแต่ยังไม่แก่", hooks: ["list", "shock"], when: ends, about: "ออมครบตั้งแต่อายุยังไม่มาก หลังจากนั้นไม่ต้องออมต่อ แต่คุ้มครองยาวถึงอายุ 99" },
      SAVING,
    ],
    avoid: ["ห้ามเดาว่าลูกค้ามีลูก มีคู่สมรส หรือมีบ้านที่ยังผ่อน ถ้าตัวแทนไม่ได้บอก"],
    banned: [
      { re: new RegExp(`${SMALL_CHILD.source}|${HOME_LOAN.source}|สามี|ภรรยา`), why: "เดาว่าลูกค้ามีลูกหรือบ้านที่ผ่อนอยู่ (ตัวแทนไม่ได้เลือก)", unless: agentSaid },
    ],
  },
  {
    key: "family", name: "สร้างครอบครัว", from: 31, to: 45, speaksTo: "self", audiences: ["parents", "owner", "employee", "single"], order: ["cover", "price", "value"],
    reasons: [
      { key: "depend", name: "มีคนพึ่งพารายได้", hooks: ["question", "story"], about: "ช่วงที่รายได้ของเรายังเป็นแรงหลักของบ้าน ถ้าเป็นอะไรไป คนที่พึ่งพาเราอยู่มีเงินก้อนใช้ต่อ" },
      { key: "burden", name: "ภาระช่วงนี้มากที่สุด", hooks: ["story", "question"], about: "วัยนี้ภาระมากที่สุด แผนนี้ดูแลมากเป็นพิเศษในช่วงที่ภาระยังเยอะ" },
      { key: "beforeretire", name: "ออมครบก่อนเกษียณ", hooks: ["list", "shock"], when: paidBy(60), about: "ออมจบก่อนวัยเกษียณ ไม่ต้องส่งต่อในวันที่รายได้ลดลง" },
      SAVING,
    ],
    avoid: ["ห้ามเดาสถานะครอบครัวของลูกค้าเอง เช่น มีลูก แต่งงานแล้ว หรือมีบ้านที่ยังผ่อน ถ้าตัวแทนไม่ได้บอก"],
    banned: [
      { re: new RegExp(`${SMALL_CHILD.source}|${HOME_LOAN.source}|ลูกของคุณ|สามี|ภรรยา|แต่งงาน|คู่ชีวิต`), why: "เดาสถานะครอบครัวของลูกค้าเอง (ตัวแทนไม่ได้เลือก)", unless: agentSaid },
    ],
  },
  {
    key: "settled", name: "มั่นคง", from: 46, to: 55, speaksTo: "self", audiences: ["owner", "employee", "single", "retiring"], order: ["cover", "price", "value"],
    reasons: [
      { key: "gap", name: "ปิดช่องว่างก่อนเกษียณ", hooks: ["question", "story"], about: "ช่วงก่อนเกษียณ ถ้าเป็นอะไรไปก่อน เงินก้อนนี้ปิดช่องว่างให้ครอบครัว แผนที่วางไว้เดินต่อได้" },
      { key: "legacy", name: "เงินก้อนให้ครอบครัว", hooks: ["question", "shock"], about: "เงินก้อนที่ครอบครัวได้ถ้าเป็นอะไรไป ดูแลคนที่รักแทนเรา" },
      { key: "beforeincome", name: "ออมจบก่อนรายได้ลด", hooks: ["list", "shock"], when: paidBy(65), about: "ออมจบก่อนที่รายได้จะลดลงหลังเกษียณ ไม่ต้องส่งยาว" },
    ],
    avoid: ["วัยนี้ห้ามเล่าว่าลูกยังเล็ก"],
    banned: [{ re: SMALL_CHILD, why: "เล่าว่าลูกยังเล็ก (ไม่เข้ากับวัยนี้)" }],
  },
  {
    key: "preretire", name: "ใกล้เกษียณ", from: 56, to: 65, speaksTo: "self", audiences: ["owner", "employee", "retiring"], order: ["cover", "price", "value"],
    reasons: [
      { key: "known", name: "ส่งต่อให้ลูกหลานแบบรู้จำนวน", hooks: ["question", "story"], about: "เงินก้อนที่จะส่งต่อให้ลูกหลาน รู้จำนวนตั้งแต่วันนี้ ไม่ต้องลุ้น" },
      { key: "shortpay", name: "ออมสั้นไม่กี่ปีจบ", hooks: ["list", "shock"], when: (f) => ends(f) && (f.payYears ?? 99) <= 10, about: "ออมไม่กี่ปีก็จบ ไม่ต้องส่งยาว แต่คุ้มครองถึงอายุ 99" },
      { key: "value", name: "เงินที่ออมยังมีมูลค่า", hooks: ["myth", "list"], about: "ระหว่างทาง เงินที่ออมยังมีมูลค่าเงินสดอยู่ในกรมธรรม์ ไม่ได้หายไปไหน" },
    ],
    avoid: ["วัยนี้ห้ามเล่าเรื่องภาระบ้านและลูกเล็ก", "ห้ามชูการขอเงินคืนเป็นจุดขายหลัก เพราะกว่ามูลค่าจะมากกว่าที่ออมใช้เวลานาน"],
    banned: [{ re: new RegExp(`${SMALL_CHILD.source}|${HOME_LOAN.source}`), why: "เล่าเรื่องภาระบ้านหรือลูกเล็ก (ไม่เข้ากับวัยนี้)" }, CASH_FIRST],
  },
  {
    key: "senior", name: "สูงวัย", from: 66, to: 200, speaksTo: "self", audiences: ["owner"], order: ["cover", "price", "value"],
    reasons: [
      { key: "known", name: "มรดกที่รู้จำนวน", hooks: ["question", "story"], about: "เงินก้อนที่จะส่งต่อให้ลูกหลาน รู้จำนวนตั้งแต่วันนี้ ไม่ต้องลุ้น" },
      { key: "noburden", name: "ไม่ทิ้งภาระให้ลูกหลาน", hooks: ["story", "question"], about: "เตรียมเงินก้อนไว้ให้พร้อม ลูกหลานไม่ต้องรับภาระค่าใช้จ่ายแทนเรา" },
    ],
    avoid: ["วัยนี้ห้ามเล่าว่าเป็นรายได้หลักของบ้าน หรือมีเงินเดือน", "ห้ามชูการขอเงินคืนเป็นจุดขาย"],
    banned: [
      { re: new RegExp(`เสาหลัก|รายได้หลัก|เงินเดือน|${SMALL_CHILD.source}|${HOME_LOAN.source}`), why: "เล่าว่าเป็นรายได้หลักของบ้าน หรือมีภาระบ้านและลูกเล็ก (ไม่เข้ากับวัยนี้)" },
      CASH_FIRST,
    ],
  },
];

// ── iShield ────────────────────────────────────────────────────────────────

/** an illness plan's lump sum is the insured's own: said with the illness, the cover, or the value that can be asked back */
const CI_WHOSE = /คุ้มครอง|ทุน|โรค|ป่วย|รักษา|ระยะ|ขอคืน|รับคืน|เงินก้อนคืน|มูลค่า|ครบสัญญา|ครบอายุ/;
// what the reviewer is told is not a fault comes from real replies (2026-12-20): it refused "เริ่มออม", "ไม่ป่วยก็ได้เงินคืน",
// a line that did not state the 90 days, and money "ไว้ใช้ตอนรักษาตัว"
const CI_REVIEW = [
  "พูดผิดจากแบบโรคร้ายแรงนี้:",
  "บอกว่าคุ้มครองหรือได้เงินตั้งแต่วันแรก หรือไม่มีระยะรอ (บทไม่ต้องพูดถึงระยะรอ ผิดเฉพาะเมื่อพูดว่าไม่มี)",
  "บอกว่าระยะเริ่มต้นกับระยะรุนแรงได้เงินซ้อนกันเกินทุน",
  "บอกว่าแผนนี้จ่ายค่ารักษาพยาบาลให้ (พูดว่าเอาเงินก้อนไปใช้ตอนรักษาตัว ไม่ผิด)",
  "บอกว่ามีโรคอยู่แล้วก็ทำได้ อ้างสถิติโรคหรือผลการรักษา",
  "หรือเล่าว่าเงินออมจะโตเป็นเงินก้อนใหญ่ (คำว่า ออม หมายถึงเงินที่จ่ายเข้าแผน ใช้ได้ และพูดว่าไม่ป่วยก็ได้เงินคืนเมื่ออยู่ครบสัญญา ไม่ผิด)",
].join(" ");
/** iShield's own rules, the same at every age (owner, 2026-10-11 and the 2026-12-20 mockup's "ห้ามเล่าทุกช่วงวัย") */
const CI_AVOID = [
  "โรคร้ายแรงเริ่มคุ้มครองหลัง 90 วัน ห้ามพูดว่าคุ้มครองตั้งแต่วันแรก หรือไม่มีระยะรอ",
  "ระยะรุนแรงจ่ายสูงสุดเต็มทุน หักส่วนที่รับไปแล้วจากระยะเริ่มต้น ห้ามพูดว่าสองระยะได้เงินซ้อนกัน",
  "แผนนี้จ่ายเป็นเงินก้อน ห้ามพูดว่าจ่ายค่ารักษาให้",
  "ห้ามพูดว่ามีโรคอยู่แล้วก็ทำได้ ห้ามรับรองว่าผ่านการพิจารณา",
  "ห้ามอ้างสถิติโรค ค่ารักษา หรือตัวเลขใดที่ไม่อยู่ในข้อมูลของแผน",
  "แผนนี้คือความคุ้มครองโรคร้ายแรง ห้ามเล่าว่าเงินออมจะโตเป็นเงินก้อนใหญ่",
  "ห้ามพูดถึงผลการรักษา เช่น รักษาง่าย หรือมีโอกาสหาย",
];
const CI_NEVER: Ban[] = [
  // "ยอดออมล็อกตั้งแต่วันแรก" is the premium, and true: only a cover or a payout from the first day is refused
  { re: /(คุ้มครอง|ดูแล|เคลม|จ่าย|รับเงิน|ได้เงิน)[^ ]{0,16}ตั้งแต่วัน(แรก|นี้)|ไม่มีระยะ(เวลา)?รอ|รับเลย/, why: "สัญญาว่าคุ้มครองตั้งแต่วันแรก (โรคร้ายแรงเริ่มคุ้มครองหลัง 90 วัน)" },
  { re: /ซ้อนกัน|ซ้ำซ้อน|อีกเต็มทุน|เต็มทุนอีก(ครั้ง|รอบ)|(สอง|2)\s*เด้ง|(สอง|2)\s*ระยะ(รวมกัน|ก็ได้|ได้เงิน|รับเงิน)/, why: "บอกว่าระยะเริ่มต้นกับระยะรุนแรงได้เงินซ้อนกัน (ระยะรุนแรงจ่ายสูงสุดเต็มทุน หักส่วนที่รับไปแล้ว)" },
  { re: /(จ่าย|เบิก|ออก|เคลม|คุ้มครอง|รับผิดชอบ)ค่ารักษา|เหมาจ่าย|ค่ารักษา(พยาบาล)?(ฟรี|ทั้งหมด|ทุกบาท)/, why: "บอกว่าแผนนี้จ่ายค่ารักษา (แผนนี้จ่ายเป็นเงินก้อน)" },
  { re: /มีโรค(ประจำตัว)?(อยู่แล้ว)?ก็(ยัง)?(ทำ|ซื้อ|สมัคร)ได้|ไม่ต้องตรวจสุขภาพ|ไม่ถามสุขภาพ|อนุมัติ(แน่นอน|ทุกราย|ง่าย)|รับทุกคน|(ใคร|ทุกคน)ก็?ทำได้/, why: "บอกว่ามีโรคอยู่แล้วก็ทำได้ หรือรับรองว่าผ่านการพิจารณา" },
  // "จัดการเงินออมให้กลายเป็นเงินก้อนใหญ่" (a real reply, 2026-12-20): an illness cover, never a way to grow money
  { re: /กลายเป็นเงินก้อน|เป็นเงินก้อนใหญ่|งอกเงย|เงินงอก|ทบต้น|ต่อยอดเงิน/, why: "เล่าเงินออมเหมือนการลงทุนที่โตเป็นเงินก้อนใหญ่ (แผนนี้คือความคุ้มครองโรคร้ายแรง)" },
  // "ตรวจเจอตอนเพิ่งเริ่มรักษาได้ง่ายขึ้น" (a real reply, 2026-12-20): the plan pays a sum, it promises no recovery
  { re: /รักษา(ได้)?ง่าย|หายขาด|โอกาสหาย|รักษา(ให้)?หาย|หายได้/, why: "อ้างผลการรักษา (ไม่มีในข้อมูลของแผน)" },
  { re: /สถิติ|ผลสำรวจ|งานวิจัย|คนไทย[^ ]{0,14}(ป่วย|เป็นโรค|เป็นมะเร็ง)|\d+\s*ใน\s*\d+\s*คน|อันดับ\s*(1|หนึ่ง)/, why: "อ้างสถิติโรคที่ไม่มีในใบเสนอ" },
];
const matures = (f: QuoteVideoFacts) => f.cover.some((r) => /ครบสัญญา/.test(r.label));
/** the agent said where the customer works: the writer may speak of what an employer gives */
const worksSaid = (c: StageCtx) => c.audience === "employee" || /สวัสดิการ|ประกันกลุ่ม|ประกันสังคม|บริษัท/.test(c.note ?? "");
const CI_EARLY: StageReason = {
  key: "early", name: "เจอเร็ว รับก่อน", hooks: ["myth", "question"],
  about: "ตรวจเจอโรคร้ายแรงระยะเริ่มต้นก็ได้เงินก้อนแล้ว ไม่ต้องรอให้ถึงระยะรุนแรง",
};
const CI_MATURITY: StageReason = {
  key: "maturity", name: "ไม่ป่วยก็ได้คืน", hooks: ["myth", "list"], when: matures,
  about: "ถ้าไม่ป่วยเลย เงินที่ออมไม่หายไปไหน อยู่ครบสัญญาก็รับเงินคืน",
};

/**
 * iShield's table (owner, 2026-12-20: "แบบ ก ตามที่แนะนำ ตารางโอเค"). Four stages: the plan is sold to age 51–56 by
 * its term. A child's clip speaks of the child's illness softly, through the parents (choice ก): no frightening
 * word, no illness named, no figure about children.
 */
export const ISHIELD_STAGES: LifeStage[] = [
  {
    key: "child", name: "เด็ก", from: 0, to: 19, speaksTo: "parents", audiences: [], order: ["price", "cover", "value"], whose: CI_WHOSE, review: CI_REVIEW,
    reasons: [
      { key: "kidlock", name: "ล็อกยอดออมตั้งแต่ลูกยังเล็ก", hooks: ["shock", "myth"], about: "เริ่มตอนลูกอายุยังน้อย ยอดออมต่ำกว่าเริ่มตอนโต และเท่าเดิมทุกปี ไม่ขึ้นตามอายุ" },
      { key: "kidpaid", name: "ออมครบก่อนลูกโต คุ้มครองยาวถึง 85", hooks: ["list", "shock"], when: paidBy(30), about: "พ่อแม่ออมให้ครบตั้งแต่ลูกยังไม่เริ่มทำงาน พอลูกโตไม่ต้องออมต่อเอง แต่ความคุ้มครองโรคร้ายแรงยังอยู่ยาวถึงอายุ 85" },
      { key: "kidbeside", name: "พ่อแม่ได้อยู่ดูแลลูกเต็มที่", hooks: ["story", "question"], about: "ถ้าวันหนึ่งลูกต้องรักษาตัวยาว เงินก้อนนี้ให้พ่อแม่ได้อยู่ข้างลูกเต็มที่ ไม่ต้องห่วงเรื่องค่าใช้จ่าย" },
      { key: "kidown", name: "ไม่ป่วยก็เป็นเงินก้อนของลูก", hooks: ["myth", "question"], when: (f) => matures(f) || cashBack(f), about: "ถ้าลูกแข็งแรงดีตลอด เงินที่พ่อแม่ออมไว้ไม่หายไปไหน ยังเป็นเงินก้อนของลูก" },
    ],
    avoid: [
      "ผู้เอาประกันเป็นเด็ก ห้ามเล่าเรื่องรายได้หาย ทำงานไม่ได้ เสาหลักของบ้าน ภาระ หนี้ และภาษี",
      "ห้ามพูดกับผู้ฟังเหมือนผู้ฟังเป็นคนป่วย ให้พูดกับพ่อแม่ และเรียกผู้เอาประกันว่า ลูก",
      "พูดถึงการเจ็บป่วยของลูกแบบเบาๆ ผ่านมุมของพ่อแม่ เช่น ถ้าวันหนึ่งลูกต้องรักษาตัวยาว ห้ามใช้คำน่ากลัว ห้ามเอ่ยชื่อโรค ห้ามพูดถึงการสูญเสียลูก",
      ...CI_AVOID,
    ],
    banned: [
      { re: /รายได้(หาย|หยุด|สะดุด|ขาด|หลัก)|ขาดรายได้|ทำงานไม่ได้|แทนรายได้|เสาหลัก|หัวหน้าครอบครัว|พึ่งพา/, why: "เล่าเรื่องรายได้หายหรือเสาหลักของบ้าน (ผู้เอาประกันเป็นเด็ก)" },
      { re: /คุณ(ไม่อยู่|เป็นอะไร|ป่วย|ต้องรักษา|เป็นโรค|ตรวจเจอ|มีเงินก้อน)|หมอบอกคุณ|รักษาตัวเอง/, why: "พูดเหมือนผู้ฟังเป็นคนป่วย (ผู้เอาประกันเป็นเด็ก ให้พูดกับพ่อแม่)" },
      { re: /ภาระ|หนี้|ผ่อน/, why: "พูดเรื่องภาระหรือหนี้ในคลิปของเด็ก" },
      { re: /ภาษี|ลดหย่อน/, why: "พูดเรื่องภาษีในคลิปของเด็ก" },
      { re: /เป็นอะไรไป|จากไป|ไม่อยู่แล้ว|สูญเสีย/, why: "พูดถึงการสูญเสียลูก" },
      { re: /คุณผู้ชาย|คุณผู้หญิง/, why: "เรียกเด็กว่าคุณผู้ชายหรือคุณผู้หญิง (ใช้ ลูก)" },
      {
        re: /มะเร็ง|ลูคีเมีย|เนื้องอก|โรคหัวใจ|ไตวาย|อัมพาต|หลอดเลือด|น่ากลัว|ทรมาน|รักษาไม่หาย|คร่าชีวิต|ถึงชีวิต|หมดตัว|ล้มละลาย|เด็ก(ไทย|หลายคน|จำนวนมาก|สมัยนี้)|พบ(มาก|บ่อย)ในเด็ก/,
        why: "ใช้คำน่ากลัว เอ่ยชื่อโรค หรืออ้างเรื่องโรคในเด็ก (พูดเบาๆ ผ่านมุมพ่อแม่ เช่น ถ้าวันหนึ่งลูกต้องรักษาตัวยาว)",
      },
      ...CI_NEVER,
    ],
  },
  {
    key: "starter", name: "เริ่มทำงาน", from: 20, to: 30, speaksTo: "self", audiences: ["owner", "employee", "single"], order: ["cover", "price", "value"], whose: CI_WHOSE, review: CI_REVIEW,
    reasons: [
      { key: "younglock", name: "เริ่มตอนอายุน้อย ยอดออมต่ำและล็อกไว้", hooks: ["shock", "myth"], about: "เริ่มตอนอายุยังน้อย ยอดออมต่ำกว่าเริ่มทีหลัง และเท่าเดิมทุกปี ไม่ขึ้นตามอายุ" },
      { key: "income", name: "เงินก้อนแทนรายได้ตอนรักษาตัว", hooks: ["story", "question"], about: "ถ้าต้องหยุดงานรักษาตัว รายได้สะดุด เงินก้อนนี้ใช้จ่ายแทนรายได้ช่วงนั้น" },
      { key: "ownway", name: "ป่วยแล้วไม่ต้องรบกวนเงินที่บ้าน", hooks: ["question", "story"], about: "ถ้าป่วยหนัก มีเงินก้อนของตัวเองไว้ดูแลตัวเอง ไม่ต้องรบกวนเงินของที่บ้าน" },
      CI_MATURITY,
    ],
    avoid: [
      "ห้ามเดาว่าลูกค้ามีลูก มีคู่สมรส หรือมีบ้านที่ยังผ่อน ถ้าตัวแทนไม่ได้บอก",
      "ห้ามพูดว่าสวัสดิการที่ทำงานไม่พอ ถ้าตัวแทนไม่ได้บอกว่าลูกค้าเป็นพนักงานประจำ",
      ...CI_AVOID,
    ],
    banned: [
      { re: new RegExp(`${SMALL_CHILD.source}|${HOME_LOAN.source}|ลูกของคุณ|สามี|ภรรยา|แต่งงาน|คู่ชีวิต`), why: "เดาว่าลูกค้ามีคู่ มีลูก หรือบ้านที่ผ่อนอยู่ (ตัวแทนไม่ได้เลือก)", unless: agentSaid },
      { re: /สวัสดิการ|ประกันกลุ่ม|ประกันสังคม/, why: "พูดเรื่องสวัสดิการที่ทำงาน (ตัวแทนไม่ได้เลือก พนักงานประจำ)", unless: worksSaid },
      ...CI_NEVER,
    ],
  },
  {
    key: "family", name: "สร้างครอบครัว", from: 31, to: 45, speaksTo: "self", audiences: ["parents", "owner", "employee", "single"], order: ["cover", "price", "value"], whose: CI_WHOSE, review: CI_REVIEW,
    reasons: [
      { key: "bills", name: "ป่วยหนักรายได้หยุด แต่ค่าใช้จ่ายยังเดิน", hooks: ["question", "story"], about: "ถ้าป่วยหนักต้องหยุดงาน รายได้หยุด แต่ค่าใช้จ่ายทุกเดือนยังเดินต่อ เงินก้อนนี้ใช้แทนรายได้ช่วงรักษาตัว" },
      CI_EARLY,
      { key: "nestegg", name: "เงินเก็บไม่ต้องหมดไปกับการรักษา", hooks: ["question", "shock"], about: "ถ้าป่วยหนัก มีเงินก้อนนี้ออกหน้าแทน เงินเก็บที่สะสมมาไม่ต้องหมดไปกับการรักษาตัว" },
      { key: "beforeretire", name: "ออมครบก่อนเกษียณ", hooks: ["list", "shock"], when: paidBy(60), about: "ออมจบก่อนวัยเกษียณ ไม่ต้องส่งต่อในวันที่รายได้ลดลง แต่คุ้มครองยาวถึงอายุ 85" },
      CI_MATURITY,
    ],
    avoid: ["ห้ามเดาสถานะครอบครัวของลูกค้าเอง เช่น มีลูก แต่งงานแล้ว หรือมีบ้านที่ยังผ่อน ถ้าตัวแทนไม่ได้บอก", ...CI_AVOID],
    banned: [
      { re: new RegExp(`${SMALL_CHILD.source}|${HOME_LOAN.source}|ลูกของคุณ|สามี|ภรรยา|แต่งงาน|คู่ชีวิต`), why: "เดาสถานะครอบครัวของลูกค้าเอง (ตัวแทนไม่ได้เลือก)", unless: agentSaid },
      ...CI_NEVER,
    ],
  },
  {
    // the plan takes no one past 56; the stage has no upper end so an age the form lets through is still told by it
    key: "settled", name: "มั่นคง", from: 46, to: 200, speaksTo: "self", audiences: ["owner", "employee", "retiring"], order: ["cover", "price", "value"], whose: CI_WHOSE, review: CI_REVIEW,
    reasons: [
      { key: "retirefund", name: "เงินเก็บเกษียณไม่ต้องหมดไปกับการรักษา", hooks: ["question", "story"], about: "เงินเก็บที่ตั้งใจไว้ใช้ตอนเกษียณ ถ้าป่วยหนักมีเงินก้อนนี้ออกหน้าแทน ไม่ต้องเอาเงินเกษียณมารักษาตัว" },
      CI_EARLY,
      { key: "locked", name: "ยอดออมล็อกไว้ ไม่ขึ้นตามอายุ", hooks: ["myth", "list"], about: "ยอดออมเท่าเดิมทุกปีตั้งแต่วันที่เริ่ม ไม่ขยับขึ้นตามอายุที่มากขึ้น" },
      { key: "selfcare", name: "ป่วยแล้วไม่เป็นภาระคนในบ้าน", hooks: ["story", "question"], about: "ถ้าป่วยหนัก มีเงินก้อนของตัวเองไว้ดูแลตัวเอง คนในบ้านไม่ต้องรับภาระแทน" },
    ],
    avoid: [
      "วัยนี้ห้ามเล่าว่าลูกยังเล็ก",
      "ห้ามชูการขอเงินคืนเป็นจุดขาย เพราะวัยนี้กว่ามูลค่าจะมากกว่าที่ออมใช้เวลานานมาก",
      "ห้ามเร่งว่าเป็นโอกาสสุดท้ายที่ทำได้ หรือต้องรีบทำ",
      ...CI_AVOID,
    ],
    banned: [
      { re: SMALL_CHILD, why: "เล่าว่าลูกยังเล็ก (ไม่เข้ากับวัยนี้)" },
      { re: /ขอคืน|เงินคืน|ได้คืน|รับคืน|คืนทุน/, why: "ชูการขอเงินคืนเป็นจุดขาย (วัยนี้กว่ามูลค่าจะมากกว่าที่ออมใช้เวลานาน)" },
      { re: /โอกาสสุดท้าย|ก่อนจะสาย|ก่อนสาย|สายเกินไป|ปีสุดท้าย|รีบ(ทำ|ตัดสินใจ|สมัคร|ซื้อ)|(ทำ|สมัคร|ซื้อ)ไม่ได้แล้ว|ช้ากว่านี้/, why: "เร่งว่าเป็นโอกาสสุดท้ายที่ทำได้" },
      ...CI_NEVER,
    ],
  },
];

const TABLES: Partial<Record<Product, LifeStage[]>> = { LIFEPROTECT: LIFE_PROTECT_STAGES, ISHIELD: ISHIELD_STAGES };

/** The insured's life stage, where the plan has a table of them; undefined tells the clip as it always was. */
export function stageOf(f: QuoteVideoFacts): LifeStage | undefined {
  // the 4-plan clip and another language have their own fixed lines; a plan priced by plan alone names no one
  if (!f.sex || f.allPlans || (f.lang && f.lang !== "th")) return undefined;
  return TABLES[f.product]?.find((s) => f.age >= s.from && f.age <= s.to);
}

export const isChild = (f: QuoteVideoFacts): boolean => stageOf(f)?.key === "child";

/** the reasons this quote backs at its stage, in the table's order */
export const reasonsFor = (f: QuoteVideoFacts, stage: LifeStage): StageReason[] => stage.reasons.filter((r) => !r.when || r.when(f));

/** the reason a story is told around: the one chosen, else one by the seed */
export function reasonOf(f: QuoteVideoFacts, stage: LifeStage, story: string | undefined, seed = 0): StageReason {
  const offered = reasonsFor(f, stage);
  return offered.find((r) => r.key === story) ?? offered[Math.abs(seed + f.age) % offered.length] ?? stage.reasons[0];
}

const CHILD_WORD = { M: "ลูกชาย", F: "ลูกสาว" } as const;
const ADULT_WORD = { M: "คุณผู้ชาย", F: "คุณผู้หญิง" } as const;

/** "ลูกชายอายุ 10 ขวบ" (owner, 2026-12-20: ใช้ "ลูก"): how a child's clip names the insured to the parents */
export function childSaid(f: QuoteVideoFacts): string {
  const word = f.sex ? CHILD_WORD[f.sex] : "ลูก";
  return f.age === 0 ? `${word}วัยแรกเกิด` : `${word}อายุ ${f.age} ${f.age <= 12 ? "ขวบ" : "ปี"}`;
}

/** the form's line under step 4: "ช่วงวัย: เด็ก · คลิปนี้พูดกับพ่อแม่ เรียกผู้เอาประกันว่า ลูก" */
export function stageNote(f: QuoteVideoFacts, stage: LifeStage): string {
  return stage.speaksTo === "parents"
    ? `ช่วงวัย: ${stage.name} · คลิปนี้พูดกับพ่อแม่ เรียกผู้เอาประกันว่า ลูก`
    : `ช่วงวัย: ${stage.name} · คลิปนี้พูดกับตัวลูกค้า${f.sex ? ` เรียก ${ADULT_WORD[f.sex]}` : ""}`;
}

/** who the insured is and who listens, as the writer and the reviewer are told */
export function stageBrief(f: QuoteVideoFacts, stage: LifeStage): string[] {
  return stage.speaksTo === "parents"
    ? [
      `ผู้เอาประกันเป็นเด็ก (${childSaid(f)}) คนซื้อและคนฟังคลิปคือพ่อแม่ของเด็ก`,
      `พูดกับพ่อแม่ เรียกผู้เอาประกันว่า ลูก หรือ ${f.sex ? CHILD_WORD[f.sex] : "ลูก"} ห้ามเรียกว่า คุณ`,
    ]
    : [`ผู้เอาประกันคือตัวลูกค้าเอง อายุ ${f.age} ปี ช่วงวัย ${stage.name} คลิปพูดกับลูกค้าโดยตรง เรียกว่า คุณ`];
}

/** why a written sentence does not fit this stage, or null */
export function stageProblem(text: string, stage: LifeStage, ctx: StageCtx = {}): string | null {
  for (const b of stage.banned) if (b.re.test(text) && !b.unless?.(ctx)) return b.why;
  // "คุณแม่หลายคนเลือกแผนนี้" (a real reply, 2026-12-20): nobody counted them. "หลายคนคิดว่า…" is a belief, and stays
  if (OTHERS_CHOSE.test(text)) return "อ้างว่าคนอื่นเลือกแผนนี้ (ไม่มีข้อมูลรองรับ)";
  return null;
}
/**
 * A life cover told as money the customer saves up: "เปลี่ยนเงินวันละ 68 บาท ให้กลายเป็น 2,000,000 บาท" (a real reply,
 * 2026-12-20) — the 2 million is what the family gets, not what the saving grows to. A large sum is said with whose it is:
 * the cover, the family's, or the cash value that can be asked back.
 */
const BIG_SUM = /\d{1,3}(?:,\d{3}){2,}|[1-9]\d{2},\d{3}|\d+(?:\.\d+)?\s*(ล้าน|แสน)/;
const WHOSE_SUM = /คุ้มครอง|ครอบครัว|คนข้างหลัง|ลูกหลาน|คนที่(คุณ)?รัก|มรดก|ส่งต่อ|ทุน|ขอคืน|เงินก้อนคืน|มูลค่า/;
export function sumProblem(text: string, stage?: LifeStage): string | null {
  if (!BIG_SUM.test(text)) return null;
  // an illness plan's lump sum is paid for an illness: said with it, the cover, or the value (ISHIELD_STAGES)
  if (stage?.whose) return stage.whose.test(text) ? null : "พูดเงินก้อนใหญ่โดยไม่บอกว่าเป็นเงินที่ได้เมื่อป่วยหรือความคุ้มครอง (ฟังเหมือนเงินออมโตเป็นก้อนนั้น)";
  return WHOSE_SUM.test(text) ? null : "พูดเงินก้อนใหญ่โดยไม่บอกว่าเป็นความคุ้มครองชีวิตหรือเงินที่ครอบครัวได้ (ฟังเหมือนเงินออมโตเป็นก้อนนั้น)";
}
const OTHERS_CHOSE = /หลาย(คน|ครอบครัว|บ้าน)(จึง|ก็|เลย)?(เลือก|ซื้อ|ทำ|ออม|นิยม)|ยอดนิยม|ขายดี|ใครๆ\s*ก็(เลือก|ทำ|ซื้อ)/;

/** the customers the form offers at this stage; `locked` is the one the stage sets by itself */
export function stageAudiences(stage: LifeStage): { keys: Audience[]; locked?: string } {
  return stage.speaksTo === "parents" ? { keys: [], locked: "พ่อแม่ซื้อให้ลูก" } : { keys: stage.audiences };
}

/** a scene order as it was sent or planned: the scenes this clip has, each once; undefined for anything else */
export function cleanOrder(raw: unknown, present: readonly string[] = MIDS): Mid[] | undefined {
  const want = MIDS.filter((k) => present.includes(k));
  if (!Array.isArray(raw) || raw.length !== want.length) return undefined;
  const got = raw.filter((k): k is Mid => want.includes(k as Mid));
  return got.length === want.length && new Set(got).size === want.length ? got : undefined;
}

/** every order the three scenes can be told in, the stage's own first */
export function ordersFor(stage: LifeStage): Mid[][] {
  const all: Mid[][] = [
    ["price", "cover", "value"], ["cover", "price", "value"], ["cover", "value", "price"],
    ["value", "price", "cover"], ["price", "value", "cover"], ["value", "cover", "price"],
  ];
  const own = stage.order.join();
  return [stage.order, ...all.filter((o) => o.join() !== own)];
}

/** how a story is laid out before it is written: its reason, the scenes' order, the opening technique */
export interface StoryPlan {
  reason: StageReason;
  order: Mid[];
  kind: Technique;
  /** the planner's one line on how to open, for the writer; never spoken */
  angle?: string;
}

/**
 * The plan the rules make: what the agent chose, the rest by the seed, so another try is another structure. It is
 * what a clip is planned as with the model down, and what the planner is handed to start from.
 */
export function rulePlan(f: QuoteVideoFacts, stage: LifeStage, b: Pick<VideoBrief, "hook" | "story">, seed = 0): StoryPlan {
  const reason = reasonOf(f, stage, b.story, seed);
  const orders = ordersFor(stage);
  const kind = b.hook !== "auto" && b.hook !== "plain" ? b.hook : reason.hooks[Math.abs(seed + f.age) % reason.hooks.length];
  return { reason, order: orders[Math.abs(seed) % orders.length], kind };
}
