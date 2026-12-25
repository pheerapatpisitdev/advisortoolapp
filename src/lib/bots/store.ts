import { supabaseAdmin } from "@/lib/supabase/admin";
import { allOn, BOTS_KEY, botSwitchesOf, changed, type BotChange, type BotSwitches } from "./switches";

async function stored(): Promise<Record<string, unknown>> {
  const { data, error } = await supabaseAdmin().from("ins_ai_settings").select("feature_switches").maybeSingle();
  if (error) throw new Error(error.message);
  const all = (data as { feature_switches?: unknown } | null)?.feature_switches;
  return all && typeof all === "object" ? (all as Record<string, unknown>) : {};
}

/** Read once a turn. A read that fails is everything on, as every other switch is: a customer answered. */
export async function readBotSwitches(): Promise<BotSwitches> {
  try {
    return botSwitchesOf(await stored());
  } catch (e) {
    console.error("bot switches unreadable, everything on:", e instanceof Error ? e.message : e);
    return allOn();
  }
}

/** The same for the back office, which must say it could not read them rather than show them on. */
export async function botSwitchesOrThrow(): Promise<BotSwitches> {
  return botSwitchesOf(await stored());
}

/** One switch saved, every other switch in the row left as it is. */
export async function saveBotSwitch(change: BotChange): Promise<void> {
  const all = await stored();
  const now = new Date().toISOString();
  const { error } = await supabaseAdmin().from("ins_ai_settings").upsert(
    { id: true, feature_switches: { ...all, [BOTS_KEY]: changed(botSwitchesOf(all), change, now) }, updated_at: now },
    { onConflict: "id" },
  );
  if (error) throw new Error(error.message);
}
