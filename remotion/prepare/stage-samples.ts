import type { ActShot, PromptScene, PromptStoryInput, StageLayout } from "@/lib/prompt-story/types";
import type { VideoSize } from "@/lib/quote-video/timeline";

/**
 * ละครตัวเส้น's sample clips (design "stage", owner 2026-11-29, spec "Shipping"): prepare.test.ts writes each as
 * props/<name>.json, tests/prompt-story/stage-clip.test.tsx draws every scene of them, and remotion/cloudrun/ship.sh
 * smoke-renders them. Every word is held to the brief by the app's own check (prepare.test.ts throws on a reason).
 *
 * Round 1's two (STAGE_SAMPLES): st-free-stage (portrait) and st-free-stage-2 (landscape), the six special layouts
 * only; between them every kind, every trouble and every help appears, each trouble and help once. They are drawn in
 * the dark look (controller, 2026-11-30), so the smoke renders keep covering round 1's dark special layouts; the white
 * ones by tests/prompt-story/stage-palette.test.tsx (every kind in white) and st-free-stage-white's end.
 */

const scene = (voice: string, screen: string, stage: StageLayout): PromptScene => ({ voice, screen, picture: "", stage });

const base = { product: "FREESTORY", caption: "", style: "flat", painter: "standard", design: "stage", faces: { narrator: "m03" } } as const;

/** portrait: hook, split storm/umbrella, number bills, rescue shop, alone hospital, end */
const shop: PromptStoryInput = {
  ...base, size: "portrait", narrator: "M", stageLook: "dark", title: "ร้านจะไปต่อได้ไหม",
  brief: "เจ้าของร้านกาแฟป่วยหนัก นอนโรงพยาบาล ค่ารักษา 450,000 บาท ถ้าไม่มีประกันร้านต้องปิด ถ้ามีประกันสุขภาพ ร้านยังเปิดได้",
  scenes: [
    scene("ป่วยหนักครั้งเดียว ร้านจะไปต่อได้ไหมครับ", "ป่วยหนักครั้งเดียว ร้านไปต่อได้ไหม?",
      { kind: "hook", lines: ["ป่วยหนักครั้งเดียว", "ร้านไปต่อได้ไหม?"] }),
    scene("ป่วยเหมือนกัน แต่คนที่มีประกันสุขภาพ มีร่มกางรับไว้", "ป่วยเหมือนกัน แต่มีร่ม",
      { kind: "split", bad: "ไม่มีประกัน", good: "มีประกันสุขภาพ", trouble: "storm", troubleWord: "ป่วยหนัก", help: "umbrella", helpWord: "ประกันสุขภาพ" }),
    scene("ค่ารักษาครั้งนี้ 450,000 บาท ต้องจ่ายเองทั้งหมด", "ค่ารักษา 450,000 บาท",
      { kind: "number", value: 450_000, unit: "บาท", tag: "ค่ารักษาครั้งนี้", who: "จ่ายเองทั้งหมด", trouble: "bills" }),
    scene("ถ้ามีประกันสุขภาพ ค่ารักษาประกันจ่าย ร้านก็ยังเปิดต่อได้", "ร้านยังเปิดได้",
      { kind: "rescue", who: "มีประกันสุขภาพ", help: "shop", helpWord: "ร้านยังเปิด", ticks: ["ค่ารักษา ประกันจ่าย", "ร้านเปิดต่อได้"] }),
    scene("แต่ถ้าเจ้าของร้านนอนโรงพยาบาลคนเดียว ไม่มีใครช่วย", "เจ้าของร้านนอนโรงพยาบาล",
      { kind: "alone", who: "เจ้าของร้าน", trouble: "hospital", troubleWord: "นอนโรงพยาบาล" }),
    scene("เพราะร่ม ต้องกางก่อนฝนตกครับ", "ร่มต้องกางก่อนฝนตก",
      { kind: "end", lines: ["เพราะ", "ร่ม", "ต้องกางก่อนฝนตก"] }),
  ],
  pictures: [null, null, null, null, null, null],
};

