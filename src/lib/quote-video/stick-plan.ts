import type { Product, QuoteVideoFacts, SceneKey } from "./script";
import { roadOf, spokenFigures, type Road, type SpokenFigure } from "./classic-fill";
import { readStory, type Camera, type Cast, type Place, type StoryShot } from "./stick-story";
import { tableOf, tableShapes, type StickTable, type TableShape } from "./stick-table";

/**
 * แอนิเมชันแบบใหม่ (owner, 2026-12-17: "ปรับใช้ทุกประกันได้เลยไหมครับ", "สร้างวิดีโออาจจะมีให้เลือก ว่าเป็นอนิเมชั่น
 * แบบใหม่ กับแบบธรรมดา"): the แบบปกติ clip's own scenes, voice and timing, each told as a stick-figure scene on a
 * dark stage instead of the card. This file decides which picture tells which scene of which plan; stick.tsx draws
 * it. Every figure on screen is one the voice says (classic-fill.ts spokenFigures), so the picture never shows a
 * number the script did not.
 */

/**
 * The pictures a scene can be (stick.tsx draws each):
 * think — the opening question, the figure thinking under the light;
 * family — the figure with the people it looks after, a dome of light over them;
 * burden — boxes piled on the figure's hands until the plan takes them;
 * hospital — the figure in a hospital bed, a bill, the plan's shield over the bed;
 * shield — the figure behind the plan's shield, rain stopping on it;
 * savings — the figure walks the road of age, coins piling at every age it passes;
 * road — the figure walks on to where the cover ends, older as it goes;
 * bench — the figure walks to retirement and sits, money dropping in each month;
 * jar — the figure drops a coin into a jar, the price said;
 * bars — what the voice compares, as bars rising when each is said;
 * stairs — the stages, the figure climbing a step at each;
 * steps — stones on the floor, the figure stepping onto each choice or point;
 * list — the figure points at a board, each figure said written on it;
 * team — a row of figures under the light (ประกันกลุ่ม);
 * talk — the figure talking, a speech bubble; qa — a question, then the bulb;
 * contact — the figure waves beside the agent's card.
 */
export type Shape = "think" | "family" | "burden" | "hospital" | "shield" | "savings" | "road" | "bench" | "jar" | "bars" | "stairs" | "steps" | "list" | "team" | "talk" | "qa" | "contact"
  // a story's own pictures (owner, 2026-12-18: "อยากให้มีการใส่ซีนมากกว่านี้", "ให้ดูเป็น Story"; stick-story.ts)
  | "rain" | "clock" | "phone" | "walk" | "dream" | "house" | "umbrella" | "hug" | "desk" | "tree" | "mountain" | "calendar" | "scale"
  // the plan's benefit table told as a picture (owner, 2026-12-18: "เอาตารางผลประโยชน์มาเป็นลูกเล่นได้นะ"; stick-table.tsx)
  | TableShape;

/** each plan's own story, scene by scene: what is said there decides the picture (the scripts as they stood on 2026-12-18) */
const BY_PLAN: Partial<Record<Product, Partial<Record<SceneKey, Shape>>>> = {
  LIFEPROTECT: { lead: "burden", cover: "family", value: "savings" },
  ISHIELD: { lead: "hospital", cover: "stairs", value: "savings" },
  IHEALTHY: { lead: "hospital", cover: "list", compare: "bars" },
  PENSION: { lead: "bench", cover: "bars", value: "road", price: "savings" },
  LEGACY: { lead: "family", cover: "bars", critical: "hospital" },
  PLB: { lead: "burden", cover: "family", terms: "steps" },
  GSAVING: { lead: "savings", cover: "list", index: "bars" },
  TWELVEPL: { lead: "savings", cover: "road", family: "family", total: "bars" },
  EASYPROTECT: { lead: "family", cover: "road", total: "bars", value: "savings" },
  LIFETREASURE: { lead: "family", terms: "steps", total: "bars", value: "savings" },
  CI123: { lead: "hospital", critical: "stairs", cover: "list", family: "family" },
  CANCER: { lead: "shield", critical: "stairs", cover: "hospital", family: "family" },
  PA: { lead: "shield", cover: "list", family: "hospital", critical: "bars" },
  GROUP: { lead: "team", cover: "hospital", family: "list", critical: "team" },
};

