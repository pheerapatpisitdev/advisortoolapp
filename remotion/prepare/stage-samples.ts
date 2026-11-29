import type { PromptScene, PromptStoryInput, StageLayout } from "@/lib/prompt-story/types";
import type { VideoSize } from "@/lib/quote-video/timeline";

/**
 * ละครตัวเส้น's two sample clips (design "stage", owner 2026-11-29, spec "Shipping"): prepare.test.ts writes them as
 * props/st-free-stage.json (portrait) and props/st-free-stage-2.json (landscape), and tests/prompt-story/stage-clip.test.tsx
 * draws every scene of them. Between them every kind, every trouble and every help appears, each trouble and help once.
 * Every word is held to the brief by the app's own check (prepare.test.ts throws on a reason).
 */

const scene = (voice: string, screen: string, stage: StageLayout): PromptScene => ({ voice, screen, picture: "", stage });

const base = { product: "FREESTORY", caption: "", style: "flat", painter: "standard", design: "stage", faces: { narrator: "m03" } } as const;

/** portrait: hook, split storm/umbrella, number bills, rescue shop, alone hospital, end */
const shop: PromptStoryInput = {
  ...base, size: "portrait", narrator: "M", title: "ร้านจะไปต่อได้ไหม",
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
  ...base, size: "landscape", narrator: "F", title: "วางแผนไว้ก่อน",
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

/** a spoken line's length in the samples: about 9 letters a second, at least 2.5 s (prepare.test.ts secsOf) */
export const sampleSecs = (voice: string) => Math.max(2.5, [...voice].length / 9);
