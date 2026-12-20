/**
 * The agent's own credit line at the foot of a Studio clip (owner, 2026-12-21): it takes the place of
 * "Application by www.advisortool.app", which no clip carries any more. Typed once in บัญชีของฉัน, e.g. a name,
 * phone or licence number; an empty one leaves the foot bare. Safe for the browser and for the renderers.
 */
export const CREDIT_MAX = 60;

/** one line, at most 60 characters; "" means no credit line; null when too long */
export function cleanCredit(raw: string): string | null {
  const s = raw.replace(/[\p{Cc}\s]+/gu, " ").trim();
  return [...s].length <= CREDIT_MAX ? s : null;
}

/** the line to draw, or null to draw nothing (a clip made before 2026-12-21 carries none) */
export function creditOf(c?: { credit?: string } | null): string | null {
  const s = c?.credit?.trim();
  return s ? s : null;
}
