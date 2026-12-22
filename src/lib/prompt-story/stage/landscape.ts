// Scene data is a display list, never SVG or CSS supplied by a model.
export const forms = ["box", "oval", "roof", "arch", "peak", "wave", "line"] as const;
export const pigments = [
  "cream",
  "sand",
  "clay",
  "rose",
  "leaf",
  "pine",
  "water",
  "slate",
  "night",
  "gold",
  "white",
  "wood",
] as const;
export type Shape = [(typeof forms)[number], number, number, number, number, (typeof pigments)[number]];
export const blockers = ["crate", "rock", "cone", "puddle", "pot"] as const;
export type Obstacle = { kind: (typeof blockers)[number]; x: number; y: number };
export type Landscape = { name: string; layers: Shape[] };
const between = (v: unknown, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
export function landscapeOf(raw: unknown): Landscape {
  const v = raw as Landscape;
  if (
    !v ||
    typeof v.name !== "string" ||
    !v.name.trim() ||
    v.name.length > 56 ||
    /[<>\u0000-\u001f]/.test(v.name) ||
    !Array.isArray(v.layers) ||
    !v.layers.length ||
    v.layers.length > 32
  )
    throw Error("landscape");
  const layers = v.layers.map((a) => {
    if (
      !Array.isArray(a) ||
      a.length !== 6 ||
      !forms.includes(a[0]) ||
      !between(a[1], -360, 360) ||
      !between(a[2], -400, 400) ||
      !between(a[3], 1, 720) ||
      !between(a[4], 1, 600) ||
      !pigments.includes(a[5]) ||
      a[1] + a[3] <= 0 ||
      a[2] + a[4] <= 0
    )
      throw Error("landscape shape");
    return a.slice() as Shape;
  });
  return { name: v.name.trim(), layers };
}
export function obstaclesOf(raw: unknown): Obstacle[] {
  if (!Array.isArray(raw) || raw.length > 3) throw Error("obstacles");
  return raw.map((o) => {
    if (!o || !blockers.includes(o.kind) || !between(o.x, 120, 240) || !between(o.y, 450, 478)) throw Error("obstacle");
    return { kind: o.kind, x: o.x, y: o.y };
  });
}
