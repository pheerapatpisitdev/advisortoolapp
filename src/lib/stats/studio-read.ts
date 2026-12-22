import { displayNames } from "@/lib/auth/viewer";
import { clipLookName } from "@/lib/quote-video/topic";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { buildStudio, studioRanges, type StudioCharge, type StudioPeriod, type StudioStats } from "./studio";
import { all, readStatsInput } from "./usage-read";

export type StudioPage = Omit<StudioStats, "people"> & { people: { name: string; uses: number }[] };

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Reads สถิติสตูดิโอ for a period. A table that cannot be read throws: no figure is shown short. */
export async function readStudio(period: StudioPeriod, now = new Date()): Promise<StudioPage> {
  const db = supabaseAdmin();
  const { from, to, before } = studioRanges(period, now);
  const charges = async (a: Date, b: Date): Promise<StudioCharge[]> =>
    (await all("studio charges", (x, y) => db.from("ins_wallet_entries").select("round, amount_satang, credit_satang").eq("kind", "charge")
      .gte("created_at", a.toISOString()).lt("created_at", b.toISOString()).order("created_at").order("id").range(x, y)))
      .map((r) => ({ round: str(r.round) || null, satang: Number(r.amount_satang ?? 0), creditSatang: Number(r.credit_satang ?? 0) }));
  const [rows, rowsBefore, paid, paidBefore, clips] = await Promise.all([
    readStatsInput(from, to, now), readStatsInput(before, from, now), charges(from, to), charges(before, from),
    // only what names the look: never the clip's words, nor whose clip it is
    all("studio clips", (x, y) => db.from("ins_quote_videos")
      .select("status, product:input->>product, style:input->>style, art:input->>art, design:input->>design, fhc:input->fhc, ad:input->ad")
      .gte("created_at", from.toISOString()).lt("created_at", to.toISOString()).order("created_at").order("id").range(x, y)),
  ]);
  const s = buildStudio({
    period, now: rows, before: rowsBefore, charges: paid, chargesBefore: paidBefore,
    clips: clips.map((r) => ({ status: str(r.status), look: clipLookName(r) })),
  });
  const names = await displayNames(s.people.map((p) => p.id)).catch(() => ({} as Record<string, string>));
  return { ...s, people: s.people.map((p) => ({ name: names[p.id] ?? "ผู้ใช้", uses: p.uses })) };
}
