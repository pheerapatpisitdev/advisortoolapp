import type { QuoteVideoFacts } from "@/lib/quote-video/script";

const starts = [60, 50, 40, 30, 18, 12, 6, 2];

/** Use the insured's age at quotation. PA and group quotes have no sex and carry a placeholder age. */
export function insuredPortrait({ age, sex }: Pick<QuoteVideoFacts, "age" | "sex">): string | undefined {
  if ((sex !== "M" && sex !== "F") || !Number.isInteger(age) || age < 0 || age > 70) return undefined;
  const start = starts.find((n) => age >= n);
  if (start === undefined) return "portraits/newborn.jpg";
  return `portraits/${sex.toLowerCase()}-${String(start).padStart(2, "0")}.jpg`;
}
