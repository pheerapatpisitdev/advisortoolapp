import { supabaseAdmin } from "@/lib/supabase/admin";
import { freshDraft, type ClipDraft } from "@/lib/line/clip-order";
import { freshQuote, type QuoteDraft } from "@/lib/line/premium-read";

/**
 * The agents ผู้ช่วยในแชท LINE is on for, and the quote each is putting together, on their LINE row
 * (ins_agent_line.assistant_on, quote_draft; 20261229_line_assistant.sql). On from the moment an
 * agent links their LINE (agent-line.ts), and off for everybody where the columns are not there yet: the chat then
 * answers as it always has.
 */

const rows = () => supabaseAdmin().from("ins_agent_line");

export interface Assisted { agentId: string; quote: QuoteDraft | null; clip: ClipDraft | null }

let missingSaid = false;

/** the agent behind this LINE when the assistant is on for them; null for a customer and for every other agent */
export async function assistedAgent(lineUserId: string): Promise<Assisted | null> {
  const { data, error } = await rows().select("agent_id, assistant_on, quote_draft, clip_draft").eq("line_user_id", lineUserId).eq("assistant_on", true).limit(1);
  if (error) {
    // the code may be out before its columns: said once, not on every message
    if (!missingSaid) console.warn("[line] assistant off, row not read:", error.message);
    missingSaid = true;
    return null;
  }
  const r = ((data ?? []) as { agent_id: string; assistant_on: unknown; quote_draft: unknown; clip_draft: unknown }[])[0];
  return r?.assistant_on === true ? { agentId: r.agent_id, quote: freshQuote(r.quote_draft), clip: freshDraft(r.clip_draft) } : null;
}

/**
 * The agent behind this LINE, or null when nobody has linked it. Where two accounts share one LINE it is the one the
 * assistant is on for; an agent linked before the assistant came on by itself is answered too (owner, 2026-12-25:
 * every linked agent's menu answers in the chat). Throws when the row cannot be read: an agent must not be told to
 * prove who they are because the database was slow.
 */
export async function agentOfLine(lineUserId: string): Promise<Assisted | null> {
  const { data, error } = await rows().select("agent_id, assistant_on, quote_draft, clip_draft").eq("line_user_id", lineUserId).limit(10);
  if (error) throw new Error(`agent line not read: ${error.message}`);
  const all = (data ?? []) as { agent_id: string; assistant_on: unknown; quote_draft: unknown; clip_draft: unknown }[];
  const r = all.find((x) => x.assistant_on === true) ?? all[0];
  return r ? { agentId: r.agent_id, quote: freshQuote(r.quote_draft), clip: freshDraft(r.clip_draft) } : null;
}

export async function keepQuote(agentId: string, draft: QuoteDraft | null): Promise<void> {
  const { error } = await rows().update({ quote_draft: draft }).eq("agent_id", agentId);
  if (error) throw new Error(`quote not kept: ${error.message}`);
}

/** the quote as it stands now, for work that finished after the chat moved on */
export async function quoteNow(agentId: string): Promise<QuoteDraft | null> {
  const { data, error } = await rows().select("quote_draft").eq("agent_id", agentId).limit(1);
  if (error) throw new Error(`quote not read: ${error.message}`);
  return freshQuote(((data ?? []) as { quote_draft: unknown }[])[0]?.quote_draft);
}
