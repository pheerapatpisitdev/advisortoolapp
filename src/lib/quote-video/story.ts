import { iShieldTable } from "@/lib/ishield-table";
import { iShieldModes, termAt as iShieldTerm, termTakes } from "@/lib/ishield-quote";
import { lifeProtectTable } from "@/lib/lifeprotect-table";
import { lifeProtectModes, termAt as lifeProtectTerm } from "@/lib/lifeprotect-quote";
import { DEFAULT_HERO_FACE, DEFAULT_NARRATOR_FACE, faceOf, FACES } from "@/lib/story/faces";
import { checkedLook, isGround, type FigureGround, type FigureLook } from "@/lib/story/figure";
import { planName, STORY_PLANS, type StoryPlan } from "@/lib/story/plans";
import { FESTIVALS, GRADUATE_AGE, INFO_SHELVES, infoArt, LADDER_AGES, LADDER_PLAN, topicOf, type Festival, type InfoArt, type StoryTopic, type StoryTopicInfo } from "@/lib/story/topics";
import type { PensionPay } from "@/calc/pension/engine";
import type { PayMode } from "@/calc/types";
import { iHealthyTable } from "@/lib/ihealthy-table";
import { planLabel } from "@/lib/ihealthy-facts";
import { plansFor } from "@/lib/ihealthy-quote";
import { healthFigures, type HealthFigures } from "@/lib/scene-library/health-figures";
import { pensionPremium, PENSION_NAME } from "./pension";
import { cleanCustomerName, noMonthly, spokenBaht, spokenBy } from "./script";
import { festivalGreeting } from "./story-after";
import { knowEpisode, type KnowSceneKey } from "./story-knowledge";
import { storyMoney, type StoryMoney } from "./story-money";
import { TAX_YEAR } from "@/lib/scene-library/tax-th";
import { sizeOf, type VideoSize } from "./timeline";

/**
 * คลิปเล่าเรื่อง (owner, 2026-10-15, mockup https://claude.ai/artifact/FmDZmdTf6Mwgb2Dza8hQtM):
 * a cartoon clip that explains why insurance is worth having, told with the owner's
 * hand-drawn faces. It sells no plan; a plan's real premium may be shown as an example.
 *
 * The first story is กองกลาง 48 คน: 48 people each put a little into one jar, one of them falls
 * ill, the jar pays for them. That is what insurance is. Six scenes: the hook, the jar, the day
 * it happens, the jar paying out, everyone covered, and the agent.
 *
 * The premium, when one is shown, is worked out here from the plan's own rate table when the
 * clip is ordered and copied into the clip's input, like the FHC summary's figures.
 */

export { STORY_TOPICS, type StoryTopic } from "@/lib/story/topics";
export { planName, termShort } from "@/lib/story/plans";
export { storyMoney, type StoryMoney } from "./story-money";

/** กองกลาง 48 คน's scenes, ความรู้ประกัน 1 นาที's (story-knowledge.ts), and the agent's card both end on */
export type StorySceneKey = "storyHook" | "storyPool" | "storyHit" | "storyHelp" | "storyAll" | KnowSceneKey | "storyContact" | "freeScene";


/** A real premium shown in the jar scene: the plan's own, worked out when the clip was ordered. */
export interface StoryFigure {
  plan: StoryPlan;
  variant: string;
  sex: "M" | "F";
  age: number;
  sumAssured: number;
  /** baht a year, and a month */
  annual: number;
  monthly: number;
}

/** what a story clip's row holds as its input */
export interface StoryVideoInput {
  product: "STORY";
  /** ลูกเล่นคลิปใหม่ (fx.ts): made with the music, the sounds and the new joins; the agent turned the music off */
  fx?: true;
  noMusic?: true;
  topic: StoryTopic;
  narrator?: "F" | "M";
  voice?: string;
  /** one of Gemini's 30 voices by name (owner, 2026-10-17); none = the narrator's own */
  gemini?: string;
  /** one of Paxa Labs' voices by id (owner, 2026-12-20; src/lib/voice/paxa.ts); none = the voice order on ตั้งค่า AI decides */
  paxa?: string;
  style: "story";
  length: "full";
  size?: VideoSize;
  /** "reveal": the crowd grey until everyone is covered (the mockup's default); "color" throughout */
  palette: "reveal" | "color";
  /** the agent's own cartoon, the hero's, and for เรื่องครอบครัว the hero's partner if the agent picked one */
  faces: { narrator: string; hero: string; partner?: string };
  figure?: StoryFigure;
  /** ยังหนุ่ม ไม่ต้องมี: Life Protect's premium at LADDER_AGES, for the hero's sex */
  ladder?: StoryLadder;
  /** ใกล้เกษียณ: บำนาญ 95's premium for a monthly pension, worked out when the clip was ordered */
  pension?: StoryPension;
  /** ประกันสุขภาพ: an iHealthy plan's figures off the sheet, and the numbers the agent typed */
  health?: StoryHealth;
  /** เสาหลักหายไป, ค่าเรียนลูก, ผ่อนบ้าน and ใกล้เกษียณ: the household's own numbers, as the agent typed them */
  home?: StoryHome;
  /** ทุนชีวิต ภาษี มรดก: the numbers the agent typed, each optional, checked by storyMoney (story-money.ts) */
  money?: StoryMoney;
  /** เตือนชำระเบี้ย: the day the premium falls due (YYYY-MM-DD), and how much if the agent said */
  due?: { date: string; amount?: number };
  /** เทศกาล: which one */
  festival?: Festival;
  /** drawn by Remotion, as the switch on /admin/ai said when the clip was asked for (remotion.ts) */
  engine?: "remotion";
  /**
   * มินิมอล (owner, 2026-10-20, lib/story/figure.tsx): whole people drawn flat in place of the faces, on one of
   * three grounds, the hero and the agent as the agent dressed them. None = the hand-drawn faces.
   * อินโฟกราฟิก ("info", owner chose ข 2026-11-01, story-info-motion.tsx): tiles and icons on navy, no
   * people; only ความรู้ประกัน 1 นาที and ตอบข้อโต้แย้ง are drawn in it.
   * สต็อปโมชันกระดาษ ("paper", owner 2026-11-12, mockup https://claude.ai/artifact/3A348EtVD3Td4bvJrgZkbV, 1ก 2ก 3ก):
   * the hand-drawn faces as cut paper on a wooden table, moved 12 poses a second. It took การ์ตูนหน้าคน's
   * place on the form; a row with no art is an older clip, still drawn as it was.
   */
  art?: "minimal" | "info" | "paper" | InfoArt | "line" | "motion";
  ground?: FigureGround;
  cast?: { hero: FigureLook; narrator: FigureLook };
  /** ตั้งค่าส่วนตัว (owner, 2026-11-14; src/lib/pay-prefs.ts): the instalments the agent switched off; absent = none */
  hide?: PayMode[];
}

