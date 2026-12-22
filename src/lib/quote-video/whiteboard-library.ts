import type { Product } from "./script";
import type { Shape } from "./stick-plan";

/**
 * คลังรูปไวท์บอร์ด (owner, 2026-12-21: "อยากให้คุณวาดเป็นรูปคนด้วยมันจะได้แบบอินกับผู้เอาประกัน", "อย่าลืมวาดพวก
 * material สิ่งของประกอบด้วยนะ เช่นกระปุกออมสิน รูปธนบัตร หรือว่าทรัพย์สิน", "เป็นคลังรูปทำเป็นระบบคลังรูปดีกว่า").
 *
 * The whiteboard style draws every clip from one library of line-art pictures, drawn once by AI and kept with the
 * renderer (remotion/whiteboard/), so a clip costs no picture. A person picture tells a shot of the storyboard
 * (stick-story.ts Shape); a prop stands beside it when the shot's plan or words call for one. Each picture's
 * strokes are traced once (remotion/whiteboard/strokes/<id>.json) so the hand draws it outline first. Pure.
 */

export type ArtKind = "person" | "prop";

export interface Art {
  id: string;
  kind: ArtKind;
  /** what it shows, for the owner's list */
  th: string;
  /** the storyboard pictures it can tell (people), or stand beside (props) */
  fits: Shape[];
  /** the plans it suits best; none = every plan */
  plans?: Product[];
  /** what the AI is asked to draw, after STYLE */
  prompt: string;
  /** props drawn six to a sheet: the sheet and the cell (0..5, left to right, top to bottom) */
  sheet?: { id: string; cell: number };
}

/** one look for the whole library, so pictures drawn on different days sit together on one board */
export const STYLE =
  "Clean black ink line art for a whiteboard animation, thin even outlines, detailed but simple, " +
  "pure white background, no shading, no grey fill, no colour, no text, no letters, no numbers, no border. " +
  // the first try dressed a Thai man in a pha khao ma and fisherman trousers: the customers are office people
  "Any people wear modern everyday city clothes (shirt or polo, trousers or skirt, shoes), never traditional costume. ";
const PERSON = "A friendly Thai adult drawn full body, natural proportions (not a stick figure, not chibi), ";
/** a props sheet: six things on a 3 by 2 grid with wide white gaps, so each can be cut out alone */
export const SHEET =
  "Six separate objects arranged on a 3 columns by 2 rows grid, each centred in its own cell with wide empty white " +
  "space between cells, nothing touching or overlapping: ";

