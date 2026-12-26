"use server";
import { revalidatePath } from "next/cache";
import { applyPatch, isAudience, newDeck, tickedDeck, type Audience, type Deck } from "@/lib/recruit/deck";
import { deckClips, dropClips, startClip, type ClipMade, type ClipView } from "@/lib/recruit/clips";
import { requireRecruit } from "@/lib/recruit/gate";
import { growthView, type GrowthValues, type GrowthView } from "@/lib/recruit/growth";
import { casesForGoal, cleanInput, incomeView, LIMITS, type IncomeInput, type IncomeView } from "@/lib/recruit/income";
import { thaiYear } from "@/lib/recruit/figures";
import { addDeck, currentFigures, DECKS_MAX, dropDeck, keepDeck, keepStory, listDecks, readDeck } from "@/lib/recruit/store";
import { cleanBrief, cleanStory, nameOf, type Brief, type Story } from "@/lib/recruit/ticks";

/** Every sum is worked out here, on the server: the browser gets amounts and never a rate. */

/** null when this year has no figures: the page says so instead of showing an income */
export async function calcIncome(raw: Partial<IncomeInput>): Promise<IncomeView | null> {
  await requireRecruit();
  const f = await currentFigures();
  return f ? incomeView(cleanInput(raw), f) : null;
}

/** how many cases a month reach the goal; `cases` null when no number the calculator takes does */
export async function calcGoal(goal: number, raw: Partial<IncomeInput>): Promise<{ cases: number | null; view: IncomeView } | null> {
  await requireRecruit();
  const f = await currentFigures();
  if (!f) return null;
  const input = cleanInput(raw);
  const target = Math.min(LIMITS.goal.max, Math.max(LIMITS.goal.min, Number(goal) || LIMITS.goal.min));
  const cases = casesForGoal(target, input, f);
  return { cases, view: incomeView({ ...input, cases: cases ?? LIMITS.cases.max }, f) };
}

export async function checkGrowth(values: GrowthValues): Promise<GrowthView | null> {
  await requireRecruit();
  const f = await currentFigures();
  return f ? growthView(values && typeof values === "object" ? values : {}, f) : null;
}

type Made = { ok: true; id: string } | { ok: false; error: string };

export async function makeDeck(audience: Audience, income?: Partial<IncomeInput>): Promise<Made> {
  const viewer = await requireRecruit();
  if ((await listDecks(viewer.agentId)).length >= DECKS_MAX) return { ok: false, error: `เก็บได้ ${DECKS_MAX} ชุด ลบชุดที่ไม่ใช้ก่อน` };
  const f = await currentFigures();
  const id = await addDeck(viewer.agentId, newDeck(isAudience(audience) ? audience : "zero", f?.year ?? thaiYear(), income ? cleanInput(income) : undefined));
  revalidatePath("/recruit", "layout");
  return { ok: true, id };
}

/** a presentation out of what was ticked; every question has to have its answer */
export async function makeTicked(raw: Brief): Promise<Made> {
  const viewer = await requireRecruit();
  const brief = cleanBrief(raw);
  if (!brief) return { ok: false, error: "ยังตอบไม่ครบทุกข้อ" };
  if ((await listDecks(viewer.agentId)).length >= DECKS_MAX) return { ok: false, error: `เก็บได้ ${DECKS_MAX} ชุด ลบชุดที่ไม่ใช้ก่อน` };
  const id = await addDeck(viewer.agentId, tickedDeck(brief, (await currentFigures())?.year ?? thaiYear()));
  revalidatePath("/recruit", "layout");
  return { ok: true, id };
}

/** one answer changed; false when the presentation is gone or the answers are not whole */
export async function saveTicked(id: string, raw: Brief): Promise<boolean> {
  const viewer = await requireRecruit();
  const brief = cleanBrief(raw);
  const deck = await readDeck(viewer.agentId, String(id));
  if (!brief || !deck?.brief) return false;
  await keepDeck(viewer.agentId, deck.id, { ...deck, name: nameOf(brief), brief });
  revalidatePath("/recruit", "layout");
  return true;
}

export async function saveStory(raw: Story): Promise<void> {
  const viewer = await requireRecruit();
  await keepStory(viewer.agentId, cleanStory(raw));
  revalidatePath("/recruit", "layout");
}

/** what the agent changed; null when the presentation is gone. The year moves only when its income is worked out again. */
export async function saveDeck(id: string, patch: Partial<Pick<Deck, "name" | "slides" | "income">> & { again?: true }): Promise<Deck | null> {
  const viewer = await requireRecruit();
  const deck = await readDeck(viewer.agentId, String(id));
  if (!deck) return null;
  const f = patch.income || patch.again ? await currentFigures() : null;
  const next = applyPatch(deck, { name: patch.name, slides: patch.slides, income: patch.income, ...(f ? { year: f.year } : {}) });
  await keepDeck(viewer.agentId, deck.id, next);
  revalidatePath("/recruit", "layout");
  return { ...next, id: deck.id, updatedAt: new Date().toISOString() };
}

/** a clip for the person this presentation is about; it goes on being made after the answer */
export async function makeClip(deckId: string, asked: { angle: string; who: string; look: string; press: string }): Promise<ClipMade> {
  const viewer = await requireRecruit();
  const deck = await readDeck(viewer.agentId, String(deckId));
  if (!deck) return { ok: false, error: "ไม่พบชุดพรีเซนต์นี้" };
  try {
    const made = await startClip(viewer, deck, asked ?? {});
    if (made.ok) revalidatePath("/recruit", "layout");
    return made;
  } catch (e) {
    console.error("recruit clip not started:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, error: "เริ่มทำคลิปไม่สำเร็จ ลองอีกครั้ง" };
  }
}

/** how one clip stands now; null when it is not there */
export async function clipNow(deckId: string, clipId: string): Promise<ClipView | null> {
  const viewer = await requireRecruit();
  const deck = await readDeck(viewer.agentId, String(deckId));
  return deck ? (await deckClips(viewer.agentId, deck)).find((c) => c.id === clipId) ?? null : null;
}

/** false while one of its clips is still being made: it goes with its clips, which carry the person's name */
export async function removeDeck(id: string): Promise<boolean> {
  const viewer = await requireRecruit();
  if (!(await readDeck(viewer.agentId, String(id)))) return true;
  if (!(await dropClips(viewer.agentId, String(id)))) return false;
  await dropDeck(viewer.agentId, String(id));
  revalidatePath("/recruit", "layout");
  return true;
}
