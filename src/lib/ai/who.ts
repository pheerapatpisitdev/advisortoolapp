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
  /** baht the round's AI has cost so far: recordUsage adds each call (src/lib/ai/ledger.ts) */
  spentThb?: number;
  /** work left for when the round ends: the owner's message, sent with the round's whole cost */
  atEnd?: () => Promise<unknown>;
}

const who = new AsyncLocalStorage<Who>();

/** runs `fn` as one question or round of `agentId`; an empty id runs it untagged */
export function asWho<T>(agentId: string | null | undefined, fn: () => Promise<T>): Promise<T> {
  if (!agentId) return fn();
  const store: Who = { agentId, askId: randomUUID() };
  return who.run(store, async () => {
    try {
      return await fn();
    } finally {
      // the owner's message goes once the round is over, so it can say what the whole round cost
      // (owner, 2026-12-16); it never fails the round
      if (store.atEnd) await store.atEnd().catch((e) => console.error("[who] round end:", e));
    }
  });
}

export const currentWho = (): Who | undefined => who.getStore();

/**
 * Says what the running round is about — the clip's plan and hook, the post's plan, the question —
 * so the owner's Telegram can tell which piece of work it was (owner, 2026-12-16: "ระบุได้ไหมว่า
 * วิดีโอนั้นคือวิดีโออะไร"). Call it before the round's first AI call: that call's ledger line sends
 * the message (src/lib/ai/activity-alert.ts). Outside a round, or with nothing to say, it does nothing.
 * Never put a customer's name in it.
 */
export function nameRound(topic: string | null | undefined, opts: { spentBefore?: number | null } = {}): void {
  const store = who.getStore();
  if (!store) return;
  const t = typeof topic === "string" ? topic.trim() : "";
  if (t) store.topic = t;
  // what the work cost before this round, written down elsewhere (a clip's script, voice and
  // pictures, on its row): counted in, so the message gives the whole price of the piece
  const before = Number(opts.spentBefore);
  if (Number.isFinite(before) && before > 0) store.spentThb = (store.spentThb ?? 0) + before;
}
