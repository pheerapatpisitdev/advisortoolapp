import { providerKey, voiceLane } from "@/lib/ai/client";
import { cloudVoiceKey, speakLine, TtsError, TtsQuotaError, TTS_VOICES, type Narrator, type Reader, type SpeechLang } from "@/lib/ai/tts";
import { VOICE_SERVICES } from "@/lib/ai/lanes";
import { PAXA, PAXA_DEFAULT, paxaSpeaks, paxaVoice, type PaxaOffer } from "@/lib/voice/paxa";
import { paxaAccount, paxaCredits } from "@/lib/voice/paxa-speak";
import { elevenAccount, elevenVoice, ELEVEN_RESERVE, ELEVENLABS, type ElevenChoice } from "@/lib/voice/elevenlabs";

/**
 * The reader a Thai clip falls back to when Gemini's voice cannot be used (owner, 2026-10-17,
 * mockup https://claude.ai/artifact/WdDKuEDh2k42TZ9nFJjW9x, option ก): อ้อม for a woman, สมชาย for a
 * man, both on ElevenLabs' shared Thai list that every member may pick from.
 */
export const FALLBACK_VOICE = { F: "nealpwJT5tCyJFKDzEq8", M: "XLXcyPK1jTjw1pYLLcM9" } as const satisfies Record<Narrator, string>;

/** Gemini's voice can be asked: the API key on in /admin/ai, or the Cloud key; the API's daily cap is a separate check (voiceFullUntil) */
export async function geminiUsable(): Promise<boolean> {
  return Boolean(await providerKey("google").catch(() => null)) || (await cloudUsable());
}

/** the Gemini voice on Cloud can take every line (owner, 2026-10-20): it has no daily cap, so no clip need wait for 14:00 */
export async function cloudUsable(): Promise<boolean> {
  return Boolean(await cloudVoiceKey());
}

/**
 * ElevenLabs can read a clip now: a key, a paid plan (a free one may not use the library voices
 * every choice is), and credits above the reserve. An account that cannot be read counts as ready:
 * the clip itself still switches if it is not.
 */
export async function elevenReady(f?: typeof fetch): Promise<boolean> {
  const key = await providerKey(ELEVENLABS).catch(() => null);
  if (!key) return false;
  const a = await elevenAccount(key, f).catch((e) => {
    console.error("eleven account not read:", e instanceof Error ? e.message : "unknown error");
    return { left: Infinity, free: false };
  });
  return !a.free && a.left >= ELEVEN_RESERVE;
}

/** the fallback reader for this narrator, when ElevenLabs can take the clip (elevenReady) */
export async function fallbackReader(narrator: Narrator, f?: typeof fetch): Promise<ElevenChoice | null> {
  return (await elevenReady(f)) ? elevenVoice(FALLBACK_VOICE[narrator]) ?? null : null;
}

export interface Spoken { pcm: Buffer; costThb: number }

/** the voice order as set on ตั้งค่า AI; the owner's own when it cannot be read */
const orderNow = () => voiceLane().catch((): string[] => [...VOICE_SERVICES]);

/**
 * Paxa Labs can read these lines now: a key, and credits for all of them, so a clip is never left half
 * read. An account that cannot be read counts as ready: the clip itself still switches if it is not.
 */
export async function paxaReady(lines: string[] = [], f?: typeof fetch): Promise<boolean> {
  const key = await providerKey(PAXA).catch(() => null);
  if (!key) return false;
  const left = await paxaAccount(key, { fetch: f }).then((a) => a.left, (e) => {
    console.error("paxa account not read:", e instanceof Error ? e.message : "unknown error");
    return Infinity;
  });
  return left >= Math.max(paxaCredits(lines), PAXA_RESERVE);
}
/** credits a clip is not started under: about one clip's lines */
const PAXA_RESERVE = 20;

/** Paxa may read a clip that named no voice of its, in this language: on in the order, and ready */
export async function paxaUsable(lang: SpeechLang = "th"): Promise<boolean> {
  return paxaSpeaks(lang) && (await orderNow()).includes("paxa") && (await paxaReady());
}

/** what a clip form shows of Paxa: its voices with a key held, and whether it stands before every other voice that has one */
export async function paxaOffer(): Promise<PaxaOffer> {
  const has = (p: string) => providerKey(p).then(Boolean, () => false);
  const [paxa, api, cloud, eleven, order] = await Promise.all([has(PAXA), has("google"), cloudUsable(), has(ELEVENLABS), orderNow()]);
  const held: Record<string, boolean> = { paxa, "gemini-api": api, "gemini-cloud": cloud, elevenlabs: eleven };
  return { on: paxa, first: order.find((w) => held[w]) === "paxa" };
}

/** one company's turn at a clip */
type Step = { by: "paxa" } | { by: "elevenlabs" } | { by: "gemini"; ways: string[] };

/** the order as steps, one company each: the two Gemini ways side by side are one, being the same voice */
function stepsOf(order: string[]): Step[] {
  const steps: Step[] = [];
  for (const way of order) {
    const last = steps.at(-1);
    if (way === "paxa" || way === "elevenlabs") steps.push({ by: way });
    else if (last?.by === "gemini") last.ways.push(way);
    else steps.push({ by: "gemini", ways: [way] });
  }
  return steps;
}

