import { speakLine } from "@/lib/ai/tts";
import { keptVoiceUrl } from "@/lib/survey/voice";
import type { PaxaChoice } from "./paxa";

export const PAXA_SAMPLE_TASK = "voice-sample";

const said = (sex: "F" | "M") => (sex === "F"
  ? "สวัสดีค่ะ วันนี้มีเรื่องความคุ้มครองดี ๆ มาเล่าให้ฟัง ฟังจบแล้วสงสัยตรงไหน ทักมาถามได้เลยนะคะ"
  : "สวัสดีครับ วันนี้มีเรื่องความคุ้มครองดี ๆ มาเล่าให้ฟัง ฟังจบแล้วสงสัยตรงไหน ทักมาถามได้เลยนะครับ");

/** A link to a Paxa voice's sample: spoken once with our own key, then kept, so every later listen is free. */
export const paxaSampleUrl = (v: PaxaChoice): Promise<string> =>
  keptVoiceUrl(`voice-samples/paxa/${v.id}.wav`, () => speakLine(said(v.sex), PAXA_SAMPLE_TASK, { paxa: v.id }));