/** a scene key no plan above names: the same picture for every plan */
const BY_KEY: Partial<Record<SceneKey, Shape>> = {
  lead: "family", price: "jar", cover: "list", value: "savings", compare: "bars", contact: "contact",
  critical: "stairs", terms: "steps", index: "bars", family: "family", total: "bars",
  story: "talk", versus: "bars", qa: "qa", steps: "steps", riders: "list", payout: "list",
};

export function shapeOf(product: Product, key: SceneKey): Shape {
  if (key === "contact") return "contact";
  return BY_PLAN[product]?.[key] ?? BY_KEY[key] ?? (key.startsWith("rider") ? "list" : "talk");
}

/** a figure in baht, ล้าน read as a million */
export const bahtOf = (f: SpokenFigure) => (f.unit?.startsWith("ล้าน") ? f.value * 1_000_000 : f.value);
/** an amount of money: not an age, a year, a day, a count or a share */
export const isAmount = (f: SpokenFigure) => f.label !== "อายุ" && !/^(ปี|วัน|เดือน|โรค|คน|เท่า|%|ครั้ง|สัปดาห์)$/.test(f.unit ?? "") && bahtOf(f) >= 100;
/** each value once, the first time it is said */
const once = (fs: SpokenFigure[], value: (f: SpokenFigure) => number) => fs.filter((f, i) => fs.findIndex((g) => value(g) === value(f)) === i);
/** the figures a chart is drawn from: amounts, each once */
const amounts = (fs: SpokenFigure[]) => once(fs.filter(isAmount), bahtOf);
/** the figures a choice is drawn from: what the voice offers, the plan's years among them, each once */
const choices = (fs: SpokenFigure[]) => once(fs.filter((f) => f.label !== "อายุ"), (f) => f.value);

/** one shot of a scene: a picture over some of its words (stick-story.ts); a scene with no storyboard is one or two */
export interface StickShot {
  shape: Shape;
  /** the scene's word it starts on, and the one after its last */
  k0: number;
  k1: number;
  /** when it starts and ends, in scene time */
  at: number;
  end: number;
  /** the figures said in its words, and the ones its picture draws */
  figures: SpokenFigure[];
  items: SpokenFigure[];
  place: Place;
  camera: Camera;
  flip: boolean;
  caption?: string;
  /** the opening question's shot */
  opening: boolean;
}

/** one scene as it is drawn */
export interface StickScene {
  key: SceneKey;
  /** the picture of its main shot (after the opening question), and what that draws */
  shape: Shape;
  start: number;
  dur: number;
  words: string[];
  /** when each word is first said, in scene time; Infinity for one never reached */
  starts: number[];
  /** the opening question's words (the lead's first ones), while the figure thinks */
  hookWords: number;
  /** every figure the voice says, after the question */
  figures: SpokenFigure[];
  /** the ones the main shot draws (bars, stairs, stones, the board) */
  items: SpokenFigure[];
  /** the words over the stage before a figure is said */
  kicker: string;
  /** the road of age: the age it is lit to at the scene's start and at its end */
  road: [number, number] | null;
  shots: StickShot[];
}

export interface StickPlan { road: Road | null; scenes: StickScene[]; cast: Cast | null; table: StickTable | null }

/** the road's ages: where it starts, where paying ends, where it ends */
function roadAges(r: Road) {
  const paid = r.legs[0]?.to ?? r.from;
  return { from: r.from, paid, gives: r.legs[1]?.from ?? paid, to: r.to };
}

/** what a picture draws from the figures said under it; the picture itself when they are too few to draw it */
function itemsFor(shape: Shape, figures: SpokenFigure[], ages: boolean, tables: TableShape[]): { shape: Shape; items: SpokenFigure[] } {
  let items: SpokenFigure[] = [];
  // a table picture needs its plan's table: one the plan has not got is told by the figure alone
  if (["ledger", "cards", "valuechart", "slot"].includes(shape)) return { shape: tables.includes(shape as TableShape) ? shape : "talk", items };
  if (shape === "bars" || shape === "stairs" || shape === "scale") { items = amounts(figures).slice(0, shape === "scale" ? 2 : 5); if (items.length < 2) shape = figures.length ? "list" : "talk"; }
  if (shape === "steps") { items = choices(figures).slice(0, 4); if (items.length < 2) shape = figures.length ? "list" : "talk"; }
  if (shape === "list") items = figures.slice(0, 4);
  if (shape === "list" && !items.length) shape = "talk";
  // the road needs a person's age: a plan priced by plan alone walks in place
  if (!ages && (shape === "savings" || shape === "road" || shape === "bench")) shape = shape === "savings" ? "jar" : "talk";
  return { shape, items };
}

