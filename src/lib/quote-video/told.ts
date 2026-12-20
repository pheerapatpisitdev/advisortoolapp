import { fallbackLines, writes, type VideoBrief, type WrittenLines } from "./brief";
import { paidUpOf } from "./easyprotect";
import { pickQas, type SpokenQa } from "./qa";
import type { QuoteVideoFacts, SceneKey, VideoLength } from "./script";
import { factsFor, isChild } from "./life-stage";

/** the answers a child's clip leaves out: tax relief, and the lump sum the family gets */
const CHILD_SKIPS = ["tax", "causes"];
/** the answer a "ลูกทำให้พ่อแม่" clip leaves out: the relief told is the insured's own, and the listener is their child */
const FOR_PARENT_SKIPS = ["tax"];

/**
 * How a clip is told beyond its figures (owner, 2026-10-13; spec
 * docs/superpowers/specs/2026-10-13-video-story-brief-design.md): the brief's lines, whether it
 * loops, and what the longer clips' four extra scenes say and show. script.ts speaks it, the
 * three renderers (draw.tsx, motion.tsx, wide.tsx, classic-wide.tsx) draw it. Pure.
 */

/** the clip's own lines when it was written to a brief; the fixed ones stand in when it was not written yet */
export interface Told {
  brief?: VideoBrief;
  lines?: WrittenLines;
  /** แบบปกติ told as its plan's own story (owner, 2026-12-17: "สลับลำดับฉากตามแผน"; storyOrder); absent = the standing order */
  arc?: boolean;
}

/** a clip asked for since its plan's own order came in (VideoInput.tell): told in it; a Motion clip never is */
export const arcOf = (v: { tell?: unknown; style?: unknown }): Pick<Told, "arc"> => (v.tell === 2 && v.style !== "motion" ? { arc: true } : {});

/** the plans told as a timeline (owner, 2026-12-17): what the money becomes first, what it costs last */
const TIMELINE = new Set(["PENSION", "GSAVING", "TWELVEPL"]);

/**
 * A แบบปกติ clip's middle scenes in its plan's own story (owner, 2026-12-17: "ไม่ให้ทุกคลิปหน้าตาเหมือนกัน"), in place
 * of price first for every plan: what the plan gives comes first — the family's money, the lump sum, the cover —
 * and the price follows as the answer to "how much". A saving or pension plan is told as a timeline, the price
 * last. Every other scene keeps its place among the rest.
 */
export function storyOrder(product: string, middle: SceneKey[]): SceneKey[] {
  if (!middle.includes("price") || middle.length < 2) return middle;
  const rest = middle.filter((k) => k !== "price");
  if (TIMELINE.has(product)) return [...rest, "price"];
  const at = rest.findIndex((k) => k === "value" || k === "compare");
  return at < 0 ? [...rest, "price"] : [...rest.slice(0, at), "price", ...rest.slice(at)];
}

/** which scenes a clip of each length has, after its opening; `body` is the plan's own middle */
export const LENGTH_SECONDS: Record<VideoLength, number> = { short: 15, full: 50, long: 90, max: 120 };
export const LENGTHS: VideoLength[] = ["short", "full", "long", "max"];
export const readLength = (v: unknown): VideoLength => (v === "short" || v === "long" || v === "max" ? v : "full");

/** The lines a brief speaks: the ones written for it, else the fixed ones. Undefined for no brief. */
export function linesOf(f: QuoteVideoFacts, told: Told): WrittenLines | undefined {
  if (!writes(told.brief)) return undefined;
  return told.lines ?? fallbackLines(f, told.brief);
}

/** whether the clip loops: only one written to a brief can */
export const loops = (told: Told) => Boolean(writes(told.brief) && told.brief.loop);

export interface VersusView {
  /** what saving alone comes to */
  left: { label: string; amount: string; unit: string };
  /** what the plan gives */
  right: { label: string; amount: string; unit: string };
  /** the line under them */
  note: string;
}

/** What the longer clips' extra scenes show (their voices are in `extraVoice`). */
export interface Extra {
  story: { points: string[]; audience?: string };
  qas: SpokenQa[];
  /** บำนาญ 95 has no premiums-against-pension comparison (owner, 2026-10-13): its scene is the tax */
  versus: VersusView;
  steps: string[];
}

