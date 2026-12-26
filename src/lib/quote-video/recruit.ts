import type { ClipLook, ClipPage, AngleId, Who } from "@/lib/recruit/clip";
import { spokenBy } from "./script";
import { LEAD, planScenes, wordTimes, type ScenePlan } from "./timeline";

/**
 * คลิปชวนคน of Advisor Recruit (owner, 2026-12-26): the clip a manager makes for the one person they talked to
 * (src/lib/recruit/clip.ts). It is a clip like any other, spoken, drawn by Remotion and kept in ins_quote_videos,
 * and shown on none of Studio's boards: it is found in the person's own presentation (deckId). Its pages are kept
 * as they were read on the page, so the clip says what the manager saw. The nickname is in those lines alone:
 * customer_name stays empty, and no alert names it.
 */
export interface RecruitVideoInput {
  product: "RECRUIT";
  deckId: string;
  angle: AngleId;
  who: Who;
  look: ClipLook;
  pages: ClipPage[];
  narrator?: "F" | "M";
  voice?: string;
  gemini?: string;
  paxa?: string;
}
export const isRecruitInput = (v: unknown): v is RecruitVideoInput => (v as { product?: unknown } | null)?.product === "RECRUIT";

/** the lines it speaks, a page each */
export const recruitScript = (v: RecruitVideoInput, narrator: "F" | "M"): { key: "recruit"; voice: string }[] =>
  v.pages.map((p) => ({ key: "recruit", voice: spokenBy(p.say.join(" "), narrator) }));

/** the last page stays up long enough to read the name and the number */
const TAIL_PAGE = 0.9, TAIL_LAST = 2.6;

export function recruitPlans(v: RecruitVideoInput, narrator: "F" | "M", secs: number[], said?: ({ from: number; to: number }[] | null)[]) {
  const script = recruitScript(v, narrator);
  if (secs.length !== script.length) throw new Error("voice lengths do not match the script");
  const plans = planScenes(script.map((s, i) => ({ key: s.key, voice: s.voice, voiceSec: secs[i], tail: i === script.length - 1 ? TAIL_LAST : TAIL_PAGE, ...(said?.[i] ? { said: said[i]! } : {}) })));
  return { script, plans };
}

/** when each phrase of a page is said, in seconds from the clip's start: heard in the voice when it could be, by letters otherwise */
export function phraseTimes(page: ClipPage, plan: Pick<ScenePlan, "start">, voice: string, sec: number, said?: { from: number }[] | null): number[] {
  const guessed = wordTimes(voice, sec), from = said?.length === guessed.length ? said.map((w) => LEAD + w.from) : guessed.map((w) => w.from);
  let word = 0;
  return page.say.map((phrase) => {
    const at = from[word] ?? LEAD;
    word += phrase.split(" ").filter(Boolean).length;
    return Math.round((plan.start + at) * 1000) / 1000;
  });
}