export const PEOPLE: Art[] = [
  // เปิดเรื่อง
  { id: "think", kind: "person", th: "คนนั่งคิด", fits: ["think", "qa"], prompt: PERSON + "standing, hand on chin, thinking, a small empty thought bubble beside the head." },
  { id: "rain", kind: "person", th: "คนยืนกลางฝน", fits: ["rain"], prompt: PERSON + "standing worried in light rain, rain lines and a small cloud above." },
  { id: "clock", kind: "person", th: "คนมองนาฬิกา", fits: ["clock"], prompt: PERSON + "looking up at a big wall clock beside them, slightly anxious." },
  { id: "phone", kind: "person", th: "คนคุยโทรศัพท์", fits: ["phone"], prompt: PERSON + "talking on a mobile phone with a concerned face." },
  { id: "walk", kind: "person", th: "คนเดินบนถนน", fits: ["walk"], prompt: PERSON + "walking forward on a simple path, side view, carrying a small bag." },
  { id: "dream", kind: "person", th: "คนฝันถึงอนาคต", fits: ["dream"], prompt: PERSON + "smiling, looking up at a large empty dream cloud above." },
  // ครอบครัวและคุ้มครองชีวิต
  { id: "family", kind: "person", th: "พ่อแม่ลูก", fits: ["family"], prompt: "A Thai family of father, mother and a young child standing together smiling, full body, natural proportions." },
  { id: "burden", kind: "person", th: "คนแบกกล่องภาระ", fits: ["burden"], prompt: PERSON + "struggling to carry a tall stack of plain boxes in both arms." },
  { id: "house", kind: "person", th: "บ้านกับเจ้าของบ้าน", fits: ["house"], prompt: PERSON + "standing proudly in front of a small two-storey house." },
  { id: "umbrella", kind: "person", th: "คนกางร่มให้ครอบครัว", fits: ["umbrella"], prompt: "A Thai father holding a large umbrella over his wife and child, full body, natural proportions." },
  { id: "hug", kind: "person", th: "คนกอดกัน", fits: ["hug"], prompt: "An adult Thai child hugging an elderly parent warmly, full body, natural proportions." },
  // สุขภาพ
  { id: "hospital", kind: "person", th: "คนนอนเตียงโรงพยาบาล", fits: ["hospital"], prompt: PERSON + "lying in a hospital bed with a drip stand beside, a nurse checking on them." },
  { id: "shield", kind: "person", th: "คนยืนหลังโล่ป้องกัน", fits: ["shield"], prompt: PERSON + "standing confidently behind a large blank shield, small arrows bouncing off it." },
  // ออมเงินและเกษียณ
  { id: "savings", kind: "person", th: "คนเดินเก็บเหรียญตามอายุ", fits: ["savings", "jar"], prompt: PERSON + "dropping a coin into a large glass jar half full of coins." },
  { id: "road", kind: "person", th: "คนเดินถนนจนแก่", fits: ["road"], prompt: "The same Thai person shown three times walking left to right, young adult, middle aged, then elderly with a cane, full body." },
  { id: "bench", kind: "person", th: "คนนั่งรับบำนาญ", fits: ["bench"], prompt: "A happy elderly Thai person sitting on a park bench holding an envelope of banknotes, full body." },
  { id: "tree", kind: "person", th: "ต้นไม้เงินโต", fits: ["tree"], prompt: PERSON + "watering a small tree whose leaves are coins." },
  { id: "mountain", kind: "person", th: "คนปีนภูเขาถึงยอด", fits: ["mountain", "stairs"], prompt: PERSON + "standing on top of a small mountain with a flag, arms raised." },
  { id: "calendar", kind: "person", th: "คนกับปฏิทิน", fits: ["calendar"], prompt: PERSON + "pointing at a large blank wall calendar grid." },
  // อื่น ๆ
  { id: "team", kind: "person", th: "ทีมพนักงาน", fits: ["team"], prompt: "Five Thai office workers standing in a row smiling, full body, natural proportions." },
  { id: "talk", kind: "person", th: "คนพูดมีกล่องข้อความ", fits: ["talk", "list", "steps"], prompt: PERSON + "explaining with one hand raised, an empty speech bubble beside." },
  { id: "answer", kind: "person", th: "คนถามแล้วได้คำตอบ", fits: ["qa"], prompt: PERSON + "with a light bulb above the head, happy realisation." },
  { id: "desk", kind: "person", th: "คนนั่งโต๊ะทำงาน", fits: ["desk"], prompt: PERSON + "sitting at a desk with a laptop and papers." },
  { id: "contact", kind: "person", th: "คนโบกมือข้างนามบัตร", fits: ["contact"], prompt: PERSON + "smiling and waving, a blank business card floating beside." },
  { id: "advisor", kind: "person", th: "ตัวแทนอธิบายให้ลูกค้า", fits: ["talk", "list", "bars"], prompt: "A Thai insurance advisor explaining a document to a seated customer at a small table, full body, natural proportions." },
  { id: "graduate", kind: "person", th: "พ่อแม่ส่งลูกเรียนจบ", fits: ["dream", "family"], plans: ["GSAVING", "TWELVEPL", "LIFETREASURE", "EASYPROTECT"], prompt: "Thai parents proudly standing beside their child in a graduation gown and cap, full body." },
  { id: "tax", kind: "person", th: "คนยื่นภาษีลดหย่อน", fits: ["desk", "list"], plans: ["PENSION", "GSAVING", "TWELVEPL", "LIFETREASURE", "LEGACY"], prompt: PERSON + "at a desk happily filling in a paper form with a calculator beside." },
  // โรคร้ายแรง (owner, 2026-12-21: "ไอชิลคุณไม่วาดเพิ่มเลยมันอาจจะมีหมวดที่เป็นโรคร้ายแรงอะ")
  ...([
    { id: "ci-diagnosis", th: "หมอแจ้งผลตรวจ", fits: ["phone", "think", "qa", "hospital"], prompt: "A Thai doctor in a white coat gently explaining test results to a worried seated patient, full body, natural proportions." },
    { id: "ci-treatment", th: "คนไข้รับการรักษา", fits: ["hospital", "stairs"], prompt: PERSON + "sitting in a treatment chair receiving an IV drip, a nurse beside, calm." },
    { id: "ci-recovered", th: "หายแล้วกลับบ้านกับครอบครัว", fits: ["hug", "family", "dream"], prompt: "A recovered Thai patient walking out of a hospital door hugged by their spouse and child, full body, natural proportions." },
    { id: "ci-bill", th: "กังวลกับบิลค่ารักษา", fits: ["burden", "hospital", "rain"], prompt: PERSON + "shocked, holding a very long paper medical bill that trails to the floor." },
    { id: "ci-lump", th: "ได้เงินก้อนตอนป่วย", fits: ["shield", "hospital", "savings"], prompt: PERSON + "sitting up in a hospital bed smiling, receiving a large envelope of money from an advisor." },
    { id: "ci-scan", th: "หมอตรวจสแกน", fits: ["hospital", "list", "stairs"], prompt: "A Thai doctor looking at a scan on a lightbox while a patient lies on a scanner bed, full body, natural proportions." },
  ] as const).map((a): Art => ({ ...a, fits: [...a.fits], kind: "person", plans: ["ISHIELD", "CI123", "CANCER", "LEGACY", "IHEALTHY"] })),
];

