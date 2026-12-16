import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

/**
 * Who an AI call was made for, carried in async context the way a wallet round's meter is
 * (src/lib/wallet/round.ts).
 *
 * The owner wants to see who uses AI and how much before deciding whether to charge for it
 * (owner, 2026-10-10). A question or a Studio round is many calls, made deep inside code that
 * does not know who asked; so the caller opens a context once and recordUsage
 * (src/lib/ai/ledger.ts) writes it on every ledger line. `askId` ties one question's calls
 * together. Outside a context (the customer bots) both are null.
 */
export interface Who {
  agentId: string;
  askId: string;
  /** what the round is about, in a few words, for the owner's Telegram (nameRound); never written to the ledger */
  topic?: string;
}

const who = new AsyncLocalStorage<Who>();

/** runs `fn` as one question or round of `agentId`; an empty id runs it untagged */
export function asWho<T>(agentId: string | null | undefined, fn: () => Promise<T>): Promise<T> {
  if (!agentId) return fn();
  return who.run({ agentId, askId: randomUUID() }, fn);
}

export const currentWho = (): Who | undefined => who.getStore();

/**
 * Says what the running round is about — the clip's plan and hook, the post's plan, the question —
 * so the owner's Telegram can tell which piece of work it was (owner, 2026-12-16: "ระบุได้ไหมว่า
 * วิดีโอนั้นคือวิดีโออะไร"). Call it before the round's first AI call: that call's ledger line sends
 * the message (src/lib/ai/activity-alert.ts). Outside a round, or with nothing to say, it does nothing.
 * Never put a customer's name in it.
 */
export function nameRound(topic: string | null | undefined): void {
  const store = who.getStore();
  const t = typeof topic === "string" ? topic.trim() : "";
  if (store && t) store.topic = t;
}
