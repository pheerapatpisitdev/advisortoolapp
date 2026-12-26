import type { CardArt } from "./art";

/**
 * ติ๊กโจทย์: what a manager ticks about the one person in front of them, and the presentation those ticks make
 * (owner, 2026-12-26: "ทำเป็นพรีเซนต์สำหรับผู้จัดการเอาไปนั่งคุยกับ…คนนั้นได้").
 *
 * The words come from the owner's own recruiting slides where they had them. Three things hold on every page: no
 * income is promised, persistency is never mentioned (only that a renewal pays when the customer pays), and what
 * a claim pays is always the policy's to say. A nickname is all that is ever kept of the person, inside the
 * manager's own presentation; there is no list of them anywhere (the full list is UnitOS's).
 */

export type QuestionId = "job" | "pay" | "time" | "good" | "mind" | "want" | "fear";
export type Answers = Record<QuestionId, string[]>;
export interface Brief { nick: string; a: Answers }

export interface Option { id: string; label: string; note?: string }
export interface Question { id: QuestionId; ask: string; short: string; /** how many may be ticked */ max: number; options: Option[] }

export const NICK_MAX = 20;

export const QUESTIONS: readonly Question[] = [
  { id: "job", ask: "ตอนนี้เขาทำอะไรอยู่", short: "อาชีพ", max: 1, options: [
    { id: "salary", label: "พนักงานเงินเดือน", note: "มีงานประจำ" }, { id: "free", label: "ฟรีแลนซ์", note: "รับงานเอง เวลาไม่แน่นอน" },
    { id: "biz", label: "เจ้าของกิจการ", note: "มีลูกค้าและคนรู้จัก" }, { id: "new", label: "เพิ่งเริ่มทำงาน", note: "เรียนจบใหม่ หรือกำลังหางาน" },
  ] },
  { id: "pay", ask: "รายได้ตอนนี้เดือนละเท่าไร", short: "รายได้", max: 1, options: [
    { id: "a", label: "ไม่เกิน 30,000" }, { id: "b", label: "30,000–50,000" }, { id: "c", label: "50,000–100,000" }, { id: "d", label: "มากกว่า 100,000" },
  ] },
  { id: "time", ask: "เขามีเวลาว่างแค่ไหน", short: "เวลาว่าง", max: 1, options: [
    { id: "eve", label: "หลังเลิกงาน", note: "วันละ 1–2 ชั่วโมง" }, { id: "wkd", label: "เสาร์อาทิตย์", note: "วันธรรมดาไม่ว่าง" },
    { id: "flex", label: "จัดเวลาเองได้", note: "นัดได้เกือบทุกวัน" }, { id: "full", label: "พร้อมทำเต็มเวลา" },
  ] },
  { id: "good", ask: "เขามีจุดแข็งอะไร", short: "จุดแข็ง", max: 3, options: [
    { id: "talk", label: "คุยเก่ง" }, { id: "know", label: "รู้จักคนเยอะ" }, { id: "sold", label: "เคยขายของ" },
    { id: "care", label: "ใส่ใจดูแลคน" }, { id: "num", label: "เก่งตัวเลข" }, { id: "post", label: "ทำคอนเทนต์เป็น" },
  ] },
  { id: "mind", ask: "เขามองเรื่องประกันอย่างไร", short: "มุมมองต่อประกัน", max: 1, options: [
    { id: "25", label: "25%", note: "ยังไม่ค่อยเชื่อ" }, { id: "50", label: "50%", note: "เฉย ๆ" },
    { id: "75", label: "75%", note: "เห็นว่าจำเป็น" }, { id: "100", label: "100%", note: "เชื่อมาก และมีประกันแล้ว" },
  ] },
  { id: "want", ask: "ความสำเร็จของเขาเป็นแบบไหน", short: "ความสำเร็จที่อยากได้", max: 3, options: [
    { id: "money", label: "รายได้เพิ่ม" }, { id: "passive", label: "รายได้ต่อเนื่อง" }, { id: "time", label: "มีเวลาให้ชีวิต" }, { id: "boss", label: "เป็นเจ้าของธุรกิจ" },
    { id: "grow", label: "เติบโตเร็ว เป็นผู้บริหาร" }, { id: "trip", label: "ได้ท่องเที่ยว" }, { id: "heir", label: "ส่งต่อธุรกิจให้ลูกหลาน" }, { id: "help", label: "งานที่มีคุณค่าต่อสังคม" },
  ] },
  { id: "fear", ask: "เขากังวลเรื่องอะไร", short: "เรื่องที่กังวล", max: 3, options: [
    { id: "sell", label: "ขายไม่เป็น" }, { id: "sure", label: "รายได้ไม่แน่นอน" }, { id: "busy", label: "ไม่มีเวลา" },
    { id: "know", label: "ไม่รู้จะเริ่มคุยกับใคร" }, { id: "home", label: "คนที่บ้านไม่เห็นด้วย" }, { id: "none", label: "ยังไม่มีเรื่องกังวล" },
  ] },
];

