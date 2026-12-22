import { supabaseAdmin } from "@/lib/supabase/admin";
import { healthLabel } from "./health-rules";
import { LISTERS } from "./providers";
import { KNOWN, pickSuccessor, resolveName } from "./retired";
import type { ModelRow } from "./types";

/**
 * A retired model swapped for its replacement, kept in ins_model_swaps so every server and the
 * owner's ตั้งค่า AI see the same swap, and the owner is told once (owner, 2026-12-15).
 *
 * The lanes keep the names the owner saved; the swap is applied when a lane is read, so the owner's
 * order is never rewritten behind them, and a swap removed from the table puts the old name back.
 */
export interface Swap { old_model: string; new_model: string; provider: string; reason: string | null; swapped_at: string }

/** swaps made here since this server started, ahead of the table, for the minute before the table is read again */
const made: Record<string, string> = {};

/** swaps this server made since the table was last read */
export const madeSwaps = (): Record<string, string> => made;

/** The table, or null when it cannot be read (before its migration): then nothing is saved and nobody is told. */
export async function readSwaps(): Promise<Swap[] | null> {
  const { data, error } = await supabaseAdmin().from("ins_model_swaps")
    .select("old_model, new_model, provider, reason, swapped_at").order("swapped_at", { ascending: false });
  return error ? null : ((data ?? []) as Swap[]);
}

/** old name → new name: the table's, then this server's own */
export function swapMap(rows: Swap[] | null): Record<string, string> {
  return { ...Object.fromEntries((rows ?? []).map((s) => [s.old_model, s.new_model])), ...made };
}

/** the new model's list price where it is known, else null */
function priceOf(to: string) {
  return Object.values(KNOWN).find((k) => k.to === to && k.price)?.price ?? null;
}

/**
 * The model rows with every replacement in place. A replacement the shared model table has no row
 * for is the retired row under its new name — same company, same switch — at the new model's list
 * price where it is known, so the ledger records what the call really costs.
 */
export function withReplacements(models: ModelRow[], swaps: Record<string, string>): ModelRow[] {
  const out = [...models];
  const olds = new Set([...Object.keys(KNOWN), ...Object.keys(swaps)]);
  for (const old of olds) {
    const from = models.find((m) => m.kind === "text" && m.model_name === old);
    const to = resolveName(old, swaps);
    if (!from || to === old || out.some((m) => m.kind === "text" && m.model_name === to)) continue;
    out.push({ ...from, id: `swap:${to}`, model_name: to, price: priceOf(to) ?? from.price });
  }
  return out;
}

/**
 * The published swaps (KNOWN) that are in force because the model table still holds the old row,
 * and that the swap table does not record yet. Saved so the owner sees them and hears of them once.
 */
export function unrecordedKnown(models: ModelRow[], rows: Swap[]): { provider: string; old: string; to: string }[] {
  const have = new Set(rows.map((r) => r.old_model));
  return Object.entries(KNOWN)
    .filter(([old]) => !have.has(old))
    .map(([old, k]) => ({ m: models.find((x) => x.kind === "text" && x.model_name === old), old, to: k.to }))
    .filter((x): x is { m: ModelRow; old: string; to: string } => Boolean(x.m))
    .map(({ m, old, to }) => ({ provider: m.provider, old, to }));
}

/** The message to the owner; one per swap. */
export function swapText(provider: string, old: string, to: string): string {
  return [
    "🔄 เปลี่ยนรุ่น AI ให้อัตโนมัติ",
    healthLabel(provider),
    `${old} → ${to}`,
    `${old} ถูกผู้ให้บริการเลิกใช้แล้ว ระบบจึงใช้ ${to} แทนในทุกลำดับที่เคยใช้ตัวเดิม`,
    "ดูหรือเปลี่ยนเองได้ที่ ตั้งค่า AI",
  ].join("\n");
}

/** Saves one swap; tells the owner only when this call is the one that wrote it. Never throws. */
export async function saveSwap(provider: string, old: string, to: string, reason: string): Promise<void> {
  made[old] = to;
  try {
    const { data, error } = await supabaseAdmin().from("ins_model_swaps")
      .upsert({ old_model: old, new_model: to, provider, reason: reason.slice(0, 300) }, { onConflict: "old_model", ignoreDuplicates: true })
      .select("old_model");
    if (error) { console.error(`[ai] swap ${old} → ${to} not saved:`, error.message); return; }
    // loaded here, not at the top: the alert module reaches the LINE bot, which reaches this one
    if (data?.length) await (await import("@/lib/line/owner-alert")).alertAiDown(swapText(provider, old, to));
  } catch (e) {
    console.error(`[ai] swap ${old} → ${to} not saved:`, e);
  }
}

const asking = new Map<string, Promise<string | null>>();

/**
 * A model the provider says is gone: find its replacement in the provider's own list, save the
 * swap, and say what it is. Null when nothing fits — the lane then simply goes on to its next model,
 * as it always did. Calls for one model at the same moment share one look.
 */
export function replaceRetired(model: Pick<ModelRow, "provider" | "model_name">, apiKey: string, reason: string): Promise<string | null> {
  const key = `${model.provider}:${model.model_name}`;
  const was = asking.get(key);
  if (was) return was;
  const run = (async () => {
    let list: string[] = [];
    try { list = (await LISTERS[model.provider]?.(apiKey)) ?? []; } catch (e) {
      console.warn(`[ai] ${model.provider} model list unreadable:`, e instanceof Error ? e.message : e);
    }
    // still in its company's list and not on a published retirement: a passing refusal, not a retirement
    if (list.includes(model.model_name) && !KNOWN[model.model_name]) return null;
    const to = pickSuccessor(model.model_name, list);
    if (!to) {
      console.warn(`[ai] ${model.model_name} is retired and nothing newer of its kind was found`);
      return null;
    }
    await saveSwap(model.provider, model.model_name, to, reason);
    return to;
  })().finally(() => asking.delete(key));
  asking.set(key, run);
  return run;
}
