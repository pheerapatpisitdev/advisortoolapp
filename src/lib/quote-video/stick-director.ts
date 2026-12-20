import { chat } from "@/lib/ai/client";
import { parseJsonReply } from "@/lib/ai/json-reply";
import { AUDIENCES, audienceOf, sceneOf, storiesFor, storyAbout, writes, type Audience, type VideoBrief } from "./brief";
import { AUTO_STORY, factsFor, stageAudiences, stageBrief, stageOf } from "./life-stage";
import { roadOf } from "./classic-fill";
import type { QuoteVideoFacts, SceneKey } from "./script";
import { unsupported } from "./fact-check";
import { tableOf, tableShapes, type TableShape } from "./stick-table";
import {
  castOf, cleanStory, pickOf, PLACE_HINTS, PLACES, randomStory, rng, SHAPE_HINTS, shapesFor, storyParts, CAMERAS, WANDER,
  type StickStory,
} from "./stick-story";

/**
 * The storyboard of a แอนิเมชันแบบใหม่ clip, drawn up fresh each time it is made (owner, 2026-12-18: "ทุกครั้งที่กดสร้าง
 * วิดีโอเนี่ยให้เอไอช่วยร่าง Story ขึ้นมาใหม่หมดเลย", "ช้าไม่เป็นไรแต่ขอให้ Story ซีนหรือว่าแอนิเมชันเนี่ยแปลกใหม่ไปจากเดิมทุก
 * ครั้ง"). The small model (never Claude at runtime, as writer.ts) chooses, for each part of the voice, a picture from
 * those the part allows, a place, a camera and a chapter line, around one story of one person; stick-story.ts
 * cleanStory keeps only what is allowed and fills the rest from a seeded random storyboard, so the model down still
 * gives a fresh clip. Its words are never spoken, and no figure it writes is drawn.
 */

export const STICK_TASK = "quote-video-stick-story";
const TIMEOUT_MS = 25_000;

/**
 * A brief for a แอนิเมชันแบบใหม่ clip that leaves its story or customer to the system: each picked at random among what
 * the quote backs, so the voice too is a new story each time. What the agent chose stays.
 */
export function freshBrief(b: VideoBrief, f: QuoteVideoFacts, seed: number): VideoBrief {
  if (!writes(b)) return b;
  const r = rng(seed);
  // "ให้ระบบเลือก" is settled here, so the voice and the storyboard are told the same story
  const stories = storiesFor(f, b.audience).filter((s) => s.key !== AUTO_STORY);
  const story = b.story && stories.some((s) => s.key === b.story) && b.hook !== "auto" ? b.story : stories.length ? stories[Math.floor(r() * stories.length)].key : b.story;
  // a staged plan's customers are its life stage's: a child's clip has none to pick, its customer is the parents
  const stage = stageOf(f);
  // "ลูกทำให้พ่อแม่" changes who the clip speaks to, so it is the agent's to pick, never drawn at random
  const pool = stage ? stageAudiences(stage).keys.filter((k) => k !== "forparent") : AUDIENCES.map((a) => a.key);
  const audience: Audience | undefined = b.audience ?? (f.product === "GROUP" ? "owner" : pool.length ? pool[Math.floor(r() * pool.length)] : undefined);
  return { ...b, ...(story ? { story } : {}), ...(audience ? { audience } : {}) };
}

