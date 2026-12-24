import { cleanCustomerName, NAME_KEY } from "@/lib/customer-name";
import { answerNotes, answerRows, answerTitle, mainPrice, personWords } from "@/lib/line/premium-cards";
import { WATERMARK_LINES } from "@/app/api/card/watermark";
import { checked } from "@/lib/quote-video/check-input";
import { cleanContactName, cleanPhone } from "@/lib/quote-video/contact";
import { quoteVideoFacts, type VideoInput } from "@/lib/quote-video/script";
import type { PayMode } from "@/calc/types";
import { siteUrl } from "@/lib/site-url";

/**
 * ใบเสนอแบบสวย (owner, 2026-12-24): the quote set on a drawn background. The AI draws the ground and its
 * pattern only; every word and figure is worked out by the calculators when the picture is drawn and set
 * by a real font, so no picture can carry a premium the calculators did not give. Three grounds of our own cost
 * nothing; one drawn for this quote is a paid picture (fancy-quote-job.ts). The usual quote card stays as it is.
 */

export type FancyLook = "emerald" | "night" | "cream";

export interface FancyStyle { label: string; file: string; ink: string; mute: string; figure: string; line: string; panel: string }
export const FANCY: Record<FancyLook, FancyStyle> = {
  emerald: { label: "มรกตทอง", file: "card/fancy-emerald.jpg", ink: "#F7F0DD", mute: "#C9D8C9", figure: "#F0CE86", line: "rgba(240,206,134,0.45)", panel: "rgba(0,30,24,0.55)" },
  night: { label: "คืนดาว", file: "card/fancy-night.jpg", ink: "#FFFFFF", mute: "#C4D0EE", figure: "#F5D28C", line: "rgba(245,210,140,0.45)", panel: "rgba(6,14,46,0.55)" },
  cream: { label: "ดอกไม้ครีม", file: "card/fancy-cream.jpg", ink: "#3D3227", mute: "#6E5D4C", figure: "#B4532F", line: "rgba(180,120,80,0.45)", panel: "rgba(255,255,255,0.7)" },
};
export const isLook = (v: unknown): v is FancyLook => typeof v === "string" && Object.hasOwn(FANCY, v);

/** "พื้นหลังคืนดาว": the button's words, read back */
export const lookWords = (look: FancyLook) => `พื้นหลัง${FANCY[look].label}`;
export const lookIn = (text: string): FancyLook | undefined => (Object.keys(FANCY) as FancyLook[]).find((k) => text.trim() === lookWords(k));

/* ── the background the AI is asked for ───────────────────────────────────────────────── */

const SCENES: Record<FancyLook, string[]> = {
  emerald: [
    "deep emerald green paper with fine gold foil botanical line art, slender leaves growing in from the four corners",
    "deep emerald silk with thin golden ginkgo leaves drifting along the outer edges",
  ],
  night: [
    "deep midnight navy sky fading to royal blue, thin golden arcs and tiny warm stars in the top right corner, soft layered misty hills along the bottom edge",
    "deep navy ground with elegant thin gold contour waves flowing along the top and bottom edges",
  ],
  cream: [
    "soft cream watercolour paper, gentle peach and sage watercolour flowers in the top left and bottom right corners only",
    "warm ivory paper with pale morning light and soft watercolour olive branches along the outer edges",
  ],
};

/** English, as the image models read it best; nothing of the customer or the quote is in it */
export function backgroundPrompt(look: FancyLook, pick: number): string {
  const list = SCENES[look];
  return `Portrait background artwork for a premium stationery card: ${list[Math.abs(Math.trunc(pick)) % list.length]}. `
    + "The large central area, about three quarters of the frame, is smooth, calm and completely empty, in one even tone. Refined and elegant. "
    + "No text, no letters, no numbers, no logo, no emblem, no people, no hands, no box, no frame around the middle.";
}

/** which of the three palettes suits a plan, for a background drawn for it */
export const lookFor = (v: VideoInput): FancyLook => (v.product === "IHEALTHY" ? "emerald" : v.product === "LEGACY" ? "cream" : "night");

/* ── the picture's address, and back ──────────────────────────────────────────────────── */

const BG = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:png|jpg|webp)$/;
/** where drawn backgrounds are filed, in the private content bucket */
export const BG_FOLDER = "line-quote";
export const bgPath = (bg: string): string | null => (BG.test(bg) ? `${BG_FOLDER}/${bg}` : null);

