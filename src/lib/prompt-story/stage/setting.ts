import { landscapeOf, obstaclesOf, type Landscape, type Obstacle } from "./landscape";
export const places = ["home", "office", "school", "clinic", "park", "street", "beach"] as const;
export const details = [
  "tree",
  "bench",
  "lamp",
  "building",
  "flowers",
  "clock",
  "shelf",
  "plant",
  "cloud",
  "boat",
] as const;
export const lights = ["morning", "sunset", "evening"] as const;
export type Setting = {
  place: (typeof places)[number] | "custom";
  landscape?: Landscape;
  obstacles?: Obstacle[];
  light: (typeof lights)[number];
  props: { kind: (typeof details)[number]; x: number }[];
};
export function settingOf(value: unknown): Setting | undefined {
  if (value === undefined) return;
  const v = value as Setting;
  if (
    !v ||
    (v.place !== "custom" && !places.includes(v.place)) ||
    !lights.includes(v.light) ||
    !Array.isArray(v.props) ||
    v.props.length > 6
  )
    throw Error("setting");
  const props = v.props.map((p) => {
    if (!p || !details.includes(p.kind) || !Number.isFinite(p.x) || p.x < 0 || p.x > 360) throw Error("prop");
    return { kind: p.kind, x: p.x };
  });
  return {
    place: v.place,
    light: v.light,
    props,
    ...(v.place === "custom" ? { landscape: landscapeOf(v.landscape) } : {}),
    ...(v.obstacles !== undefined ? { obstacles: obstaclesOf(v.obstacles) } : {}),
  };
}