/**
 * a month's spending and the years the children lean on it ("spend"); a child's age and a year's fees ("school");
 * the home loan still owed and the years left on it ("loan"); a month's spending once retired ("retire")
 */
export type StoryHome =
  | { kind: "spend"; monthly: number; years: number } | { kind: "school"; childAge: number; tuition: number }
  | { kind: "loan"; debt: number; years: number } | { kind: "retire"; monthly: number }
  | { kind: "group"; bill: number; group: number };

/** บำนาญ 95 for ใกล้เกษียณ: who, from what age, and the engine's pension and premium */
export interface StoryPension { sex: "M" | "F"; age: number; annuityAge: number; pay: PensionPay; sumAssured: number; monthlyPension: number; annual: number; payYears: number }

/** บำนาญ 95's premium for the pension asked, or the words for what is wrong */
export function storyPension(v: unknown): StoryPension | string {
  const o = (v ?? {}) as Record<string, unknown>;
  if (o.sex !== "M" && o.sex !== "F") return "เลือกเพศ";
  if (o.pay !== "6" && o.pay !== "untilAnnuity") return "เลือกวิธีชำระเบี้ย";
  const monthly = Number(o.monthly);
  if (!Number.isInteger(monthly) || monthly < 1_000 || monthly > 1_000_000) return "บำนาญต่อเดือน 1,000 – 1,000,000 บาท";
  const p = pensionPremium({ sex: o.sex, age: Number(o.age), annuityAge: Number(o.annuityAge), pay: o.pay, monthly });
  if (typeof p === "string") return p;
  return { sex: o.sex, age: Number(o.age), annuityAge: p.start, pay: o.pay, sumAssured: p.sumAssured, monthlyPension: p.monthlyPension, annual: p.annual, payYears: p.payYears };
}

/** ประกันสุขภาพ: the plan, who, the sheet's figures, and the optional room, bill and group sum the agent typed */
export interface StoryHealth { plan: string; sex: "M" | "F"; age: number; room?: number; bill?: number; group?: number; figures: HealthFigures }

const TYPED: [keyof Pick<StoryHealth, "room" | "bill" | "group">, string][] = [
  ["room", "ค่าห้องต่อคืน 1 – 10,000,000 บาท"], ["bill", "ค่ารักษา 1 – 10,000,000 บาท"], ["group", "วงเงินประกันกลุ่ม 1 – 10,000,000 บาท"],
];

/** the iHealthy figures for the plan asked, with the typed numbers, or the words for what is wrong */
export function storyHealth(v: unknown): StoryHealth | string {
  const o = (v ?? {}) as Record<string, unknown>;
  if (o.sex !== "M" && o.sex !== "F") return "เลือกเพศ";
  const age = Number(o.age);
  if (!Number.isInteger(age) || age < 0 || age > 99) return "ใส่อายุ";
  const figures = healthFigures({ plan: String(o.plan ?? ""), sex: o.sex, age });
  if (typeof figures === "string") return figures;
  const typed: Partial<Record<"room" | "bill" | "group", number>> = {};
  for (const [key, error] of TYPED) {
    const raw = o[key];
    if (raw === undefined || raw === null || raw === "") continue;
    const x = Number(raw);
    if (!Number.isInteger(x) || x < 1 || x > 10_000_000) return error;
    typed[key] = x;
  }
  return { plan: figures.plan, sex: o.sex, age, ...typed, figures };
}

/** the iHealthy plans the company sells at this age, for the form's picker (the rate table stays on the server) */
export function healthPlanChoices(age: number): { code: string; name: string }[] {
  if (!Number.isInteger(age) || age < 0 || age > 99) return [];
  return plansFor(iHealthyTable(), age).map((p) => ({ code: p.code, name: planLabel(p.code) }));
}

