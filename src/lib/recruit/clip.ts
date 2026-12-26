import { hasStory, labelOf, youOf, type Brief, type Story, type StoryKey } from "./ticks";

/**
 * คลิปของคนที่คุยด้วย (owner, 2026-12-26, mockup https://claude.ai/artifact/78NaPgDJK1AahUcSkrfrFU): eight angles on
 * the work, each five pages, drawn on a whiteboard or written on an iPad. What a page says and what is drawn on it
 * are both here, so the script the manager reads on the page is the one the clip speaks.
 *
 * Every clip opens by greeting the person and praising the work they do now (owner: never belittle it); no figure of
 * an income is said or drawn, and renewals pay only "ถ้าลูกค้าทำต่อ". A woman's clip has no man alone in it.
 */

export type AngleId = "grow" | "build" | "help" | "comm" | "day" | "faq" | "start" | "me";
/** คนในภาพ; "n" ไม่ระบุ: groups, or a man and a woman together */
export type Who = "w" | "m" | "n";
export type ClipLook = "board" | "pad";

export const WHO: readonly { id: Who; label: string }[] = [{ id: "w", label: "ผู้หญิง" }, { id: "m", label: "ผู้ชาย" }, { id: "n", label: "ไม่ระบุ" }];
export const CLIP_LOOKS: readonly { id: ClipLook; label: string }[] = [{ id: "board", label: "ไวท์บอร์ด" }, { id: "pad", label: "เขียนบน iPad" }];

/** `at`: the page the angle shows itself by */
export const ANGLES: readonly { id: AngleId; name: string; note: string; at: number }[] = [
  { id: "grow", name: "เส้นทางเติบโต", note: "บันได 5 ขั้น จากตัวแทนถึงผู้อำนวยการบริหาร", at: 1 },
  { id: "build", name: "ต่อยอดจากงานเดิม", note: "ความเก่งที่มีอยู่ ใช้ต่อได้", at: 0 },
  { id: "help", name: "วันที่ได้ช่วยคน", note: "ตั้งแต่วันรู้จักลูกค้า จนวันที่เขาได้กลับบ้าน", at: 0 },
  { id: "comm", name: "ค่าคอมมาจากไหน", note: "เล่าวิธีคิด ไม่มีตัวเลขในคลิป", at: 1 },
  { id: "day", name: "หนึ่งวันของตัวแทน", note: "ตั้งแต่เช้าถึงเย็น ทำอะไรบ้าง", at: 1 },
  { id: "faq", name: "ตอบข้อสงสัย", note: "ถามแทนเขา แล้วตอบทีละข้อ", at: 0 },
  { id: "start", name: "เริ่มทีละขั้น", note: "4 ขั้นแรก และใครช่วยขั้นไหน", at: 1 },
  { id: "me", name: "เรื่องของผู้จัดการ", note: "จากที่กรอกไว้ในเรื่องของฉัน", at: 0 },
];
export const angleOf = (id: unknown) => ANGLES.find((a) => a.id === id);
export const isWho = (v: unknown): v is Who => WHO.some((w) => w.id === v);
export const isLook = (v: unknown): v is ClipLook => CLIP_LOOKS.some((l) => l.id === v);

/** the angle that fits what was ticked: what they want most first, then what holds them back */
export function suits(b: Brief): AngleId {
  const { want, fear, good, mind } = b.a;
  if (want.includes("grow")) return "grow";
  if (want.includes("help")) return "help";
  if (want.includes("money") || want.includes("passive")) return "comm";
  if (fear.includes("sell") || Number(mind[0]) <= 50) return "faq";
  if (fear.includes("busy")) return "build";
  if (good.includes("care")) return "help";
  if (fear.includes("know")) return "start";
  return "day";
}