/** landscape: split fire/shield, split closed/ring, alone cane, rescue net, rescue pillar, end */
const home: PromptStoryInput = {
  ...base, size: "landscape", narrator: "F", stageLook: "dark", title: "วางแผนไว้ก่อน",
  brief: "ไฟไหม้บ้าน ร้านปิดกะทันหัน อายุ 60 ต้องใช้ไม้เท้า วางแผนประกันไว้ก่อน มีเงินสำรองและเงินก้อนช่วยค้ำบ้าน",
  scenes: [
    scene("ไฟไหม้บ้านเหมือนกัน แต่คนที่วางแผนไว้ก่อน มีประกันบ้านคุ้มไว้", "ไฟไหม้บ้าน มีประกันคุ้มไว้",
      { kind: "split", bad: "ไม่ได้วางแผน", good: "วางแผนไว้ก่อน", trouble: "fire", troubleWord: "ไฟไหม้บ้าน", help: "shield", helpWord: "ประกันบ้าน" }),
    scene("ร้านปิดกะทันหัน คนที่มีเงินสำรองยังลอยตัวได้", "ร้านปิด แต่มีเงินสำรอง",
      { kind: "split", bad: "รายได้ทางเดียว", good: "มีเงินสำรอง", trouble: "closed", troubleWord: "ร้านปิด", help: "ring", helpWord: "เงินสำรอง" }),
    scene("อายุ 60 ต้องใช้ไม้เท้า รายได้ก็น้อยลง", "อายุ 60 ใช้ไม้เท้า",
      { kind: "alone", who: "อายุ 60", trouble: "cane", troubleWord: "ใช้ไม้เท้า" }),
    scene("วางแผนไว้ก่อน ล้มเมื่อไหร่ก็มีคนรับไว้", "วางแผนไว้ มีคนรับ",
      { kind: "rescue", who: "วางแผนไว้ก่อน", help: "net", helpWord: "มีคนรับไว้", ticks: ["ล้มแล้วมีคนรับ", "เริ่มใหม่ได้ไม่ยาก"] }),
    scene("เงินก้อนช่วยค้ำบ้านไว้ ลูกเรียนต่อได้", "เงินก้อนค้ำบ้าน",
      { kind: "rescue", who: "เสาหลักบ้าน", help: "pillar", helpWord: "เงินก้อน", ticks: ["บ้านไม่ทรุด", "ลูกเรียนต่อได้"] }),
    scene("วันนี้วางแผน ก่อนเรื่องจะมาถึงนะคะ", "วางแผนก่อนเรื่องจะมาถึง",
      { kind: "end", lines: ["วันนี้", "วางแผน", "ก่อนเรื่องจะมาถึง"] }),
  ],
  pictures: [null, null, null, null, null, null],
};

export const STAGE_SAMPLES: { name: string; size: VideoSize; input: PromptStoryInput }[] = [
  { name: "st-free-stage", size: "portrait", input: shop },
  { name: "st-free-stage-2", size: "landscape", input: home },
];

/**
 * Round 2's two (STAGE_SHOT_SAMPLES, owner 2026-11-30, spec 2026-11-30-stage-storyboard-design.md "Shipping"): story
 * shots mixed with special scenes, five scenes each (a count the form offers, so checked.ts takes them whole).
 * st-free-stage-white (portrait, white) is the storyboard mockup's shop story as story shots, closing on a special end;
 * st-free-stage-mix (landscape, dark) uses every action, place, prop and camera the white one leaves out (and the
 * cameras again in landscape), around a special hook and a special number; a scene of two and one of three shots, so
 * the cuts are rendered. In both at least half the scenes are story shots, as the writer is asked for.
 */
const shots = (voice: string, screen: string, list: ActShot[]): PromptScene => ({ voice, screen, picture: "", shots: list });

/** portrait, white: the mockup's SHOTS — the seller walking her box in, the pain, the bill, the two shops, the umbrella — and the end */
const white: PromptStoryInput = {
  ...base, size: "portrait", narrator: "F", stageLook: "white", title: "ร่มต้องกางก่อนป่วย",
  brief: "แม่ค้าออนไลน์ อายุ 40 ขายดีทุกวัน วันหนึ่งเจ็บหน้าอกกะทันหัน ค่าผ่าตัดหัวใจ 500,000 บาท ถ้าไม่มีประกันต้องปิดร้าน ถ้ามีประกันสุขภาพ ร้านยังเปิดต่อได้",
  scenes: [
    shots("แม่ค้าออนไลน์คนนี้ อายุ 40 ขายดีทุกวัน วันหนึ่ง เจ็บหน้าอกขึ้นมากะทันหัน", "แม่ค้าออนไลน์ อายุ 40", [
      { place: "shop", cast: [{ action: "walk" }], props: [{ kind: "box" }], camera: "follow", words: ["แม่ค้าออนไลน์ อายุ 40", "ขายดีทุกวัน"] },
      { place: "shop", cast: [{ action: "clutch", then: "kneel" }], props: [{ kind: "heart" }], camera: "zoomIn", words: ["วันหนึ่ง", "เจ็บหน้าอกกะทันหัน"] },
    ]),
    shots("ค่าผ่าตัดหัวใจ ราว 500,000 บาท", "ค่าผ่าตัดหัวใจ 500,000 บาท", [
      { place: "hospital", cast: [{ action: "lie" }], props: [{ kind: "bill" }, { kind: "number", value: 500_000, unit: "บาท" }], camera: "wide", words: ["", "ค่าผ่าตัดหัวใจ"] },
    ]),
    shots("คนไม่มีประกัน ต้องปิดร้าน ส่วนคนที่มีประกันสุขภาพ ร้านยังเปิดต่อได้", "ไม่มีประกันปิดร้าน มีประกันร้านยังเปิด", [
      {
        place: "shop", cast: [{ action: "sad", label: "ไม่มีประกัน" }, { action: "cheer", label: "มีประกันสุขภาพ" }],
        props: [{ kind: "closed", word: "ปิดร้าน" }, { kind: "umbrella", word: "ประกันสุขภาพ" }], camera: "split",
      },
    ]),
    shots("ประกันสุขภาพ ก็เหมือนร่มคันนี้", "ประกันสุขภาพ เหมือนร่ม", [
      { place: "empty", cast: [{ action: "point" }], props: [{ kind: "umbrella", word: "ประกัน" }], camera: "zoomOut", words: ["ประกันสุขภาพ", "เหมือนร่มคันนี้"] },
    ]),
    scene("เพราะร่ม ต้องกางก่อนป่วยนะคะ", "ร่มต้องกางก่อนป่วย", { kind: "end", lines: ["เพราะ", "ร่ม", "ต้องกางก่อนป่วย"] }),
  ],
  pictures: [null, null, null, null, null],
};

