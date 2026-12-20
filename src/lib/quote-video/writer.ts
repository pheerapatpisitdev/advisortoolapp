import { chat } from "@/lib/ai/client";
import { parseJsonReply } from "@/lib/ai/json-reply";
import {
  AUDIENCES, fallbackLines, HEADLINE_MAX, HOOKS, settleHook, storyAbout, writtenProblems,
  type VideoBrief, type WrittenLines,
} from "./brief";
import type { QuoteVideoFacts, VideoLength } from "./script";
import { gsBonusWhen, gsWords } from "./gsaving";
import { MIDS, type Mid } from "./life-stage";

/**
 * The lines a วิดีโอนำเสนอ clip is told to its brief with (owner, 2026-10-13, choice ค): a small
 * model writes the opening hook, its on-screen headline, the closing (or the loop's hanging line)
 * and, for the longer clips, the customer's story. Never Claude (owner, 2026-10-11: no Claude at
 * runtime) — the small tier, Gemini Flash or another small model.
 *
 * Each field is checked against the quote (brief.ts writtenProblems). What fails is asked for once
 * more with the reasons; what fails again is the fixed line. So a clip is always told, the model
 * down or not, and never says a figure the quote does not.
 *
 * A staged plan (Life Protect; owner, 2026-12-20, choice ข) is written by a team instead (team.ts writeStory, the
 * one door a clip's lines are asked for through): the story is planned, the reason of every scene written, and all
 * of it read as the customer would before it is kept.
 */

export const WRITER_TASK = "quote-video-brief";
const TIMEOUT_MS = 20_000;

type Field = "hook" | "headline" | "close" | "loopClose" | "story" | "points";