/**
 * Every line of a clip spoken. The voice the member chose goes first; then the order เสียงพากย์คลิป on
 * ตั้งค่า AI, exactly as it stands there (owner, 2026-12-20: until then ElevenLabs waited behind both
 * Gemini ways wherever it was put). A company that fails part way hands the WHOLE clip to the next, so one
 * clip never has two voices; the two Gemini ways may share one, being the same voice. Paxa reads Thai,
 * English and Chinese, ElevenLabs Thai alone; other languages are Gemini's.
 *
 * A chosen ElevenLabs voice that cannot speak goes to Google's narrator of the same sex, Kore or Orus
 * (owner, 2026-10-20, mockup https://claude.ai/artifact/J34jDCp3JK3adTytUcZ36f, ก ก), and only then to
 * Paxa. `instead` names who read in place of a chosen ElevenLabs or Paxa voice, for the clip's card;
 * `fellBackTo` the ElevenLabs reader of a clip that did not ask for it; `by` who read it.
 */
export async function speakClip(lines: string[], o: {
  task: string; narrator: Narrator; lang: SpeechLang; voice?: string; fetch?: typeof fetch;
  /** one of Gemini's 30 voices by name; without it the narrator's own */
  gemini?: string;
  /** one of Paxa's voices by id */
  paxa?: string;
  /** runs `fn` over the lines, `n` at a time */
  pool: <T, R>(items: T[], n: number, fn: (t: T, i: number) => Promise<R>) => Promise<R[]>;
  onLine?: () => void; onSwitch?: () => void;
}): Promise<{ spoken: Spoken[]; fellBackTo: ElevenChoice | null; instead: string | null; by: Step["by"] }> {
  // ElevenLabs' Starter plan takes three lines at a time: two at once stays under it. The others three
  // at a time, not every line at once, which ran into Gemini's per-minute limit (owner, 2026-10-18)
  const run = (as: Reader) => o.pool(lines, as.voice ? 2 : 3, (line) =>
    speakLine(line, o.task, { ...as, narrator: o.narrator, lang: o.lang, fetch: o.fetch }).then((r) => { o.onLine?.(); return r; }));

  const order = await orderNow();
  const ways = order.filter((w): w is string => w === "gemini-api" || w === "gemini-cloud");
  const gemini: Step[] = ways.length ? [{ by: "gemini", ways }] : [];
  const others = (by: Step["by"]) => stepsOf(order.filter((w) => (by === "gemini" ? !ways.includes(w) : w !== by)));
  const chosen: Step["by"] | null = o.voice ? "elevenlabs" : o.paxa ? "paxa" : o.gemini ? "gemini" : null;
  const steps: Step[] = chosen === "elevenlabs" ? [{ by: "elevenlabs" }, ...gemini, ...stepsOf(order.filter((w) => w === "paxa"))]
    : chosen === "paxa" ? [{ by: "paxa" }, ...others("paxa")]
    : chosen === "gemini" ? [...gemini, ...others("gemini")]
    : stepsOf(order);

  let failed: TtsError | undefined;
  for (const step of steps) {
    const own = step.by === chosen;
    let as: Reader;
    let name: string;
    let fellBackTo: ElevenChoice | null = null;
    if (step.by === "paxa") {
      if (!paxaSpeaks(o.lang) || !(await paxaReady(lines, o.fetch))) continue;
      as = { paxa: own ? o.paxa! : PAXA_DEFAULT[o.narrator] };
      name = `Paxa (${paxaVoice(as.paxa)?.name ?? as.paxa})`;
    } else if (step.by === "elevenlabs") {
      // known not to speak (no key, free plan, out of credits): passed over, nothing spent on it
      if (o.lang !== "th" || !(await elevenReady(o.fetch))) continue;
      fellBackTo = own ? null : elevenVoice(FALLBACK_VOICE[o.narrator]) ?? null;
      as = { voice: own ? o.voice! : FALLBACK_VOICE[o.narrator] };
      name = `ElevenLabs (${elevenVoice(as.voice)?.name ?? as.voice})`;
    } else {
      as = { gemini: own ? o.gemini : undefined, only: step.ways };
      name = `Google (${as.gemini ?? TTS_VOICES[o.narrator]})`;
    }
    if (failed) o.onSwitch?.();
    try {
      const spoken = await run(as);
      return { spoken, fellBackTo, instead: (o.voice || o.paxa) && !own ? name : null, by: step.by };
    } catch (e) {
      if (!(e instanceof TtsError)) throw e;
      console.error(`tts: ${step.by} not usable, on to the next in the order -`, e.message);
      // the day's cap is the reason the clip's card needs (voiceFullUntil), whoever failed after it
      if (!(failed instanceof TtsQuotaError)) failed = e;
    }
  }
  throw failed ?? new TtsError("ไม่มีเสียงพากย์ที่ใช้ได้ตอนนี้ ลองใหม่ภายหลัง");
}
