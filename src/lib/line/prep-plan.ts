import { answerTitle } from "@/lib/line/premium-cards";
import type { Priced } from "@/lib/line/premium-chat";
import { healthPlans, type QuoteDraft } from "@/lib/line/premium-read";
import type { QuoteVideoFacts, VideoInput } from "@/lib/quote-video/script";

/**
 * เตรียมนัดในแชท LINE: every arrangement a budget buys (owner approved the mockup, 2026-12-25). Each figure is the
 * calculators' own; what is added here is only the sum of two premiums and which arrangements are worth showing. The AI
 * may choose among these and nothing else (prep-ai.ts). Pure but for the pricing it is handed.
 */

export type Per = "month" | "year";
export interface Budget { baht: number; per: Per }
/** what the customer cares about most; absent while nobody has said */
export type Focus = "health" | "family" | "illness";
export type PrepProduct = "IHEALTHY" | "LEGACY" | "LIFEPROTECT" | "ISHIELD";
/** one policy as the job keeps it: what to price, never a price */
export type Pick1 = Pick<QuoteDraft, "plan" | "tier" | "sum" | "variant"> & { product: PrepProduct };

export interface Person { sex: "M" | "F"; age: number }
export interface Piece { pick: Pick1; input: VideoInput; facts: QuoteVideoFacts; price: number }
export interface Option { id: string; pieces: Piece[]; total: number }

export type Pricer = (d: QuoteDraft) => Priced;