const questionOf = (id: QuestionId) => QUESTIONS.find((q) => q.id === id)!;
export const labelOf = (q: QuestionId, v: string): string => questionOf(q).options.find((o) => o.id === v)?.label ?? "";
export const saidOf = (b: Brief, q: QuestionId): string => b.a[q].map((v) => labelOf(q, v)).join(", ");

/** the picture on an answer's card; "know" is a strength in one question and a worry in another */
export const artOf = (q: QuestionId, v: string): CardArt => (q === "fear" && v === "know" ? "know_" : v) as CardArt;

/** one press on a card: a single answer replaces, several add up to the most, and "none" stands alone */
export function tick(q: Question, now: string[], v: string): string[] {
  if (q.max === 1) return [v];
  if (now.includes(v)) return now.filter((x) => x !== v);
  if (v === "none") return ["none"];
  const rest = now.filter((x) => x !== "none");
  return rest.length < q.max ? [...rest, v] : now;
}

const oneLine = (v: unknown, max: number) => (typeof v === "string" ? [...v.replace(/[\p{Cc}\s]+/gu, " ").trim()].slice(0, max).join("") : "");

/** whatever a browser or the database gave, made a brief every page can be drawn from; null when a question has no answer */
export function cleanBrief(raw: unknown): Brief | null {
  const r = raw as { nick?: unknown; a?: Record<string, unknown> } | null;
  if (!r || typeof r !== "object" || !r.a || typeof r.a !== "object") return null;
  const a = {} as Answers;
  for (const q of QUESTIONS) {
    const given = r.a[q.id];
    let mine: string[] = [];
    for (const v of Array.isArray(given) ? given : []) if (q.options.some((o) => o.id === v) && !mine.includes(v)) mine = tick(q, mine, v);
    if (!mine.length) return null;
    a[q.id] = mine;
  }
  return { nick: oneLine(r.nick, NICK_MAX), a };
}

/** what the presentation is called in the manager's own list */
export const nameOf = (b: Brief): string => (b.nick ? `คุณ${b.nick}` : saidOf(b, "job"));
export const youOf = (b: Brief): string => (b.nick ? `คุณ${b.nick}` : "คุณ");

// ---- เรื่องของฉัน: written once by the manager, shown in every presentation of theirs ----
export type StoryKey = "was" | "why" | "proud";
export type Story = Record<StoryKey, string>;
export const STORY_MAX = 120;
export const EMPTY_STORY: Story = { was: "", why: "", proud: "" };
export const STORY_PARTS: readonly { key: StoryKey; label: string; hint: string }[] = [
  { key: "was", label: "ก่อนมาทำอาชีพนี้", hint: "เช่น เป็นพนักงานบริษัท ไม่เคยขายอะไรมาก่อน" },
  { key: "why", label: "ทำไมถึงตัดสินใจ", hint: "เช่น คนที่บ้านป่วย และเราไม่ได้เตรียมอะไรไว้" },
  { key: "proud", label: "คนที่ช่วยไว้ แล้วภูมิใจที่สุด", hint: "เล่าโดยไม่ต้องใส่ชื่อลูกค้า" },
];
export function cleanStory(raw: unknown): Story {
  const r = (raw ?? {}) as Partial<Record<StoryKey, unknown>>;
  return { was: oneLine(r.was, STORY_MAX), why: oneLine(r.why, STORY_MAX), proud: oneLine(r.proud, STORY_MAX) };
}
export const hasStory = (s: Story): boolean => STORY_PARTS.some((p) => s[p.key]);

// ---- the pages ----
export type PageKey =
  | "cover" | "story" | "help" | "claim" | "mind" | "work" | "good" | "want" | "goal" | "homes"
  | "fear" | "crew" | "versus" | "path" | "firm" | "license" | "next";
export interface Page {
  key: PageKey;
  title: string;
  /** which answer put it there, for the manager */
  why: string;
  art: CardArt;
  /** to get the other person talking: on the manager's list, never on the big screen */
  ask: string;
}

const COVER: Record<string, string> = {
  salary: "ต่อยอดจากงานที่คุณทำได้ดี", free: "ทำงานที่ไหนก็ได้ เมื่อไรก็ได้", biz: "ต่อยอดจากกิจการที่คุณสร้างมา", new: "อนาคต อยู่ในมือคุณ",
};