export function factLines(f: QuoteVideoFacts): string[] {
  const out = [
    `แบบประกัน: ${f.planLine}`,
    // a plan priced by plan alone names what the price is by, not an insured (script.ts pricedByPlan)
    `${f.sex ? "ผู้เอาประกัน" : "ราคาตาม"}: ${f.insuredWho}`,
    `${f.lead.label}: ${f.lead.amount} ${f.lead.unit ?? "บาท"}${f.lead.note ? ` (${f.lead.note})` : ""}`,
    ...(f.perDayAmount ? [`ตกวันละ: ${f.perDayAmount} บาท`] : []),
    `${f.product === "LEGACY" ? "ค่าใช้จ่าย (ปีแรก)" : f.product === "IHEALTHY" ? "ค่าใช้จ่าย (ปีแรก ปีต่อไปปรับตามอายุ)" : f.product === "PLB" ? "ค่าใช้จ่าย (เท่าเดิมทุกปี)" : f.product === "PA" ? "ค่าใช้จ่าย (เท่ากันทุกอายุ)" : f.product === "GROUP" ? "ค่าสวัสดิการ (ต่อปี)" : `ยอดออม${f.product === "ISHIELD" ? " (เท่าเดิมทุกปี ล็อกตามอายุวันที่เริ่ม ไม่ขึ้นตามอายุ)" : ""}`}: ${f.prices.map((p) => `${p.label} ${p.amount} บาท`).join(" · ")}`,
    ...(f.payYears && !f.payToEnd ? [`ออม ${f.payYears} ปี ครบตอนอายุ ${f.lastPayAge}`] : []),
    ...(f.payToEnd ? [`ออมถึงอายุ ${f.coverToAge} ${f.riders?.rises ? "ยอดออมสัญญาหลักเท่าเดิมตลอด" : "ยอดเท่าเดิมตลอด"}`] : []),
    ...(f.riders ? [`ยอดออมรวม${f.riders.said}ไว้แล้ว${f.riders.rises ? ` ${f.riders.rises}ปรับตามอายุ` : ""}`] : []),
    // each rider's share and what it pays out (owner, 2026-10-17, ก)
    ...(f.riders?.split ? [`แยกตามสัญญา: ${f.riders.split.map((p) => `${p.name} ${p.baht} บาท`).join(" · ")}`] : []),
    ...(f.riders?.parts ?? []).map((p) => `สัญญาเพิ่มเติม ${p.name}: ${p.what}`),
    ...(f.riderNames?.length ? [`สัญญาเพิ่มเติมที่แนบ: ${f.riderNames.join(" · ")}`] : []),
    // PA is a one-year contract renewed yearly: it covers to no age
    // ประกันกลุ่ม is the employer's, renewed by the company: neither covers to an age said
    ...(f.product === "PA" || f.product === "GROUP" ? [] : [`คุ้มครองถึงอายุ ${f.coverToAge}`]),
    ...f.cover.map((r) => `${r.label}: ${r.amount}`),
    ...(f.breakEven && !f.easyprotect && !f.lifetreasure ? [`อายุ ${f.breakEven.age} ขอเงินก้อนคืนได้ ${f.breakEven.cash} บาท มากกว่ายอดออมรวม ${f.totalPaid} บาท`] : []),
    ...(f.illness ? [`โรคร้ายแรง ${f.illness.total} โรค ระยะเริ่มต้น ${f.illness.early} โรค ระยะรุนแรง ${f.illness.major} โรค โรคร้ายแรงคุ้มครองหลัง 90 วันแรก`] : []),
    ...(f.budget ? [`ลูกค้า${f.product === "LEGACY" || f.product === "PLB" ? "จ่ายไหว" : "ออมไหว"} ${f.budget.per === "month" ? "เดือนละ" : "ปีละ"} ${f.budget.amount} บาท`] : []),
  ];
  if (f.legacy) {
    const l = f.legacy;
    out.push(`มรดก ${l.tier} ล้าน`, `ตรวจพบโรคร้ายแรง 1 ใน ${l.diseaseCount} โรค รับเงินก้อนไว้รักษาตัวเอง ${l.critical.toLocaleString("en-US")} บาท จ่ายครั้งเดียว แล้วประกันชีวิตหลักยังอยู่ต่อให้ครอบครัว`,
      `โรคร้ายแรงคุ้มครองถึงอายุ ${l.criticalToAge} ประกันชีวิตคุ้มครองถึงอายุ ${l.coverToAge}`,
      "ค่าใช้จ่ายที่ให้คือปีแรก ส่วนโรคร้ายแรงปรับตามอายุในปีถัดไป",
      ...l.bands.map((b) => `ถ้าเป็นอะไรไปช่วงอายุ ${b.from}–${b.to} ครอบครัวได้ ${b.amount.toLocaleString("en-US")} บาท`));
  }
  if (f.plb) {
    const p = f.plb;
    out.push(`ทุน ${p.sumShort} (${p.sum.toLocaleString("en-US")} บาท) คุ้มครอง ${p.years} ปี ถึงอายุ ${p.endAge} จ่ายกี่ปีก็คุ้มครองเท่านั้นปี`,
      `ถ้าเป็นอะไรไปภายใน ${p.years} ปี ครอบครัวได้ ${p.sum.toLocaleString("en-US")} บาท`,
      `ค่าใช้จ่ายเท่าเดิมทุกปี รวมจ่ายทั้งหมด ${p.total} บาท`,
      "เป็นความคุ้มครองล้วน อยู่ครบสัญญาแล้วสิ้นสุด ไม่มีเงินคืน (ห้ามพูดถึงเงินคืนเป็นข้อดี)",
      `เลือกระยะได้ ${p.terms.map((r) => `${r.years} ปี (ปีละ ${r.annual} บาท)`).join(" · ")}`,
      p.tax ? "ค่าใช้จ่ายนำไปลดหย่อนภาษีได้ตามเกณฑ์สรรพากร" : "ระยะ 5 ปี ห้ามพูดเรื่องภาษี");
  }
  if (f.gsaving) {
    const g = f.gsaving;
    const m = (n: number) => Math.round(n).toLocaleString("en-US");
    out.push(`ออมปีละ ${m(g.premium)} บาท ${g.payYears} ปี ครบสัญญาปีที่ ${g.term}`,
      `เงินคืนทุกปี ปีละ ${m(g.payback)} บาท และครบสัญญารับ ${m(g.maturity)} บาท รวมเงินที่ได้แน่นอน ${m(g.guaranteed)} บาท`,
      `ระหว่างสัญญาคุ้มครองชีวิตสูงสุด ${m(g.deathMax)} บาท`,
      // the age the money comes at decides what it can be told for (life-stage.ts GSAVING_STAGES)
      `ออมครบตอน${f.age < 20 ? "ลูก" : ""}อายุ ${f.lastPayAge} เงินก้อนครบสัญญาได้ตอน${f.age < 20 ? "ลูก" : ""}อายุ ${f.coverToAge}`,
      "ถ้าเลิกก่อนครบสัญญา ได้คืนน้อยกว่าที่ออม (ห้ามพูดว่าถอนได้)",
      g.tax ? "ยอดออมลดหย่อนภาษีได้ตามเกณฑ์สรรพากร" : "ห้ามพูดเรื่องลดหย่อนภาษี",
      `มีโบนัสตามดัชนีโลก จ่าย${gsBonusWhen(g)} โบนัสไม่แน่นอน ห้ามบอกตัวเลขโบนัส และห้ามพูดว่าโบนัสได้แน่นอน`);
  }
  if (f.easyprotect) {
    const g = f.easyprotect;
    out.push(`ออม ${g.payYears} ปี รวม ${g.paid.toLocaleString("en-US")} บาท ปีที่ ${g.payYears + 1} เป็นต้นไปไม่ต้องจ่ายอีก`,
      `ถ้าเป็นอะไรไป ครอบครัวได้${g.atLeast ? "อย่างน้อย" : ""} ${g.sum.toLocaleString("en-US")} บาท ถึงอายุ ${g.coverToAge}`,
      ...(g.times ? [`คิดเป็น ${g.times} เท่าของที่ออม`] : ["ห้ามเทียบยอดออมรวมกับเงินที่ครอบครัวได้"]),
      ...(f.breakEven ? [`มูลค่าเงินสดครบเท่าที่ออมตอนอายุ ${f.breakEven.age} ห้ามพูดว่ามากกว่าที่ออม`] : []), "ห้ามพูดเรื่องภาษี");
  }
  if (f.lifetreasure) {
    const g = f.lifetreasure;
    const m = (n: number) => n.toLocaleString("en-US");
    out.push(`เงินก้อนส่งต่อให้ครอบครัว ระบุจำนวนไว้ล่วงหน้า ไม่ขึ้นกับตลาด แบ่งให้ใครเท่าไรระบุได้`,
      `จ่าย ${g.payYears} ปี ปีละ ${g.annual} บาท รวม ${m(g.paid)} บาท แล้วไม่ต้องจ่ายอีก`,
      `ถ้าเป็นอะไรไป ครอบครัวได้${g.atLeast ? "อย่างน้อย" : ""} ${m(g.sum)} บาท ถึงอายุ ${g.coverToAge}`,
      `เลือกระยะจ่ายได้ ${g.terms.map((x) => `${x.years} ปี (ปีละ ${x.annual} บาท)`).join(" · ")}`,
      ...(g.times ? [`ส่งต่อได้ ${g.times} เท่าของที่ออม`] : ["ห้ามเทียบยอดออมรวมกับเงินที่ครอบครัวได้"]),
      ...(f.breakEven ? [`มูลค่าเงินสดครบเท่าที่ออมตอนอายุ ${f.breakEven.age} ห้ามพูดว่ามากกว่าที่ออม`] : []),
      `ถึงอายุ ${g.coverToAge} มูลค่าเงินสด ${m(g.endCash)} บาท`, "ห้ามพูดเรื่องภาษี");
  }
  if (f.ci123) {
    const g = f.ci123;
    const m = (n: number) => n.toLocaleString("en-US");
    out.push(`CI 123 สัญญาเพิ่มเติมโรคร้ายแรง ทุน ${m(g.sum)} บาท คุ้มครอง ${g.diseaseCount} โรค จ่ายเป็นเงินก้อนตามระยะของโรค`,
      `ชุดนี้คู่กับแบบหลัก Life Protect x2 ทุน ${m(g.baseSum)} บาท คุ้มครองชีวิตถึงอายุ 99 ยอดออมรวมทั้งสองสัญญาแล้ว`,
      ...g.stairs.map((r) => `${r.label} (${r.count} โรค) รับ ${m(r.amount)} บาท`),
      ...g.more.map((r) => `${r.label} รับ ${m(r.amount)} บาท${r.note ? ` (${r.note})` : ""}`),
      "เคลมระยะแรกแล้ว ยังเคลมระยะถัดไปได้ ระยะรุนแรงจ่ายเต็มทุน หักส่วนที่รับไปแล้ว",
      ...g.deathRows.map((r) => `แบบหลัก ถ้าเป็นอะไรไป${r.label === "ตลอดสัญญา" ? "" : `${r.label}`} ครอบครัวได้ ${m(r.amount)} บาท`),
      "ยอดออมที่ให้คือปีแรก ส่วน CI 123 คิดตามอายุ ปรับขึ้นทุกปี ห้ามพูดว่ายอดออมเท่าเดิม",
      "โรคร้ายแรงเริ่มคุ้มครองหลัง 90 วันแรก", "ไม่มีมูลค่าเงินสด ห้ามพูดถึงเงินคืน", "ห้ามพูดเรื่องภาษี");
  }
  if (f.cancer) {
    const g = f.cancer;
    const m = (n: number) => n.toLocaleString("en-US");
    out.push(`ประกันมะเร็ง ชุดสัญญาเพิ่มเติมคุ้มครองโรคมะเร็ง (CPR) ทุน ${m(g.cpr)} บาท จ่ายเป็นเงินก้อนตามขั้นของมะเร็ง และค่าชดเชยรายวัน (HIC) วันละ ${m(g.hic)} บาท เมื่อนอนโรงพยาบาลเพราะมะเร็ง`,
      `ชุดนี้คู่กับแบบหลัก Life Protect x2 ทุน ${m(g.baseSum)} บาท คุ้มครองชีวิตถึงอายุ 99 ยอดออมรวมทุกสัญญาแล้ว`,
      ...g.stages.map((s) => `ขั้น ${s.no} (${s.label.replace(/^ขั้น\s*\d\s*/, "")}) รับ ${m(s.amount)} บาท${s.major ? " หักส่วนที่รับไปแล้ว" : ""} ระยะรอคอย ${s.waitingDays} วัน`),
      `ขั้น ${g.repeatNos} เคลมซ้ำได้ รวมกันไม่เกินทุน`,
      `ค่าชดเชยรายวันสูงสุด ${g.hicDays} วัน ระยะลุกลามเพิ่มอีก ${g.hicExtraDays} วัน`,
      ...g.totals.map((r) => `${r.label}${g.beforeAge ? ` ก่อนอายุ ${g.beforeAge}` : ""} ครอบครัวได้รวม ${m(r.amount)} บาท`),
      "ยอดออมที่ให้คือปีแรก ส่วน CPR และ HIC คิดตามอายุ ปรับขึ้นทุกปี ห้ามพูดว่ายอดออมเท่าเดิม",
      "ไม่มีมูลค่าเงินสด ห้ามพูดถึงเงินคืน", "ห้ามพูดเรื่องภาษี");
  }
  if (f.pa) {
    const g = f.pa;
    const m = (n: number) => n.toLocaleString("en-US");
    out.push(`ประกันอุบัติเหตุส่วนบุคคล ${g.familyName} แผน ${g.plan} (${g.code}) อาชีพชั้น ${g.cls} จ่ายปีละ ${m(g.annual)} บาท ตกวันละ ${g.perDay} บาท`,
      "ราคาตามแผนและขั้นอาชีพ ไม่ขึ้นกับอายุหรือเพศ ห้ามพูดถึงอายุหรือเพศของลูกค้า",
      `อุบัติเหตุทำให้จากไป สูญเสียอวัยวะ หรือทุพพลภาพถาวรสิ้นเชิง ${m(g.death)} บาท`,
      `ถูกฆาตกรรมหรือลอบทำร้าย ${m(g.murder)} บาท`, `ขับขี่หรือโดยสารมอเตอร์ไซค์ ${m(g.motorcycle)} บาท`,
      ...(g.medical ? [`ค่ารักษาพยาบาลต่ออุบัติเหตุ ${m(g.medical)} บาท รวมมอเตอร์ไซค์`] : ["แผนนี้ไม่มีค่ารักษาพยาบาล"]),
      ...(g.weekly ? [`ชดเชยทุพพลภาพชั่วคราว สัปดาห์ละ ${m(g.weekly)} บาท สูงสุด ${g.weeks} สัปดาห์`] : []),
      `สัญญา 1 ปี ต่ออายุปีต่อปี ต่อเนื่องปีที่ 2 ถึง ${g.years.length} ทุนเพิ่มขึ้นทุกปี ปีที่ ${g.years.length} ทุน ${m(g.years[g.years.length - 1].sum)} บาท`,
      "คุ้มครอง 24 ชั่วโมง ทั่วโลก", "ไม่มีมูลค่าเงินสด ห้ามใช้คำว่าออม ห้ามพูดถึงเงินคืน", "ห้ามพูดว่าคุ้มครองถึงอายุเท่าไร", "ห้ามพูดเรื่องภาษี");
  }
  if (f.group) {
    const g = f.group;
    const m = (n: number) => n.toLocaleString("en-US");
    out.push(`${g.kindName} เล่าให้นายจ้าง (เจ้าของกิจการ) ฟัง ลักษณะธุรกิจ ${g.bizNo}${g.bizDesc ? ` (${g.bizDesc})` : ""} แผน ${g.plan}${g.rider ? ` + ${g.kind === "pa" ? "ME" : "OPD"} ${g.rider}` : ""}`,
      g.groups > 1 ? `ทั้งบริษัท ${g.groups} กลุ่ม รวม ${m(g.total)} คน คลิปเล่าแผนของกลุ่มแรก ${m(g.count)} คน` : `พนักงาน ${m(g.total)} คน`,
      `ค่าสวัสดิการต่อคน ปีละ ${m(g.perPerson)} บาท ประมาณเดือนละ ${m(g.perMonth)} บาท ทั้งบริษัท ปีละ ${m(g.grandTotal)} บาท`,
      `รับ ${m(g.min)} ถึง ${m(g.max)} คน ยิ่งคนรวมมาก อัตราต่อคนยิ่งถูกลง`,
      ...(g.health ? [`ค่าห้อง ค่าอาหาร วันละ ${m(g.health.room)} บาท สูงสุด ${g.health.roomDays} วัน`, `ห้อง ICU วันละ ${m(g.health.icu)} บาท สูงสุด ${g.health.icuDays} วัน`,
        `ค่าแพทย์ผ่าตัด ${m(g.health.surgery)} บาท`, `ค่ารักษาอื่นในโรงพยาบาล ${m(g.health.other)} บาท`, `อุบัติเหตุฉุกเฉิน ${m(g.health.emergency)} บาท`,
        g.health.opd ? `ผู้ป่วยนอก (OPD) ครั้งละ ${m(g.health.opd)} บาท ปีละ ${g.health.opdVisits} ครั้ง` : "แผนนี้ไม่มี OPD ห้ามพูดถึงผู้ป่วยนอก",
        `คุ้มครองชีวิตและทุพพลภาพถาวร ${m(g.health.life)} บาท อุบัติเหตุรับเพิ่ม ${m(g.health.accident)} บาท`] : []),
      ...(g.pa ? [`อุบัติเหตุทำให้จากไปหรือทุพพลภาพถาวร ${m(g.pa.death)} บาท`, `สูญเสียมือ เท้า สายตา 2 ข้าง ${m(g.pa.loss2)} บาท 1 ข้าง ${m(g.pa.loss1)} บาท`,
        `ถูกฆาตกรรมลอบทำร้าย ${m(g.pa.murder)} บาท ขับขี่หรือโดยสารมอเตอร์ไซค์ ${m(g.pa.motorcycle)} บาท`,
        g.pa.me ? `ค่ารักษาพยาบาลต่ออุบัติเหตุ (ME) ครั้งละไม่เกิน ${m(g.pa.me)} บาท` : "แผนนี้ไม่มีค่ารักษาพยาบาล (ME) ห้ามพูดถึงค่ารักษา"] : []),
      "ราคาตามแผน ลักษณะธุรกิจ และจำนวนพนักงาน ห้ามพูดถึงอายุหรือเพศ", "ไม่มีมูลค่าเงินสด ห้ามใช้คำว่าออม ห้ามพูดถึงเงินคืน", "ห้ามพูดเรื่องภาษี");
  }
  if (f.twelvepl) {
    const g = f.twelvepl;
    const m = (n: number) => Math.round(n).toLocaleString("en-US");
    out.push(`ออมสัญญาหลักปีละ ${g.annual} บาท ${g.payYears} ปี รวม ${m(g.paid)} บาท ครบสัญญาอายุ ${g.coverToAge}`,
      `เงินคืนทุกปีตั้งแต่ปีที่ 2 เริ่ม ${m(g.cashFirst)} บาท เพิ่มจนได้ปีละ ${m(g.cashFull)} บาท ตั้งแต่ปีที่ ${g.cashFullYear}`,
      `ครบอายุ ${g.coverToAge} รับ ${m(g.maturity)} บาท รวมเงินที่ได้แน่นอน ${m(g.guaranteed)} บาท เมื่อถือครบถึงอายุ ${g.coverToAge}`,
      `ถ้าเป็นอะไรไป ครอบครัวได้ ${m(g.sum)} บาท ถึงอายุ ${g.coverToAge}`,
      g.tax !== undefined ? "ยอดออมสัญญาหลักลดหย่อนภาษีได้ตามเกณฑ์สรรพากร" : "ห้ามพูดเรื่องภาษี",
      "ห้ามพูดถึงปันผล และทุกครั้งที่พูดยอดรับรวม ต้องบอกว่าถือครบถึงอายุ " + g.coverToAge);
  }
  if (f.pension) {
    const p = f.pension;
    out.push(`บำนาญเดือนละ ${p.monthly} บาท ตั้งแต่อายุ ${p.start} ถึงอายุ 95`, `รับประกันจ่าย 15 ปีแรก`, "ยอดออมลดหย่อนภาษีได้ตามเกณฑ์สรรพากร",
      ...p.bands.map((b) => `ตั้งแต่อายุ ${b.from} ได้ปีละ ${b.annual} บาท`));
  }
  return out;
}