/** the form's live look at the health sheet: the plans for this age, and the plan's figures or the words for what is wrong */
export function previewHealth(v: { plan?: string; sex?: string; age?: number }): { plans: { code: string; name: string }[]; figures: { planName: string; annualMax: number; roomPerDay: number } } | { plans: { code: string; name: string }[]; error: string } | { error: string } {
  const plans = healthPlanChoices(Number(v?.age));
  if (!plans.length) return { error: "ใส่อายุ" };
  const h = storyHealth({ plan: v.plan, sex: v.sex, age: v.age });
  if (typeof h === "string") return { plans, error: h };
  return { plans, figures: { planName: h.figures.planName, annualMax: h.figures.annualMax, roomPerDay: h.figures.roomPerDay } };
}

export interface StoryLadder { sex: "M" | "F"; rows: { age: number; annual: number }[] }

export const isStoryInput = (v: { product?: string }): v is StoryVideoInput => v.product === "STORY";

const SUM_STEP = 50_000;

/** A plan's premium for the figure, or the words for what is wrong. */
export function storyFigure(v: { plan?: unknown; variant?: unknown; sex?: unknown; age?: unknown; sumAssured?: unknown }): StoryFigure | string {
  const plan = STORY_PLANS.find((p) => p.code === v.plan);
  if (!plan) return "เลือกแบบประกัน";
  if (!plan.terms.some((t) => t.variant === v.variant)) return "เลือกระยะชำระเบี้ย";
  const variant = v.variant as string;
  if (v.sex !== "M" && v.sex !== "F") return "เลือกเพศ";
  const sex = v.sex;
  const age = Number(v.age);
  const sum = Number(v.sumAssured);
  if (!Number.isInteger(age) || age < 0 || age > 99) return "ใส่อายุให้ถูกต้อง";
  let modes;
  if (plan.code === "ISHIELD") {
    const t = iShieldTable();
    if (!Number.isInteger(sum) || sum < t.saMin || sum > t.saMax || sum % SUM_STEP) {
      return `ทุนประกัน ${t.saMin.toLocaleString("en-US")} – ${t.saMax.toLocaleString("en-US")} บาท ทีละ 50,000`;
    }
    const term = iShieldTerm(t, variant);
    if (!termTakes(t, term, age)) return "แบบนี้ไม่รับอายุนี้ ลองเปลี่ยนอายุหรือระยะชำระเบี้ย";
    modes = iShieldModes(t, term, { sex, age, sumAssured: sum });
  } else {
    if (!Number.isInteger(sum) || sum < 500_000 || sum > 50_000_000 || sum % SUM_STEP) return "ทุนประกัน 500,000 – 50,000,000 บาท ทีละ 50,000";
    const t = lifeProtectTable();
    if (age < t.ageMin || age > t.ageMax) return "แบบนี้ไม่รับอายุนี้";
    modes = lifeProtectModes(t, lifeProtectTerm(t, variant), { sex, age, sumAssured: sum });
  }
  const annual = modes?.find((m) => m.mode === "annual")?.total;
  const monthly = modes?.find((m) => m.mode === "monthly")?.total;
  if (!annual || !monthly) return "แบบนี้คิดราคาไม่ได้ในอายุนี้ ลองเปลี่ยนอายุหรือระยะชำระเบี้ย";
  // the engine counts in satang, rounded down an instalment at a time; the clip says whole baht
  return { plan: plan.code, variant, sex, age, sumAssured: sum, annual: Math.round(annual / 100), monthly: Math.round(monthly / 100) };
}

/** Life Protect's premium at each of LADDER_AGES for one sex, or the words for what is wrong */
export function storyLadder(sex: "M" | "F"): StoryLadder | string {
  const rows: StoryLadder["rows"] = [];
  for (const age of LADDER_AGES) {
    const f = storyFigure({ ...LADDER_PLAN, sex, age });
    if (typeof f === "string") return f;
    rows.push({ age, annual: f.annual });
  }
  return { sex, rows };
}

/** the household's numbers for a topic that takes them, or the words for what is wrong */
export function storyHome(topic: StoryTopicInfo, v: unknown): StoryHome | string {
  const o = (v ?? {}) as Record<string, unknown>;
  const int = (x: unknown, lo: number, hi: number) => {
    const n = Number(x);
    return Number.isInteger(n) && n >= lo && n <= hi ? n : null;
  };
  if (topic.home === "spend") {
    const monthly = int(o.monthly, 1_000, 1_000_000);
    if (monthly === null) return "ค่าใช้จ่ายต่อเดือน 1,000 – 1,000,000 บาท";
    const years = int(o.years, 1, 40);
    if (years === null) return "จำนวนปีที่ลูกยังต้องพึ่ง 1 – 40 ปี";
    return { kind: "spend", monthly, years };
  }
  if (topic.home === "school") {
    const childAge = int(o.childAge, 0, GRADUATE_AGE - 1);
    if (childAge === null) return `อายุลูก 0 – ${GRADUATE_AGE - 1} ปี`;
    const tuition = int(o.tuition, 1_000, 2_000_000);
    if (tuition === null) return "ค่าเรียนต่อปี 1,000 – 2,000,000 บาท";
    return { kind: "school", childAge, tuition };
  }
  if (topic.home === "loan") {
    const debt = int(o.debt, 100_000, 100_000_000);
    if (debt === null) return "ยอดหนี้บ้าน 100,000 – 100,000,000 บาท";
    const years = int(o.years, 1, 40);
    if (years === null) return "ยังต้องผ่อนอีก 1 – 40 ปี";
    return { kind: "loan", debt, years };
  }
  if (topic.home === "retire") {
    const monthly = int(o.monthly, 1_000, 1_000_000);
    if (monthly === null) return "ค่าใช้จ่ายหลังเกษียณต่อเดือน 1,000 – 1,000,000 บาท";
    return { kind: "retire", monthly };
  }
  if (topic.home === "group") {
    const bill = int(o.bill, 1, 10_000_000);
    if (bill === null) return "ค่ารักษา 1 – 10,000,000 บาท";
    const group = int(o.group, 1, 10_000_000);
    if (group === null) return "วงเงินประกันกลุ่ม 1 – 10,000,000 บาท";
    return { kind: "group", bill, group };
  }
  return "เรื่องนี้ไม่ใช้ตัวเลขของบ้าน";
}

