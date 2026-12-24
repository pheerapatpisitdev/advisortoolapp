import {
  asksForClip, cancels, need, PLAN_NAMES, productIn, startsClip, startsOrder, swapsStyle, withMessage, type ClipDraft,
} from "@/lib/line/clip-order";
import { readByAi } from "@/lib/line/premium-ai";
import { clipWords } from "@/lib/line/premium-cards";
import { inputOfQuote } from "@/lib/line/premium-chat";
import { budgetSaid, planKindIn, planLast, quoteNeed, readQuote, type QuoteDraft } from "@/lib/line/premium-read";
import { keepQuote, type Assisted } from "@/lib/line/quote-store";
import { thaiNumbers } from "@/lib/line/thai-numbers";
import { checked } from "@/lib/quote-video/check-input";
import { iHealthyPlanCodes, type VideoInput } from "@/lib/quote-video/script";

/**
 * สั่งคลิปด้วยภาษาพูด (owner, 2026-12-24): an agent's own words — "ทำวิดีโอประกันสุขภาพให้พี่ผู้หญิงสามสิบห้า งบเดือนละสามพัน" —
 * written as the order the clip chat already reads ("คลิป iHealthy หญิง 35 แผน 2"). The clip chat itself is unchanged:
 * it asks for what is missing, shows its card with the price, and makes nothing before สร้างคลิป is pressed.
 */

const nothing = (): QuoteDraft => ({ at: new Date().toISOString() });

/** the plan or the sum a budget buys, as the clip chat's own words; "" when it buys none, and the chat asks */
function bought(d: Pick<QuoteDraft, "product" | "sex" | "age" | "variant" | "noDailyCash">, budget: NonNullable<QuoteDraft["budget"]>): string {
  const asked = inputOfQuote({ ...nothing(), product: d.product, sex: d.sex, age: d.age, ...(d.variant ? { variant: d.variant } : {}), ...(d.noDailyCash ? { noDailyCash: d.noDailyCash } : {}), budget });
  const input = asked && checked(asked);
  if (!input || typeof input === "string") return "";
  const v = input as VideoInput & { plan?: string; tier?: number; sumAssured?: number };
  if (v.product === "IHEALTHY") return `แผน ${iHealthyPlanCodes().indexOf(v.plan!) + 1}`;
  if (v.product === "LEGACY") return `${v.tier} ล้าน`;
  return `ทุน ${v.sumAssured!.toLocaleString("en-US")}`;
}

/** as much of a quote as is known, in the clip chat's words */
export function orderWords(d: QuoteDraft): string {
  const person = d.sex && d.age !== undefined ? `${d.sex === "F" ? "หญิง" : "ชาย"} ${d.age}` : "";
  const figure = d.budget ? (person ? bought(d, d.budget) : "")
    : d.plan ? `แผน ${iHealthyPlanCodes().indexOf(d.plan) + 1}`
      : d.product === "LEGACY" ? (d.tier ? `${d.tier} ล้าน` : "") : d.sum ? `ทุน ${d.sum.toLocaleString("en-US")}` : "";
  const years = d.variant ? `จ่าย ${Number(/\d+/.exec(d.variant)?.[0])} ปี` : "";
  return ["คลิป", d.product === "IHEALTHY" ? "iHealthy" : d.product ? PLAN_NAMES[d.product] : "", person, figure, years, d.product === "IHEALTHY" && d.noDailyCash ? "ไม่เอาค่าชดเชย" : "", d.customer ? `คุณ${d.customer}` : ""].filter(Boolean).join(" ");
}

/** a message while an order is being put together: its budget turned into the plan or sum the chat is asking for */
function inOrder(text: string, clip: ClipDraft, quote: QuoteDraft | null): string {
  const asking = need(clip);
  if (!asking) return text;
  const next = withMessage(clip, text, asking);
  const missing = need(next);
  if (asking === "product" && missing === "product") {
    const kind = planKindIn(text);
    return kind && kind !== "other" ? `${PLAN_NAMES[kind]} ${text}` : text;
  }
  if (missing !== "plan" && missing !== "sum" && missing !== "tier") return text;
  // said now, or said with the order before anybody knew who it was for
  const gavePerson = next.sex !== clip.sex || next.age !== clip.age;
  const budget = budgetSaid(text, asking !== "person") ?? (gavePerson && quote?.product === next.product ? quote?.budget : undefined);
  const words = budget ? bought(next, budget) : "";
  // the figure alone where the budget was the whole message: "งบ 2 ล้าน" must not be read as a sum of two million as well
  return words ? (gavePerson ? `${text} ${words}` : words) : text;
}

/** The message as the clip chat reads it; the message itself where there is nothing to put plainer. */
export async function plainClipOrder(asked: string, who: Assisted): Promise<string> {
  const trimmed = asked.trim();
  if (asksForClip(trimmed) || startsClip(trimmed) || swapsStyle(trimmed) || cancels(trimmed) || trimmed.length > 200) return asked;
  const text = /แผน(?:ที่)?\s*\d\s*(?:ผู้)?(?:ชาย|หญิง|ช|ญ)/.test(trimmed) ? planLast(thaiNumbers(trimmed)) : thaiNumbers(trimmed);
  // an order under way is answered before a new one is looked for, as the clip chat does
  if (who.clip && !(startsOrder(text) && planKindIn(text))) return inOrder(text, who.clip, who.quote);
  if (!startsOrder(text) || productIn(text) === "other" || planKindIn(text) === "other") return asked;
  // read whole by the chat's own rules: left exactly as typed
  if (!need(withMessage({ style: "classic", at: "" }, text, null))) return text;

  let d = readQuote(nothing(), text, null).draft;
  if (!d.product && !d.sex && d.age === undefined && !d.budget && who.quote && !quoteNeed(who.quote)) {
    // "ทำคลิปให้หน่อย" under a premium card: the quote on it
    const input = inputOfQuote(who.quote);
    const c = input && checked(input);
    if (c && typeof c !== "string") return clipWords(c, who.quote.customer);
  }
  if (quoteNeed(d) && text.length > 24) {
    const ai = await readByAi(text, who.agentId);
    if (ai && ai.about !== "other") d = { ...ai.patch, ...d };
  }
  if (!d.product && !(d.sex && d.age !== undefined)) return asked;
  // a budget with nobody to price it for waits on the quote's draft until the chat has asked who
  if (d.budget && d.product && !(d.sex && d.age !== undefined)) await keepQuote(who.agentId, d);
  return orderWords(d);
}