// ---- what is drawn ----
export interface SceneItem { big: string; sub?: string }
export interface ClipScene {
  /** the title's lines */
  t: string[];
  /** the clip's first page: its title is in the red pen */
  opens?: true;
  art?: string;
  items?: SceneItem[];
  foot?: string;
  /** the last page: the manager's name, phone and LINE */
  contact?: true;
  stairs?: string[];
  years?: string[];
  list?: [tag: string, text: string][];
  /** the manager's own words, on as many lines as they take */
  tale?: string;
}
/** `say`: the page's line in the phrases the drawing follows: the first before anything, then one for each thing drawn */
export interface ClipPage { say: string[]; scene: ClipScene }

type Job = "salary" | "free" | "biz" | "new";
const STAIRS = ["ตัวแทน", "เตรียมผู้จัดการ", "ผู้จัดการ", "ผู้อำนวยการ", "ผู้อำนวยการบริหาร"];

/** praise for the work they do now, one for each answer of อาชีพ (owner approved, 2026-12-26) */
const PRAISE: Record<Job, (you: string) => string> = {
  salary: (you) => `งานที่${you}ทำอยู่ ต้องใช้ทั้งความรับผิดชอบ และวินัยทุกวัน น่านับถือมากเลยค่ะ`,
  free: (you) => `งานของ${you} ต้องเก่งในงานตัวเอง และรักษาคำพูดกับลูกค้าทุกคน น่าชื่นชมมากเลยค่ะ`,
  biz: (you) => `${you}สร้างกิจการด้วยมือตัวเอง ต้องทั้งเก่งและอดทน น่านับถือมากเลยค่ะ`,
  new: (you) => `${you}กล้าเริ่มสิ่งใหม่และพร้อมเรียนรู้ น่าชื่นชมมากเลยค่ะ`,
};
/** an office worker's, worded for the angle it opens */
const OFFICE: Partial<Record<AngleId, (you: string) => string>> = {
  build: (you) => `งานที่${you}ทำอยู่ ต้องใช้ทั้งความรับผิดชอบ และวินัยทุกวัน คนที่ทำได้ น่านับถือมากเลยค่ะ`,
  help: (you) => `งานที่${you}ทำอยู่ มีคนไว้ใจและพึ่งพาทุกวัน น่านับถือมากเลยค่ะ`,
  comm: () => "งานที่ทำอยู่ต้องใช้วินัยมาก น่านับถือเลยค่ะ",
  day: (you) => `คนที่รับผิดชอบงานได้ดีทุกวันแบบ${you} น่าชื่นชมมากเลยค่ะ`,
  faq: (you) => `${you}ดูแลงานของตัวเองได้ดีมาก`,
  start: (you) => `ความรับผิดชอบที่${you}มีอยู่แล้ว เป็นพื้นฐานที่ดีมากเลยค่ะ`,
  me: (you) => `เห็น${you}ตั้งใจทำงานมาตลอด ชื่นชมจริงๆ ค่ะ`,
};

