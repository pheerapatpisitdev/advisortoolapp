/**
 * Paxa Labs, a Thai voice company (owner, 2026-12-20: "ให้ Paxa เป็นตัวหลัก", mockup
 * https://claude.ai/artifact/UZ99gNiaKF4NDJpfyDBAK5, ข): the first voice a clip is read by. The list and
 * the names only — safe in the browser; speaking is in paxa-speak.ts. Its key lives with the AI keys as "paxa".
 */
export const PAXA = "paxa";
export const PAXA_MODEL = "paxa-tts-flash-v2";

/** the languages Paxa reads; a clip in any other stays with Google */
const PAXA_LANGS = ["th", "en", "zh"];
export const paxaSpeaks = (lang: string): boolean => PAXA_LANGS.includes(lang);

export interface PaxaChoice { id: string; name: string; sex: "F" | "M"; tag: string }

/** twelve of Paxa's fifty voices, as the mockup listed them; `sex` sets the ครับ / ค่ะ endings */
export const PAXA_VOICES: PaxaChoice[] = [
  { id: "foithong", name: "ฝอยทอง", sex: "F", tag: "เล่าเรื่องน่าฟัง" },
  { id: "nomyen", name: "นมเย็น", sex: "F", tag: "สดใส กระฉับกระเฉง" },
  { id: "baitoey", name: "ใบเตย", sex: "F", tag: "ใจเย็น น่าเชื่อใจ" },
  { id: "salim", name: "ซ่าหริ่ม", sex: "F", tag: "เป็นกันเอง" },
  { id: "saku", name: "สาคู", sex: "F", tag: "ชัด สุขุม" },
  { id: "tako", name: "ตะโก้", sex: "F", tag: "สบาย ๆ" },
  { id: "kaprao", name: "กะเพรา", sex: "M", tag: "สบาย ๆ เป็นกันเอง" },
  { id: "khanomkrok", name: "ขนมครก", sex: "M", tag: "ผู้ใหญ่ ใจเย็น" },
  { id: "massaman", name: "มัสมั่น", sex: "M", tag: "ทุ้ม หนักแน่น" },
  { id: "thongek", name: "ทองเอก", sex: "M", tag: "ชัด แบบผู้ประกาศ" },
  { id: "khaotom", name: "ข้าวต้ม", sex: "M", tag: "อบอุ่น แบบคุณพ่อ" },
  { id: "chuchi", name: "ฉู่ฉี่", sex: "M", tag: "ชัด แบบวิทยากร" },
];

/** who reads a clip that named no voice, while Paxa stands first: the two nearest the old "เล่าให้เพื่อนฟัง" ask */
export const PAXA_DEFAULT = { F: "foithong", M: "kaprao" } as const;

/** a voice on the list, by id; anything else is no voice at all */
export const paxaVoice = (id: unknown): PaxaChoice | undefined =>
  typeof id === "string" && id ? PAXA_VOICES.find((v) => v.id === id) : undefined;

/** a voice's sample, spoken once with our own key and kept (src/app/studio/voice-sample/[id]/route.ts) */
export const paxaSample = (id: string): string => `/studio/voice-sample/${id}`;

/** Paxa on a clip form: none of it without a key; `first` when it reads a clip that named no voice */
export interface PaxaOffer { on: boolean; first: boolean }
export const NO_PAXA: PaxaOffer = { on: false, first: false };
