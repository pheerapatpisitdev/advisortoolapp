import type { GsBasis } from "@/calc/global-saving/engine";

export type QuoteInput = { basis: GsBasis; amount: number | "" };

/** Switching fields is a view change. Rounding the derived figure and quoting it
 * again can raise a premium by one baht on every round trip. */
export function displayedAmount(input: QuoteInput, basis: GsBasis, quote: { premium: number; sa: number } | null) {
  if (!quote || input.basis === basis) return input.amount;
  return basis === "premium" ? Math.ceil(quote.premium) : quote.sa;
}