function prompt(f: QuoteVideoFacts, b: VideoBrief | undefined, parts: ReturnType<typeof storyParts>, product: QuoteVideoFacts["product"], road: boolean, tables: TableShape[]): string {
  const about = storyAbout(factsFor(f, b?.audience), b?.story);
  const aud = audienceOf(b?.audience);
  const told = factsFor(f, b?.audience);
  const stage = stageOf(told);
  const used = new Set(parts.flat().flatMap((p) => shapesFor(product, p, road, tables)));
  return [
    "คุณเป็นผู้กำกับแอนิเมชันตัวก้าง (stick figure) สำหรับคลิปแนวตั้งที่ตัวแทนประกันใช้นำเสนอแผน เสียงพากย์เขียนเสร็จแล้ว แบ่งเป็นช่วงๆ ด้านล่าง",
    "งานของคุณ: คิดเรื่องราวใหม่ 1 เรื่อง ของตัวละครหลักคนเดียวตลอดคลิป (คนที่ซื้อแผนนี้) ให้ทุกช่วงต่อกันเป็นเรื่องเดียว มีจุดเริ่ม ปัญหา แผนเข้ามาช่วย และตอนจบที่อุ่นใจ",
    "แล้วเลือกภาพของแต่ละช่วงจากตัวเลือกที่ให้เท่านั้น ให้ภาพตรงกับสิ่งที่เสียงพูดในช่วงนั้น และอย่าใช้ภาพเดิมซ้ำติดกัน ให้คลิปนี้แปลกใหม่ ไม่เหมือนคลิปอื่น",
    "",
    `แผน: ${f.planLine}`,
    `เรื่องที่เสียงเล่า: ${about ?? "ภาพรวมของแผน"}`,
    ...(aud ? [`ลูกค้าเป็น: ${aud.name} (${sceneOf(f, aud)})`] : []),
    // who buys and who is insured, at this life stage (life-stage.ts): a child's story is its parents'
    ...(stage ? stageBrief(told, stage) : []),
    "",
    "ภาพที่เลือกได้:",
    ...[...used].map((s) => `- ${s}: ${SHAPE_HINTS[s]}`),
    "",
    `สถานที่ (place): ${PLACES.map((p) => `${p} (${PLACE_HINTS[p]})`).join(", ")}`,
    `กล้อง (camera): ${CAMERAS.join(", ")} — still นิ่ง, push ซูมเข้าช้าๆ, pull ซูมออก, panL/panR เลื่อนซ้าย/ขวา`,
    "คนที่อยู่กับตัวละครหลัก (cast): family (คู่ชีวิตกับลูก), partner (คู่ชีวิต), kid (ลูก), parents (พ่อแม่สูงวัย), team (ทีมงาน)",
    "",
    "ช่วงของเสียงพากย์ (scene ตามลำดับ แต่ละ scene มีหลายช่วง):",
    ...parts.flatMap((ps, s) => [
      `scene ${s} (${ps[0].key}):`,
      ...ps.map((p, i) => `  ช่วง ${i}: "${p.text}" → เลือกได้: ${shapesFor(product, p, road, tables).join(", ")}`),
    ]),
    "",
    "กฎ:",
    "- caption คือชื่อตอนสั้นๆ บนจอ ภาษาไทย ไม่เกิน 20 ตัวอักษร ห้ามมีตัวเลข ห้ามใช้คำว่า เบี้ย เสียชีวิต ตาย การันตี ทันที ผลตอบแทน ไม่ต้องมีทุกช่วง ใส่เฉพาะช่วงที่เรื่องเปลี่ยน",
    "- ช่วงสุดท้าย (contact) ใช้ contact เสมอ",
    "- ให้เรื่องเดินทางไปหลายสถานที่ (อย่างน้อย 3 ที่) เช่น ร้านกาแฟ ถนน ภูเขา โรงเรียน ชายทะเล ไม่ต้องอยู่ในบ้านหรือเวทีตลอด",
    "- caption และภาพต้องตรงกับสิ่งที่แผนนี้คุ้มครองจริงเท่านั้น ห้ามพาดพิงความคุ้มครองที่แผนไม่มี (เช่น แผนประกันชีวิตห้ามสื่อว่าจ่ายค่ารักษา)",
    ...(tables.length ? [`- ใช้ภาพตารางผลประโยชน์ (${tables.join(", ")}) 1–2 ครั้ง ในช่วงที่พูดถึงความคุ้มครองหรือเงินที่ได้ เป็นลูกเล่นหลักของคลิป`] : []),
    "",
    "ตอบเป็น JSON object เดียว:",
    `{"premise": "เรื่องย่อ 1 ประโยค", "cast": "family|partner|kid|parents|team", "scenes": [[{"shape": "...", "place": "...", "camera": "...", "flip": false, "caption": "..."}, ...], ...]}`,
    "scenes ต้องมีจำนวนและลำดับตรงกับ scene ด้านบน และแต่ละ scene มีจำนวนช่วงตรงกัน",
  ].join("\n");
}

/** a storyboard whose chapter lines claim nothing the plan lacks (fact-check.ts), and with no bare stage where a place fits */
export function grounded(story: StickStory, f: QuoteVideoFacts, seed: number): StickStory {
  const r = rng(seed + 7);
  const shots = story.scenes.flat();
  // a story told mostly at home goes out after its opening: no more than about a third of it indoors at home
  const homely = shots.filter((x) => x.place === "home").length > shots.length * 0.35;
  const away = WANDER.filter((p) => p !== "home");
  return {
    ...story,
    scenes: story.scenes.map((shots, s) => shots.map((sh) => {
      const { caption, ...rest } = sh;
      const keep = caption && !unsupported(caption, f) ? { caption } : {};
      const place = sh.place === "none" && sh.shape !== "contact" ? pickOf(r, away)
        : homely && s > 0 && sh.place === "home" && r() < 0.65 ? pickOf(r, away) : sh.place;
      return { ...rest, place, ...keep };
    })),
  };
}

export interface Directed { story: StickStory; written: boolean; model?: string }

/**
 * A storyboard for these scenes: the model's where it fits, the seeded random one where it does not. `hookWords` is
 * the opening question's length in the lead's words (make.ts hookWordsOf); `seed` makes the cuts and the fallback.
 */
export async function directStick(
  f: QuoteVideoFacts, scenes: { key: SceneKey; voice: string }[], hookWords: number, brief: VideoBrief | undefined, seed: number,
): Promise<Directed> {
  const road = Boolean(roadOf(f));
  const r = rng(seed);
  const parts = storyParts(scenes, hookWords, r);
  const tables = tableShapes(tableOf(f));
  const fallback = grounded(randomStory(f.product, parts, road, castOf(f.product, brief?.audience, r), seed + 1, tables), f, seed);
  try {
    const res = await chat({
      tier: "small", task: STICK_TASK, json: true, maxTokens: 1800, timeoutMs: TIMEOUT_MS,
      messages: [{ role: "user", content: prompt(f, brief, parts, f.product, road, tables) }],
    });
    const raw = parseJsonReply<unknown>(res.text);
    if (!raw) return { story: fallback, written: false, model: res.model };
    return { story: grounded(cleanStory(raw, f.product, parts, road, fallback, tables), f, seed), written: true, model: res.model };
  } catch (e) {
    console.error("stick storyboard not written:", e instanceof Error ? e.message : "unknown error");
    return { story: fallback, written: false };
  }
}
