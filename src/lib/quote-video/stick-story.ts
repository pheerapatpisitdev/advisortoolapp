import type { Audience } from "./brief";
import type { Product, SceneKey } from "./script";
import { FORBIDDEN } from "./brief";
import { spokenFigures, type SpokenFigure } from "./classic-fill";
import { isAmount, shapeOf, type Shape } from "./stick-plan";
import { TABLE_SHAPES, type TableShape } from "./stick-table";

/**
 * แอนิเมชันแบบใหม่ told as a fresh story every clip (owner, 2026-12-18: "ทุกครั้งที่กดสร้างวิดีโอเนี่ยให้เอไอช่วยร่าง
 * Story ขึ้นมาใหม่หมดเลย แต่ยังอยู่ในเคล้าโครงของสูตรแบบประกันเดิม", "อยากได้แอนิเมชันแบบหลากหลายแต่ยังอยู่ในคอนเซปต์เดิม
 * ธีมเดิม แต่อยากให้มีการใส่ซีนมากกว่านี้", "ให้ดูเป็น Story").
 *
 * Each voice scene is cut into one to three shots at word boundaries; a storyboard (stick-director.ts asks a small
 * model, else a seeded random pick) says, for each shot, which picture tells it, where it happens, how the camera
 * moves and a short chapter line, and who the figure lives with throughout. The voice, its figures and the plan's
 * own scenes stay as they are: a shot can only draw figures the voice says in its own words, and a chapter line holds
 * no digit. The storyboard is kept with the clip (VideoInput.stickStory), so a redraw tells the same story. Pure.
 */

export type Place = "none" | "home" | "city" | "hospital" | "office" | "park" | "beach" | "night" | "rain" | "road" | "cafe" | "school" | "hills";
export const PLACES: Place[] = ["none", "home", "city", "hospital", "office", "park", "beach", "night", "rain", "road", "cafe", "school", "hills"];
/** the places a story wanders through: out and about more than at home (owner, 2026-12-18: not always a stage or a room) */
export const WANDER: Place[] = ["city", "park", "beach", "night", "road", "cafe", "school", "hills", "home", "rain"];
/** a place under open sky, where the stage light is turned down */
export const OUTDOORS: Place[] = ["city", "park", "beach", "night", "rain", "road", "school", "hills"];
export type Camera = "still" | "push" | "pull" | "panL" | "panR";
export const CAMERAS: Camera[] = ["still", "push", "pull", "panL", "panR"];
/** who the figure lives the story with */
export type Cast = "family" | "partner" | "kid" | "parents" | "team";
export const CASTS: Cast[] = ["family", "partner", "kid", "parents", "team"];

export interface StoryShot {
  /** the scene's word the shot starts on */
  k: number;
  shape: Shape;
  place: Place;
  camera: Camera;
  /** drawn facing the other way */
  flip?: boolean;
  /** a few words over the stage, like a chapter's title; never a figure */
  caption?: string;
}
export interface StickStory {
  v: 1;
  /** the story in a line, for whoever reads the clip's record; never drawn */
  premise: string;
  cast: Cast;
  /** one list of shots per voice scene, in the script's order */
  scenes: StoryShot[][];
}

/** the pictures that need figures to draw, and how many */
const NEEDS: Partial<Record<Shape, number>> = { bars: 2, stairs: 2, steps: 2, scale: 2, list: 1 };
/** a picture that walks the road of age, so needs a person's age */
const ON_ROAD: Shape[] = ["savings", "road", "bench"];
/** pictures with words drawn into them: never turned around */
const HAS_TEXT: Shape[] = ["burden", "bars", "stairs", "steps", "list", "contact", "scale", "calendar", ...TABLE_SHAPES];
/** a picture with words over it holds the camera still */
const still = (s: Shape) => s === "list" || s === "contact" || TABLE_SHAPES.includes(s as TableShape);
export const flips = (s: Shape) => !HAS_TEXT.includes(s);

/** what opens a clip while its question is asked */
export const OPENINGS: Shape[] = ["think", "rain", "clock", "phone", "walk", "dream"];