/** a face the form offers (the children are drawn in, never picked) */
const pickable = (v: unknown): v is string => typeof v === "string" && FACES.some((f) => f.id === v);

/**
 * What was sent, made into a story clip's input, or the words for what is wrong. A premium is
 * kept only where the topic shows one: a plan's for กองกลาง 48 คน and ทุนประกัน กับ เบี้ย, the
 * ladder (`ladder: true`) for ยังหนุ่ม ไม่ต้องมี, worked out here for the hero's sex.
 */
/** a premium's due day as the agent typed it, or the words for what is wrong */
export function storyDue(v: unknown): { date: string; amount?: number } | string {
  const o = (v ?? {}) as Record<string, unknown>;
  const date = String(o.date ?? "");
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const d = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
  if (!m || !d || d.getUTCDate() !== Number(m[3]) || d.getUTCMonth() !== Number(m[2]) - 1) return "ใส่วันครบกำหนดชำระเบี้ย";
  if (o.amount === undefined || o.amount === null || o.amount === "") return { date };
  const amount = Number(o.amount);
  if (!Number.isInteger(amount) || amount < 1 || amount > 10_000_000) return "ยอดเบี้ย 1 – 10,000,000 บาท";
  return { date, amount };
}

export function checkedStory(
  v: Omit<Partial<StoryVideoInput>, "figure" | "ladder" | "pension" | "health" | "home" | "money" | "due" | "festival"> & { figure?: unknown; ladder?: unknown; pension?: unknown; health?: unknown; home?: unknown; money?: unknown; due?: unknown; festival?: unknown },
  narrator: "F" | "M", voice?: string,
): StoryVideoInput | string {
  const topic = topicOf(String(v.topic ?? ""));
  if (!topic) return "เลือกเรื่อง";
  const narratorFace = pickable(v.faces?.narrator) ? v.faces.narrator : DEFAULT_NARRATOR_FACE;
  const hero = pickable(v.faces?.hero) ? v.faces.hero : DEFAULT_HERO_FACE.F;
  if (hero === narratorFace) return "ตัวเอกกับผู้เล่าใช้หน้าเดียวกันไม่ได้ เลือกหน้าอื่น";
  if (topic.heroSex && faceOf(hero)?.sex !== topic.heroSex) return "เรื่องนี้ตัวเอกเป็นแม่ เลือกหน้าผู้หญิง";
  let partner: string | undefined;
  if ((topic.shelf === "family" || topic.shelf === "life") && v.faces?.partner !== undefined) {
    const p = v.faces.partner;
    if (!pickable(p) || p === hero || p === narratorFace || faceOf(p)?.sex === faceOf(hero)?.sex) return "คู่ชีวิตต้องเป็นหน้าเพศตรงข้ามกับตัวเอก และไม่ซ้ำกับผู้เล่า";
    partner = p;
  }
  let figure: StoryFigure | undefined;
  if (v.figure && topic.figure === "plan") {
    const f = storyFigure(v.figure as Parameters<typeof storyFigure>[0]);
    if (typeof f === "string") return f;
    if (topic.plans && !topic.plans.includes(f.plan)) return `เรื่องนี้ใช้เบี้ยของ ${topic.plans.map(planName).join(" หรือ ")}`;
    figure = f;
  }
  if (topic.figureRequired && !figure) return "ใส่แบบที่ลูกค้าซื้อ";
  let pension: StoryPension | undefined;
  // เก็บเงินไว้ใช้ตอนเกษียณ is told from บำนาญ 95's figures: without a pension to price there is no clip
  if (topic.pensionRequired && !v.pension) return "ใส่บำนาญที่ลูกค้าต้องการ";
  if (v.pension && topic.figure === "pension") {
    const p = storyPension(v.pension);
    if (typeof p === "string") return p;
    pension = p;
  }
  let health: StoryHealth | undefined;
  if (topic.figure === "health") {
    const h = storyHealth(v.health);
    if (typeof h === "string") return h;
    health = h;
  }
  let due: { date: string; amount?: number } | undefined;
  if (topic.ask === "due") {
    const d = storyDue(v.due);
    if (typeof d === "string") return d;
    due = d;
  }
  let festival: Festival | undefined;
  if (topic.ask === "festival") {
    const f = FESTIVALS.find((x) => x.key === v.festival);
    if (!f) return "เลือกเทศกาล";
    festival = f.key;
  }
  let home: StoryHome | undefined;
  if (v.home && topic.home) {
    const h = storyHome(topic, v.home);
    if (typeof h === "string") return h;
    home = h;
  }
  // ทุนชีวิต ภาษี มรดก: what was typed in range is kept, anything else left off (the device then says it in words)
  const money = topic.shelf === "money" ? storyMoney(topic.key, v.money) : undefined;
  let minimal: Pick<StoryVideoInput, "art" | "ground" | "cast"> = {};
  if (v.art === "minimal") {
    const heroLook = checkedLook(v.cast?.hero), narratorLook = checkedLook(v.cast?.narrator);
    if (!heroLook || !narratorLook) return "แต่งตัวละครให้ครบอีกครั้ง";
    // the hero is drawn as dressed, and told as the face's sex says: the two must agree
    if (heroLook.sex !== faceOf(hero)?.sex) return "เพศของตัวละครหลักไม่ตรงกับที่เลือกไว้ เลือกใหม่อีกครั้ง";
    minimal = { art: "minimal", ground: isGround(v.ground) ? v.ground : "lav", cast: { hero: heroLook, narrator: narratorLook } };
  } else if (v.art === "info" && INFO_SHELVES.includes(topic.shelf)) {
    minimal = { art: "info" };
  } else if (infoArt(v.art) && INFO_SHELVES.includes(topic.shelf)) {
    // ปากกาพล็อตเตอร์ (owner, 2026-11-12): อินโฟกราฟิก's scenes drawn line by line by one pen; it took its place on the form.
    // ไวต์บอร์ด นีออน บลูพริ้นท์ (owner, 2026-11-14) are drawn on the same route, and kept on the same shelves
    minimal = { art: v.art };
  } else if (v.art === "line") {
    // การ์ตูนลายเส้น (owner, 2026-11-12): a fourth look beside the three, the dolls drawn in a thick black line on white
    minimal = { art: "line" };
  } else if (v.art === "paper") {
    minimal = { art: "paper" };
  }
  let ladder: StoryLadder | undefined;
  if (v.ladder === true && topic.figure === "ladder") {
    const l = storyLadder(faceOf(hero)?.sex ?? "F");
    if (typeof l === "string") return l;
    ladder = l;
  }
  return {
    product: "STORY", topic: topic.key, narrator, ...(voice ? { voice } : {}), style: "story", length: "full",
    size: sizeOf(v), palette: v.palette === "color" ? "color" : "reveal",
    faces: { narrator: narratorFace, hero, ...(partner ? { partner } : {}) }, ...(figure ? { figure } : {}), ...(ladder ? { ladder } : {}), ...(pension ? { pension } : {}), ...(health ? { health } : {}), ...(home ? { home } : {}),
    ...(money ? { money } : {}), ...(due ? { due } : {}), ...(festival ? { festival } : {}), ...minimal,
  };
}

