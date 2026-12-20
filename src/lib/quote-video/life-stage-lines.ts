import type { VideoBrief, WrittenLines } from "./brief";
import { rulePlan, type LifeStage, type Mid, type StoryPlan } from "./life-stage";
import type { QuoteVideoFacts } from "./script";

/**
 * Each life stage's own fixed lines (owner, 2026-12-20, mockup https://claude.ai/artifact/14t7eJq3e117tUQU5X1Lcd): what
 * a clip says when the writing team is down or what it wrote was refused twice. A child's clip speaks to the parents
 * about ลูก here too, so no failure brings the breadwinner's story back.
 *
 * `own` is Life Protect's, `shieldOwn` iShield's. `why` is the reason said before each scene's figures. Every line states only what the quote backs: a premium that
 * rises is never "เท่าเดิม", nineteen years are never "ไม่กี่ปี". Female endings (script.ts spokenBy). Pure.
 */

type Kind = WrittenLines["kind"];

interface Own {
  hooks: Partial<Record<Kind, { hook: string; headline: string[] }>>;
  why: Record<Mid, string>;
  close: string;
  story?: string;
  points?: string[];
}

/** what the product's own fixed lines say (brief.ts fallbackLines), and the figures a stage's lines repeat */
export interface StageBase {
  lines: WrittenLines;
  /** the lead figure as said: "2 ล้านบาท" */
  lead: string;
  /** the picked customer's scene (brief.ts AUDIENCES), where the agent chose one */
  audScene?: string;
}

