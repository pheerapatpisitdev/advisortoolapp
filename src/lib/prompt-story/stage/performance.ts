import { deliveriesOf, type Delivery } from "./deliveries";
import { relayOf, type Transfer } from "./relay";
import { crossingsOf, interactionOf, type Crossing, type Interaction } from "./encounter";
import { turns, type Turn } from "./route";
export { smooth } from "./journey";
import { smooth, travelOf, type Travel } from "./journey";
import { settingOf, type Setting } from "./setting";
// Versioned, data-only motion tracks. Never evaluate model-generated markup or code.
export const hairs = ["crop", "bob", "bun", "wave", "bald", "ponytail"] as const;
export const outfits = ["shirt", "dress", "apron", "coat", "tie"] as const;
export const items = ["none", "envelope", "cup", "book", "heart"] as const;
export const swatches = ["rgb(50,118,109)", "rgb(174,76,53)", "rgb(66,87,119)", "rgb(149,96,144)"] as const;
export type Person = {
  id: string;
  name: string;
  role: string;
  age: number;
  hair: (typeof hairs)[number];
  outfit: (typeof outfits)[number];
  tone: number;
  glasses: boolean;
};
// Percent, torso tilt, head tilt, crouch, near wrist x/y, far wrist x/y, expression.
export type Key = [number, number, number, number, number, number, number, number, number];
export type Track = { person: Person; keys: Key[]; move?: Travel };
export type Performance = {
  version: 1;
  setting?: Setting;
  turn?: Turn;
  crossings?: Crossing[];
  interaction?: Interaction;
  duration: number;
  holder: number;
  label: string;
  cast: Track[];
  item: (typeof items)[number];
  pass: number;
  relay?: Transfer[];
  deliveries?: Delivery[];
  pace: "even" | "pause" | "early";
};
const word = (v: unknown, n: number): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= n && !/[<>\u0000-\u001f]/.test(v);
const within = (n: unknown, min: number, max: number): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
export function personOf(value: unknown): Person {
  const p = value as Person;
  if (
    !p ||
    typeof p.id !== "string" ||
    !/^[a-zA-Z][a-zA-Z0-9_-]{0,23}$/.test(p.id) ||
    !word(p.name, 40) ||
    !word(p.role, 56) ||
    !within(p.age, 3, 105) ||
    !Number.isInteger(p.age) ||
    !hairs.includes(p.hair) ||
    !outfits.includes(p.outfit) ||
    !Number.isInteger(p.tone) ||
    !within(p.tone, 0, swatches.length - 1) ||
    typeof p.glasses !== "boolean"
  )
    throw Error("character");
  const { id, name, role, age, hair, outfit, tone, glasses } = p;
  return { id, name, role, age, hair, outfit, tone, glasses };
}
const ranges = [
  [0, 100],
  [-30, 30],
  [-35, 35],
  [0, 55],
  [-75, 100],
  [-100, 100],
  [-80, 100],
  [-100, 100],
  [-1, 1],
];
export function keysOf(value: unknown): Key[] {
  if (!Array.isArray(value) || value.length < 2 || value.length > 8) throw Error("key count");
  const keys = value.map((row, i) => {
    if (
      !Array.isArray(row) ||
      row.length !== 9 ||
      !ranges.every(([lo, hi], k) => within(row[k], lo, hi)) ||
      (i && row[0] - value[i - 1][0] < 3)
    )
      throw Error("key range");
    return row.slice() as Key;
  });
  if (keys[0][0] !== 0 || keys[keys.length - 1][0] !== 100) throw Error("key span");
  return keys;
}
export function performanceOf(value: unknown): Performance {
  const p = value as Performance;
  if (
    !p ||
    p.version !== 1 ||
    !word(p.label, 70) ||
    !items.includes(p.item) ||
    !["even", "pause", "early"].includes(p.pace) ||
    !Array.isArray(p.cast) ||
    p.cast.length < 1 ||
    p.cast.length > 4 ||
    !(p.pass === 0 || within(p.pass, 25, 75))
  )
    throw Error("performance");
  const deliveries = p.deliveries === undefined ? undefined : deliveriesOf(p.deliveries, p.cast.length);
  if (
    deliveries &&
    (p.item !== "none" || p.holder !== 0 || p.pass || p.relay !== undefined || p.interaction !== undefined)
  )
    throw Error("conflicting deliveries");
  const relay = p.relay !== undefined ? relayOf(p.relay, p.holder, p.cast.length) : undefined;
  if (relay && (p.pass || p.item === "none" || p.interaction !== undefined)) throw Error("relay");
  const cast = p.cast.map((x, i) => {
    const move = travelOf(x.move);
    if (
      move &&
      !deliveries &&
      !relay &&
      !p.pass &&
      !p.interaction &&
      p.cast.length === 2 &&
      move.endsWith(i ? "Right" : "Left") &&
      p.cast[1 - i]?.move !== move
    )
      throw Error("path");
    return { person: personOf(x.person), keys: keysOf(x.keys), ...(move ? { move } : {}) };
  });
  const setting = settingOf(p.setting);
  const crossings = p.crossings === undefined ? [] : crossingsOf(p.crossings);
  const interaction = p.interaction === undefined ? undefined : interactionOf(p.interaction, cast.length);
  if (interaction && (cast.length < 2 || p.pass || (p.item !== "none" && interaction.kind !== "listen")))
    throw Error("interaction cast");
  if (p.turn !== undefined && (!turns.includes(p.turn) || !cast.some((a) => a.move))) throw Error("turn");
  if (
    !within(p.duration, 1, 30) ||
    !Number.isInteger(p.holder) ||
    p.holder < 0 ||
    p.holder >= cast.length ||
    (p.pass && p.holder !== 0)
  )
    throw Error("holder");
  if (
    new Set(cast.map((a) => a.person.id)).size !== cast.length ||
    (p.pass !== 0 && (cast.length !== 2 || p.item === "none"))
  )
    throw Error("contact");
  const chain = relay ?? (p.pass && cast.some((a) => a.move) ? [{ to: 1, at: p.pass }] : undefined);
  return {
    version: 1,
    ...(deliveries ? { deliveries } : {}),
    ...(chain ? { relay: chain } : {}),
    ...(crossings.length ? { crossings } : {}),
    ...(interaction ? { interaction } : {}),
    ...(p.turn ? { turn: p.turn } : {}),
    ...(setting ? { setting } : {}),
    duration: p.duration,
    holder: p.holder,
    label: p.label,
    cast,
    item: p.item,
    pass: chain ? 0 : p.pass,
    pace: p.pace,
  };
}
export function progress(u: number, pace: Performance["pace"]) {
  return pace === "early"
    ? 1 - (1 - u) ** 1.5
    : pace === "pause"
      ? u < 0.35
        ? u * 0.6
        : u < 0.5
          ? 0.21 + 0.1 * (u - 0.35)
          : 0.225 + (u - 0.5) * 1.55
      : u;
}
export function sampleTrack(keys: Key[], u: number): Key {
  const t = Math.max(0, Math.min(100, u * 100));
  const j = keys.findIndex((k) => k[0] >= t);
  if (j <= 0) return keys[0];
  const a = keys[j - 1],
    b = keys[j];
  const f = smooth((t - a[0]) / (b[0] - a[0]));
  return a.map((v, i) => v + (b[i] - v) * f) as Key;
}

export { keyTime } from "./encounter";