/**
 * How the clip is drawn, scene by scene: the shots, what each writes, where the road of age is lit. `scenes` are the
 * แบบปกติ clip's own (ClassicClipProps), `starts` each scene's word times (ClassicClip wordStarts), `story` the clip's
 * storyboard when it was told as a fresh story (stick-story.ts); without one each scene is its plan's own picture.
 */
export function stickPlan(
  f: QuoteVideoFacts,
  scenes: { key: SceneKey; voice: string; start: number; dur: number }[],
  starts: number[][],
  hookWords: number,
  rawStory?: unknown,
): StickPlan {
  const road = roadOf(f);
  const ages = road ? roadAges(road) : null;
  const story = readStory(rawStory, scenes);
  const table = tableOf(f);
  const tables = tableShapes(table);
  let lit = ages?.from ?? 0;
  const out = scenes.map((sc, s): StickScene => {
    const words = sc.voice.split(" ").filter(Boolean);
    const hook = sc.key === "lead" ? hookWords : 0;
    const all = spokenFigures(words);
    const figures = all.filter((x) => x.k >= hook);
    const said = starts[s] ?? [];
    // the shots: the storyboard's, else the opening question and the plan's own picture
    const board: StoryShot[] = story?.scenes[s] ?? [
      ...(hook && hook < words.length ? [{ k: 0, shape: "think" as Shape, place: "none" as Place, camera: "still" as Camera }] : []),
      { k: hook && hook < words.length ? hook : 0, shape: shapeOf(f.product, sc.key), place: "none" as Place, camera: "still" as Camera },
    ];
    const shots = board.map((b, i): StickShot => {
      const k1 = board[i + 1]?.k ?? words.length;
      const mine = all.filter((x) => x.k >= b.k && x.k < k1 && x.k >= hook);
      const opening = Boolean(hook) && b.k === 0 && i === 0 && board.length > 1;
      const drawn = opening || sc.key === "contact" ? { shape: sc.key === "contact" ? "contact" as Shape : b.shape, items: [] } : itemsFor(b.shape, mine, Boolean(ages), tables);
      // a shot starts a beat before its first word, the first at the scene's start; the opening holds till the question is asked
      const at = i === 0 ? 0 : Math.max(0, Math.min(sc.dur - 0.5, (said[b.k] ?? Infinity) - 0.15));
      return { shape: drawn.shape, k0: b.k, k1, at: Number.isFinite(at) ? at : sc.dur, end: sc.dur, figures: mine, items: drawn.items, place: b.place, camera: b.camera, flip: Boolean(b.flip), ...(b.caption ? { caption: b.caption } : {}), opening };
    }).filter((x) => x.at < sc.dur - 0.3 || x.at === 0);
    shots.forEach((x, i) => { x.end = shots[i + 1]?.at ?? sc.dur; });
    const main = shots.find((x) => !x.opening) ?? shots[0];
    const shape = main.shape;
    const onRoad = shots.some((x) => x.shape === "savings" || x.shape === "road" || x.shape === "bench");
    let span: [number, number] | null = null;
    if (ages) {
      const bench = shots.some((x) => x.shape === "bench");
      const want = bench ? ages.gives
        : sc.key === "lead" && !onRoad ? ages.from
        : shots.some((x) => x.shape === "savings") || sc.key === "price" ? ages.paid
        : sc.key === "lead" ? ages.paid
        : shots.some((x) => x.shape === "road" || x.shape === "family") || sc.key === "cover" || sc.key === "value" || sc.key === "contact" ? ages.to
        : lit;
      const from = sc.key === "lead" || shots.some((x) => x.shape === "savings") ? ages.from : lit;
      span = [from, want];
      lit = want;
    }
    const kicker = sc.key === "lead" ? f.planLine : sc.key === "price" ? f.priceTitle : sc.key === "cover" ? f.coverTitle : sc.key === "contact" ? "" : f.planLine;
    return { key: sc.key, shape, start: sc.start, dur: sc.dur, words, starts: said, hookWords: hook, figures, items: main.items, kicker, road: span, shots };
  });
  return { road, scenes: out, cast: story?.cast ?? null, table };
}