const OPENING: Record<Job, { t: (you: string) => string[]; item: SceneItem; art: Record<Who, string> }> = {
  salary: { t: (you) => [`งานที่${you}ทำ`, "น่านับถือ"], item: { sub: "ทำได้ดีทุกวัน", big: "รับผิดชอบ มีวินัย" }, art: { w: "w-desk", m: "desk", n: "team" } },
  free: { t: (you) => [`ฝีมือของ${you}`, "น่าชื่นชม"], item: { big: "เก่ง และรักษาคำพูด" }, art: { w: "w-free", m: "m-free", n: "team" } },
  biz: { t: () => ["กิจการที่คุณสร้างมา", "น่านับถือ"], item: { big: "ทั้งเก่งและอดทน" }, art: { w: "w-shop", m: "m-shop", n: "team" } },
  new: { t: () => ["กล้าเริ่มสิ่งใหม่", "น่าชื่นชม"], item: { big: "พร้อมเรียนรู้" }, art: { w: "w-new", m: "m-new", n: "team" } },
};
/** what they do now, kept: the words differ by what it is, and "เพิ่งเริ่มทำงาน" may have no job to keep */
const KEEP: Record<Job, { say: string; board: string; ask: string; no: string; noBoard: string }> = {
  salary: { say: "แล้วก็ทำคู่กับงานที่ทำอยู่ได้", board: "ทำคู่กับงานที่ทำอยู่ได้", ask: "ต้องออกจากงานไหม", no: "ไม่ต้องค่ะ เริ่มทำคู่กับงานที่รักอยู่ได้เลย", noBoard: "ไม่ต้อง ทำคู่กันได้" },
  free: { say: "แล้วก็ทำคู่กับงานที่ทำอยู่ได้", board: "ทำคู่กับงานที่ทำอยู่ได้", ask: "ต้องหยุดรับงานไหม", no: "ไม่ต้องค่ะ เริ่มทำคู่กับงานที่รักอยู่ได้เลย", noBoard: "ไม่ต้อง ทำคู่กันได้" },
  biz: { say: "แล้วก็ทำคู่กับกิจการที่ทำอยู่ได้", board: "ทำคู่กับกิจการที่ทำอยู่ได้", ask: "ต้องเลิกกิจการไหม", no: "ไม่ต้องค่ะ เริ่มทำคู่กับกิจการที่รักอยู่ได้เลย", noBoard: "ไม่ต้อง ทำคู่กันได้" },
  new: { say: "แล้วก็เลือกเวลาเรียนรู้ที่สะดวกได้", board: "เลือกเวลาเรียนรู้ได้", ask: "ต้องมีประสบการณ์ไหม", no: "ไม่ต้องค่ะ เริ่มเรียนรู้ไปพร้อมกับทีมได้เลย", noBoard: "ไม่ต้อง เรียนรู้กับทีม" },
};

const DAY_FOOT = "ตัวอย่างหนึ่งวัน แต่ละคนจัดเวลาต่างกัน";
const by = <T,>(who: Who, w: T, m: T, n: T): T => (who === "w" ? w : who === "m" ? m : n);
const CONTACT = (who: Who) => by(who, "w-contact", "contact", "visit");
const last = (title: string, art: string, ...say: string[]): ClipPage => ({ say, scene: { t: [title], art, contact: true } });
/** "คุยเก่ง" / "ทั้งคุยเก่ง แล้วก็ใส่ใจดูแลคน": the strengths as ticked, one phrase each */
function strengths(you: string, words: string[]): string[] {
  if (words.length === 1) return [`${you}${words[0]}`];
  return words.map((w, i) => (!i ? `ทั้ง${w}` : i === words.length - 1 ? `แล้วก็${w}` : w));
}

const END = /[.!?…]+$/;
const said = (story: Story, k: StoryKey) => story[k].trim().replace(END, "").trim();