const n = (v: number) => Math.round(v).toLocaleString("en-US");
/** "1 ล้านบาท" runs together as it is said; a figure in digits keeps its space */
const withBaht = (baht: number) => {
  const s = spokenBaht(baht);
  return s.endsWith("ล้าน") ? `${s}บาท` : `${s} บาท`;
};

/**
 * What befalls the hero, by the plan the figure comes from: a critical-illness plan pays for the
 * illness, a life plan for the family left behind, so the story never claims a payout the plan
 * does not make. Without a figure, the illness.
 */
export function storyEvent(figure?: StoryFigure): { said: string; shown: string; paid: string } {
  return figure?.plan === "LIFEPROTECT"
    ? { said: "จากไปไม่ทันตั้งตัว", shown: "จากไปไม่ทันตั้งตัว", paid: "ไปถึงครอบครัวของ" }
    : figure?.plan === "ISHIELD"
      ? { said: "ป่วยเป็นโรคร้ายแรง", shown: "ป่วยเป็นโรคร้ายแรง", paid: "ไปช่วย" }
      : { said: "ป่วยหนัก", shown: "ป่วยหนัก", paid: "ไปช่วย" };
}

/** the hero as the voice and the screen name them: "คุณนิด", or someone of the crowd */
export const heroName = (customer: string) => (customer ? `คุณ${customer}` : "");

export interface StorySceneScript { key: StorySceneKey; voice: string }

/** The six spoken lines of a story clip, with the narrator's ending: กองกลาง 48 คน, or an episode. */
export function storyScript(input: StoryVideoInput, customer?: string, narrator: "F" | "M" = "F"): StorySceneScript[] {
  if (input.topic !== "pool48") {
    const e = knowEpisode(input, customer, narrator);
    return [...e.scenes.map((s) => ({ key: s.key, voice: s.voice })), { key: "storyContact", voice: e.contactVoice }];
  }
  const name = heroName(cleanCustomerName(customer));
  const ev = storyEvent(input.figure);
  const f = input.figure;
  const paid = f
    ? `เงินในโหล${ev.paid}${name || "คนนั้น"}ทั้งก้อน ${withBaht(f.sumAssured)} ทั้งที่หยอดไปแค่ปีละ ${n(f.annual)} บาท นี่แหละค่ะ หลักของประกัน เฉลี่ยความเสี่ยงกันคนละนิด`
    : `เงินในโหล${ev.paid}${name || "คนนั้น"}ทั้งก้อน ทั้งที่แต่ละคนหยอดไปแค่นิดเดียว นี่แหละค่ะ หลักของประกัน เฉลี่ยความเสี่ยงกันคนละนิด`;
  const lines: StorySceneScript[] = [
    { key: "storyHook", voice: `ลองนับดูนะคะ ที่นี่มี 48 คน ถ้าปีนี้มีคนหนึ่ง${ev.said} คุณคิดว่าจะเป็นใครคะ` },
    { key: "storyPool", voice: "ถ้าทั้ง 48 คนตกลงกัน หยอดเงินคนละนิด ลงโหลใบเดียวกันทุกปี" },
    { key: "storyHit", voice: `วันหนึ่ง คนหนึ่งในนั้น${ev.said}${name ? ` และคนนั้นคือ${name}ค่ะ` : " ไม่มีใครรู้ล่วงหน้าเลยค่ะ"}` },
    { key: "storyHelp", voice: paid },
    { key: "storyAll", voice: `ใครอยู่ในโหล ก็ไม่ต้องรับเรื่องใหญ่คนเดียวค่ะ แล้ว${name || "คุณ"}ล่ะคะ อยู่ในโหลแล้วหรือยัง` },
    { key: "storyContact", voice: `อยากรู้ว่า${name || "คุณ"}ต้องหยอดเท่าไร ทักมาได้เลยนะคะ` },
  ];
  return lines.map((s) => ({ key: s.key, voice: spokenBy(s.voice.replace(/\s+/g, " ").trim(), narrator) }));
}