const LABEL: Record<Per, string> = { year: "รายปี", month: "รายเดือน" };
const TIERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const priceOf = (facts: QuoteVideoFacts, per: Per): number | null => {
  const n = Number(facts.prices.find((p) => p.label === LABEL[per])?.amount.replace(/,/g, "") ?? NaN);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const draftOf = (who: Person, p: Pick1): QuoteDraft => ({ at: "", sex: who.sex, age: who.age, ...p });

/** one policy priced for this person; null where it is not sold to them, or not by this instalment */
export function piece(price: Pricer, who: Person, pick: Pick1, per: Per): Piece | null {
  const p = price(draftOf(who, pick));
  if (!p.ok) return null;
  const n = priceOf(p.facts, per);
  return n === null ? null : { pick, input: p.input, facts: p.facts, price: n };
}

/** the sum a budget buys, kept as a sum: the job is priced again later without the budget */
function bySum(price: Pricer, who: Person, product: "LIFEPROTECT" | "ISHIELD", b: Budget): Piece | null {
  const p = price({ at: "", ...who, product, budget: b });
  if (!p.ok) return null;
  const v = p.input as VideoInput & { sumAssured?: number; variant?: string };
  if (!v.sumAssured || !v.variant) return null;
  const got = piece(price, who, { product, sum: v.sumAssured, variant: v.variant }, b.per);
  return got && got.price <= b.baht ? got : null;
}

export const idOf = (picks: Pick1[]): string => picks.map((p) => `${p.product}:${p.plan ?? p.tier ?? `${p.sum}/${p.variant}`}`).join("+");
const option = (pieces: Piece[]): Option => ({ id: idOf(pieces.map((p) => p.pick)), pieces, total: pieces.reduce((s, p) => s + p.price, 0) });

/** an arrangement kept in the job, priced afresh; null when any part of it is no longer sold */
export function priceOption(price: Pricer, who: Person, picks: Pick1[], per: Per): Option | null {
  const pieces = picks.map((p) => piece(price, who, p, per));
  return pieces.length && pieces.every((p): p is Piece => p !== null) ? option(pieces) : null;
}

export const has = (o: Option, product: PrepProduct): boolean => o.pieces.some((p) => p.pick.product === product);
const only = (o: Option, product: PrepProduct): boolean => o.pieces.length === 1 && has(o, product);

interface Shelf { health: Piece[]; legacy: Piece[] }
/** what each health plan and each tier of มรดก costs this person, cheapest first */
function shelf(price: Pricer, who: Person, per: Per): Shelf {
  const health = healthPlans(who.age).flatMap((h) => piece(price, who, { product: "IHEALTHY", plan: h.code }, per) ?? []).sort((a, b) => a.price - b.price);
  const legacy = TIERS.flatMap((tier) => piece(price, who, { product: "LEGACY", tier }, per) ?? []);
  return { health, legacy };
}

const best = (list: Piece[], baht: number): Piece | undefined => list.filter((p) => p.price <= baht).at(-1);

/** Every arrangement inside the budget worth talking about. `noHealth`: the customer has a health cover already. */
export function optionsIn(price: Pricer, who: Person, b: Budget, noHealth = false): Option[] {
  const { health, legacy } = shelf(price, who, b.per);
  const out: Option[] = [];
  const add = (...pieces: (Piece | null | undefined)[]) => {
    if (!pieces.every((p): p is Piece => Boolean(p))) return;
    const o = option(pieces);
    if (o.total <= b.baht && !out.some((x) => x.id === o.id)) out.push(o);
  };
  const fits = noHealth ? [] : health.filter((h) => h.price <= b.baht);
  for (const h of fits.slice(-3)) add(h);
  for (const h of fits) {
    const left = { baht: b.baht - h.price, per: b.per };
    add(h, best(legacy, left.baht));
    add(h, bySum(price, who, "LIFEPROTECT", left));
    add(h, bySum(price, who, "ISHIELD", left));
  }
  const l = best(legacy, b.baht);
  add(l);
  add(bySum(price, who, "LIFEPROTECT", b));
  add(bySum(price, who, "ISHIELD", b));
  return out;
}

/** the least any of them costs this person, for a budget that buys none */
export function cheapest(price: Pricer, who: Person, per: Per, noHealth = false): Option | null {
  const { health, legacy } = shelf(price, who, per);
  const first = [...(noHealth ? [] : health.slice(0, 1)), ...legacy.slice(0, 1)].sort((a, b) => a.price - b.price)[0];
  return first ? option([first]) : null;
}

/** two policies that share the money most evenly: neither is there for show */
const evenest = (list: Option[]): Option | undefined =>
  [...list].sort((a, b) => Math.min(...b.pieces.map((p) => p.price)) - Math.min(...a.pieces.map((p) => p.price)) || b.total - a.total)[0];

/**
 * The arrangements to show, the one to open with first, by rule: what the AI's choice falls back on, and what a
 * changed brief is answered with. `n` at most.
 */
export function chosen(all: Option[], focus: Focus | undefined, n: number): Option[] {
  const pair = (p: PrepProduct) => evenest(all.filter((o) => o.pieces.length === 2 && has(o, "IHEALTHY") && has(o, p)));
  const alone = (p: PrepProduct) => [...all].filter((o) => only(o, p)).sort((a, b) => b.total - a.total);
  const health = alone("IHEALTHY");
  const [legacy] = alone("LEGACY");
  const [lp] = alone("LIFEPROTECT");
  const [ishield] = alone("ISHIELD");
  const both = pair("LEGACY") ?? pair("LIFEPROTECT");
  const order: (Option | undefined)[] = focus === "health" ? [health[0], both, health[1], pair("ISHIELD"), legacy, lp]
    : focus === "family" ? [legacy, lp, both, health[0], ishield]
      : focus === "illness" ? [ishield, pair("ISHIELD"), legacy, health[0], lp]
        : [both, health[0], legacy, lp, ishield];
  const out: Option[] = [];
  for (const o of order) if (o && !out.some((x) => x.id === o.id)) out.push(o);
  return out.slice(0, n);
}

/* ── how an arrangement is named, and the figures under it ───────────────────────────── */

export const bahtWords = (n: number): string => n.toLocaleString("en-US");
export const perWords = (per: Per): string => (per === "year" ? "ปีละ" : "เดือนละ");

/** "iHealthy Ultra Smart", "มรดก 5 ล้าน", "Life Protect x 2 · จ่าย 19 ปี" */
export function pieceName(p: Piece): string {
  if (p.pick.product === "LEGACY") return `มรดกเพื่อครอบครัว ${p.pick.tier} ล้าน`;
  if (p.pick.product === "ISHIELD") return `iShield · จ่าย ${Number(/\d+/.exec(p.pick.variant ?? "")?.[0])} ปี`;
  return answerTitle(p.facts).replace("ชำระเบี้ย", "จ่าย");
}
/** as short as a button takes */
export const shortName = (p: Piece): string =>
  p.pick.product === "LEGACY" ? `มรดก ${p.pick.tier} ล้าน` : p.pick.product === "ISHIELD" ? "iShield" : p.pick.product === "LIFEPROTECT" ? "Life Protect" : pieceName(p).replace("iHealthy Ultra ", "iHealthy ");

const KIND: Record<PrepProduct, string> = { IHEALTHY: "สุขภาพ", LEGACY: "มรดก", LIFEPROTECT: "ชีวิต", ISHIELD: "โรคร้ายแรง" };
const LEAN: Record<PrepProduct, string> = { IHEALTHY: "เน้นสุขภาพ", LEGACY: "เน้นครอบครัว", LIFEPROTECT: "เน้นครอบครัว", ISHIELD: "เน้นโรคร้ายแรง" };
export const optionName = (o: Option): string =>
  o.pieces.length > 1 ? o.pieces.map((p) => KIND[p.pick.product]).join(" + ") : `${LEAN[o.pieces[0].pick.product]} · ${o.pieces[0].pick.product === "LEGACY" ? shortName(o.pieces[0]) : pieceName(o.pieces[0])}`;

const death = (label: string): string => (label.startsWith("เสียชีวิต") ? label : /^(?:ก่อนอายุ|ทุกช่วง)/.test(label) ? `เสียชีวิต${label}` : label);

/** what one policy pays, as its own facts state it; `whole`: every line, for two arrangements set against each other */
export function pieceRows(p: Piece, whole = false): [string, string][] {
  const f = p.facts;
  const rows = f.cover.map((c): [string, string] => [c.label, c.amount]);
  switch (p.pick.product) {
    case "IHEALTHY": {
      const room = rows[0] && /ค่าห้อง/.test(rows[0][0]) ? [["ค่าห้องต่อวัน", rows[0][1].replace(/\s*ต่อวัน$/, "")] as [string, string]] : [];
      return [["ค่ารักษาต่อปี", f.lead.amount], ...room];
    }
    case "LEGACY": {
      const sick: [string, string][] = f.legacy ? [["เจอโรคร้ายแรง รับเงินก้อน", bahtWords(f.legacy.critical)]] : [];
      const dead = rows.map(([a, b]): [string, string] => [death(a), b]);
      return whole ? [...dead, ...sick] : [...sick, ...dead.slice(0, 1)];
    }
    case "LIFEPROTECT": return rows.map(([a, b]) => [death(a).replace(/ ปี$/, ""), b]);
    case "ISHIELD": return rows.slice(0, 2).map(([, b], i) => [i ? "โรคร้ายแรงระยะรุนแรง สูงสุด" : "ระยะเริ่มต้น ต่อโรค", b]);
  }
}

/** what the premium does after the first year */
export const nextYears = (p: PrepProduct): string => (p === "IHEALTHY" ? "ปรับตามอายุ" : p === "LEGACY" ? "ส่วนโรคร้ายแรงปรับตามอายุ" : "เท่าเดิม");
export const rises = (o: Option): boolean => o.pieces.some((p) => p.pick.product === "IHEALTHY" || p.pick.product === "LEGACY");