/**
 * The presentation the ticks make. `money` is false while the year has no figures (./store.ts): the page with an
 * income on it is left out, rather than put up closed in front of the person being talked to.
 */
export function pagesOf(b: Brief, { story, money }: { story: boolean; money: boolean }): Page[] {
  const you = youOf(b);
  const { job, want, mind } = b.a;
  const said = (q: QuestionId) => `${questionOf(q).short}: ${saidOf(b, q)}`;
  const wants = (v: string) => `อยากได้: ${labelOf("want", v)}`;
  const worried = b.a.fear.filter((f) => f !== "none");
  const VALUE = "คุณค่าของอาชีพ";
  const ALL = "มีทุกชุด";
  const pages: (Page | false)[] = [
    { key: "cover", title: COVER[job[0]], why: [b.nick && `ชื่อเล่น: ${b.nick}`, said("job")].filter(Boolean).join(" · "), art: artOf("job", job[0]), ask: "ช่วงนี้งานเป็นอย่างไรบ้าง" },
    story && { key: "story", title: "เรื่องของฉัน", why: "ผู้จัดการกรอกไว้ครั้งเดียว", art: "me", ask: "เคยเปลี่ยนงานเพราะเรื่องที่บ้านไหม" },
    { key: "help", title: "อาชีพที่ได้ช่วยคน ในวันที่เขาต้องการที่สุด", why: VALUE, art: "sick", ask: "คนใกล้ตัวเคยป่วยหนักไหม ตอนนั้นใครช่วย" },
    { key: "claim", title: "ช่วยหนึ่งคน คือช่วยทั้งบ้าน", why: VALUE, art: "c3", ask: "ถ้าเป็นคนที่เขาโทรหาในวันนั้น จะรู้สึกอย่างไร" },
    Number(mind[0]) > 50 && { key: "mind", title: "คนไทยอีกมากยังรอคนช่วยดูแล", why: said("mind"), art: artOf("mind", mind[0]), ask: "คิดว่าทำไมคนไทยยังมีประกันน้อย" },
    { key: "work", title: "งานของเรา คืออะไร", why: ALL, art: "w1", ask: "คิดว่าตัวแทนวัน ๆ ทำอะไรบ้าง" },
    { key: "good", title: `สิ่งที่${you}มีอยู่แล้ว`, why: said("good"), art: artOf("good", b.a.good[0]), ask: "เพื่อนชอบขอให้ช่วยเรื่องอะไร" },
    { key: "want", title: `สิ่งที่${you}อยากได้ มีอะไรรองรับบ้าง`, why: `อยากได้: ${saidOf(b, "want")}`, art: artOf("want", want[0]), ask: "อีก 3 ปี อยากเห็นตัวเองเป็นแบบไหน" },
    money && { key: "goal", title: "ถ้าอยากมีรายได้เพิ่ม", why: said("pay"), art: "money", ask: "ถ้ามีรายได้เพิ่ม จะเอาไปทำอะไรก่อน" },
    { key: "homes", title: money ? "เบื้องหลังตัวเลข คือครอบครัวที่คุณดูแล" : "เบื้องหลังงาน คือครอบครัวที่คุณดูแล", why: VALUE, art: "help", ask: "อยากช่วยครอบครัวไหนเป็นบ้านแรก" },
    worried.length > 0 && { key: "fear", title: `เรื่องที่${you}อาจกังวล`, why: `กังวล: ${saidOf(b, "fear")}`, art: artOf("fear", worried[0]), ask: "ถ้าเริ่มวันนี้ กลัวอะไรที่สุด" },
    { key: "crew", title: `มีใครช่วย${you}บ้าง`, why: ALL, art: "t1", ask: "เวลาเริ่มอะไรใหม่ อยากให้ใครช่วยแบบไหน" },
    want.includes("boss") && { key: "versus", title: "เทียบกับธุรกิจทั่วไป", why: wants("boss"), art: "biz", ask: "ถ้าเปิดธุรกิจเอง ห่วงเรื่องอะไร" },
    want.includes("grow") && { key: "path", title: "เส้นทางเติบโต", why: wants("grow"), art: "grow", ask: "ชอบทำงานคนเดียว หรือชอบพาคนอื่นโต" },
    { key: "firm", title: "ทำไมต้องกรุงไทย-แอกซ่า", why: ALL, art: "w3", ask: "เวลาเลือกบริษัท ดูที่อะไรก่อน" },
    { key: "license", title: "เริ่มต้นอย่างไร", why: ALL, art: "new", ask: "มีเวลาอ่านหนังสือช่วงไหน" },
    { key: "next", title: "ก้าวต่อไป", why: said("time"), art: "w4", ask: "อยากลองมาดูงานจริงวันไหน" },
  ];
  return pages.filter((p): p is Page => !!p);
}

