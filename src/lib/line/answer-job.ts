import { eachBySender } from "@/lib/chat/batch";
import { handle, type LineEvent } from "@/lib/line/conversation";
import { defineJob } from "@/lib/later";

/**
 * The official account's answers to one webhook call, after its 200 has gone back
 * (src/lib/later.ts): different people side by side, one person's events in order
 * (src/lib/chat/batch.ts).
 */
export const lineAnswers = defineJob<{ events: LineEvent[]; destination: string }>(
  "line-answers",
  ({ events, destination }) => eachBySender(
    events,
    (event) => event.source?.userId,
    (event, later) => handle(event, destination, {
      followed: later.some((e) => e.type === "message" && e.message?.type === "text" && Boolean(e.message.text?.trim())),
    }),
    "line",
  ),
);