const priceOf = (f: QuoteVideoFacts, label: string) => f.prices.find((p) => p.label === label)?.amount;
const bahtSaid = (baht: number) => (baht >= 1_000_000 && baht % 100_000 === 0
  ? `${(baht / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 1 })} ล้าน`
  : baht.toLocaleString("en-US"));

export function extraOf(f: QuoteVideoFacts, told: Told): Extra {
  const w = linesOf(f, told) ?? fallbackLines(f, { hook: "question", ...(told.brief?.audience ? { audience: told.brief.audience } : {}) });
  const annual = priceOf(f, "รายปี") ?? f.spokenPrice.amount;
  const paidUp = paidUpOf(f);
  const versus: VersusView = f.product === "PENSION"
    ? { left: { label: "ออมปีละ", amount: annual, unit: "บาท" }, right: { label: "นำไปลดหย่อนภาษีได้", amount: "✓", unit: "ตามเกณฑ์สรรพากร" }, note: "ยิ่งฐานภาษีสูง ยิ่งประหยัดภาษีได้มาก" }
    : f.product === "IHEALTHY"
      ? { left: { label: "เก็บเงินเองปีละ", amount: annual, unit: "บาท" }, right: { label: "วงเงินค่ารักษาต่อปี", amount: bahtSaid(f.lead.baht), unit: "บาท" }, note: "ปีแรก ปีต่อไปคิดตามอายุที่เพิ่มขึ้น" }
    // มรดก (owner, 2026-10-14): one year's money kept against what the family receives, as iHealthy's — no value to compare
    : f.product === "LEGACY"
      ? { left: { label: "เก็บเงินเองปีละ", amount: annual, unit: "บาท" }, right: { label: "ครอบครัวได้เงินก้อนสูงสุด", amount: f.lead.amount, unit: "บาท" }, note: "ค่าใช้จ่ายปีแรก ส่วนโรคร้ายแรงปรับตามอายุ" }
    // CI 123 (owner, 2026-11-26): one year's money kept against the lump sum on a critical illness — no value to compare
    : f.product === "CI123"
      ? { left: { label: "เก็บเงินเองปีละ", amount: annual, unit: "บาท" }, right: { label: "ตรวจพบโรคร้ายแรง รับสูงสุด", amount: f.lead.amount, unit: "บาท" }, note: "ยอดออมปีแรก ส่วน CI 123 ปรับตามอายุ" }
    // ประกันมะเร็ง (owner, 2026-11-26): one year's money kept against the lump sum a cancer pays — no value to compare
    : f.product === "CANCER"
      ? { left: { label: "เก็บเงินเองปีละ", amount: annual, unit: "บาท" }, right: { label: "ตรวจพบมะเร็ง รับสูงสุด", amount: f.lead.amount, unit: "บาท" }, note: "ยอดออมปีแรก ส่วนมะเร็งปรับตามอายุ" }
    // PA (owner, 2026-11-26): one year's money kept against what a serious accident pays — no value to compare
    : f.product === "PA"
      ? { left: { label: "เก็บเงินเองปีละ", amount: annual, unit: "บาท" }, right: { label: "อุบัติเหตุร้ายแรง รับสูงสุด", amount: f.lead.amount, unit: "บาท" }, note: "สัญญาปีต่อปี ราคาเท่ากันทุกอายุ" }
    // ประกันกลุ่ม (owner, 2026-11-26): about a month a head against what one stay in hospital or one serious accident pays
    : f.product === "GROUP" && f.group
      ? {
        left: { label: "ค่าสวัสดิการ ต่อคน ประมาณเดือนละ", amount: f.group.perMonth.toLocaleString("en-US"), unit: "บาท" },
        right: f.group.health
          ? { label: "นอนโรงพยาบาล ค่าห้องวันละ", amount: f.group.health.room.toLocaleString("en-US"), unit: "บาท" }
          : { label: "อุบัติเหตุร้ายแรง รับสูงสุด", amount: f.group.pa!.death.toLocaleString("en-US"), unit: "บาท" },
        note: `ทั้งบริษัท ปีละ ${f.group.grandTotal.toLocaleString("en-US")} บาท`,
      }
    // Protection Life (owner, 2026-10-14): the whole term's money kept against what the family receives within it; the screen says it pays nothing at the end
    : f.product === "PLB" && f.plb
      ? { left: { label: `เก็บเงินเอง ${f.plb.years} ปี`, amount: f.plb.total, unit: "บาท" }, right: { label: `ครอบครัวได้ภายใน ${f.plb.years} ปี`, amount: f.lead.amount, unit: "บาท" }, note: "ความคุ้มครองล้วน ครบสัญญาไม่มีเงินคืน" }
    // Global Savings 15/8 (owner, 2026-10-20): what is saved against what comes back for certain; the bonus only as "ไม่การันตี"
    : f.product === "GSAVING" && f.gsaving
      ? { left: { label: `ออม ${f.gsaving.payYears} ปี รวม`, amount: f.totalPaid ?? "", unit: "บาท" }, right: { label: "รับคืนการันตี", amount: f.lead.amount, unit: "บาท" }, note: "+ คุ้มครองชีวิต + โบนัสดัชนี (ไม่การันตี)" }
    // 12 พีแอล (owner, 2026-11-26): the plan's own premiums against what comes back for certain by 85
    : f.product === "TWELVEPL" && f.twelvepl
      ? { left: { label: `ออม ${f.twelvepl.payYears} ปี รวม${f.riders ? " (สัญญาหลัก)" : ""}`, amount: f.totalPaid ?? "", unit: "บาท" }, right: { label: `ถือครบถึงอายุ ${f.twelvepl.coverToAge} รับการันตี`, amount: f.lead.amount, unit: "บาท" }, note: `+ คุ้มครองชีวิต ${f.twelvepl.sum.toLocaleString("en-US")} บาท ตลอดทาง` }
    // อีซี่ โพรเทค 6 and ไลฟ์เทรเชอร์ (owner, 2026-11-26): the premiums against what the family receives; where they reach the sum, what the plan is for
    : paidUp
      ? paidUp.times
        ? { left: { label: `เก็บเงินเอง ${paidUp.payYears} ปี`, amount: f.totalPaid ?? "", unit: "บาท" }, right: { label: `ครอบครัวได้${paidUp.atLeast ? "อย่างน้อย" : "เงินก้อน"}`, amount: bahtSaid(paidUp.sum), unit: "บาท" }, note: f.breakEven ? `อายุ ${f.breakEven.age} ขอคืนได้ ${f.breakEven.cash} บาท` : "เงินที่ออมไม่หายไปไหน" }
        : { left: { label: "แผนนี้ จ่ายแค่", amount: String(paidUp.payYears), unit: "ปี" }, right: { label: "คุ้มครองถึงอายุ", amount: String(paidUp.coverToAge), unit: "ปี" }, note: "ไม่ต้องจ่ายอีกหลังจ่ายครบ" }
      : {
        left: { label: f.payToEnd ? `เก็บเงินเองถึงอายุ ${f.lastPayAge}` : `เก็บเงินเอง ${f.payYears} ปี`, amount: f.totalPaid ?? "", unit: "บาท" },
        // a child's clip speaks to the parents: the cover is the child's own, never "ครอบครัวได้" (life-stage.ts)
        right: { label: f.product === "ISHIELD" ? "รับเงินก้อนสูงสุด" : isChild(f) ? "คุ้มครองชีวิตลูก" : "ครอบครัวได้เงินก้อน", amount: bahtSaid(f.lead.baht), unit: "บาท" },
        note: f.breakEven ? `${isChild(f) ? "ลูกอายุ" : "อายุ"} ${f.breakEven.age} ขอคืนได้ ${f.breakEven.cash} บาท` : "เงินที่ออมไม่หายไปไหน",
      };
  const third = f.product === "PENSION"
    ? `อนุมัติแล้วเริ่มออม รับบำนาญตั้งแต่อายุ ${f.pension?.start ?? ""}`
    : f.product === "ISHIELD" || f.product === "CI123" ? "อนุมัติแล้วเริ่มคุ้มครอง โรคร้ายแรงหลัง 90 วัน"
    // the cancer stages wait 60 to 120 days (cancer-benefits.ts CPR_STAGES)
    : f.product === "CANCER" && f.cancer ? `อนุมัติแล้วเริ่มคุ้มครอง มะเร็งหลังระยะรอคอย ${f.cancer.waiting.min} ถึง ${f.cancer.waiting.max} วัน`
    // Protection Life: when its cover starts is not confirmed (assistant/plb/faq.ts PLB_WAITING), so nothing is said of it
    : f.product === "PLB" ? "บริษัทพิจารณาแล้วรับกรมธรรม์" : "อนุมัติแล้วเริ่มคุ้มครอง";
  // ประกันกลุ่ม: the employer sends the staff list; the PA page's own conditions say when cover starts
  const steps = f.product === "GROUP" ? ["ทักมาคุยกัน", "รับใบเสนอ ส่งรายชื่อพนักงาน", "อนุมัติแล้วเริ่มคุ้มครองวันถัดไป"] : ["ทักมาคุยกัน", "รับใบเสนอ กรอกใบคำขอ", third];
  return {
    story: { points: w.points ?? [] },
    // ประกันกลุ่ม's questions are its kind's (qa.ts)
    // a staged plan's questions follow the reason its story was planned around; a child's clip is its parents':
    // it answers nothing about tax relief or what the family gets (life-stage.ts)
    qas: pickQas(f.product, told.lines?.reason ?? told.brief?.story, f.plb?.variant ?? f.lifetreasure?.variant ?? f.group?.kind, f.hide, f.gsaving, f.twelvepl, isChild(f) ? CHILD_SKIPS : factsFor(f, told.brief?.audience).buyer ? FOR_PARENT_SKIPS : undefined),
    versus,
    steps,
  };
}

