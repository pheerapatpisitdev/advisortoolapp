/**
 * Models a provider has retired, and what takes their place (owner, 2026-12-15: "ทำให้ AI แต่ละเจ้า
 * สลับโมเดลตัวเก่าที่ใช้ไม่ได้แล้วเอาตัวใหม่มาใช้แทน แบบอัตโนมัติ").
 *
 * OpenAI shut gpt-5 and gpt-5-mini on 2026-12-11. Every call still asked gpt-5-mini first, got a
 * 404 "has been deprecated", and moved down the lane; the bot kept answering, but OpenAI dropped
 * out of every lane and the AI-down check called a good key dead for three days.
 *
 * Two ways to a replacement, in this order:
 *  1. KNOWN — the provider's own published replacement, copied from its deprecations page;
 *  2. the provider's live model list, and the closest newer model of the same family and size
 *     (pickSuccessor), so the price and speed stay near what the owner chose.
 *
 * Browser-safe: nothing here reads the database, a key or the network.
 */

export interface Successor {
  to: string;
  /** the new model's list price, so the ledger records what it costs rather than the old one's */
  price?: { inputPerMTokUsd: number; outputPerMTokUsd: number };
}

/**
 * Published replacements. OpenAI, https://developers.openai.com/api/docs/deprecations (GPT-5 family
 * and o3, shutdown 2026-12-11); prices from https://developers.openai.com/api/docs/pricing, read
 * 2026-12-15.
 */
export const KNOWN: Record<string, Successor> = {
  "gpt-5": { to: "gpt-6.2-sol", price: { inputPerMTokUsd: 2, outputPerMTokUsd: 10 } },
  "gpt-5-2025-08-07": { to: "gpt-6.2-sol", price: { inputPerMTokUsd: 2, outputPerMTokUsd: 10 } },
  "gpt-5-mini": { to: "gpt-6.1-terra", price: { inputPerMTokUsd: 1, outputPerMTokUsd: 5 } },
  "gpt-5-mini-2025-08-07": { to: "gpt-6.1-terra", price: { inputPerMTokUsd: 1, outputPerMTokUsd: 5 } },
  "gpt-5-nano": { to: "gpt-6-luna", price: { inputPerMTokUsd: 0.1, outputPerMTokUsd: 0.5 } },
  "gpt-5-nano-2025-08-07": { to: "gpt-6-luna", price: { inputPerMTokUsd: 0.1, outputPerMTokUsd: 0.5 } },
  "o3": { to: "gpt-6.2-sol", price: { inputPerMTokUsd: 2, outputPerMTokUsd: 10 } },
};

/**
 * Whether a provider's refusal says the model itself is gone — not a bad key, an empty balance
 * or a busy minute, which come back on their own and must never swap a model.
 */
export function isRetiredError(message: string): boolean {
  const code = message.match(/\b(400|404|410)\b/)?.[1];
  if (!code) return false;
  if (/credit|balance|quota|billing|rate.?limit|api.?key|unauthori[sz]ed/i.test(message)) return false;
  return /deprecat|decommission|retired|no longer (available|supported|exists)|has been (shut|removed|discontinued)|model_not_found|(model|models\/)[^\n]{0,80}(does not exist|not found|is not (found|supported for generateContent))|unknown model|invalid model/i.test(message);
}

/** Follows old → new → newer, so a model swapped twice lands on the last; stops on a loop. */
export function resolveName(name: string, swaps: Record<string, string>): string {
  let at = name;
  const seen = new Set([at]);
  for (let i = 0; i < 8; i++) {
    const next = swaps[at] ?? KNOWN[at]?.to;
    if (!next || seen.has(next)) break;
    seen.add(next);
    at = next;
  }
  return at;
}

/** words that set a model's size within its family; the first one found in a name is its tier */
const TIERS = ["nano", "mini", "luna", "terra", "sol", "astra", "flash-lite", "flash", "lite", "haiku", "sonnet", "opus", "air", "pro", "turbo"];
/** names that are not a plain text model, or not one to put in front of a customer */
const NOT_TEXT = /preview|exp(erimental)?\b|-exp-|audio|realtime|image|tts|embed|search|codex|transcribe|vision|moderation|instruct|computer|live|thinking|deep-research|:free/i;

export interface Family { maker: string; tier: string; version: number[] }

/** "gpt-5-mini" → gpt · mini · [5]; "gemini-3.1-flash-lite" → gemini · flash-lite · [3,1]; dates are not versions */
export function familyOf(raw: string): Family {
  const name = raw.toLowerCase().replace(/^[^/]+\//, "");
  const maker = name.match(/^[a-z]+/)?.[0] ?? "";
  const tier = TIERS.find((t) => new RegExp(`(^|[-.])${t}([-.]|$|\\d)`).test(name)) ?? "";
  const version = (name.match(/\d+(\.\d+)*/g) ?? [])
    .flatMap((v) => v.split(".").map(Number))
    // a date stamp (20251001) or a size (31b) is not a version
    .filter((n) => n < 1000);
  return { maker, tier, version };
}

const compare = (a: number[], b: number[]) => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d;
  }
  return 0;
};

/**
 * The closest newer model of the same maker and tier in a provider's list, or null.
 *
 * Closest rather than newest, so the price and speed stay near the one that was retired; if that
 * one retires too, the next swap moves it on. A name without a date stamp wins a tie, because the
 * alias moves with the provider's fixes and the dated one does not.
 */
export function pickSuccessor(old: string, available: string[]): string | null {
  const known = KNOWN[old]?.to;
  if (known && (available.length === 0 || available.includes(known))) return known;
  const was = familyOf(old);
  if (!was.maker || !was.version.length) return null;
  const prefix = old.includes("/") ? old.slice(0, old.indexOf("/") + 1) : "";
  const fits = available
    .filter((n) => n !== old && !NOT_TEXT.test(n) && (prefix ? n.startsWith(prefix) : !n.includes("/")))
    .map((n) => ({ n, f: familyOf(n) }))
    .filter(({ f }) => f.maker === was.maker && f.tier === was.tier && compare(f.version, was.version) > 0);
  if (!fits.length) return null;
  fits.sort((a, b) => compare(a.f.version, b.f.version) || Number(/\d{8}|\d{4}-\d\d-\d\d/.test(a.n)) - Number(/\d{8}|\d{4}-\d\d-\d\d/.test(b.n)));
  return fits[0].n;
}
