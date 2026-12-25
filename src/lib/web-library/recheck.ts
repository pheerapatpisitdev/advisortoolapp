import { readPage, Unreadable } from "./fetch-page";
import { openChanges } from "./item";
import { compare } from "./read-with-ai";
import { changeItem, dueItems, type KeptItem } from "./store";

/**
 * Looks at an item's website again. What differs is written beside the item for the owner to decide on; its
 * points never change by themselves, since a presentation or an answer may be standing on them.
 */
export async function lookAgain(item: KeptItem, asked: boolean): Promise<"same" | "changed"> {
  const checked_at = new Date().toISOString();
  const page = await readPage(item.url!);
  // the weekly look asks the AI only about a page whose words have moved; a look the owner asked for always does
  if (!asked && page.hash === item.pageHash) {
    await changeItem(item.id, { checked_at });
    return item.changes.length ? "changed" : "same";
  }
  const seen = openChanges(item.points, await compare(item.points, page));
  const changes = asked ? seen : seen.filter((c) => !item.settled.includes(c.was));
  await changeItem(item.id, { checked_at, page_hash: page.hash, changes });
  return changes.length ? "changed" : "same";
}

export interface LookedAt { looked: number; changed: number; unreadable: number; failed: number }

/** every item due, a few at a time, stopping while there is still time to answer */
export async function lookAtDue(budgetMs = 220_000): Promise<LookedAt> {
  const until = Date.now() + budgetMs;
  const due = await dueItems();
  const done: LookedAt = { looked: 0, changed: 0, unreadable: 0, failed: 0 };
  const next = async () => {
    for (let item = due.shift(); item && Date.now() < until; item = due.shift()) {
      try {
        if ((await lookAgain(item, false)) === "changed") done.changed++;
        done.looked++;
      } catch (e) {
        console.error(`library item ${item.id} not looked at:`, e instanceof Error ? e.message : e);
        if (!(e instanceof Unreadable)) { done.failed++; continue; }
        // a website that is down waits its week like the rest, or it would be first in the queue for ever
        done.unreadable++;
        await changeItem(item.id, { checked_at: new Date().toISOString() }).catch((err: unknown) => console.error("library look not noted:", err));
      }
    }
  };
  await Promise.all([next(), next(), next(), next()]);
  return done;
}