/** the angle's pages for this one person; เรื่องของผู้จัดการ has only the parts the manager filled in, and none when nothing is */
export function clipPages(angle: AngleId, b: Brief, story: Story, who: Who): ClipPage[] {
  return pagesOf(angle, b, story, who).map((p, i) => (i ? p : { ...p, scene: { ...p.scene, opens: true } }));
}
function pagesOf(angle: AngleId, b: Brief, story: Story, who: Who): ClipPage[] {
  const you = youOf(b), job = b.a.job[0] as Job, office = job === "salary";
  const hello = b.nick ? `สวัสดีค่ะ ${you}` : "สวัสดีค่ะ";
  const praise = (office && OFFICE[angle]) || PRAISE[job];
  const open = `${hello} ${praise(you)}`;
  const o = OPENING[job], opening: ClipScene = { t: o.t(you), art: o.art[who], items: [o.item] };
  const keep = KEEP[job];
  switch (angle) {
    case "grow": return [
      { say: [hello, praise(you)], scene: opening },
      { say: ["งานนี้ มีเส้นทางเติบโตเป็นขั้นๆ ค่ะ", "เริ่มจากเป็นตัวแทน", "แล้วเตรียมตัวเป็นผู้จัดการ", "ขึ้นเป็นผู้จัดการ", "ผู้อำนวยการ", "จนถึงผู้อำนวยการบริหาร"],
        scene: { t: ["เส้นทางเติบโต"], ...(who === "n" ? {} : { art: who === "w" ? "w-answer" : "answer" }), stairs: STAIRS } },
      { say: ["ช่วงแรก เราดูแลลูกค้าของตัวเอง", "โดยมีผู้จัดการไปด้วยกัน"], scene: { t: ["เริ่มจากดูแลลูกค้า"], art: "visit", items: [{ big: "ผู้จัดการไปด้วยกัน" }] } },
      { say: ["พอพร้อมแล้ว ก็ได้พาคนอื่นเติบโต", "แต่ละขั้น เลื่อนตามเกณฑ์และผลงานค่ะ"], scene: { t: ["แล้วพาคนอื่นโต"], art: "team", items: [{ big: "เลื่อนตามเกณฑ์และผลงาน" }] } },
      last("มาดูงานจริง 1 วัน", CONTACT(who), "ลองมาดูงานจริงด้วยกัน สักหนึ่งวันก่อนนะคะ สนใจ ทักมาคุยกันได้เลยค่ะ"),
    ];
    case "build": {
      const good = b.a.good.map((g) => labelOf("good", g)), sold = b.a.good.includes("sold");
      return [
        { say: [hello, praise(you)], scene: opening },
        { say: ["วันนี้อยากเล่าถึงงานตัวแทนประกันชีวิต เราได้อยู่ข้างๆ คน ในวันที่เขาต้องการที่สุด", "วันที่ป่วยหนัก เขามีเงินช่วยค่ารักษา"],
          scene: { t: ["งานที่ได้ช่วยคน"], art: "claim", items: [{ sub: "วันที่ป่วยหนัก", big: "มีเงินช่วยค่ารักษา" }], foot: "ตามความคุ้มครองที่ลูกค้าเลือกไว้" } },
        { say: [`สิ่งที่${you}ทำได้ดีอยู่แล้ว ใช้กับงานนี้ได้เลยค่ะ`, ...strengths(you, good)], scene: { t: [`สิ่งที่${you}ทำได้ดี`], art: "advisor", items: good.map((big) => ({ big })) } },
        { say: [sold ? "เคยขายมาแล้ว ยิ่งเริ่มได้เลยค่ะ" : "ถึงยังไม่เคยขายมาก่อน ก็เริ่มได้ค่ะ", "มีอบรมให้ตั้งแต่พื้นฐาน", keep.say],
          scene: { t: [sold ? "เริ่มได้เลย" : "ไม่เคยขาย ก็เริ่มได้"], art: "class", items: [{ big: "มีอบรมตั้งแต่พื้นฐาน" }, { big: keep.board }] } },
        last("มาดูงานจริง 1 วัน", CONTACT(who), "ลองมาดูงานจริงด้วยกัน สักหนึ่งวันก่อนนะคะ"),
      ];
    }
    case "help": return [
      { say: [`${open} วันนี้อยากเล่าถึงงานที่ได้ดูแลคน${office ? "เหมือนกัน" : ""}`, "เริ่มจากวันแรก ที่เราช่วยลูกค้าวางแผนไว้"], scene: { t: ["วันแรกที่ได้รู้จักกัน"], art: "visit", items: [{ big: "ช่วยวางแผนไว้ให้" }] } },
      { say: ["แล้ววันหนึ่ง เขาไม่สบาย", "คนที่เขานึกถึงและโทรหา ก็คือเรา"], scene: { t: ["วันที่เขาไม่สบาย"], art: by(who, "w-phone", "phone", "coach"), items: [{ big: "เขาโทรหาคุณก่อนใคร" }] } },
      { say: ["เราช่วยดูเรื่องเอกสาร", "และมีเงินช่วยค่ารักษา ตามแผนที่เขาเลือกไว้"], scene: { t: ["วันที่ต้องรักษา"], art: "claim", items: [{ sub: "ช่วยเรื่องเอกสาร", big: "มีเงินช่วยค่ารักษา" }], foot: "ตามเงื่อนไขของกรมธรรม์" } },
      { say: ["วันที่เขาได้กลับบ้าน ไปอยู่กับลูก", "เรารู้เลยว่า งานนี้มีความหมายแค่ไหน"], scene: { t: ["วันที่ได้กลับบ้าน"], art: "ci-recovered", items: [{ sub: "คุณมีส่วนในวันนี้", big: "ได้กลับไปอยู่กับลูก" }] } },
      last("มาดูงานจริง 1 วัน", CONTACT(who), "ลองมาดูงานจริงด้วยกันสักวันนะคะ สนใจ ทักมาคุยกันได้เลยค่ะ"),
    ];
    case "comm": return [
      { say: [open, "วันนี้ขอเล่าว่า ค่าคอมของตัวแทน มาจากการดูแลลูกค้าอย่างไร"], scene: { t: ["ค่าคอมมาจากไหน"], art: "advisor", items: [{ big: "มาจากการดูแลลูกค้า" }] } },
      { say: ["สมมติเราดูแลลูกค้าหนึ่งคนนะคะ", "ปีแรก เราได้ค่าคอมปีแรก", "ปีที่สองและปีที่สาม", "ถ้าลูกค้าทำต่อ เราก็ได้ค่าคอมปีต่อ"],
        scene: { t: ["ลูกค้า 1 คน"], years: ["ค่าคอมปีแรก", "ค่าคอมปีต่อ", "ค่าคอมปีต่อ"], foot: "ความสูงเป็นภาพประกอบ ไม่ใช่สัดส่วนจริง" } },
      { say: ["ถ้าทำได้ตามเกณฑ์ ก็มีโบนัสด้วย", "ทั้งโบนัสรายไตรมาส", "และโบนัสสิ้นปี"], scene: { t: ["ทำได้ตามเกณฑ์"], art: by(who, "w-calendar", "calendar", "calculator"), items: [{ big: "โบนัสรายไตรมาส" }, { big: "โบนัสสิ้นปี" }] } },
      { say: ["ดูแลลูกค้าได้มากขึ้น ก็มีโอกาสเติบโตขึ้น", "แต่รายได้ ขึ้นกับผลงานของแต่ละคนนะคะ"], scene: { t: ["ค่อยๆ เติบโต"], art: by(who, "w-tree", "tree", "coach"), items: [{ big: "ขึ้นกับผลงานของแต่ละคน" }] } },
      last("มาดูตัวเลขด้วยกัน", "team", "อยากเห็นตัวเลขจริง มานั่งคุยกันได้ค่ะ"),
    ];
    case "day": return [
      { say: [`${open} วันนี้ขอพาไปดูว่า หนึ่งวันของตัวแทน ทำอะไรบ้าง`], scene: { t: ["วันหนึ่ง ทำอะไรบ้าง"], art: by(who, "w-walk", "walk", "team") } },
      { say: ["ตอนเช้า วางแผนงานกับทีม", "ช่วงสาย ไปฟังเรื่องที่ลูกค้ากังวล", "ตอนบ่าย ช่วยเรื่องเอกสารและเคลม", "ตกเย็น ก็กลับไปหาครอบครัว"],
        scene: { t: ["หนึ่งวันของตัวแทน"], list: [["เช้า", "วางแผนงานกับทีม"], ["สาย", "ฟังเรื่องที่ลูกค้ากังวล"], ["บ่าย", "ช่วยเรื่องเอกสารและเคลม"], ["เย็น", "กลับไปหาครอบครัว"]], foot: DAY_FOOT } },
      { say: ["งานหลักของเราคือการฟังค่ะ", "ฟังให้เข้าใจก่อน แล้วค่อยแนะนำ"], scene: { t: ["งานหลักคือการฟัง"], art: "advisor", items: [{ big: "ฟังก่อน แล้วค่อยแนะนำ" }] } },
      job === "new"
        ? { say: ["แต่ละคนจัดเวลาเองได้", "จะค่อยๆ เริ่มทีละนิดก่อนก็ได้ค่ะ"], scene: { t: ["จัดเวลาเองได้"], art: "family", items: [{ big: "ค่อยๆ เริ่มก็ได้" }] } }
        : { say: ["แต่ละคนจัดเวลาเองได้", "จะเริ่มจากช่วงหลังเลิกงานก่อนก็ได้ค่ะ"], scene: { t: ["จัดเวลาเองได้"], art: "family", items: [{ big: "เริ่มหลังเลิกงานก็ได้" }] } },
      last("มาลองอยู่ด้วยกัน 1 วัน", "visit", "อยากเห็นของจริง มาลองอยู่ด้วยกันสักวันนะคะ ทักมาได้เลยค่ะ"),
    ];
    case "faq": return [
      { say: [`${open} จะเริ่มอะไรใหม่ ก็ย่อมอยากรู้ให้ชัดก่อน วันนี้รวมเรื่องที่คนมักถามมาให้ค่ะ`], scene: { t: ["เรื่องที่คนมักถาม", "ก่อนเริ่ม"], art: by(who, "w-think", "think", "coach") } },
      { say: ["ไม่เคยขาย ทำได้ไหม", "ได้ค่ะ มีอบรมให้ตั้งแต่พื้นฐาน"], scene: { t: ["ไม่เคยขาย ทำได้ไหม"], art: "class", items: [{ big: "ได้ มีอบรมตั้งแต่พื้นฐาน" }] } },
      { say: [keep.ask, keep.no], scene: { t: [keep.ask], art: job === "salary" ? by(who, "w-desk", "desk", "home") : who === "n" ? "team" : o.art[who], items: [{ big: keep.noBoard }] } },
      { say: ["ต้องสอบอะไรไหม", "ต้องสอบใบอนุญาตตัวแทนก่อนค่ะ ทีมจะช่วยเตรียมตัวให้"], scene: { t: ["ต้องสอบอะไรไหม"], art: by(who, "w-form", "tax", "licence"), items: [{ sub: "ทีมช่วยเตรียมตัว", big: "สอบใบอนุญาตตัวแทน" }] } },
      last("ถามเพิ่มได้ทุกเรื่อง", CONTACT(who), "ยังมีเรื่องไหนอยากรู้อีก ถามได้ทุกเรื่องเลยนะคะ"),
    ];
    case "start": return [
      { say: [`${open} ถ้าอยากเริ่มงานนี้ ${you}ไม่ต้องเริ่มคนเดียว`], scene: { t: ["เริ่มต้น", "ไม่ต้องทำคนเดียว"], art: "team" } },
      { say: ["ขั้นแรก มาดูงานจริงหนึ่งวัน", "ขั้นที่สอง อบรมและสอบใบอนุญาต", "ขั้นที่สาม ไปพบลูกค้ากับผู้จัดการ", "ขั้นที่สี่ ได้ดูแลลูกค้าคนแรกของตัวเอง"],
        scene: { t: ["เริ่มทีละขั้น"], list: [["1", "มาดูงานจริง 1 วัน"], ["2", "อบรมและสอบใบอนุญาต"], ["3", "พบลูกค้ากับผู้จัดการ"], ["4", "ดูแลลูกค้าคนแรก"]] } },
      { say: ["ทุกขั้นมีคนช่วยค่ะ", "ผู้จัดการช่วยวางแผน", "และมีโค้ชช่วยทบทวนงาน"], scene: { t: ["มีคนช่วยทุกขั้น"], art: "coach", items: [{ big: "ผู้จัดการวางแผนให้" }, { big: "โค้ชช่วยทบทวนงาน" }] } },
      job === "new"
        ? { say: ["ไม่ต้องรีบ", "เลือกเวลาที่สะดวกได้เลยค่ะ"], scene: { t: ["เริ่มตามจังหวะตัวเอง"], art: by(who, "w-calendar", "calendar", "licence"), items: [{ big: "เลือกเวลาที่สะดวก" }] } }
        : { say: ["ทำคู่กับงานเดิมได้", "เลือกเวลาที่สะดวกได้เลยค่ะ"], scene: { t: ["ทำคู่กับงานเดิมได้"], art: by(who, "w-calendar", "calendar", "licence"), items: [{ big: "เลือกเวลาที่สะดวก" }] } },
      last("เริ่มขั้นที่ 1 ด้วยกัน", CONTACT(who), "มาเริ่มขั้นแรกด้วยกันนะคะ ทักมานัดวันได้เลยค่ะ"),
    ];
    case "me": {
      if (!hasStory(story)) return [];
      const was = said(story, "was"), why = said(story, "why"), proud = said(story, "proud");
      const intro = `${open} วันนี้ขอเล่าเรื่องของตัวเองบ้าง`;
      const parts: (ClipPage | false)[] = [
        !!was && { say: ["ก่อนหน้านี้", `${was} งานนั้นสอนอะไรให้เยอะมาก`], scene: { t: ["ก่อนหน้านี้"], art: "team", tale: was } },
        !!why && { say: ["จนวันหนึ่ง", `${why} เลยได้รู้ว่า การมีคนช่วยวางแผนให้ สำคัญแค่ไหน`], scene: { t: ["วันที่ทำให้คิดได้"], art: "hospital", tale: why } },
        !!proud && { say: ["ยังจำคนแรกที่ได้ช่วยได้ดีเลยค่ะ", proud], scene: { t: ["คนแรกที่ได้ช่วย"], art: "hug", tale: proud } },
        { say: [`วันนี้ อยากชวน${you}มาทำงานนี้ด้วยกัน`, `เพราะเชื่อว่า${you}ดูแลคนได้ดี`], scene: { t: ["วันนี้"], art: "coach", items: [{ big: `อยากชวน${you}มาด้วยกัน` }] } },
        last("มาฟังเรื่องเต็มๆ", "visit", "ถ้าอยากฟังเรื่องเต็มๆ นัดคุยกันนะคะ"),
      ];
      const [first, ...rest] = parts.filter((p): p is ClipPage => !!p);
      return [{ ...first, say: [`${intro} ${first.say[0]}`, ...first.say.slice(1)] }, ...rest];
    }
  }
}

// ---- the pictures the page shows before a clip is made ----
/**
 * A page as the example picture of it: "คุณ" in the nickname's place and two strengths, whoever it is for, so one
 * drawing serves everyone. The clip itself has the person's own.
 */
export function previewScenes(angle: AngleId, job: string, who: Who): ClipScene[] {
  const b: Brief = { nick: "", a: { job: [job], pay: ["a"], time: ["eve"], good: ["talk", "care"], mind: ["75"], want: ["money"], fear: ["none"] } };
  return clipPages(angle, b, { was: "งานที่เคยทำก่อนหน้านี้", why: "เรื่องที่ทำให้ตัดสินใจ", proud: "คนที่ช่วยไว้ แล้วภูมิใจที่สุด" }, who).map((p) => p.scene);
}
/** the picture's file name comes from what is drawn on it, so a changed page can never show an old picture */
export function previewName(scene: ClipScene): string {
  let a = 0x811c9dc5, b = 5381;
  for (const c of new TextEncoder().encode(JSON.stringify(scene))) { a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b, 33) + c; }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}
export const previewPath = (look: ClipLook, scene: ClipScene): string => `/recruit/clip/${look}/${previewName(scene)}.webp`;
