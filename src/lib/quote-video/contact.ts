import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * How customers reach an agent (owner, 2026-10-11): the phone, LINE and photo the closing scene
 * of a วิดีโอนำเสนอ shows, edited in บัญชีของฉัน. The name is the agent's display name, unless they
 * typed one for the card here (owner, 2026-10-18). Name and phone are needed for a clip; photo, LINE
 * and the รายละเอียดเพิ่มเติม under the card (owner, 2026-10-14) are not.
 */

export const CONTACT_BUCKET = "agent-contact";
/** `name` is the ชื่อที่แสดง typed for the card; "" means the account's display name */
/** `credit` is the line at the foot of every Studio clip in place of the site's (owner, 2026-12-21); "" draws none */
export interface AgentContact { name: string; phone: string; line: string; more: string; photoPath: string | null; credit: string }
const EMPTY: AgentContact = { name: "", phone: "", line: "", more: "", photoPath: null, credit: "" };
export const NAME_MAX = 40;
export const MORE_MAX = 80;
export const MORE_LINES = 2;

const table = () => supabaseAdmin().from("ins_agent_contact");
const bucket = () => supabaseAdmin().storage.from(CONTACT_BUCKET);

/** ชื่อที่แสดง on the card: one line, at most 40 characters; "" leaves the account's name */
export function cleanContactName(raw: string): string | null {
  const s = raw.replace(/[\p{Cc}\s]+/gu, " ").trim();
  return [...s].length <= NAME_MAX ? s : null;
}

/** "081-234-5678", "+66 81 234 5678": digits with spaces, dashes or a leading +; 9–15 digits */
export function cleanPhone(raw: string): string | null {
  const s = raw.trim().replace(/\s+/g, " ");
  if (!s) return "";
  if (!/^\+?[\d\s-]+$/.test(s)) return null;
  const n = s.replace(/\D/g, "").length;
  return n >= 9 && n <= 15 ? s : null;
}

/** "@somying.plan" or a personal id: letters, digits, . _ - and an optional leading @, at most 40 */
export function cleanLine(raw: string): string | null {
  const s = raw.trim();
  if (!s) return "";
  return /^@?[A-Za-z0-9._-]{1,40}$/.test(s) ? s : null;
}

/** รายละเอียดเพิ่มเติม: free text, at most 2 lines and 80 characters so it fits under the card */
export function cleanMore(raw: string): string | null {
  const lines = raw.replace(/\r/g, "").split("\n").map((l) => l.replace(/[\p{Cc}\s]+/gu, " ").trim()).filter(Boolean);
  const s = lines.join("\n");
  return lines.length <= MORE_LINES && [...s].length <= MORE_MAX ? s : null;
}

export async function getContact(agentId: string): Promise<AgentContact> {
  // "*" so a clip is still made where the credit column (20261228_agent_credit) is not there yet: it then has none
  const { data, error } = await table().select("*").eq("agent_id", agentId).maybeSingle();
  if (error) throw new Error(`contact not read: ${error.message}`);
  return data ? { name: data.display_name ?? "", phone: data.phone ?? "", line: data.line_id ?? "", more: data.more ?? "", photoPath: data.photo_path ?? null, credit: typeof data.credit === "string" ? data.credit : "" } : EMPTY;
}

export async function saveContact(agentId: string, name: string, phone: string, line: string, more: string): Promise<void> {
  const { error } = await table().upsert({ agent_id: agentId, display_name: name, phone, line_id: line, more, updated_at: new Date().toISOString() }, { onConflict: "agent_id" });
  if (error) throw new Error(`contact not saved: ${error.message}`);
}

/** the agent's credit line (credit.ts cleanCredit already applied); "" takes it off */
export async function saveCredit(agentId: string, credit: string): Promise<void> {
  const { error } = await table().upsert({ agent_id: agentId, credit, updated_at: new Date().toISOString() }, { onConflict: "agent_id" });
  if (error) throw new Error(`credit not saved: ${error.message}`);
}

/** A new photo (already a small JPEG, made in the browser); the old one is let go. */
export async function savePhoto(agentId: string, jpeg: Buffer): Promise<string> {
  const before = (await getContact(agentId)).photoPath;
  const path = `${agentId}/${randomUUID()}.jpg`;
  const up = await bucket().upload(path, jpeg, { contentType: "image/jpeg", upsert: false });
  if (up.error) throw new Error(`photo not stored: ${up.error.message}`);
  const { error } = await table().upsert({ agent_id: agentId, photo_path: path, updated_at: new Date().toISOString() }, { onConflict: "agent_id" });
  if (error) {
    await bucket().remove([path]);
    throw new Error(`photo not saved: ${error.message}`);
  }
  if (before) await bucket().remove([before]).catch(() => undefined);
  return path;
}

export async function photoUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await bucket().createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

/** the photo as a data URI, for a picture drawn on the server; null when there is none or it cannot be read */
export async function photoDataUri(path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data, error } = await bucket().download(path);
  if (error || !data) return null;
  return `data:image/jpeg;base64,${Buffer.from(await data.arrayBuffer()).toString("base64")}`;
}
