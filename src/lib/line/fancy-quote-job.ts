import { BudgetExceeded, drawImage } from "@/lib/ai/client";
import { limiter } from "@/lib/assistant/rate-limit";
import type { Viewer } from "@/lib/auth/access";
import { takeRound } from "@/lib/auth/quota";
import { capReached, tooDear } from "@/lib/content/budget-words";
import { PAINTERS } from "@/lib/content/models";
import { contentCap, contentSpentThisMonth, holdContentBudget, releaseContentBudget } from "@/lib/content/store";
import { defineJob, runLaterNow } from "@/lib/later";
import type { FancyLook } from "@/lib/line/chat-looks";
import { BG_FOLDER, backgroundPrompt } from "@/lib/line/fancy-quote";
import { keepQuote, quoteNow } from "@/lib/line/quote-store";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pictureSatang, priceBaht } from "@/lib/wallet/prices";
import { chargeFixed, payRound, type RoundPass } from "@/lib/wallet/round";
import { walletPrices } from "@/lib/wallet/store";

/**
 * ให้ AI วาดพื้นหลัง (owner, 2026-12-24): one background drawn for one quote. Paid as any drawn picture is — a free
 * round while they last, then the wallet at วาดรูป มาตรฐาน's own price (src/lib/wallet/prices.ts) — and handed back
 * when nothing was drawn. The drawing takes longer than a LINE reply may wait, so it runs on the queue and the
 * agent presses รับใบเสนอแบบสวย for it: a reply is free, a push is one of the month's 300.
 */

/** counted under the owner's content ceiling, as every drawn picture is */
export const FANCY_TASK = "content-line-quote";
const PAINTER = PAINTERS.find((p) => p.id === "standard")!;
const drawPerHour = limiter(20, 60 * 60_000);
const MEDIA = "content-media";
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** the price on the button, "฿2": what the wallet is charged once the free rounds are used */
export async function fancyPrice(): Promise<string> {
  return `฿${priceBaht(pictureSatang(await walletPrices(), PAINTER.id) ?? 0)}`;
}

type Pass = Extract<RoundPass, { ok: true }>;
interface FancyJob { agentId: string; pass: Pass; look: FancyLook; pick: number; at: string }
type Drawn = { ok: true; bg: string } | { ok: false; why: string };

const NOT_DRAWN = "วาดพื้นหลังไม่สำเร็จ ไม่ได้หักเงินครับ";

async function drawn(look: FancyLook, pick: number, satang: number | null): Promise<Drawn> {
  let hold: string | null = null;
  try {
    const [spent, cap] = await Promise.all([contentSpentThisMonth(), contentCap()]);
    if (spent >= cap) return { ok: false, why: await capReached(cap) };
    if (satang !== null) chargeFixed(satang);
    const held = await holdContentBudget(PAINTER.thb, cap);
    if (!held.ok) return { ok: false, why: await tooDear("วาดพื้นหลังนี้", held.left) };
    hold = held.id;
    const img = await drawImage({ task: FANCY_TASK, prompt: backgroundPrompt(look, pick), prefer: PAINTER.modelId!, aspect: "9:16" });
    const bg = `${crypto.randomUUID()}.${EXT[img.mimeType] ?? "png"}`;
    const { error } = await supabaseAdmin().storage.from(MEDIA).upload(`${BG_FOLDER}/${bg}`, img.bytes, { contentType: img.mimeType, upsert: false });
    if (error) throw new Error(`background not filed: ${error.message}`);
    return { ok: true, bg };
  } catch (e) {
    console.error("[line] fancy background:", e instanceof Error ? e.message.split("\n")[0] : "unknown error");
    return { ok: false, why: e instanceof BudgetExceeded ? "ถึงงบค่า AI ของเดือนนี้แล้ว ไม่ได้หักเงินครับ" : NOT_DRAWN };
  } finally {
    if (hold) await releaseContentBudget(hold).catch(() => {});
  }
}

export const fancyBackground = defineJob<FancyJob>("line-fancy-background", async ({ agentId, pass, look, pick, at }) => {
  const satang = pictureSatang(await walletPrices(), PAINTER.id);
  const r = await payRound(pass, () => drawn(look, pick, satang), "พื้นหลังใบเสนอใน LINE");
  // only the quote that asked for it takes it: the agent may be on another customer by now
  const now = await quoteNow(agentId);
  if (now?.fancy?.at !== at) return;
  await keepQuote(agentId, { ...now, fancy: r.ok ? { state: "done", bg: r.bg, at } : { state: "failed", why: r.why, at } });
});

/** takes the round and queues the drawing; the words for why not otherwise. `at` names this ask on the draft */
export async function startBackground(viewer: Viewer, look: FancyLook, at: string): Promise<{ ok: true } | { ok: false; why: string }> {
  if (!drawPerHour(viewer.agentId)) return { ok: false, why: "วาดพื้นหลังครบ 20 ภาพในชั่วโมงนี้แล้วครับ รอสักพักนะครับ" };
  const satang = pictureSatang(await walletPrices(), PAINTER.id);
  const pass = await takeRound(viewer, "ai-draw", "line-quote", satang ? { satang } : undefined);
  if (!pass.ok) return { ok: false, why: pass.refusal };
  try {
    await runLaterNow(fancyBackground, { agentId: viewer.agentId, pass, look, pick: crypto.getRandomValues(new Uint8Array(1))[0], at }, { agentId: viewer.agentId });
    return { ok: true };
  } catch (e) {
    console.error("[line] fancy background not queued:", e instanceof Error ? e.message : e);
    // nothing will be drawn: the hold, or the free round, goes back now
    await payRound(pass, async () => ({ ok: false as const }));
    return { ok: false, why: NOT_DRAWN };
  }
}