// ---- what the pages say ----
interface Told { art: CardArt; title: string; text: string }

export const HELP: readonly Told[] = [
  { art: "sick", title: "วันที่ป่วยหนัก", text: "มีเงินช่วยค่ารักษา ที่แพงขึ้นทุกปี" },
  { art: "lost", title: "วันที่เสาหลักจากไป", text: "หนี้สินไม่ตกเป็นภาระของคนข้างหลัง" },
  { art: "shock", title: "วันที่เกิดเรื่องไม่คาดคิด", text: "ครอบครัวยังมีเงินไว้ตั้งหลัก" },
  { art: "old", title: "วันที่เลิกทำงาน", text: "มีเงินใช้ ไม่ต้องรอลูกหลาน" },
];
export const HELP_FOOT = "ตามความคุ้มครองที่ลูกค้าเลือกไว้";

export const CLAIM: readonly Told[] = [
  { art: "c1", title: "วันแรก", text: "คุณช่วยครอบครัวหนึ่ง วางแผนความคุ้มครองไว้" },
  { art: "c2", title: "วันที่เขาป่วย", text: "เขาโทรหาคุณ คุณช่วยดูแลเรื่องเคลม" },
  { art: "c3", title: "วันที่ได้กลับบ้าน", text: "เขากลับไปอยู่กับลูก โดยมีเงินช่วยค่ารักษา" },
];
export const CLAIM_FOOT = "เรื่องสมมติ การจ่ายเคลมเป็นไปตามเงื่อนไขของกรมธรรม์";

export const CREW: readonly Told[] = [
  { art: "t1", title: "ผู้จัดการ", text: "ช่วยวางแผนงาน และไปพบลูกค้าด้วยกันช่วงแรก" },
  { art: "t2", title: "โค้ช", text: "ทบทวนงานทุกสัปดาห์ เสริมจุดเด่น แก้จุดที่ติด" },
  { art: "t3", title: "หลักสูตรอบรม", text: "ความรู้ประกัน ทักษะการขาย และการดูแลหลังขาย" },
];

export const WORK: readonly { art: CardArt; text: string }[] = [
  { art: "w1", text: "สร้างความสัมพันธ์" }, { art: "w2", text: "หาความต้องการและเป้าหมายการเงิน" }, { art: "w3", text: "เสนอแผนที่เหมาะสม" },
  { art: "w4", text: "ดูแลบริการให้ดี" }, { art: "w5", text: "ทบทวนแผนให้ทุกปี" },
];

export const GAINED = ["เป็นคนที่เขาไว้ใจ และโทรหาในวันสำคัญ", "ได้เห็นกับตาว่า งานของเราช่วยใครไว้", "ได้ความรู้การเงิน มาดูแลบ้านตัวเองด้วย"];

/** policies for every 100 people, from the owner's slides */
export const LANDS: readonly { name: string; policies: number }[] = [
  { name: "ไทย", policies: 37 }, { name: "มาเลเซีย", policies: 40 }, { name: "เกาหลีใต้", policies: 170 }, { name: "สิงคโปร์", policies: 267 }, { name: "ญี่ปุ่น", policies: 322 },
];

