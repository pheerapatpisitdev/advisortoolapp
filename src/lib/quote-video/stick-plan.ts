import type { Product, QuoteVideoFacts, SceneKey } from "./script";
import { roadOf, spokenFigures, type Road, type SpokenFigure } from "./classic-fill";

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
export type Shape = "think" | "family" | "burden" | "hospital" | "shield" | "savings" | "road" | "bench" | "jar" | "bars" | "stairs" | "steps" | "list" | "team" | "talk" | "qa" | "contact";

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

/** one scene as it is drawn */
export interface StickScene {
  key: SceneKey;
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
  /** the ones the stage itself draws (bars, stairs, stones, the board) */
  items: SpokenFigure[];
  /** the words over the stage before a figure is said */
  kicker: string;
  /** the road of age: the age it is lit to at the scene's start and at its end */
  road: [number, number] | null;
}

export interface StickPlan { road: Road | null; scenes: StickScene[] }

/** the road's ages: where it starts, where paying ends, where it ends */
function roadAges(r: Road) {
  const paid = r.legs[0]?.to ?? r.from;
  return { from: r.from, paid, gives: r.legs[1]?.from ?? paid, to: r.to };
}

/**
 * How the clip is drawn, scene by scene: the picture, what it writes, where the road of age is lit. `scenes` are the
 * แบบปกติ clip's own (ClassicClipProps), `starts` each scene's word times (ClassicClip wordStarts).
 */
export function stickPlan(
  f: QuoteVideoFacts,
  scenes: { key: SceneKey; voice: string; start: number; dur: number }[],
  starts: number[][],
  hookWords: number,
): StickPlan {
  const road = roadOf(f);
  const ages = road ? roadAges(road) : null;
  let lit = ages?.from ?? 0;
  const out = scenes.map((sc, s): StickScene => {
    const words = sc.voice.split(" ").filter(Boolean);
    const hook = sc.key === "lead" ? hookWords : 0;
    const figures = spokenFigures(words).filter((x) => x.k >= hook);
    let shape = shapeOf(f.product, sc.key);
    // a chart of fewer than two amounts, a board or stones with nothing to write: told by the figure alone
    let items: SpokenFigure[] = [];
    if (shape === "bars") { items = amounts(figures).slice(0, 5); if (items.length < 2) shape = figures.length ? "list" : "talk"; }
    if (shape === "stairs") { items = amounts(figures).slice(0, 5); if (items.length < 2) shape = figures.length ? "list" : "talk"; }
    if (shape === "steps") { items = choices(figures).slice(0, 4); if (items.length < 2) shape = figures.length ? "list" : "talk"; }
    if (shape === "list") items = figures.slice(0, 4);
    if (shape === "list" && !items.length) shape = "talk";
    // the road needs a person's age: a plan priced by plan alone walks in place
    if (!ages && (shape === "savings" || shape === "road" || shape === "bench")) shape = shape === "savings" ? "jar" : "talk";
    let span: [number, number] | null = null;
    if (ages) {
      const want = shape === "bench" ? ages.gives
        : sc.key === "lead" ? ages.from
        : shape === "savings" || sc.key === "price" ? ages.paid
        : shape === "road" || shape === "family" || sc.key === "cover" || sc.key === "value" || sc.key === "contact" ? ages.to
        : lit;
      const from = sc.key === "lead" || shape === "savings" ? ages.from : lit;
      span = [from, want];
      lit = want;
    }
    const kicker = sc.key === "lead" ? f.planLine : sc.key === "price" ? f.priceTitle : sc.key === "cover" ? f.coverTitle : sc.key === "contact" ? "" : f.planLine;
    return { key: sc.key, shape, start: sc.start, dur: sc.dur, words, starts: starts[s] ?? [], hookWords: hook, figures, items, kicker, road: span };
  });
  return { road, scenes: out };
}
