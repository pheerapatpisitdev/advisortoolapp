import type { SpeechLang } from "@/lib/ai/tts";
import { paxaSpeaks } from "@/lib/voice/paxa";
import type { PickedVoice } from "@/lib/voice/picked";
import { voiceFullUntil } from "./make";
import { cloudUsable, fallbackReader, geminiUsable, paxaReady, paxaUsable } from "./speak";
import { bangkokClock, voiceFullNotice } from "./voice-quota";

/** The voice a clip form asked for, before anything is held: shared by every clip's action. */

/** a clip no voice can read now is not started: it would only fail */
export async function voiceRefusal(asked: Pick<PickedVoice, "voice" | "paxa">, lang: SpeechLang = "th"): Promise<string | null> {
  // an ElevenLabs voice that cannot speak no longer stops the clip: it is read in Google's voice of
  // the same sex instead, without the +฿2 (owner, 2026-10-20, ก ก ก — speakClip)
  if (asked.voice) return null;
  const thai = lang === "th";
  // Paxa Labs reads it: the member's own pick, or where the order has it (owner, 2026-12-20)
  if (asked.paxa && paxaSpeaks(lang) ? await paxaReady() : await paxaUsable(lang)) return null;
  // the Gemini voice on Cloud reads whatever the API's day cap leaves (owner, 2026-10-20)
  if (await cloudUsable()) return null;
  // Gemini cannot read it, but a Thai clip goes on to อ้อม / สมชาย (owner, 2026-10-17)
  const geminiOk = await geminiUsable();
  if (thai && (!geminiOk || (await voiceFullUntil().catch(() => null)))) {
    if (await fallbackReader("F").catch(() => null)) return null;
  }
  if (!geminiOk) return thai ? "เสียงพากย์ Google ใช้ไม่ได้ตอนนี้ เลือกเสียง ElevenLabs แทน" : "เสียงพากย์ภาษานี้ใช้ Google ซึ่งใช้ไม่ได้ตอนนี้ ลองใหม่ภายหลัง";
  // a wrong answer here only hides the warning; the clip itself still fails with the reason
  const until = await voiceFullUntil().catch((e) => {
    console.error("voice quota not read:", e instanceof Error ? e.message : "unknown error");
    return null;
  });
  return until ? voiceFullNotice(bangkokClock(until)) : null;
}