function prompt(f: QuoteVideoFacts, b: VideoBrief, length: VideoLength, kind: WrittenLines["kind"], fix?: Partial<Record<Field, string>>): string {
  const hook = HOOKS.find((h) => h.kind === kind)!;
  const about = storyAbout(f, b.story);
  const aud = AUDIENCES.find((a) => a.key === b.audience);
  const example = fallbackLines(f, { ...b, hook: kind });
  const wantStory = length === "long" || length === "max";
  const fields = [
    `"hook": ประโยคเปิด 1–2 ประโยค ไม่เกิน 150 ตัวอักษร ใช้เทคนิค "${hook.name}" (${hook.hint}) ห้ามทักทาย ห้ามใส่ชื่อลูกค้า เพราะระบบจะต่อด้วยประโยคตัวเลขของแผนเอง`,
    `"headline": พาดหัวบนจอ เป็น array 1–2 บรรทัด บรรทัดละไม่เกิน ${HEADLINE_MAX} ตัวอักษร ใจความเดียวกับ hook`,
    b.loop
      ? `"loopClose": ประโยคปิดท้ายคลิปที่พูดค้างไว้ ไม่เกิน 70 ตัวอักษร ห้ามลงท้ายด้วย ค่ะ คะ ครับ นะ เพราะคลิปจะวนกลับไปเล่น hook ต่อทันที อ่านต่อกันต้องเป็นประโยคเดียวที่ลื่น เช่น "เพราะไม่มีใครรู้เลยว่า" + "${example.hook}"`
      : `"close": ประโยคปิด 1 ประโยค ไม่เกิน 80 ตัวอักษร ระบบจะพูด "สนใจ ทักมาคุยกันได้เลยนะคะ" ไว้ก่อนแล้ว ประโยคนี้ห้ามชวนทักซ้ำ ให้ผูกกับเรื่องที่เล่า เช่น "${example.close}"`,
    ...(wantStory ? [
      `"story": เรื่องของลูกค้า 2–3 ประโยค ไม่เกิน 260 ตัวอักษร ภาพชีวิตจริงของลูกค้าแบบนี้ แล้วโยงว่าแผนนี้ช่วยอย่างไร ห้ามมีตัวเลข`,
      `"points": ข้อความสั้นบนจอ array 2–3 ข้อ ข้อละไม่เกิน 24 ตัวอักษร สรุปเรื่องของลูกค้า`,
    ] : []),
  ];
  return [
    "เขียนบทพากย์ภาษาไทยสำหรับคลิปนำเสนอประกันของตัวแทน พูดแบบสบายๆ เป็นกันเอง ผู้หญิงพูด ลงท้าย ค่ะ หรือ คะ (คำถาม)",
    "",
    "ข้อมูลของแผน (ใช้ได้เฉพาะตัวเลขในนี้ เขียนเป็นตัวเลขอารบิก เช่น 79 หรือ 2 ล้าน):",
    ...factLines(f).map((l) => `- ${l}`),
    "",
    `เรื่องที่เล่า: ${about ? (f.gsaving ? gsWords(about, f.gsaving) : about) : "ภาพรวมของแผน"}`,
    ...(aud ? [`ลูกค้าเป็น: ${aud.name} (${aud.scene})`] : []),
    ...(b.note ? [`ตัวแทนอยากเน้น: ${b.note}`] : []),
    "",
    "กฎ:",
    ...voiceRules(f),
    ...(fix ? ["", "รอบก่อนใช้ไม่ได้ แก้ตามนี้:", ...Object.entries(fix).map(([k, why]) => `- ${k}: ${why}`)] : []),
    "",
    "ตอบเป็น JSON object เดียว มีช่อง:",
    ...fields.map((x) => `- ${x}`),
  ].join("\n");
}

