import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { parseFigures, thaiYear, type Figures } from "./figures";
import { cleanForm, toData, toForm, type RatesForm, type RatesYear } from "./rates-form";
import { SAMPLE_FIGURES } from "./sample";
import { recruitTest } from "./test-mode";

/**
 * The years' rates in ins_recruit_figures (supabase/migrations/20270102_recruit.sql). `data` is what agents'
 * figures are worked out from and is only written when the Super Admin has said it matches the company's paper;
 * what is still being typed is `draft`, which nothing but the rates page reads (owner, 2026-12-25).
 */

interface Row { year: number; data: unknown; source: string; confirmed: boolean; draft: unknown }
const table = () => supabaseAdmin().from("ins_recruit_figures");

// ---- the trial's file ----
const trialFile = () => path.join(tmpdir(), "advisor-recruit-trial", "figures.json");
async function trialRows(): Promise<Row[]> {
  try { return JSON.parse(await readFile(trialFile(), "utf8")) as Row[]; } catch {
    return [{ year: thaiYear(), data: SAMPLE_FIGURES, source: "ตัวเลขสมมติของโหมดทดลอง", confirmed: true, draft: null }];
  }
}
async function keepTrial(year: number, patch: Partial<Row>): Promise<void> {
  const rows = await trialRows();
  const was = rows.find((r) => r.year === year) ?? { year, data: null, source: "", confirmed: false, draft: null };
  await mkdir(path.dirname(trialFile()), { recursive: true });
  await writeFile(trialFile(), JSON.stringify([...rows.filter((r) => r.year !== year), { ...was, ...patch }]));
}

/** the rates in use for a year; null when there are none, or they are not as they should be */
export async function figuresOf(year: number): Promise<Figures | null> {
  if (recruitTest()) {
    const row = (await trialRows()).find((r) => r.year === year);
    const f = row ? parseFigures(year, false, row.data) : null;
    return f && { ...f, sample: true };
  }
  const { data, error } = await table().select("year, confirmed, data").eq("year", year).eq("confirmed", true).maybeSingle();
  if (error) {
    console.error("recruit figures unreadable:", error.message);
    return null;
  }
  if (!data) return null;
  const figures = parseFigures(data.year, true, data.data);
  if (!figures) console.error(`recruit figures ${data.year} are not as they should be: the income pages stay closed`);
  return figures;
}

/** the years asked for, each with nothing in it when it has no row */
export async function readYears(years: number[]): Promise<RatesYear[]> {
  let rows: Row[];
  if (recruitTest()) rows = await trialRows();
  else {
    const { data, error } = await table().select("year, data, source, confirmed, draft").in("year", years);
    if (error) throw new Error(`อ่านอัตราไม่ได้: ${error.message}`);
    rows = data as Row[];
  }
  return years.map((year) => {
    const row = rows.find((r) => r.year === year);
    const live = row?.confirmed ? parseFigures(year, true, row.data) : null;
    return { year, live: live && toForm(live, row!.source), draft: row?.draft ? cleanForm(row.draft) : null };
  });
}

async function keep(year: number, patch: Partial<Row>): Promise<void> {
  if (recruitTest()) return keepTrial(year, patch);
  const { error } = await table().upsert({ year, ...patch, updated_at: new Date().toISOString() }, { onConflict: "year" });
  if (error) throw new Error(`บันทึกอัตราไม่ได้: ${error.message}`);
}

export const keepDraft = (year: number, draft: RatesForm) => keep(year, { draft });
export const dropDraft = (year: number) => keep(year, { draft: null });

/** false, and nothing written, when the form would not work out */
export async function openRates(year: number, form: RatesForm): Promise<boolean> {
  const data = toData(year, form);
  if (!data) return false;
  await keep(year, { data, source: form.source.trim(), confirmed: true, draft: null });
  return true;
}