/** what an episode of ความรู้ประกัน 1 นาที says on a Page, above its tags */
const EPISODE_CAPTION: Record<Exclude<StoryTopic, "pool48">, string[]> = {
  sumvspremium: ["ทุนประกัน กับ เบี้ยประกัน ต่างกันยังไง?", "เบี้ยคือเงินที่เราจ่าย ทุนคือเงินที่บริษัทจ่ายให้เมื่อเกิดเรื่องที่คุ้มครอง"],
  declare: ["ปิดเรื่องสุขภาพไว้นิดเดียว จะเป็นอะไรไหม?", "ตอบใบคำขอให้ตรงความจริง บอกครบวันนี้ เคลมได้วันหน้า"],
  mythclaim: ["“ประกันเคลมยาก” จริงไหม?", "ประกันจ่ายตามเงื่อนไขในกรมธรรม์ รู้เงื่อนไข เคลมก็ง่าย"],
  mythyoung: ["“ยังหนุ่มยังสาว ไม่ต้องมีประกัน” จริงไหม?", "ยิ่งเริ่มเร็ว เบี้ยยิ่งถูก และสมัครง่ายตอนสุขภาพยังดี"],
  mythjinx: ["ซื้อประกัน เหมือนแช่งตัวเองหรือเปล่า?", "ประกันไม่ได้ทำให้เกิดเรื่องร้าย แต่ทำให้คนที่เรารักไม่ต้องลำบาก"],
  fiverisks: ["5 เรื่องใหญ่ ที่ชีวิตต้องเตรียม", "จากไปเร็ว อยู่นานเกิน ป่วยหนัก อุบัติเหตุ ทุพพลภาพ ประกันคือเงินก้อนที่ต้องมีคนได้แน่ ตัวเราเอง หรือคนที่เรารัก"],
  pillar: ["ถ้าวันหนึ่ง เสาหลักของบ้านหายไป?", "รายได้หายไปในวันเดียว แต่ค่าบ้าน ค่าเทอม ค่ากิน ยังอยู่ ประกันชีวิตทำหน้าที่แทนเสาหลัก"],
  mompillar: ["แม่ก็เป็นเสาหลักอีกต้น", "แม่มีทั้งรายได้ และงานดูแลทั้งบ้าน ทุนประกันของแม่จึงควรคิดทั้งสองอย่าง"],
  tuition: ["ลูกยังต้องเรียนอีกกี่ปี ถ้าวันหนึ่งพ่อแม่ไม่อยู่ ใครจ่าย?", "ประกันชีวิตทุนเท่าค่าเรียน ช่วยให้ลูกเรียนจนจบ"],
  prebaby: ["ก่อนมีลูก ต้องเตรียมอะไร?", "ประกันสุขภาพแม่ ประกันชีวิตพ่อแม่ และเงินสำรอง เตรียมก่อน อุ่นใจกว่า"],
  eldercare: ["ถ้าคนที่ดูแลพ่อแม่ ล้มป่วยเสียเอง?", "ประกันโรคร้ายแรงจ่ายเงินก้อนตามเงื่อนไข ใช้รักษาตัว และดูแลพ่อแม่ต่อได้"],
  deliver: ["ขอบคุณที่ไว้วางใจ", "สรุปสิ่งที่ได้จากกรมธรรม์ เบี้ยที่ต้องจ่าย และสิ่งที่ควรรู้"],
  claimish: ["ตรวจเจอโรคร้ายแรง เคลมยังไง?", "ประกันโรคร้ายแรงจ่ายตามระยะของโรค เจอเมื่อไร ทักตัวแทนทันที"],
  remind: ["ใกล้ครบกำหนดชำระเบี้ย", "จ่ายให้ตรงเวลา ความคุ้มครองจะได้ต่อเนื่อง"],
  birthday: ["สุขสันต์วันเกิด", "ขอให้สุขภาพแข็งแรง มีความสุขมาก ๆ"],
  festival: ["", ""],
  thinkfirst: ["“ขอคิดดูก่อน” คิดได้ แต่อย่ารอนานเกินไป", "ระหว่างที่คิด อายุเพิ่มทุกวันเกิด สุขภาพอาจเปลี่ยน เบี้ยก็ขึ้นตามอายุ"],
  groupins: ["มีประกันกลุ่มบริษัทแล้ว พอไหม?", "ประกันกลุ่มผูกกับงาน ลาออก เปลี่ยนงาน หรือเกษียณ ความคุ้มครองก็หายไปด้วย"],
  welfare: ["มีบัตรทอง ประกันสังคมแล้ว พอไหม?", "สิทธิรักษาช่วยค่ารักษา แต่ระหว่างป่วย รายได้อาจหยุด ค่าใช้จ่ายของบ้านไม่หยุดตาม"],
  bank: ["ฝากธนาคาร กับ ทำประกัน ต่างกันยังไง?", "ออมไว้ใช้ ประกันไว้กันเรื่องใหญ่ ควรมีทั้งสองอย่าง"],
  pricey: ["เบี้ยแพง ไม่มีงบ?", "เริ่มเท่าที่จ่ายไหว แบ่งจ่ายรายเดือนได้ เริ่มเล็กดีกว่าไม่เริ่ม"],
  orphan: ["ซื้อประกันไปแล้ว กลัวไม่มีใครดูแล?", "ตัวแทนวันนี้เป็นวิชาชีพ ก่อนซื้อถามให้ครบ แล้วเลือกคนที่จะดูแลเราไปนาน ๆ"],
  firstjob: ["ได้เงินเดือนแรกแล้ว แบ่งไปไหนบ้าง?", "แบ่งให้ตัวเองในอนาคตด้วย เริ่มตอนอายุน้อย เบี้ยถูก สมัครง่าย"],
  wedding: ["แต่งงานแล้ว ต้องเตรียมอะไรเรื่องประกัน?", "ทุนชีวิตของกันและกัน ผู้รับประโยชน์เป็นคู่ชีวิต และประกันสุขภาพของทั้งสองคน"],
  mortgage: ["ผ่อนบ้านอยู่ ถ้าคนผ่อนไม่อยู่ บ้านจะเป็นของใคร?", "ทุนประกันชีวิตอย่างน้อยเท่าหนี้บ้านที่เหลือ บ้านยังเป็นของครอบครัว"],
  selfemployed: ["ฟรีแลนซ์ เจ้าของกิจการ สวัสดิการอยู่ไหน?", "ไม่มีเจ้านาย ก็ไม่มีสวัสดิการ สวัสดิการของเรา เราสร้างเองได้"],
  preretire: ["เกษียณแล้ว เงินพอไหม?", "เงินเดือนหยุดตอนเกษียณ แต่ชีวิตยังไปต่ออีกหลายสิบปี เริ่มเตรียมก่อนวันเกษียณ"],
  lumpsum: ["ประกันสุขภาพ เหมาจ่าย กับ แยกจ่าย ต่างกันยังไง?", "แยกจ่ายคือแต่ละรายการมีเพดานของตัวเอง เหมาจ่ายคือจ่ายตามจริงภายในวงเงินต่อปี ตามเงื่อนไขของแต่ละแผน"],
  roomcost: ["ค่าห้องแพงกว่าที่แผนจ่าย ส่วนต่างใครจ่าย?", "ส่วนที่เกินวงเงินค่าห้อง เราจ่ายเอง ตามเงื่อนไขของแผน เลือกค่าห้องและวงเงินให้พอกับที่ใช้จริง"],
  waiting: ["สมัครประกันสุขภาพวันนี้ คุ้มครองเมื่อไหร่?", "นับช่วงรอจากวันที่กรมธรรม์มีผล ป่วยทั่วไปและบางโรคมีช่วงรอ โรคที่เป็นมาก่อนสมัครปกติไม่คุ้มครอง ตามเงื่อนไข แถลงสุขภาพให้ครบ"],
  agecost: ["ทำประกันสุขภาพตอนอายุน้อย เบี้ยถูกกว่าจริงไหม?", "สมัครตอนสุขภาพดี ยังไม่มีโรคเดิมให้ยกเว้น เบี้ยสุขภาพปรับตามอายุทุกปีที่ต่อสัญญา ช่วงอายุน้อยจึงจ่ายในอัตราที่ต่ำกว่า"],
  ipdopd: ["ผู้ป่วยใน ผู้ป่วยนอก ต่างกันยังไง?", "นอนโรงพยาบาลกับไปหาหมอแล้วกลับบ้าน มีวงเงินคนละส่วน ตามเงื่อนไขของแผน เลือกแผนให้ตรงกับที่ใช้จริง"],
  lifeneed: ["ทุนประกันชีวิต ควรมีเท่าไหร่ถึงพอ?", "รวมหนี้ที่ยังค้าง ค่าใช้จ่ายครอบครัว และค่าเรียนลูก ได้เท่าไหร่ คือทุนชีวิตที่ควรมี และระบุผู้รับประโยชน์ให้ชัด"],
  ciincome: ["ป่วยหนัก รายได้หายไปไหน?", "ระหว่างรักษา รายได้อาจหยุด แต่ค่าใช้จ่ายของบ้านไม่หยุดตาม ประกันโรคร้ายแรงจ่ายเป็นเงินก้อนเมื่อแพทย์วินิจฉัยตามเงื่อนไขกรมธรรม์"],
  retiresave: ["เก็บเงินไว้ใช้ตอนเกษียณ", "เงินเท่าเดิมซื้อได้น้อยลง ส่งทีละปี ได้คืนเป็นบำนาญ"],
  taxback: ["เบี้ยประกันชีวิต ลดหย่อนภาษีได้เท่าไหร่?", "กรมธรรม์ที่มีระยะเวลาคุ้มครอง 10 ปีขึ้นไป นำเบี้ยไปหักลดหย่อนในแบบ ภ.ง.ด. ได้ตามเพดาน ยิ่งฐานภาษีสูง ยิ่งได้คืนมาก"],
};