function own(f: QuoteVideoFacts, stage: LifeStage, reason: string, base: StageBase): Own {
  const { lead, audScene } = base;
  const perDay = f.perDayAmount;
  const rises = Boolean(f.riders?.rises);
  const ends = !f.payToEnd;
  const steady = rises ? "มาดูยอดออมของแผนนี้กันค่ะ" : "ยอดออมเท่าเดิมทุกปี ไม่ขยับขึ้นตามอายุค่ะ";
  const paysFirst = ends ? `ออมแค่ ${f.payYears} ปี` : rises ? "ยอดออมสัญญาหลักเท่าเดิมตลอด" : "ยอดออมเท่าเดิมตลอด";
  const kept = "เงินที่ออมไว้ ก็ไม่หายไปไหนค่ะ";
  const inPolicy = "ระหว่างทาง เงินที่ออมก็ยังมีมูลค่าอยู่ในกรมธรรม์ค่ะ";
  // a teenager is no longer "ยังเล็ก"
  const young = f.age <= 12 ? "ลูกยังเล็ก" : "ลูกอายุยังน้อย";

  switch (stage.key) {
    case "child":
      return {
        hooks: {
          question: { hook: "อยากให้ลูกมีหลักประกันติดตัวไปทั้งชีวิต ตั้งแต่วันนี้ไหมคะ", headline: ["หลักประกันติดตัวลูก", "เริ่มวันนี้ดีไหม?"] },
          shock: perDay
            ? { hook: `วันละ ${perDay} บาท เป็นของขวัญที่คุ้มครองชีวิตลูกได้ถึง ${lead}`, headline: [`วันละ ${perDay} บาท`, `คุ้มครองลูก ${lead}`] }
            : { hook: `ของขวัญที่คุ้มครองชีวิตลูกได้ถึง ${lead}`, headline: [`คุ้มครองลูก ${lead}`] },
          myth: { hook: `หลายคนคิดว่าประกันชีวิตเป็นเรื่องของผู้ใหญ่ แต่เริ่มตอน${young} ยอดออมเบากว่าค่ะ`, headline: ["ประกันชีวิต", "เรื่องของผู้ใหญ่ จริงไหม?"] },
          story: { hook: "ลองนึกภาพวันที่ลูกโตเป็นผู้ใหญ่ แล้วรู้ว่าพ่อแม่เตรียมหลักประกันก้อนนี้ไว้ให้ตั้งแต่เด็กค่ะ", headline: ["วันที่ลูกโตเป็นผู้ใหญ่", "มีของขวัญรออยู่"] },
          list: { hook: `แผนนี้มี 3 อย่างที่พ่อแม่ชอบค่ะ หนึ่ง ${paysFirst} สอง คุ้มครองลูกยาวถึงอายุ ${f.coverToAge} สาม เงินที่ออมไม่หายไปไหน`, headline: ["3 อย่างที่พ่อแม่ชอบ", "ในแผนนี้"] },
        },
        why: {
          price: rises ? `เริ่มตอน${young} ยอดออมจะเบากว่าเริ่มตอนโตค่ะ` : `เริ่มตอน${young} ยอดออมจะเบา และไม่ขยับขึ้นตามอายุค่ะ`,
          cover: "ความคุ้มครองนี้ติดตัวลูกไปจนโต ถึงวันที่ลูกมีครอบครัวของตัวเองค่ะ",
          value: f.breakEven ? "เงินที่พ่อแม่ออมให้ ก็กลายเป็นทุนตั้งต้นของลูกได้ค่ะ" : "เงินที่พ่อแม่ออมให้ ก็ไม่หายไปไหนค่ะ",
        },
        close: reason === "capital" ? "ยินดีช่วยวางแผนก้อนแรกให้ลูกค่ะ"
          : reason === "paidup" ? "ยินดีช่วยวางแผนออมให้ครบก่อนลูกโตค่ะ"
          : reason === "shortpay" ? "ยินดีช่วยดูแผนที่เหมาะกับลูกให้ค่ะ" : "ยินดีช่วยวางแผนของขวัญก้อนนี้ให้ลูกค่ะ",
        story: ends && (f.lastPayAge ?? 99) <= 30
          ? "ลองนึกภาพวันที่ลูกเรียนจบ เริ่มงานแรก แล้วรู้ว่าพ่อแม่ออมก้อนนี้ไว้ให้ครบแล้ว ลูกไม่ต้องเริ่มจากศูนย์ค่ะ"
          : "ลองนึกภาพวันที่ลูกโตเป็นผู้ใหญ่ แล้วรู้ว่าพ่อแม่เตรียมหลักประกันก้อนนี้ไว้ให้ตั้งแต่เด็ก ลูกไม่ต้องเริ่มจากศูนย์ค่ะ",
        points: ["เริ่มเร็ว ยอดออมเบา", "คุ้มครองติดตัวลูก", f.breakEven ? "ทุนตั้งต้นของลูก" : "เงินออมไม่หาย"],
      };
    case "starter":
      return {
        hooks: {
          question: { hook: "เพิ่งเริ่มทำงาน ถ้าวางหลักประกันให้ตัวเองตั้งแต่ตอนนี้ จะดีกว่ารอไหมคะ", headline: ["เพิ่งเริ่มทำงาน", "วางหลักประกันเลยดีไหม?"] },
          myth: { hook: "หลายคนคิดว่าประกันชีวิตไว้ทำตอนมีครอบครัว แต่เริ่มตอนอายุยังน้อย ยอดออมเบากว่าค่ะ", headline: ["ประกันชีวิต", "รอมีครอบครัวก่อน จริงไหม?"] },
          ...(audScene ? {} : { story: { hook: "ลองนึกภาพนะคะ พ่อแม่ที่เลี้ยงเรามา วันนี้ถึงตาเราดูแลท่าน ถ้าวันหนึ่งเราไม่อยู่ ใครจะดูแลท่านต่อ", headline: ["ถ้าวันหนึ่งเราไม่อยู่", "ใครดูแลพ่อแม่ต่อ?"] } }),
        },
        why: {
          price: rises ? "เริ่มตอนอายุยังน้อย ยอดออมจะเบากว่าเริ่มทีหลังค่ะ" : "เริ่มตอนอายุยังน้อย ยอดออมจะเบา และเท่าเดิมไปตลอดค่ะ",
          cover: "ช่วงที่เพิ่งเริ่มสร้างตัว หลักประกันก้อนนี้ดูแลคนที่บ้านแทนเราได้ค่ะ",
          value: f.breakEven ? "เงินที่ออมไว้ ก็ยังเป็นของเราอยู่ค่ะ" : kept,
        },
        close: reason === "parentscare" ? "ยินดีช่วยดูแผนให้คนที่เลี้ยงคุณมาค่ะ" : "ยินดีช่วยวางหลักประกันก้อนแรกให้ค่ะ",
        ...(audScene ? {} : {
          story: "ลองนึกภาพนะคะ เพิ่งเริ่มทำงาน รายได้ยังไม่มาก แต่มีคนที่บ้านที่เราอยากดูแล แผนนี้เริ่มได้ด้วยยอดออมเบาๆ และดูแลท่านแทนเราได้ค่ะ",
          points: ["เริ่มเร็ว ยอดออมเบา", "ดูแลคนที่บ้านแทนเรา", "เงินออมไม่หาย"],
        }),
      };
    case "family":
      return {
        hooks: {},
        why: {
          price: ends && (f.lastPayAge ?? 99) <= 60 ? "ออมจบก่อนวัยเกษียณ ไม่ต้องส่งต่อในวันที่รายได้ลดลงค่ะ" : rises ? steady : "ยอดออมเท่าเดิมทุกปี วางแผนรายจ่ายของบ้านได้ง่ายค่ะ",
          cover: f.cover.length > 1 ? "ช่วงที่ภาระยังเยอะ แผนนี้ดูแลให้มากเป็นพิเศษค่ะ" : "ช่วงที่ยังมีคนพึ่งพารายได้ของคุณ เงินก้อนนี้ดูแลแทนได้ค่ะ",
          value: f.breakEven ? "ถึงวันที่ทุกคนดูแลตัวเองได้แล้ว เงินก้อนนี้ก็กลับมาเป็นของคุณเองได้ค่ะ" : kept,
        },
        close: "ยินดีช่วยดูแผนให้คนที่คุณดูแลอยู่ค่ะ",
      };
    case "settled":
      return {
        hooks: {
          question: { hook: "ก่อนจะถึงวันเกษียณ ถ้าเป็นอะไรไปก่อน ครอบครัวมีเงินก้อนพอไหมคะ", headline: ["ก่อนถึงวันเกษียณ", "ครอบครัวมีเงินก้อนพอไหม?"] },
          ...(audScene ? {} : { story: { hook: "ลองนึกภาพนะคะ ช่วงสุดท้ายก่อนเกษียณ แผนที่วางไว้ให้ครอบครัวกำลังไปได้ดี ถ้าเป็นอะไรไปตอนนี้ ใครจะสานต่อ", headline: ["ถ้าเป็นอะไรไปก่อนเกษียณ", "ใครจะสานต่อ?"] } }),
        },
        why: {
          price: ends && (f.lastPayAge ?? 99) <= 65 ? "ออมจบก่อนที่รายได้จะลดลง ไม่ต้องส่งยาวไปถึงหลังเกษียณค่ะ" : steady,
          cover: "ช่วงก่อนเกษียณ คือช่วงที่ครอบครัวยังต้องพึ่งเงินก้อนนี้อยู่ค่ะ",
          value: "เงินที่ออมไว้ ก็ยังมีมูลค่าอยู่ในกรมธรรม์ค่ะ",
        },
        close: reason === "legacy" ? "ยินดีช่วยดูแผนให้ครอบครัวของคุณค่ะ" : "ยินดีช่วยดูแผนก่อนเกษียณให้ค่ะ",
        ...(audScene ? {} : {
          story: "ลองนึกภาพนะคะ ช่วงก่อนเกษียณ แผนที่วางไว้ให้ครอบครัวยังต้องใช้เวลา แผนนี้คือเงินก้อนที่ทำให้แผนนั้นเดินต่อได้ แม้วันหนึ่งคุณไม่อยู่ค่ะ",
          points: ["ก่อนเกษียณยังมีช่องว่าง", "เงินก้อนให้ครอบครัว", "เงินออมยังมีมูลค่า"],
        }),
      };
    default: {
      // ใกล้เกษียณ and สูงวัย: what is handed on, known today; the money back is never the reason
      const senior = stage.key === "senior";
      return {
        hooks: {
          question: senior
            ? { hook: "อยากส่งต่อเงินก้อนให้ลูกหลาน แบบรู้จำนวนตั้งแต่วันนี้ไหมคะ", headline: ["เงินก้อนให้ลูกหลาน", "รู้จำนวนตั้งแต่วันนี้"] }
            : { hook: "ทำงานมาทั้งชีวิต เคยคิดไหมคะ ว่าจะส่งต่ออะไรให้ลูกหลานบ้าง", headline: ["ทำงานมาทั้งชีวิต", "จะส่งต่ออะไรให้ลูกหลาน?"] },
          shock: ends
            ? { hook: `ออม ${f.payYears} ปี ส่งต่อให้ลูกหลานได้ถึง ${lead}`, headline: [`ออม ${f.payYears} ปี`, `ส่งต่อ ${lead}`] }
            : { hook: `เงินก้อนให้ลูกหลานได้ถึง ${lead}`, headline: [`ส่งต่อ ${lead}`] },
          myth: { hook: "หลายคนคิดว่าอายุเท่านี้เริ่มไม่ทันแล้ว แต่แผนนี้ยังเริ่มได้ และรู้จำนวนเงินที่จะส่งต่อตั้งแต่วันนี้ค่ะ", headline: ["อายุเท่านี้", "เริ่มไม่ทันแล้ว จริงไหม?"] },
          story: { hook: "ลองนึกภาพนะคะ วันที่ลูกหลานมารวมกัน แล้วรู้ว่าคุณเตรียมเงินก้อนไว้ให้ รู้จำนวนชัดเจน ไม่ต้องลุ้นค่ะ", headline: ["เงินก้อนให้ลูกหลาน", "รู้จำนวนตั้งแต่วันนี้"] },
          list: { hook: `แผนนี้มี 3 อย่างที่คนชอบค่ะ หนึ่ง ${paysFirst} สอง ส่งต่อให้ลูกหลาน ${lead} สาม รู้จำนวนตั้งแต่วันนี้`, headline: ["3 อย่างที่คนชอบ", "ในแผนนี้"] },
        },
        why: {
          price: ends && (f.payYears ?? 99) <= 10 ? "ออมไม่กี่ปีก็จบ ไม่ต้องส่งยาวค่ะ" : steady,
          cover: senior ? "เป็นเงินก้อนที่รู้จำนวนชัดเจน ลูกหลานไม่ต้องรับภาระแทนเราค่ะ" : "เป็นเงินก้อนที่รู้จำนวนตั้งแต่วันนี้ ลูกหลานไม่ต้องลุ้นค่ะ",
          value: inPolicy,
        },
        close: "ยินดีช่วยวางแผนส่งต่อให้ลูกหลานค่ะ",
        story: "ลองนึกภาพนะคะ ทำงานมาทั้งชีวิต สิ่งที่อยากเห็นคือลูกหลานอยู่ได้สบาย แผนนี้คือเงินก้อนที่รู้จำนวน ส่งต่อให้ได้ตามที่ตั้งใจค่ะ",
        points: ["ส่งต่อให้ลูกหลาน", "รู้จำนวนตั้งแต่วันนี้", "เงินออมยังมีมูลค่า"],
      };
    }
  }
}