export interface FancyAsk { input: VideoInput; look: FancyLook; bg?: string; customer?: string; agent?: string; phone?: string; hide?: PayMode[] }
export const FANCY_KEYS = ["p", "sex", "age", "sum", "variant", "plan", "tier", "look", "bg", "by", "tel", "hide", "v", NAME_KEY] as const;
/** bumped when the drawing changes, so an old copy is not served */
const FANCY_REVISION = 1;

export function fancyUrl(a: FancyAsk): string {
  const v = a.input as VideoInput & { sex: "M" | "F"; age: number; sumAssured?: number; variant?: string; plan?: string; tier?: number };
  const q = new URLSearchParams({ p: v.product ?? "LIFEPROTECT", sex: v.sex, age: String(v.age) });
  if (v.product === "IHEALTHY") q.set("plan", v.plan!);
  else if (v.product === "LEGACY") q.set("tier", String(v.tier));
  else { q.set("sum", String(v.sumAssured)); q.set("variant", v.variant!); }
  q.set("look", a.look);
  if (a.bg) q.set("bg", a.bg);
  if (a.agent) q.set("by", a.agent);
  if (a.phone) q.set("tel", a.phone);
  if (a.hide?.length) q.set("hide", a.hide.join(","));
  q.set("v", String(FANCY_REVISION));
  if (a.customer) q.set(NAME_KEY, a.customer);
  return siteUrl(`/api/card/fancy?${q}`);
}

const MODES = new Set<PayMode>(["annual", "semi", "monthly"] as PayMode[]);

/** what an address asks for, each value checked by the calculators' own check; null draws nothing */
export function fancyFrom(q: URLSearchParams): FancyAsk | null {
  const look = q.get("look");
  if (!isLook(look)) return null;
  const sex = q.get("sex");
  const base = { sex: sex as "M" | "F", age: Number(q.get("age") || NaN), style: "classic" as const, length: "full" as const };
  const p = q.get("p");
  const raw = p === "IHEALTHY" ? { ...base, product: p, plan: q.get("plan") ?? "", compare: [] }
    : p === "LEGACY" ? { ...base, product: p, tier: Number(q.get("tier")) }
      : p === "LIFEPROTECT" || p === "ISHIELD" ? { ...base, product: p, sumAssured: Number(q.get("sum")), variant: q.get("variant") ?? "" } : null;
  if (!raw) return null;
  const hide = (q.get("hide") ?? "").split(",").filter((m): m is PayMode => MODES.has(m as PayMode));
  const input = checked(raw as unknown as VideoInput, hide);
  if (typeof input === "string") return null;
  const bg = q.get("bg");
  if (bg && !bgPath(bg)) return null;
  return {
    input, look, hide, ...(bg ? { bg } : {}), customer: cleanCustomerName(q.get(NAME_KEY)),
    agent: cleanContactName(q.get("by") ?? "") ?? undefined, phone: cleanPhone(q.get("tel") ?? "") ?? undefined,
  };
}

/* ── what is written on it ────────────────────────────────────────────────────────────── */

export interface FancyFacts {
  heading: string; who: string; plan: string;
  price: { per: string; amount: string }; alt?: string;
  rows: [string, string][]; notes: string[]; agent?: string;
}

export function fancyFacts(a: FancyAsk): FancyFacts | null {
  const facts = quoteVideoFacts(a.input);
  if (!facts || !facts.prices.length) return null;
  const rows = answerRows(facts, a.input);
  const alt = rows.find(([label]) => label.startsWith("หรือ"));
  const person = a.input as { sex: "M" | "F"; age: number };
  return {
    heading: a.customer ? `สำหรับคุณ${a.customer}` : "ใบเสนอเบี้ยประกัน",
    who: `${personWords(person)} ปี`,
    plan: answerTitle(facts),
    price: mainPrice(facts),
    ...(alt ? { alt: `${alt[0]} ${alt[1]}` } : {}),
    rows: rows.filter((r) => r !== alt).slice(0, 4),
    notes: [...answerNotes(facts, false), "เบี้ยมาตรฐาน อาจต่างไปตามผลพิจารณารับประกัน", WATERMARK_LINES.join(" ")],
    ...(a.agent || a.phone ? { agent: [a.agent, a.phone].filter(Boolean).join(" · ") } : {}),
  };
}

