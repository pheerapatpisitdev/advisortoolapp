import { elevenVoice } from "./elevenlabs";
import { geminiVoice } from "./gemini";
import { paxaSpeaks, paxaVoice } from "./paxa";

/** the voice part of a clip's row: one company's voice at most, and the narrator its sex makes */
export interface PickedVoice { narrator: "F" | "M"; voice?: string; paxa?: string; gemini?: string }

/**
 * The voice a clip form asked for, kept only where it is on our lists and reads the clip's language:
 * an ElevenLabs voice, else one of Paxa's, else one of Gemini's; none of them leaves the narrator alone.
 * The voice's own sex sets the ครับ / ค่ะ endings.
 */
export function pickedVoice(v: { narrator?: unknown; voice?: unknown; paxa?: unknown; gemini?: unknown } | null | undefined, lang = "th"): PickedVoice {
  const eleven = lang === "th" && typeof v?.voice === "string" ? elevenVoice(v.voice) : undefined;
  if (eleven) return { narrator: eleven.sex, voice: eleven.id };
  const paxa = paxaSpeaks(lang) ? paxaVoice(v?.paxa) : undefined;
  if (paxa) return { narrator: paxa.sex, paxa: paxa.id };
  const gemini = geminiVoice(v?.gemini);
  if (gemini) return { narrator: gemini.sex, gemini: gemini.name };
  return { narrator: v?.narrator === "M" ? "M" : "F" };
}