/** the voice's standing rules, as every writer of a clip is told them */
export function voiceRules(f: QuoteVideoFacts): string[] {
  return [
    f.product === "LEGACY"
      ? "- ห้ามใช้คำว่า เบี้ย เสียชีวิต ตาย เวนคืน ออม เงินคืน ใช้ \"ค่าใช้จ่าย\" \"ถ้าเป็นอะไรไป\" แทน แผนนี้ไม่มีเงินคืน"
      : f.product === "PLB"
      ? "- ห้ามใช้คำว่า เบี้ย เสียชีวิต ตาย เวนคืน ออม เงินคืน ระยะรอคอย ตั้งแต่วันนี้ ใช้ \"ค่าใช้จ่าย\" \"ถ้าเป็นอะไรไป\" แทน แผนนี้ไม่มีเงินคืน และห้ามพูดว่าคุ้มครองตั้งแต่เมื่อไหร่"
      : f.product === "IHEALTHY"
      ? "- ห้ามใช้คำว่า เบี้ย เสียชีวิต ตาย เวนคืน เงินคืน ใช้ \"ค่าใช้จ่าย\" แทน แผนนี้คือค่ารักษา ไม่มีเงินคืน"
      : f.product === "GSAVING"
      ? "- ห้ามใช้คำว่า เบี้ย เสียชีวิต ตาย เวนคืน ใช้ \"ออม\" \"เงินก้อนตอนครบสัญญา\" แทน"
      : "- ห้ามใช้คำว่า เบี้ย เสียชีวิต ตาย เวนคืน ใช้ \"ออม\" \"ถ้าเป็นอะไรไป\" \"ขอเงินก้อนคืน\" แทน",
    "- ห้ามพูดถึงผลตอบแทน ดอกเบี้ย เปอร์เซ็นต์ กำไร ห้ามใช้คำว่า การันตี ทันที",
    "- ห้ามใส่ตัวเลขที่ไม่อยู่ในข้อมูลของแผน ห้ามเขียนตัวเลขเป็นคำ (สองล้าน)",
    "- ห้ามสัญญาเกินแบบประกัน ห้ามอีโมจิ ห้ามลิงก์ ห้ามทักทาย",
    // ตั้งค่าส่วนตัว (owner, 2026-11-14): the agent hid these instalments; the clip never says them
    ...(f.hide?.includes("monthly") ? ["- ห้ามพูดถึงการจ่ายรายเดือนหรือยอดต่อเดือน ให้พูดเป็นรายปีหรือวันละเท่านั้น"] : []),
    ...(f.hide?.includes("semi") ? ["- ห้ามพูดถึงการจ่ายราย 6 เดือน"] : []),
  ];
}