/** ทุนชีวิต ภาษี มรดก's footnotes (spec): the figures are the agent's own examples; the tax topic's are the law's, to be checked */
const MONEY_FOOT = "*ตัวเลขในคลิปเป็นตัวอย่างจากที่ตัวแทนกรอก";
/** เก็บเงินไว้ใช้ตอนเกษียณ: its figures are the pension table's, not typed (spec 2026-11-15-devices-saving-design.md) */
const RETIRESAVE_FOOT = `ตัวเลขจากตารางผลประโยชน์ ${PENSION_NAME} ตรวจสอบเงื่อนไขก่อนตัดสินใจ`;
/** and says it is an example, whose (the agent's own sex, age and monthly pension, as ใกล้เกษียณ's footnote does), then where the figures are from */
const retiresaveFoot = (p?: StoryPension): string =>
  `*ตัวอย่าง${p ? ` ${p.sex === "M" ? "ชาย" : "หญิง"} ${p.age} ปี บำนาญเดือนละ ${n(p.monthlyPension)} บาท` : ""} ${RETIRESAVE_FOOT}`;
const TAX_CAPTION_FOOT = `*ตามเกณฑ์กรมสรรพากร ${TAX_YEAR} ตรวจสอบเงื่อนไขก่อนใช้สิทธิ`;