/**
 * landscape, dark: a special hook; the office, the street in the rain and home in three shots; a special number; the
 * two who did and did not plan, split, and moving house; the closing words over a shield
 */
const mix: PromptStoryInput = {
  ...base, size: "landscape", narrator: "M", stageLook: "dark", title: "ถ้ารายได้หยุด",
  brief: "พนักงานออฟฟิศ อายุ 35 งานยุ่งทุกวัน วันหนึ่งรายได้หยุดกะทันหัน ค่าใช้จ่ายบ้านเดือนละ 30,000 บาท ถ้าไม่ได้วางแผนก็ลำบาก ถ้ามีประกันรายได้ ยังย้ายเข้าบ้านใหม่ได้",
  scenes: [
    scene("ถ้ารายได้หยุดกะทันหัน บ้านจะไปต่อได้ไหมครับ", "ถ้ารายได้หยุด บ้านไปต่อได้ไหม?",
      { kind: "hook", lines: ["ถ้ารายได้หยุดกะทันหัน", "บ้านจะไปต่อได้ไหม?"] }),
    shots("พนักงานออฟฟิศ อายุ 35 งานยุ่งทุกวัน เลิกงานก็เจอฝนตกหนัก กลับถึงบ้านยังต้องคิดเรื่องเงินเก็บ", "อายุ 35 งานยุ่งทุกวัน", [
      { place: "office", cast: [{ action: "sit", label: "พนักงานออฟฟิศ" }, { action: "phone" }], props: [{ kind: "phone" }], camera: "wide", words: ["อายุ 35", "งานยุ่งทุกวัน"] },
      { place: "street", cast: [{ action: "run" }], props: [{ kind: "cloud", word: "ฝนตกหนัก" }], camera: "follow", words: ["", "เลิกงานเจอฝนตกหนัก"] },
      { place: "home", cast: [{ action: "think" }], props: [{ kind: "money" }], camera: "zoomOut", words: ["กลับถึงบ้าน", "คิดเรื่องเงินเก็บ"] },
    ]),
    scene("ค่าใช้จ่ายบ้าน เดือนละ 30,000 บาท", "ค่าใช้จ่าย 30,000 บาท",
      { kind: "number", value: 30_000, unit: "บาท", tag: "ค่าใช้จ่ายต่อเดือน", who: "จ่ายทุกเดือน", trouble: "bills" }),
    shots("ไม่ได้วางแผน ก็ได้แต่ร้องไห้ ส่วนคนที่มีประกันรายได้ ยังย้ายเข้าบ้านใหม่ได้", "วางแผนไว้ก่อน ย้ายบ้านใหม่ได้", [
      {
        place: "empty", cast: [{ action: "cry", label: "ไม่ได้วางแผน" }, { action: "stand", then: "cheer", label: "มีประกันรายได้" }],
        props: [{ kind: "cloud", word: "รายได้หยุด" }, { kind: "shield", word: "ประกันรายได้" }], camera: "split",
      },
      { place: "home", cast: [{ action: "carry" }], props: [{ kind: "box" }], camera: "zoomIn", words: ["มีประกันรายได้", "ย้ายเข้าบ้านใหม่ได้"] },
    ]),
    shots("วันนี้วางแผนไว้ ก่อนรายได้หยุดนะครับ", "วางแผนก่อนรายได้หยุด", [
      { place: "empty", cast: [{ action: "stand", then: "point" }], props: [{ kind: "shield", word: "วางแผนไว้" }], camera: "zoomOut", words: ["วันนี้วางแผนไว้", "ก่อนรายได้หยุด"] },
    ]),
  ],
  pictures: [null, null, null, null, null],
};

export const STAGE_SHOT_SAMPLES: { name: string; size: VideoSize; input: PromptStoryInput }[] = [
  { name: "st-free-stage-white", size: "portrait", input: white },
  { name: "st-free-stage-mix", size: "landscape", input: mix },
];

export const STAGE_LOOK_SAMPLES: typeof STAGE_SHOT_SAMPLES = [
  { name: "st-free-stage-reflection", size: "portrait", input: { ...white, stageLook: "reflection" } },
  { name: "st-free-stage-cream", size: "portrait", input: { ...white, stageLook: "cream" } },
  { name: "st-free-stage-cinematic", size: "portrait", input: { ...white, stageLook: "cinematic" } },
];

/** a spoken line's length in the samples: about 9 letters a second, at least 2.5 s (prepare.test.ts secsOf) */
export const sampleSecs = (voice: string) => Math.max(2.5, [...voice].length / 9);
