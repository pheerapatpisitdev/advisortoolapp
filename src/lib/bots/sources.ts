import { AsyncLocalStorage } from "node:async_hooks";
import { noteAfterAnswer } from "@/lib/assistant/unanswered";
import { SOURCES, type SourceKey } from "./switches";

/**
 * The data sets closed for the chat turn being answered (/admin/bots).
 *
 * Carried around the turn rather than handed down it: the sets are read at a dozen places, some
 * of them many calls deep in the plans' own brains. Outside a turn — the website's ถาม AI, the
 * cards, the daily review — nothing is closed.
 */
const turn = new AsyncLocalStorage<ReadonlySet<SourceKey>>();

export function withSources<T>(closed: readonly SourceKey[], run: () => Promise<T>): Promise<T> {
  return turn.run(new Set(closed), run);
}

export const sourceOn = (key: SourceKey): boolean => !turn.getStore()?.has(key);

/** the names of what is closed, for the model to be told it does not have them */
export const closedNames = (): string[] => SOURCES.filter((s) => !sourceOn(s.key)).map((s) => s.label);

export const CHECK_FIRST = "ข้อนี้ขอเช็กให้ก่อนนะครับ เดี๋ยวแอดมินกลับมาตอบในแชทนี้ครับ";
export const CHECK_FIRST_EN = "Let me check this one for you first. I'll get back to you right here in this chat.";

/**
 * A written answer, or the promise to check when its set is closed. A question the set would not
 * have answered stays undefined, so the turn goes on exactly as it does with the set open.
 */
export function fromSource(key: SourceKey, question: string, answer: string | undefined, lang: "th" | "en" = "th"): string | undefined {
  if (answer === undefined || sourceOn(key)) return answer;
  // somebody has to come back to it: /admin/crm lists it with the questions nobody answered
  noteAfterAnswer({ question, route: "closed-data" });
  return lang === "en" ? CHECK_FIRST_EN : CHECK_FIRST;
}
