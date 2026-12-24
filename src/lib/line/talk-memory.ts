import type { ChatMessage } from "@/lib/ai/types";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * What was said in this chat before the message now being answered: the last hour and a half from the transcript, whose
 * contact details are already taken out. The session keeps three exchanges, too few to follow a talk between cards.
 */
const MINUTES = 90;
const TURNS = 12;

export async function chatBefore(userHash: string, otherwise: ChatMessage[], now = Date.now()): Promise<ChatMessage[]> {
  try {
    const { data, error } = await supabaseAdmin().from("ins_transcripts").select("role, text")
      .eq("channel", "line").eq("user_hash", userHash).gte("at", new Date(now - MINUTES * 60_000).toISOString())
      .order("at", { ascending: false }).order("id", { ascending: false }).limit(TURNS + 5);
    if (error || !data) return otherwise;
    const rows = data as { role: string; text: string }[];
    // the burst being answered is already written down: it is the message, not what came before it
    const at = rows.findIndex((r) => r.role !== "customer");
    if (at < 0) return [];
    return rows.slice(at, at + TURNS).reverse().map((r) => ({ role: r.role === "customer" ? "user" : "assistant", content: r.text }));
  } catch {
    return otherwise;
  }
}