const LIFE: Shape[] = ["family", "burden", "house", "umbrella", "hug", "dream", "walk"];
const HEALTH: Shape[] = ["hospital", "phone", "shield", "umbrella", "hug", "walk", "dream"];
const SAVE: Shape[] = ["savings", "road", "tree", "jar", "mountain", "calendar", "clock", "dream"];
const THEME: Record<Product, Shape[]> = {
  LIFEPROTECT: [...LIFE, "savings", "tree", "road"],
  PLB: [...LIFE, "calendar", "clock"],
  LEGACY: [...LIFE, "hospital", "phone"],
  EASYPROTECT: [...LIFE, "savings", "tree", "calendar"],
  LIFETREASURE: [...LIFE, "tree", "mountain", "savings"],
  TWELVEPL: [...SAVE, "family", "house", "hug"],
  ISHIELD: [...HEALTH, "savings", "stairs"],
  IHEALTHY: [...HEALTH, "desk"],
  CI123: [...HEALTH, "mountain"],
  CANCER: [...HEALTH, "family"],
  PENSION: [...SAVE, "bench", "house", "hug"],
  GSAVING: [...SAVE, "house"],
  PA: ["shield", "umbrella", "walk", "hospital", "phone", "desk", "hug"],
  GROUP: ["team", "desk", "hospital", "shield", "umbrella", "walk"],
};
/** what the plan's own scene is about, whatever the plan */
const BY_KEY: Partial<Record<SceneKey, Shape[]>> = {
  price: ["jar", "calendar", "scale", "tree", "list", "walk"],
  value: ["savings", "tree", "mountain", "road", "scale", "list"],
  compare: ["bars", "scale", "list"],
  critical: ["stairs", "mountain", "hospital", "list"],
  family: ["family", "hug", "house", "umbrella"],
  total: ["bars", "mountain", "tree", "scale"],
  terms: ["steps", "calendar", "list"],
  index: ["bars", "mountain", "tree"],
  cover: ["list", "bars", "stairs"],
  riders: ["list"],
  payout: ["list", "bars"],
};

/** a seeded random number in [0, 1), the same for the same seed */
export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pickOf = <T,>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length];

const wordsOf = (voice: string) => voice.split(" ").filter(Boolean);

/** one part of a scene's voice: where it starts, its words, the figures said in it */
export interface StoryPart { scene: number; key: SceneKey; k: number; text: string; figures: SpokenFigure[]; opening: boolean; contact: boolean }

/**
 * Where each scene is cut: the opening question its own shot, the rest into parts of about six words, three at most,
 * never fewer than four words; the contact scene whole. `r` moves the cuts a word so no two clips cut alike.
 */
export function storyParts(scenes: { key: SceneKey; voice: string }[], hookWords: number, r: () => number): StoryPart[][] {
  return scenes.map((sc, s) => {
    const words = wordsOf(sc.voice);
    const figs = spokenFigures(words);
    const part = (k: number, k1: number, opening = false): StoryPart => ({
      scene: s, key: sc.key, k, text: words.slice(k, k1).join(" "), figures: figs.filter((f) => f.k >= k && f.k < k1), opening, contact: sc.key === "contact",
    });
    if (sc.key === "contact") return [part(0, words.length)];
    const out: StoryPart[] = [];
    const hook = s === 0 && hookWords > 0 && hookWords < words.length ? hookWords : 0;
    if (hook) out.push(part(0, hook, true));
    const rest = words.length - hook;
    const n = Math.max(1, Math.min(3, Math.round(rest / (5.5 + r() * 2))));
    const cuts = [hook];
    for (let i = 1; i < n; i++) {
      const even = hook + Math.round((rest * i) / n);
      const k = Math.max(cuts[cuts.length - 1] + 4, Math.min(words.length - 4, even + Math.round(r() * 2 - 1)));
      if (k > cuts[cuts.length - 1] && k < words.length) cuts.push(k);
    }
    cuts.forEach((k, i) => out.push(part(k, cuts[i + 1] ?? words.length)));
    return out;
  });
}