/** the props, six to a sheet (SHEET); cut apart once drawn */
const SHEETS: { id: string; items: { id: string; th: string; what: string; fits: Shape[] }[] }[] = [
  { id: "money", items: [
    { id: "piggy", th: "กระปุกออมสิน", what: "a piggy bank", fits: ["savings", "jar", "tree"] },
    { id: "notes", th: "ธนบัตร", what: "a fanned stack of banknotes", fits: ["bench", "savings", "bars"] },
    { id: "coins", th: "กองเหรียญ", what: "a tall pile of coins", fits: ["savings", "jar", "bars"] },
    { id: "moneybag", th: "ถุงเงิน", what: "a tied money sack", fits: ["savings", "bench", "family"] },
    { id: "gold", th: "ทองคำแท่ง", what: "three stacked gold bars", fits: ["savings", "mountain"] },
    { id: "calculator", th: "เครื่องคิดเลข", what: "a desk calculator", fits: ["list", "desk", "bars"] },
  ] },
  { id: "assets", items: [
    { id: "home", th: "บ้าน", what: "a small house", fits: ["house", "family", "dream"] },
    { id: "car", th: "รถยนต์", what: "a family car, side view", fits: ["dream", "burden"] },
    { id: "deed", th: "โฉนดที่ดิน", what: "a rolled land title document with a seal", fits: ["family", "list"] },
    { id: "policy", th: "เล่มกรมธรรม์", what: "a closed policy booklet with a shield emblem", fits: ["shield", "list", "contact"] },
    { id: "gift", th: "กล่องของขวัญ", what: "a gift box with a ribbon", fits: ["hug", "family"] },
    { id: "suitcase", th: "กระเป๋าเดินทาง", what: "a travel suitcase with a sun hat on it", fits: ["bench", "dream", "walk"] },
  ] },
  { id: "care", items: [
    { id: "bill", th: "บิลโรงพยาบาล", what: "a long paper receipt", fits: ["hospital", "burden"] },
    { id: "medicine", th: "ยากับหูฟังหมอ", what: "a medicine bottle beside a stethoscope", fits: ["hospital", "shield"] },
    { id: "ambulance", th: "รถพยาบาล", what: "an ambulance, side view", fits: ["hospital", "phone", "rain"] },
    { id: "cap", th: "หมวกรับปริญญา", what: "a graduation cap with a diploma scroll", fits: ["dream", "family"] },
    { id: "taxform", th: "ใบลดหย่อนภาษี", what: "a paper form on a clipboard", fits: ["desk", "list"] },
    { id: "hourglass", th: "นาฬิกาทราย", what: "an hourglass", fits: ["clock", "calendar", "road"] },
  ] },
];

