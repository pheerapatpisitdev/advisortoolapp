import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { cache } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanInput } from "./income";
import { cleanSlides, isAudience, type Deck, type DeckDraft } from "./deck";
import { thaiYear, type Figures } from "./figures";
import { cleanBrief, cleanStory, EMPTY_STORY, type Story } from "./ticks";
import { figuresOf } from "./rates-store";
import { recruitTest } from "./test-mode";

/**
 * Advisor Recruit's own tables in Advisor Tool's database (supabase/migrations/20270102_recruit.sql, and
 * 20270104_recruit_story.sql for เรื่องของฉัน).
 * Nothing here touches a table of Advisor Tool's or UnitOS's.
 */

/**
 * This year's figures, or null: before the owner has put the year in, and again on the 1st of January until
 * the new year's are there. The income pages close themselves then, rather than show last year's as today's.
 */
export const currentFigures = cache((): Promise<Figures | null> => figuresOf(thaiYear()));

/** the most presentations one agent keeps */
export const DECKS_MAX = 50;

interface Row { id: string; name: string; audience: string; slides: unknown; income: unknown; figures_year: number; updated_at: string }

/** in `audience` for a presentation made from ticks: its `slides` then holds what was ticked, not nine pages */
const TICKED = "ticked";

function toDeck(r: Row): Deck {
  const brief = r.audience === TICKED ? cleanBrief(r.slides) : null;
  const audience = isAudience(r.audience) ? r.audience : "zero";
  return {
    id: r.id, name: r.name, audience, slides: cleanSlides(r.slides, audience),
    income: cleanInput(r.income as Deck["income"]), year: r.figures_year, updatedAt: r.updated_at,
    ...(brief ? { brief } : {}),
  };
}

const toRow = (d: DeckDraft) => ({ name: d.name, audience: d.brief ? TICKED : d.audience, slides: d.brief ?? d.slides, income: d.income, figures_year: d.year, updated_at: new Date().toISOString() });
const COLUMNS = "id, name, audience, slides, income, figures_year, updated_at";
const table = () => supabaseAdmin().from("ins_recruit_decks");

// ---- the trial's file ----
const trialFile = () => path.join(tmpdir(), "advisor-recruit-trial", "decks.json");
async function trialRows(): Promise<Row[]> {
  try { return JSON.parse(await readFile(trialFile(), "utf8")) as Row[]; } catch { return []; }
}
async function keepTrial(rows: Row[]): Promise<void> {
  await mkdir(path.dirname(trialFile()), { recursive: true });
  await writeFile(trialFile(), JSON.stringify(rows));
}

/** the agent's own, the last one touched first */
export async function listDecks(agentId: string): Promise<Deck[]> {
  if (recruitTest()) return (await trialRows()).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(toDeck);
  const { data, error } = await table().select(COLUMNS).eq("agent_id", agentId).order("updated_at", { ascending: false }).limit(DECKS_MAX);
  if (error) throw new Error(`อ่านชุดพรีเซนต์ไม่ได้: ${error.message}`);
  return (data as Row[]).map(toDeck);
}

/** one of the agent's own; somebody else's is null, the same as one that is not there */
export async function readDeck(agentId: string, id: string): Promise<Deck | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  if (recruitTest()) {
    const row = (await trialRows()).find((r) => r.id === id);
    return row ? toDeck(row) : null;
  }
  const { data, error } = await table().select(COLUMNS).eq("agent_id", agentId).eq("id", id).maybeSingle();
  if (error) throw new Error(`อ่านชุดพรีเซนต์ไม่ได้: ${error.message}`);
  return data ? toDeck(data as Row) : null;
}

export async function addDeck(agentId: string, draft: DeckDraft): Promise<string> {
  const id = randomUUID();
  if (recruitTest()) {
    await keepTrial([...(await trialRows()), { id, ...toRow(draft) }]);
    return id;
  }
  const { error } = await table().insert({ id, agent_id: agentId, ...toRow(draft) });
  if (error) throw new Error(`บันทึกชุดพรีเซนต์ไม่ได้: ${error.message}`);
  return id;
}

export async function keepDeck(agentId: string, id: string, draft: DeckDraft): Promise<void> {
  if (recruitTest()) {
    await keepTrial((await trialRows()).map((r) => (r.id === id ? { id, ...toRow(draft) } : r)));
    return;
  }
  const { error } = await table().update(toRow(draft)).eq("agent_id", agentId).eq("id", id);
  if (error) throw new Error(`บันทึกชุดพรีเซนต์ไม่ได้: ${error.message}`);
}

export async function dropDeck(agentId: string, id: string): Promise<void> {
  if (recruitTest()) {
    await keepTrial((await trialRows()).filter((r) => r.id !== id));
    return;
  }
  const { error } = await table().delete().eq("agent_id", agentId).eq("id", id);
  if (error) throw new Error(`ลบชุดพรีเซนต์ไม่ได้: ${error.message}`);
}

// ---- เรื่องของฉัน: one a manager, in every presentation of theirs ----
const storyFile = () => path.join(tmpdir(), "advisor-recruit-trial", "story.json");

/** the manager's own; an empty one when there is none, or when it cannot be read: the page is then left out of the talk */
export async function readStory(agentId: string): Promise<Story> {
  if (recruitTest()) {
    try { return cleanStory(JSON.parse(await readFile(storyFile(), "utf8"))); } catch { return EMPTY_STORY; }
  }
  const { data, error } = await supabaseAdmin().from("ins_recruit_stories").select("was, why, proud").eq("agent_id", agentId).maybeSingle();
  if (error) { console.error("recruit story unreadable:", error.message); return EMPTY_STORY; }
  return cleanStory(data);
}

export async function keepStory(agentId: string, story: Story): Promise<void> {
  if (recruitTest()) {
    await mkdir(path.dirname(storyFile()), { recursive: true });
    await writeFile(storyFile(), JSON.stringify(story));
    return;
  }
  const { error } = await supabaseAdmin().from("ins_recruit_stories").upsert({ agent_id: agentId, ...story, updated_at: new Date().toISOString() });
  if (error) throw new Error(`บันทึกเรื่องของฉันไม่ได้: ${error.message}`);
}