/** whether a picture can tell this part: the figures it needs are said in it, the road exists, it suits the plan */
function drawable(shape: Shape, p: StoryPart, road: boolean): boolean {
  const need = NEEDS[shape];
  if (need) {
    const amounts = new Set(p.figures.filter(isAmount).map((f) => f.value)).size;
    const any = new Set(p.figures.filter((f) => f.label !== "อายุ").map((f) => f.value)).size;
    const have = shape === "list" ? p.figures.length : shape === "steps" ? any : amounts;
    if (have < need) return false;
  }
  if (ON_ROAD.includes(shape) && !road) return false;
  return true;
}

/** the pictures that may tell a part, the plan's own first */
export function shapesFor(product: Product, p: StoryPart, road: boolean, tables: TableShape[] = []): Shape[] {
  if (p.contact) return ["contact"];
  if (p.opening) return OPENINGS;
  const own = shapeOf(product, p.key);
  const pool = [own, ...(BY_KEY[p.key] ?? []), ...THEME[product], ...tables];
  const ok = [...new Set(pool)].filter((s) => s !== "contact" && drawable(s, p, road));
  return ok.length ? ok : ["walk", "dream", "talk"];
}

/** a chapter line as it may be drawn: short, Thai, no figure, nothing the voice may not say; else none */
export function cleanCaption(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.replace(/["“”'‘’]/g, "").replace(/\s+/g, " ").trim();
  if (!t || t.length > 26 || /[0-9๐-๙]/.test(t) || !/[ก-๙]/.test(t)) return undefined;
  if (FORBIDDEN.some((x) => x.re.test(t))) return undefined;
  return t;
}

/** who the figure lives with, from the brief's customer, else the plan */
export function castOf(product: Product, audience: Audience | undefined, r: () => number): Cast {
  if (product === "GROUP") return "team";
  const by: Partial<Record<Audience, Cast>> = { parents: "family", owner: "team", employee: "partner", single: "parents", retiring: "partner", forparent: "parents" };
  if (audience && by[audience]) return by[audience]!;
  return pickOf(r, product === "PENSION" ? ["partner", "family"] as Cast[] : ["family", "partner", "kid", "parents"] as Cast[]);
}

/** chapter lines a storyboard picked at random may use, by picture: no figure, nothing the voice may not say */
const CHAPTERS: Partial<Record<Shape, string[]>> = {
  walk: ["ชีวิตยังเดินต่อ", "ทุกวันที่ผ่านไป"], dream: ["ภาพที่อยากเห็น", "ความฝันของบ้านเรา"], house: ["บ้านที่อุ่นใจ", "กลับบ้าน"],
  umbrella: ["วันที่ฝนตก", "มีคนกางร่มให้"], hug: ["คนที่เรารัก", "อ้อมกอดที่อุ่นใจ"], family: ["คนที่เราดูแล", "ครอบครัวของเรา"],
  hospital: ["วันที่ไม่คาดคิด", "วันที่ต้องพัก"], phone: ["สายที่ไม่คาดคิด"], shield: ["มีเกราะคุ้มกัน"], rain: ["ถ้าวันหนึ่ง"],
  clock: ["เวลาไม่เคยรอ", "วันเวลาผ่านไป"], tree: ["ปลูกไว้วันนี้", "ออกดอกออกผล"], mountain: ["ทีละก้าว", "ถึงจุดหมาย"],
  calendar: ["ทุกเดือน ทีละนิด"], jar: ["เก็บทีละนิด"], savings: ["เส้นทางของเงินออม"], road: ["ทางที่ยาวไกล"], bench: ["วันที่ได้พัก"],
  burden: ["ภาระบนบ่า"], desk: ["วันทำงานธรรมดา"], team: ["ทีมของเรา"], think: ["คำถามที่ต้องคิด"],
  ledger: ["ตารางผลประโยชน์", "สิ่งที่ได้รับ"], cards: ["ไพ่ในมือเรา", "สิทธิ์ที่ได้รับ"], valuechart: ["เงินออมที่โตขึ้น"], slot: ["วันที่คุ้มค่า", "หมุนดูทีละปี"],
};

/** a whole storyboard picked at random within what each part allows: what a clip is told when the model is not */
export function randomStory(product: Product, parts: StoryPart[][], road: boolean, cast: Cast, seed: number, tables: TableShape[] = []): StickStory {
  const r = rng(seed);
  // one place the story keeps coming back to, others visited
  const home = pickOf(r, ["city", "park", "beach", "road", "cafe", "hills", "home"] as Place[]);
  let last: Shape | undefined;
  const scenes = parts.map((ps) => ps.map((p): StoryShot => {
    const pool = shapesFor(product, p, road, tables);
    const fresh = pool.filter((s) => s !== last);
    // the plan's own picture wins a third of the time, so the formula still shows
    const shape = !p.opening && !p.contact && r() < 0.33 && fresh.includes(pool[0]) ? pool[0] : pickOf(r, fresh.length ? fresh : pool);
    last = shape;
    const place = shape === "hospital" ? "hospital" : shape === "desk" || shape === "team" ? "office" : r() < 0.4 ? home : pickOf(r, WANDER);
    const camera = still(shape) ? "still" : pickOf(r, CAMERAS);
    const lines = CHAPTERS[shape];
    const caption = lines && r() < 0.6 ? pickOf(r, lines) : undefined;
    return { k: p.k, shape, place, camera, ...(flips(shape) && r() < 0.4 ? { flip: true } : {}), ...(caption ? { caption } : {}) };
  }));
  return withTable({ v: 1, premise: "", cast, scenes }, parts, tables, seed);
}

/** where the plan's table is told best: the cover first, then what the money becomes, then any middle scene */
const TABLE_KEYS: SceneKey[] = ["cover", "value", "total", "critical", "family", "payout", "riders", "compare", "price"];

/**
 * A storyboard that tells the plan's benefit table at least once (owner, 2026-12-18: "เอาตารางผลประโยชน์มาเป็น
 * ลูกเล่นได้นะ"), twice when the plan has both its cover rows and its value table: the shot of the scene that suits
 * it best takes the picture. One that already tells it is left as it is.
 */
export function withTable(story: StickStory, parts: StoryPart[][], tables: TableShape[], seed: number): StickStory {
  if (!tables.length) return story;
  const r = rng(seed + 7);
  const has = (s: TableShape) => story.scenes.some((shots) => shots.some((x) => x.shape === s));
  const want = (["ledger", "cards"] as TableShape[]).filter((s) => tables.includes(s)).length && !has("ledger") && !has("cards")
    ? [pickOf(r, (["ledger", "cards"] as TableShape[]).filter((s) => tables.includes(s)))] : [];
  // the policy value table itself, row by row, in every clip of a plan that has one (owner, 2026-12-18: "อาจจะเอาตัวตาราง
  // มูลค่ากรมธรรม์มาเป็นลูกเล่นได้"); the chart of it comes as well when the storyboard chose it
  if (tables.includes("slot") && !has("slot")) want.push("slot");
  const scenes = story.scenes.map((s) => s.map((x) => ({ ...x })));
  const used = new Set<string>();
  for (const shape of want) {
    const keys = shape === "valuechart" || shape === "slot" ? ["value", "price", ...TABLE_KEYS] : TABLE_KEYS;
    let spot: [number, number] | null = null;
    for (const key of keys) {
      for (let s = 0; s < parts.length && !spot; s++) {
        if (parts[s][0]?.key !== key) continue;
        // the scene's last part, so the plan's own picture still opens it
        for (let i = parts[s].length - 1; i >= 0; i--) {
          const p = parts[s][i];
          if (p.opening || p.contact || used.has(`${s}-${i}`)) continue;
          spot = [s, i];
          break;
        }
      }
      if (spot) break;
    }
    if (!spot) continue;
    used.add(`${spot[0]}-${spot[1]}`);
    const old = scenes[spot[0]][spot[1]];
    const caption = shape === "slot" ? "ตารางมูลค่ากรมธรรม์" : old.caption ?? pickOf(r, CHAPTERS[shape] ?? ["ตารางผลประโยชน์"]);
    scenes[spot[0]][spot[1]] = { k: old.k, shape, place: old.place, camera: "still", caption };
  }
  return { ...story, scenes };
}

/**
 * A storyboard as a model wrote it, made safe: every shot on the parts' own cuts, a picture the part allows, a known
 * place and camera, a chapter line without figures. What is missing or wrong is taken from `fallback`.
 */
export function cleanStory(raw: unknown, product: Product, parts: StoryPart[][], road: boolean, fallback: StickStory, tables: TableShape[] = []): StickStory {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawScenes = Array.isArray(o.scenes) ? o.scenes : [];
  const cast = CASTS.includes(o.cast as Cast) ? (o.cast as Cast) : fallback.cast;
  const premise = typeof o.premise === "string" ? o.premise.replace(/\s+/g, " ").trim().slice(0, 200) : fallback.premise;
  const scenes = parts.map((ps, s) => {
    const rs = rawScenes[s] as { shots?: unknown } | unknown[] | undefined;
    const shots = (Array.isArray(rs) ? rs : Array.isArray((rs as { shots?: unknown })?.shots) ? (rs as { shots: unknown[] }).shots : []) as Record<string, unknown>[];
    return ps.map((p, i): StoryShot => {
      const x = shots[i] ?? {};
      const fb = fallback.scenes[s][i];
      const pool = shapesFor(product, p, road, tables);
      const shape = pool.includes(x.shape as Shape) ? (x.shape as Shape) : fb.shape;
      const place = PLACES.includes(x.place as Place) ? (x.place as Place) : fb.place;
      const camera = still(shape) ? "still" : CAMERAS.includes(x.camera as Camera) ? (x.camera as Camera) : fb.camera;
      const caption = cleanCaption(x.caption);
      const flip = flips(shape) && (x.flip === true || (x.flip === undefined && fb.flip === true));
      return { k: p.k, shape, place, camera, ...(flip ? { flip } : {}), ...(caption ? { caption } : {}) };
    });
  });
  return withTable({ v: 1, premise, cast, scenes }, parts, tables, fallback.scenes.length);
}

/** a kept storyboard read back, or undefined when it does not fit these scenes (a clip made before it, or changed) */
export function readStory(raw: unknown, scenes: { key: SceneKey; voice: string }[]): StickStory | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as StickStory;
  if (o.v !== 1 || !Array.isArray(o.scenes) || o.scenes.length !== scenes.length) return undefined;
  for (let s = 0; s < scenes.length; s++) {
    const n = wordsOf(scenes[s].voice).length;
    const shots = o.scenes[s];
    if (!Array.isArray(shots) || !shots.length || shots[0].k !== 0) return undefined;
    for (let i = 0; i < shots.length; i++) {
      if (!Number.isInteger(shots[i].k) || shots[i].k >= Math.max(1, n) || (i > 0 && shots[i].k <= shots[i - 1].k)) return undefined;
    }
  }
  return o;
}

/** what each picture shows, for the model choosing them */
export const SHAPE_HINTS: Record<Shape, string> = {
  think: "ตัวละครยืนคิด มีเครื่องหมายคำถาม",
  rain: "ฝนตกใส่ตัวละครที่ยืนอยู่คนเดียว เมฆครึ้ม (ความเสี่ยงที่มาไม่บอก)",
  clock: "นาฬิกาใหญ่เข็มหมุนเร็ว ตัวละครมองเวลาที่ผ่านไป",
  phone: "โทรศัพท์ดัง ตัวละครรับสาย ข่าวที่ไม่คาดคิด แล้วโล่ทองขึ้นมาช่วย",
  walk: "ตัวละครเดินผ่านฉาก เหมือนชีวิตเดินต่อไป",
  dream: "ตัวละครมองฟองความคิด เห็นภาพที่อยากให้เกิด (บ้าน ครอบครัว เงินเก็บ)",
  family: "ตัวละครกับคนที่ดูแล มีโดมแสงทองครอบ",
  burden: "กล่องภาระ ค่าบ้าน ค่าเรียนลูก ทับมือ จนแผนยกออกไป",
  house: "บ้านหลังหนึ่ง ไฟในหน้าต่างค่อยๆ สว่างเป็นสีทอง คนในบ้านอุ่นใจ",
  umbrella: "ร่มทองกางกันฝนให้ตัวละครกับคนที่รัก",
  hug: "ตัวละครกอดคนที่รัก แสงทองรอบตัว",
  hospital: "เตียงโรงพยาบาล บิลค่ารักษา แล้วโล่ทองคุ้มครอง",
  shield: "ฝนตกแต่หยุดที่โล่ทอง ตัวละครปลอดภัย",
  desk: "ตัวละครนั่งทำงานที่โต๊ะ คอมพิวเตอร์ ชีวิตประจำวัน",
  team: "ทีมงานหลายคนยืนเรียงใต้แสง",
  savings: "ตัวละครเดินบนถนนอายุ กองเหรียญโตขึ้นทุกช่วงอายุ",
  road: "ตัวละครเดินบนถนนอายุไปถึงปลายทางความคุ้มครอง แก่ลงตามทาง",
  bench: "ตัวละครเดินไปถึงวัยเกษียณแล้วนั่งม้านั่ง มีเงินหยอดลงทุกเดือน",
  tree: "ต้นไม้เล็กโตเป็นต้นใหญ่ ออกผลเป็นเหรียญทอง",
  jar: "ตัวละครหยอดเหรียญลงโหล",
  mountain: "ตัวละครเดินขึ้นเขาไปปักธงทองบนยอด",
  calendar: "ปฏิทินพลิกทีละเดือน เหรียญหยอดทุกเดือน",
  scale: "ตาชั่ง สิ่งที่จ่ายน้อยฝั่งหนึ่ง สิ่งที่ได้มากอีกฝั่ง (ใช้ตัวเลขที่พูดในช่วงนั้น)",
  bars: "กราฟแท่งขึ้นทีละแท่งตามตัวเลขที่พูด",
  stairs: "บันไดหลายขั้น ตัวละครก้าวขึ้นตามตัวเลขที่พูด",
  steps: "ก้อนหินให้เลือก ตัวละครกระโดดไปทีละก้อน",
  list: "ตัวละครชี้กระดาน ตัวเลขที่พูดเขียนขึ้นทีละบรรทัด",
  talk: "ตัวละครพูด มีฟองคำพูด",
  qa: "คำถามแล้วหลอดไฟสว่าง",
  contact: "ตัวละครโบกมือข้างนามบัตรตัวแทน",
  ledger: "ตารางผลประโยชน์ของแผนเขียนขึ้นทีละบรรทัด ตัวเลขนับขึ้น มีจุดทองติ๊กทีละข้อ",
  cards: "ผลประโยชน์แต่ละข้อเป็นการ์ด ตัวละครแจกการ์ดออกไปทีละใบแล้วพลิกให้เห็นตัวเลข",
  valuechart: "กราฟมูลค่าเงินสดโตขึ้นตามอายุ เทียบกับยอดออม จุดทองตรงอายุที่ขอคืนได้มากกว่าที่ออม",
  slot: "ตารางรายปีหมุนเหมือนตู้สล็อต ไปหยุดที่ปีที่คุ้มค่าที่สุด"
};
export const PLACE_HINTS: Record<Place, string> = {
  none: "เวทีมืดเปล่า", home: "ในบ้าน", city: "เมือง ตึกสูง", hospital: "โรงพยาบาล", office: "ที่ทำงาน",
  park: "สวนสาธารณะ", beach: "ชายทะเล", night: "กลางคืน ดาว พระจันทร์", rain: "ฝนตก",
  road: "ถนนเดินทาง ขับรถไกลๆ", cafe: "ร้านกาแฟ", school: "หน้าโรงเรียน (รับส่งลูก)", hills: "ภูเขา พระอาทิตย์ นกบิน",
};
