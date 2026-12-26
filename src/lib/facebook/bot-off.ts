import { languageOf, isExpatPage } from "@/lib/assistant/expat";
import { claimEvent } from "@/lib/chat/session";
import { keepTranscript, type Thread } from "@/lib/chat/transcript";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { sendMessage } from "./client";

/** What a customer is told, once, while the Page's bot is off (owner chose ข, 2026-12-25). */
export const BOT_OFF = "ได้รับข้อความแล้วครับ เดี๋ยวแอดมินมาตอบในแชทนี้นะครับ";
export const BOT_OFF_EN = "Thanks, we've got your message. Our team will reply to you right here in this chat.";

/**
 * Whether this person was already told since the bot went off. The transcript keeps ninety days,
 * where the event ids below are pruned after seven. Unreadable counts as told: silence is what
 * they get next anyway, and the same line twice is what the owner asked not to have.
 */
async function told(userHash: string, since: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin().from("ins_transcripts").select("id")
    .eq("channel", "facebook").eq("user_hash", userHash).eq("role", "bot").in("text", [BOT_OFF, BOT_OFF_EN])
    .gte("at", since).limit(1);
  if (error) {
    console.error("bot-off notice not looked up, staying silent:", error.message);
    return true;
  }
  return Boolean(data?.length);
}

/** Tells them a person will answer, the first time they write since `since`; nothing after that. */
export async function acknowledgeOff(psid: string, thread: Thread, since: string, text: string): Promise<void> {
  if (await told(thread.userHash, since)) return;
  // two messages arriving together both find nothing in the transcript; only one takes this
  if (!(await claimEvent("facebook", `bot-off:${thread.userHash}:${since}`))) return;
  const words = isExpatPage(thread.pageId) && languageOf(text) === "en" ? BOT_OFF_EN : BOT_OFF;
  await sendMessage(psid, words, undefined, { pageId: thread.pageId });
  await keepTranscript(thread, [{ role: "bot", text: words }]);
}