/** The extra scenes' voices, in the owner's casual wording; female endings (script.ts makes them a man's). */
export function extraVoice(key: Extract<SceneKey, "story" | "qa" | "versus" | "steps">, f: QuoteVideoFacts, told: Told): string {
  const x = extraOf(f, told);
  switch (key) {
    case "story": {
      const w = linesOf(f, told) ?? fallbackLines(f, { hook: "question", ...(told.brief?.audience ? { audience: told.brief.audience } : {}) });
      return w.story ?? "";
    }
    case "qa": {
      const [a, b] = x.qas;
      return [a && `หลายคนถามว่า ${a.q}คะ ${a.a}`, b && `อีกข้อคือ ${b.q}คะ ${b.a}`].filter(Boolean).join(" ");
    }
    case "versus": {
      if (f.product === "PENSION") {
        return `ระหว่างที่ยังทำงาน ยอดออมปีละ ${x.versus.left.amount} บาท นำไปลดหย่อนภาษีได้ตามเกณฑ์สรรพากร ยิ่งฐานภาษีสูง ยิ่งประหยัดได้มากค่ะ`;
      }
      if (f.product === "GSAVING" && f.gsaving) {
        return `ออม ${f.gsaving.payYears} ปี รวม ${x.versus.left.amount} บาท แผนนี้รับคืนการันตี ${x.versus.right.amount} บาท ระหว่างนั้นยังคุ้มครองชีวิต และมีโอกาสได้โบนัสตามดัชนีโลกอีกค่ะ`;
      }
      const pu = paidUpOf(f);
      if (pu) {
        const g = pu;
        return g.times
          ? `ถ้าเก็บเงินเอง ${g.payYears} ปี จะมีเงิน ${x.versus.left.amount} บาท แต่แผนนี้ ครอบครัวได้${g.atLeast ? "อย่างน้อย" : "เงินก้อน"} ${x.versus.right.amount}บาท ตั้งแต่ปีแรกค่ะ`.replace(/(\d)บาท/, "$1 บาท")
          : `ออมแค่ ${g.payYears} ปี หลังจากนั้นไม่ต้องจ่ายอีก แต่คุ้มครองไปถึงอายุ ${g.coverToAge} ค่ะ`;
      }
      if (f.product === "TWELVEPL" && f.twelvepl) {
        return `${f.riders ? "เฉพาะสัญญาหลัก " : ""}ออม ${f.twelvepl.payYears} ปี รวม ${x.versus.left.amount} บาท ถือครบถึงอายุ ${f.twelvepl.coverToAge} รับการันตี ${x.versus.right.amount} บาท ระหว่างนั้นยังคุ้มครองชีวิต ${f.twelvepl.sum.toLocaleString("en-US")} บาทด้วยค่ะ`;
      }
      if (f.product === "PLB" && f.plb) {
        return `ถ้าเก็บเงินเอง ${f.plb.years} ปี ก็มีเงิน ${f.plb.total} บาท แต่แผนนี้ ถ้าเป็นอะไรไปในช่วง ${f.plb.years} ปีนี้ ครอบครัวได้เงินก้อนถึง ${x.versus.right.amount} บาทค่ะ`;
      }
      if (f.product === "CI123") {
        return `ถ้าเก็บเงินเองปีละ ${x.versus.left.amount} บาท ก็มีเงินแค่นั้น แต่แผนนี้ ถ้าตรวจพบโรคร้ายแรง รับเงินก้อนสูงสุดถึง ${x.versus.right.amount} บาทค่ะ`;
      }
      if (f.product === "CANCER") {
        return `ถ้าเก็บเงินเองปีละ ${x.versus.left.amount} บาท ก็มีเงินแค่นั้น แต่แผนนี้ ถ้าตรวจพบมะเร็ง รับเงินก้อนสูงสุดถึง ${x.versus.right.amount} บาทค่ะ`;
      }
      if (f.product === "GROUP" && f.group) {
        return f.group.health
          ? `ค่าสวัสดิการประมาณเดือนละ ${x.versus.left.amount} บาทต่อคน แต่ถ้าพนักงานต้องนอนโรงพยาบาล ได้ค่าห้องถึงวันละ ${x.versus.right.amount} บาทค่ะ`
          : `ค่าสวัสดิการประมาณเดือนละ ${x.versus.left.amount} บาทต่อคน แต่ถ้าพนักงานเกิดอุบัติเหตุร้ายแรง รับสูงสุดถึง ${x.versus.right.amount} บาทค่ะ`;
      }
      if (f.product === "PA") {
        return `ถ้าเก็บเงินเองปีละ ${x.versus.left.amount} บาท ก็มีเงินแค่นั้น แต่แผนนี้ ถ้าเกิดอุบัติเหตุร้ายแรง รับสูงสุดถึง ${x.versus.right.amount} บาทค่ะ`;
      }
      if (f.product === "LEGACY") {
        return `ถ้าเก็บเงินเองปีละ ${x.versus.left.amount} บาท ก็มีเงินแค่นั้น แต่แผนนี้ ถ้าเป็นอะไรไป ครอบครัวได้เงินก้อนถึง ${x.versus.right.amount} บาทค่ะ`;
      }
      if (f.product === "IHEALTHY") {
        return `ถ้าเก็บเงินเองปีละ ${x.versus.left.amount} บาท ก็มีเงินรักษาแค่นั้น แต่แผนนี้ เหมาจ่ายค่ารักษาได้ถึง ${x.versus.right.amount}บาทต่อปีค่ะ`;
      }
      const saved = f.payToEnd ? `เท่ากันทุกปีจนถึงอายุ ${f.lastPayAge}` : `${f.payYears} ปี`;
      const child = isChild(f);
      const plan = f.product === "ISHIELD"
        ? `ตรวจพบโรคร้ายแรงเมื่อไหร่ ก็รับเงินก้อนสูงสุด ${x.versus.right.amount}`
        : child ? `คุ้มครองชีวิตลูก ${x.versus.right.amount} ตั้งแต่ปีแรก` : `ครอบครัวได้เงินก้อน ${x.versus.right.amount} ตั้งแต่ปีแรก`;
      const back = f.breakEven ? ` แล้วพอ${child ? "ลูกอายุ" : "อายุ"} ${f.breakEven.age} ยังขอคืนได้ ${f.breakEven.cash} บาทค่ะ` : "ค่ะ";
      return `ถ้าเก็บเงินเอง ${saved} จะมีเงิน ${f.totalPaid ?? ""} บาท แต่แผนนี้ ${plan}${back}`;
    }
    case "steps":
      return `เริ่มง่ายๆ 3 ขั้นค่ะ หนึ่ง ${x.steps[0]} สอง ${x.steps[1]} สาม ${x.steps[2]}ค่ะ`;
  }
}

/** a clip's scenes in order, for its length (the opening and the plan's own middle as script.ts builds them) */
export function sceneOrder(middle: SceneKey[], length: VideoLength): SceneKey[] {
  // middle: the plan's scenes between the opening and the closing — price, cover, value, compare, critical or terms
  if (length === "short") return ["lead", "price", "contact"];
  if (length === "full") return ["lead", ...middle, "contact"];
  // no customer-question scene (owner, 2026-12-18: "การอธิบายในคลิปวิดีโอ ไม่ต้องมี ตัวอย่างคำถามจากลูกค้า")
  if (length === "long") return ["lead", "story", ...middle, "contact"];
  return ["lead", "story", ...middle, "versus", "steps", "contact"];
}
