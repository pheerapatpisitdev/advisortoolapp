import { randomUUID } from "node:crypto";
import { paysNothing, type Viewer } from "@/lib/auth/access";
import type { Budget, Focus, Pick1 } from "@/lib/line/prep-plan";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * The customer an agent is getting ready for (ins_agent_line.prep_draft, 20270101_line_prep.sql), how many times this
 * month they have used it, and what each time cost. Free while it is on trial (owner, 2026-12-25: "เปิดฟรีแบบ
 * จำกัดครั้ง แล้ววัดค่า AI จริง"): the ledger holds every AI line, and one ins_audit row a reply holds its sum, so the
 * price of one whole job is the sum of its rows by `target`.
 */

/** jobs one agent may start in a calendar month while it is free; changes to a job are not counted */
export const FREE_PREPS = 10;
/** a job is remembered this long, then deleted (prunePreps) */
export const PREP_DAYS = 7;
/** ins_audit: a job delivered for the first time, and every later reply about it that the AI had a hand in */
export const PREP = "line-prep";
export const PREP_MORE = "line-prep-more";
/** AI rounds one job may take: a real one takes a handful */
export const PREP_ROUNDS = 15;

export type PrepNeed = "person" | "sex" | "age" | "budget" | "per";

export interface PrepJob {
  id: string;
  /** when the chat last touched it, ISO */
  at: string;
  customer?: string;
  sex?: "M" | "F";
  age?: number;
  budget?: Budget;
  /** a budget said without its period, waiting on ต่อปี or ต่อเดือน */
  bare?: number;
  focus?: Focus;
  /** a health or group cover already there: none is offered */
  hasHealth?: boolean;
  /** what the agent has already found out, so it is not asked again */
  asksDone?: ("cover" | "family")[];
  /** "พรุ่งนี้", and the day it was said on */
  when?: string;
  saidOn?: string;
  /** what the bot has just asked for */
  asked?: PrepNeed;
  /** the first card's arrangements by their numbers, and the ones shown last */
  numbered?: Pick1[][];
  shown?: Pick1[][];
  /** the one the agent settled on */
  using?: Pick1[];
  /** delivered at least once: counted already */
  sent?: boolean;
  rounds?: number;
}

const rows = () => supabaseAdmin().from("ins_agent_line");

export const newJob = (now = new Date()): PrepJob => ({ id: randomUUID(), at: now.toISOString() });

export function freshJob(raw: unknown, now = Date.now()): PrepJob | null {
  if (!raw || typeof raw !== "object") return null;
  const j = raw as PrepJob;
  const at = Date.parse(String(j.at ?? ""));
  return typeof j.id === "string" && Number.isFinite(at) && now - at <= PREP_DAYS * 86_400_000 ? { ...j } : null;
}

let missingSaid = false;

/** the job of this agent; `off` where it cannot be kept, and nothing of this is offered */
export async function readJob(agentId: string): Promise<{ off: true } | { off: false; job: PrepJob | null }> {
  const { data, error } = await rows().select("prep_draft").eq("agent_id", agentId).limit(1);
  if (error) {
    if (!missingSaid) console.warn("[line] prep off, job not read:", error.message);
    missingSaid = true;
    return { off: true };
  }
  return { off: false, job: freshJob(((data ?? []) as { prep_draft?: unknown }[])[0]?.prep_draft) };
}

export async function keepJob(agentId: string, job: PrepJob | null): Promise<void> {
  const { error } = await rows().update({ prep_draft: job }).eq("agent_id", agentId);
  if (error) throw new Error(`prep not kept: ${error.message}`);
}

/** jobs past their seven days, taken out for good; run once a day with the old chats (api/chat-review) */
export async function prunePreps(now = new Date()): Promise<void> {
  const cutoff = new Date(now.getTime() - PREP_DAYS * 86_400_000).toISOString();
  const { error } = await rows().update({ prep_draft: null }).lt("prep_draft->>at", cutoff);
  if (error) console.error("[line] old preps not deleted:", error.message);
}

/** the first moment of this month in Thailand, which keeps UTC+7 all year */
export function monthStart(now = new Date()): Date {
  const t = new Date(now.getTime() + 7 * 3_600_000);
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1) - 7 * 3_600_000);
}

/** free jobs left this month; the owner's own account is not counted */
export async function prepsLeft(viewer: Viewer, now = new Date()): Promise<number> {
  if (paysNothing(viewer)) return Infinity;
  const { count, error } = await supabaseAdmin().from("ins_audit").select("id", { count: "exact", head: true })
    .eq("agent_id", viewer.agentId).eq("action", PREP).gte("at", monthStart(now).toISOString());
  if (error) throw new Error(`preps not counted: ${error.message}`);
  return Math.max(0, FREE_PREPS - (count ?? 0));
}

/** what one reply was: written down only once LINE has it (closeTill) */
export interface PrepUse { agentId: string; job: string; first: boolean; costThb: number }

export async function notePrep(u: PrepUse): Promise<void> {
  const { error } = await supabaseAdmin().from("ins_audit").insert({
    agent_id: u.agentId, action: u.first ? PREP : PREP_MORE, target: u.job, detail: { costThb: Math.round(u.costThb * 10_000) / 10_000 },
  });
  if (error) console.error("[line] prep not counted:", error.message);
}