export const PROPS: Art[] = SHEETS.flatMap((s) => s.items.map((it, cell): Art => ({
  id: it.id, kind: "prop", th: it.th, fits: it.fits, prompt: it.what, sheet: { id: s.id, cell },
})));

export const LIBRARY: Art[] = [...PEOPLE, ...PROPS];

/** the storyboard pictures in the owner's words, for ใช้กับฉาก on /admin/whiteboard */
export const SHAPE_TH: Partial<Record<Shape, string>> = {
  think: "คิด/คำถามเปิด", rain: "ฝนตก/เรื่องไม่คาดฝัน", clock: "เวลา", phone: "โทรศัพท์/ข่าวร้าย", walk: "เดินทาง", dream: "ความฝัน/อนาคต",
  family: "ครอบครัว", burden: "ภาระ/หนี้", house: "บ้าน", umbrella: "ปกป้อง", hug: "ความรัก/ดูแล",
  hospital: "โรงพยาบาล", shield: "คุ้มครอง",
  savings: "ออมเงิน", jar: "เบี้ยที่จ่าย", road: "เส้นทางอายุ", bench: "เกษียณ/รับบำนาญ", tree: "เงินงอกเงย", mountain: "เป้าหมาย", stairs: "ขั้น/ระดับ", calendar: "ระยะเวลา",
  team: "ทีม/บริษัท", talk: "อธิบาย", qa: "ถาม-ตอบ", desk: "เอกสาร/ภาษี", list: "รายการ", steps: "ทางเลือก", bars: "เทียบตัวเลข", contact: "ติดต่อตัวแทน",
};

/** what to ask the AI for: one picture per person, one sheet per six props */
export function drawList(): { id: string; prompt: string }[] {
  return [
    ...PEOPLE.map((a) => ({ id: a.id, prompt: STYLE + a.prompt })),
    ...SHEETS.map((s) => ({ id: `sheet-${s.id}`, prompt: STYLE + SHEET + s.items.map((it, i) => `${i + 1}. ${it.what}`).join("; ") + "." })),
  ];
}

/** a seeded pick, so a redraw of a clip draws the same pictures */
function pickOf<T>(xs: T[], seed: number): T | undefined {
  return xs.length ? xs[Math.abs(Math.floor(seed)) % xs.length] : undefined;
}

/**
 * The pictures a shot draws: the person that tells its storyboard picture (a plan's own first), and up to one prop
 * beside it. A picture no person tells (a chart, a table) draws no person: the renderer draws it in code.
 */
export function artFor(shape: Shape, product: Product, seed: number, have: Set<string> = new Set(LIBRARY.map((a) => a.id))): { person?: Art; prop?: Art } {
  const ok = (a: Art) => have.has(a.id) && a.fits.includes(shape);
  const people = PEOPLE.filter(ok);
  const own = people.filter((a) => a.plans?.includes(product));
  const general = people.filter((a) => !a.plans);
  const person = pickOf(own.length && seed % 3 === 0 ? own : general.length ? general : own, seed);
  const prop = pickOf(PROPS.filter(ok), seed * 7 + 3);
  return { ...(person ? { person } : {}), ...(prop ? { prop } : {}) };
}