const PREMIUM_REAL = "เบี้ยจริงขึ้นกับการพิจารณารับประกันของบริษัท";

/**
 * a ประกันสุขภาพ clip's footnote: its figures (limits, room, waiting days) are the iHealthy sheet's, so it says
 * numbers, not premiums; only agecost shows a premium, and that rider's premium is renewed each year (ruling R11)
 */
function healthFootnote(topic: StoryTopic, plan: string): string {
  const head = `*ตัวเลขในคลิปเป็นตัวอย่างจาก iHealthy ${plan} ความคุ้มครองและเงื่อนไขเป็นไปตามกรมธรรม์`;
  return topic === "agecost" ? `${head} ${PREMIUM_REAL} เบี้ยปีต่ออายุอาจเปลี่ยนแปลง` : head;
}

/** the caption a story clip goes up on a Page with: no customer, no premium of anyone's */
export function storyCaption(input: StoryVideoInput): string {
  if (input.topic === "festival") {
    const g = festivalGreeting(input.festival ?? "newyear");
    return [g.title.filter(Boolean).join(" "), g.wish, "", `#${FESTIVALS.find((f) => f.key === input.festival)?.name ?? "เทศกาล"} #ด้วยความห่วงใย`].join("\n");
  }
  if (input.topic !== "pool48") {
    return [
      // "แบ่งจ่ายรายเดือนได้" goes where the agent hid the monthly instalment
      ...(input.topic === "pricey" && noMonthly(input) ? ["เบี้ยแพง ไม่มีงบ?", "เริ่มเท่าที่จ่ายไหว เริ่มเล็กดีกว่าไม่เริ่ม"] : EPISODE_CAPTION[input.topic]),
      "มีคำถามเรื่องประกัน ทักมาคุยกันได้เลย",
      ...(input.topic === "retiresave" ? ["", retiresaveFoot(input.pension)]
        : topicOf(input.topic)?.shelf === "money" ? ["", MONEY_FOOT, ...(input.topic === "taxback" ? [TAX_CAPTION_FOOT] : [])]
        : input.health ? ["", healthFootnote(input.topic, input.health.figures.planName)]
        : input.figure || input.ladder || input.pension ? ["", `*เบี้ยในคลิปเป็นตัวอย่างจาก ${input.ladder ? "Life Protect" : input.pension ? PENSION_NAME : planName(input.figure!.plan)} ${PREMIUM_REAL}`] : []),
      "",
      { family: "#ครอบครัว #ประกันชีวิต", after: "#ดูแลหลังการขาย #ประกันชีวิต", objection: "#ตอบข้อสงสัย #ประกันชีวิต", life: "#ช่วงชีวิต #ประกันชีวิต", health: "#ความรู้ประกัน #ประกันสุขภาพ", money: "#วางแผนการเงิน #ประกันชีวิต" }[topicOf(input.topic)?.shelf as string] ?? "#ความรู้ประกัน #ประกันชีวิต",
    ].join("\n");
  }
  return [
    "ถ้าใน 48 คน มีคนหนึ่งเจอเรื่องใหญ่ จะเป็นใคร?",
    "ประกันคือการหยอดเงินคนละนิดลงโหลใบเดียวกัน ใครเจอเรื่องใหญ่ เงินในโหลก็ไปช่วยคนนั้น",
    "อยากรู้ว่าคุณต้องหยอดเท่าไร ทักมาคุยกันได้เลย",
    ...(input.figure ? ["", `*เบี้ยในคลิปเป็นตัวอย่างจาก ${planName(input.figure.plan)} เบี้ยจริงขึ้นกับการพิจารณารับประกันของบริษัท`] : []),
    "",
    "#ประกันชีวิต #วางแผนการเงิน",
  ].join("\n");
}