/**
 * iShield's (owner, 2026-12-20, mockup https://claude.ai/artifact/W12ZCCy3L9k93EYQanuHPz, choice ก): a child's clip
 * speaks of the child's illness softly, through the parents — "ถ้าวันหนึ่งลูกต้องรักษาตัวยาว" — and never of income.
 * The adult stages keep the plan's own openings (brief.ts), which fit any adult; their reasons, closings and stories
 * are the stage's. Past 45 the money back is never the reason: the value scene's reason is only that it has a value.
 */
function shieldOwn(f: QuoteVideoFacts, stage: LifeStage, reason: string, base: StageBase): Own {
  const { lead, audScene } = base;
  const perDay = f.perDayAmount;
  const young = f.age <= 12 ? "ลูกยังเล็ก" : "ลูกอายุยังน้อย";
  const back = f.cover.some((r) => /ครบสัญญา/.test(r.label)) || Boolean(f.breakEven);
  const mine = back ? "ถ้าไม่ป่วยเลย เงินก้อนนี้ก็ยังกลับมาเป็นของคุณค่ะ" : "เงินที่ออมไว้ ก็ไม่หายไปไหนค่ะ";
  const paidBy = (age: number) => (f.lastPayAge ?? 999) <= age;

  switch (stage.key) {
    case "child":
      return {
        hooks: {
          question: { hook: "ถ้าวันหนึ่งลูกต้องรักษาตัวยาว พ่อแม่มีเงินก้อนพร้อมอยู่ข้างลูกหรือยังคะ", headline: ["ถ้าลูกต้องรักษาตัวยาว", "มีเงินก้อนพร้อมไหม?"] },
          shock: perDay
            ? { hook: `วันละ ${perDay} บาท ให้ลูกมีความคุ้มครองโรคร้ายแรงถึง ${lead}`, headline: [`วันละ ${perDay} บาท`, `คุ้มครองลูก ${lead}`] }
            : { hook: `ให้ลูกมีความคุ้มครองโรคร้ายแรงถึง ${lead}`, headline: [`คุ้มครองลูก ${lead}`] },
          myth: { hook: `หลายคนคิดว่าประกันโรคร้ายแรงไว้ทำตอนโต แต่เริ่มตอน${young} ยอดออมต่ำกว่า และเท่าเดิมทุกปีค่ะ`, headline: ["ประกันโรคร้ายแรง", "รอให้โตก่อน จริงไหม?"] },
          story: { hook: "ลองนึกภาพนะคะ ถ้าวันหนึ่งลูกต้องรักษาตัวยาว สิ่งที่พ่อแม่อยากทำที่สุดคืออยู่ข้างลูกค่ะ", headline: ["ถ้าลูกต้องรักษาตัวยาว", "พ่อแม่อยากอยู่ข้างลูก"] },
          list: { hook: `แผนนี้มี 3 อย่างที่พ่อแม่ชอบค่ะ หนึ่ง ออม ${f.payYears} ปีครบ สอง คุ้มครองลูกยาวถึงอายุ ${f.coverToAge} สาม ยอดออมเท่าเดิมทุกปี`, headline: ["3 อย่างที่พ่อแม่ชอบ", "ในแผนนี้"] },
        },
        why: {
          price: `เริ่มตอน${young} ยอดออมจะล็อกไว้เท่านี้ ไม่ขยับขึ้นตามอายุค่ะ`,
          cover: "ถ้าวันหนึ่งลูกต้องรักษาตัวยาว เงินก้อนนี้ให้พ่อแม่ได้อยู่ข้างลูกเต็มที่ค่ะ",
          value: back ? "ถ้าลูกแข็งแรงดีตลอด เงินที่พ่อแม่ออมไว้ก็ยังเป็นของลูกค่ะ" : "เงินที่พ่อแม่ออมให้ ก็ไม่หายไปไหนค่ะ",
        },
        close: "ยินดีช่วยดูแผนให้ลูกค่ะ",
        story: "ลองนึกภาพนะคะ ถ้าวันหนึ่งลูกต้องรักษาตัวยาว สิ่งที่พ่อแม่อยากทำที่สุดคืออยู่ข้างลูก แผนนี้คือเงินก้อนที่ให้พ่อแม่ทำแบบนั้นได้ค่ะ",
        points: ["เริ่มเร็ว ยอดออมล็อกไว้", "พ่อแม่ได้อยู่ข้างลูก", back ? "ไม่ป่วยก็เป็นเงินของลูก" : "เงินออมไม่หาย"],
      };
    case "starter":
      return {
        hooks: {},
        why: {
          price: "เริ่มตอนอายุยังน้อย ยอดออมจะต่ำ และล็อกไว้เท่านี้ตลอดค่ะ",
          cover: "ถ้าต้องหยุดงานรักษาตัว เงินก้อนนี้ใช้แทนรายได้ช่วงนั้นได้ค่ะ",
          value: mine,
        },
        close: reason === "ownway" ? "ยินดีช่วยดูแผนให้คุณดูแลตัวเองได้ค่ะ" : "ยินดีช่วยวางหลักประกันก้อนแรกให้ค่ะ",
        ...(audScene ? {} : {
          story: "ลองนึกภาพนะคะ เพิ่งเริ่มทำงาน แล้ววันหนึ่งต้องหยุดงานรักษาตัวยาว แผนนี้คือเงินก้อนที่ให้คุณดูแลตัวเองได้ ไม่ต้องรบกวนที่บ้านค่ะ",
          points: ["เริ่มเร็ว ยอดออมล็อกไว้", "เงินก้อนแทนรายได้", "ไม่รบกวนที่บ้าน"],
        }),
      };
    case "family":
      return {
        hooks: {},
        why: {
          price: paidBy(60) ? "ออมจบตั้งแต่ยังทำงานไหว ไม่ต้องส่งต่อตอนเกษียณค่ะ" : "ยอดออมเท่าเดิมทุกปี วางแผนรายจ่ายได้ง่ายค่ะ",
          cover: "ตรวจเจอเร็วก็ได้เงินก้อนมาใช้ก่อน รายได้หยุดแต่ชีวิตเดินต่อได้ค่ะ",
          value: mine,
        },
        close: "ยินดีช่วยดูแผนให้คุณมีเงินก้อนพร้อมไว้ค่ะ",
        ...(audScene ? {} : {
          story: "ลองนึกภาพนะคะ ชีวิตกำลังไปได้ดี แล้ววันหนึ่งหมอบอกว่าต้องรักษาตัวยาว รายได้หยุด แต่ค่าใช้จ่ายยังเดิน แผนนี้คือเงินก้อนที่ใช้แทนรายได้ช่วงนั้นค่ะ",
          points: ["รายได้หยุดตอนรักษาตัว", "ค่าใช้จ่ายยังเดิน", "เงินก้อนแทนรายได้"],
        }),
      };
    default:
      return {
        hooks: {},
        why: {
          price: paidBy(60) ? "ยอดออมล็อกตั้งแต่วันนี้ และจบก่อนถึงวัยเกษียณค่ะ" : "ยอดออมล็อกไว้ตั้งแต่วันนี้ ไม่ขยับขึ้นตามอายุค่ะ",
          cover: "ถ้าตรวจเจอ เงินก้อนนี้ออกหน้าแทนเงินเก็บของคุณค่ะ",
          value: "ระหว่างทาง เงินที่ออมก็ยังมีมูลค่าอยู่ในกรมธรรม์ค่ะ",
        },
        close: reason === "selfcare" ? "ยินดีช่วยดูแผนให้คุณดูแลตัวเองได้ค่ะ" : "ยินดีช่วยวางแผนไม่ให้กระทบเงินเกษียณของคุณค่ะ",
        ...(audScene ? {} : {
          story: "ลองนึกภาพนะคะ เงินเก็บที่ตั้งใจไว้ใช้ตอนเกษียณ ถ้าวันหนึ่งต้องเอามารักษาตัว แผนที่วางไว้ก็สะดุด แผนนี้คือเงินก้อนที่ออกหน้าแทนเงินเก็บของคุณค่ะ",
          points: ["เงินเก็บเกษียณยังอยู่", "เจอเร็ว รับก่อน", "ยอดออมล็อกไว้"],
        }),
      };
  }
}

/**
 * The fixed lines of a stage's clip, laid out to `plan` (the rules' own where none is given): the stage's opening
 * for the technique, the reason before each scene, its closing and story; the product's own line where the stage
 * has nothing of its own to say.
 */
export function stageLines(f: QuoteVideoFacts, stage: LifeStage, b: VideoBrief, seed: number, base: StageBase, plan: StoryPlan = rulePlan(f, stage, b, seed)): WrittenLines {
  const o = (f.product === "ISHIELD" ? shieldOwn : own)(f, stage, plan.reason.key, base);
  const kind = plan.kind;
  const opening = o.hooks[kind];
  return {
    ...base.lines,
    kind,
    ...(opening ? { hook: opening.hook, headline: opening.headline } : {}),
    close: o.close,
    // a question's hanging line must run into any question: the product's own was written for one sentence only
    ...(kind === "question" ? { loopClose: "ลองถามตัวเองอีกครั้งว่า" } : {}),
    ...(o.story ? { story: o.story } : {}),
    ...(o.points ? { points: o.points } : {}),
    why: o.why,
    order: plan.order,
    reason: plan.reason.key,
  };
}