const GOOD: Record<string, string> = {
  talk: "ชวนคุยและฟังให้รู้ว่าเขากังวลเรื่องอะไร", know: "มีคนให้เริ่มคุยด้วย โดยไม่ต้องเริ่มจากคนแปลกหน้า", sold: "คุ้นกับการตอบคำถามและดูแลลูกค้าแล้ว",
  care: "งานนี้ดูแลกันยาว ตั้งแต่วันแรกจนถึงวันเคลม", num: "อธิบายเบี้ยและความคุ้มครองให้เข้าใจง่าย", post: "ให้ความรู้ผ่านโพสต์ แล้วให้คนที่สนใจทักมา",
};
const WANT: Record<string, string> = {
  money: "มีค่าคอมจากงานขาย และโบนัสตามผลงาน", passive: "มีค่าคอมจากเบี้ยปีต่อ เมื่อลูกค้าจ่ายเบี้ยต่อ", time: "จัดเวลางานเอง ให้มีเวลากับครอบครัวและคนที่รัก",
  boss: "ไม่ต้องหาทำเลหรือซื้อของมาขาย ทำพาร์ทไทม์หรือเต็มเวลาก็ได้", grow: "โตจากตัวแทนเป็นผู้จัดการ จนถึงผู้อำนวยการ", trip: "มีรางวัลท่องเที่ยว เมื่อทำได้ตามเงื่อนไข",
  heir: "สร้างทีมและธุรกิจ แล้วส่งต่อให้คนในครอบครัวได้", help: "ช่วยให้คนไทยมีความคุ้มครองชีวิตและสุขภาพ",
};
const FEAR: Record<string, string> = {
  sell: "อบรมตั้งแต่ความรู้แบบประกัน ทักษะการขาย จนถึงการพิจารณารับประกัน", sure: "รายได้ขึ้นกับผลงานจริง จึงเริ่มแบบพาร์ทไทม์ได้ และมีค่าคอมปีต่อเมื่อลูกค้าจ่ายเบี้ยต่อ",
  busy: "ทำพาร์ทไทม์ได้ และเลือกเวลาเรียนรู้งานให้เข้ากับงานประจำ", know: "เริ่มจากสร้างความสัมพันธ์กับคนใกล้ตัว ทีมช่วยวางแผนว่าจะคุยกับใครต่อ", home: "ชวนคนที่บ้านมาฟังด้วยกันได้ ถามได้ทุกเรื่องก่อนตัดสินใจ",
};
const TOLD = { good: GOOD, want: WANT, fear: FEAR };
/** what the page answers to each thing ticked, in the order it was ticked */
export const toldOf = (b: Brief, q: keyof typeof TOLD): Told[] =>
  b.a[q].filter((v) => v !== "none").map((v) => ({ art: artOf(q, v), title: labelOf(q, v), text: TOLD[q][v] }));

export const VERSUS: readonly [what: string, shop: string, agent: string][] = [
  ["เงินทุน", "ค่าทำเล สินค้า ลูกจ้าง", "ค่าสอบและค่าทำสัญญา"],
  ["ลูกค้า", "เฉพาะกลุ่มที่ใช้สินค้านั้น", "ตั้งแต่เด็กเล็กถึงวัยเกษียณ"],
  ["เวลา", "ต้องอยู่ดูแลร้านและระบบ", "พาร์ทไทม์หรือเต็มเวลา"],
  ["ความเสี่ยง", "ขาดทุนจากเงินที่ลงไป", "รายได้ไม่แน่นอน ต้องมีวินัย"],
];
export const RANKS = ["ตัวแทน", "เตรียมผู้จัดการ", "ผู้จัดการ", "ผู้อำนวยการ", "ผู้อำนวยการบริหาร"];

export const FIRM = {
  about: "เกิดจากธนาคารกรุงไทยร่วมกับกลุ่มแอกซ่า ดูแลคนไทยมาตั้งแต่ปี 2540",
  size: [["50 ประเทศ", "ที่กลุ่มแอกซ่าดำเนินธุรกิจ"], ["95 ล้านราย", "ลูกค้าของกลุ่มแอกซ่าทั่วโลก"]],
  tools: [["AdvisorZone", "ช่วยงานขาย"], ["My Wealth+", "ช่วยเสนอ Unit Linked"], ["Emma", "ผู้ช่วยดิจิทัล"], ["iPro", "ดูแลหลังการขาย"]],
} as const;

export const KNOW_FIRST = [
  "รายได้ขึ้นกับผลงานของแต่ละคน",
  "ค่าสมัครสอบ 200 บาท ค่าทำสัญญา 300 บาท หรืออบรมพร้อมสอบกับ TII 1,800 บาท",
  "ผู้สมัครต้องบรรลุนิติภาวะและมีภูมิลำเนาในไทย",
];

const LEARN: Record<string, string> = {
  eve: "เริ่มเรียนรู้งานหลังเลิกงาน วันละ 1–2 ชั่วโมง", wkd: "เริ่มเรียนรู้งานวันเสาร์อาทิตย์", flex: "นัดเรียนรู้งานกับทีมในวันที่สะดวก", full: "วางตารางเรียนรู้งานกับทีมทั้งสัปดาห์",
};
export const nextSteps = (b: Brief): string[] => ["มาดูงานจริงด้วยกัน 1 วัน ก่อนตัดสินใจ", "ถามเรื่องที่ยังสงสัยให้ครบ", LEARN[b.a.time[0]]];

// ---- the page with an income on it ----
export const GOALS = { min: 5_000, max: 100_000, step: 5_000 } as const;
/** where the wish for more starts, by what they earn now; they move it themselves on the page */
const START_GOAL: Record<string, number> = { a: 10_000, b: 15_000, c: 30_000, d: 50_000 };
export const startGoal = (b: Brief): number => START_GOAL[b.a.pay[0]];