export const tidy = (v: unknown, max = 400): string | undefined => (typeof v === "string" ? v.replace(/["“”]/g, "").replace(/\s+/g, " ").trim().slice(0, max) || undefined : undefined);
const tidyList = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.map((x) => tidy(x, 60)).filter((x): x is string => Boolean(x)) : undefined);

/** a writer's reply as lines; `why` only where it sent the scenes' reasons (a staged plan's) */
export function readWritten(text: string): Partial<WrittenLines> {
  const j = parseJsonReply<Record<string, unknown>>(text) ?? {};
  const y = j.why && typeof j.why === "object" ? (j.why as Record<string, unknown>) : undefined;
  const why = y ? Object.fromEntries(MIDS.map((k) => [k, tidy(y[k])]).filter(([, v]) => v)) as Partial<Record<Mid, string>> : undefined;
  return {
    hook: tidy(j.hook), headline: tidyList(j.headline), close: tidy(j.close), loopClose: tidy(j.loopClose)?.replace(/[.!?…]+$/, ""),
    story: tidy(j.story), points: tidyList(j.points),
    ...(why && Object.keys(why).length ? { why } : {}),
  };
}

export interface Written {
  lines: WrittenLines;
  written: boolean;
  model?: string;
  /** the lines as they stand were read by the reviewer too (team.ts): nothing is left for fact-check.ts to read */
  reviewed?: boolean;
}

/**
 * Lines for a brief: the model's where they pass, the fixed ones where they do not. `seed` turns
 * "ให้ระบบเลือก" and a regeneration into another technique or wording.
 */
export async function writeLines(f: QuoteVideoFacts, b: VideoBrief, length: VideoLength, seed = 0): Promise<Written> {
  const kind = settleHook(b, f, seed);
  const fixed = fallbackLines(f, b, seed);
  const need = { loop: Boolean(b.loop), story: length === "long" || length === "max", note: b.note ?? "", ...(b.audience ? { audience: b.audience } : {}) };
  let got: Partial<WrittenLines> = {};
  let model: string | undefined;
  let problems: Partial<Record<Field, string>> | undefined;
  for (let round = 0; round < 2; round++) {
    try {
      const r = await chat({
        tier: "small", task: WRITER_TASK, json: true, maxTokens: 900, timeoutMs: TIMEOUT_MS,
        messages: [{ role: "user", content: prompt(f, b, length, kind, problems) }],
      });
      model = r.model;
      const fresh = readWritten(r.text);
      // keep what passed last round; take this round's for the rest
      got = { ...fresh, ...Object.fromEntries(Object.entries(got).filter(([k]) => !problems || !(k in problems))) };
    } catch (e) {
      console.error("quote video lines not written:", e instanceof Error ? e.message : "unknown error");
      break;
    }
    problems = writtenProblems({ ...got, kind }, f, need) as Partial<Record<Field, string>>;
    if (!Object.keys(problems).length) break;
  }
  const bad = problems ?? { hook: "unwritten", headline: "", close: "", loopClose: "", story: "", points: "" };
  const pick = <K extends Field>(k: K): WrittenLines[K] => (k in bad || got[k] === undefined ? fixed[k] : got[k]) as WrittenLines[K];
  // the hook and its headline stand or fall together, so the screen says what the voice does
  const hookOk = !("hook" in bad) && !("headline" in bad);
  const lines: WrittenLines = {
    // a staged plan's fixed lines carry its story too (the scenes' reasons and order); asked for here, they stand
    ...fixed,
    kind,
    hook: hookOk ? got.hook! : fixed.hook,
    headline: hookOk ? got.headline! : fixed.headline,
    close: pick("close"),
    loopClose: pick("loopClose"),
    story: need.story ? pick("story") : fixed.story,
    points: need.story && !("story" in bad) && !("points" in bad) ? got.points : fixed.points,
  };
  const written = (["hook", "close", "loopClose", "story"] as Field[]).some((k) => lines[k] !== fixed[k]);
  return { lines, written, ...(model ? { model } : {}) };
}
