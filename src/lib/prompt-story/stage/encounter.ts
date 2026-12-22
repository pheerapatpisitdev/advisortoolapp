import { smooth, stride } from "./journey";
import { floorPath } from "./route";
import type { Performance } from "./performance";

export type Crossing = { kind: "ball" | "cart"; x: number; toX: number; y: number; start: number; end: number };
export const gestures = ["wave", "listen", "handshake", "highFive"] as const;
export type Interaction = { kind: (typeof gestures)[number]; lead: number; target?: number; at: number };
const inRange = (n: number, a: number, b: number) => Number.isFinite(n) && n >= a && n <= b;
export function crossingsOf(raw: unknown): Crossing[] {
  if (!Array.isArray(raw) || raw.length > 2) throw Error("crossings");
  return raw.map((c) => {
    if (
      !c ||
      !["ball", "cart"].includes(c.kind) ||
      !inRange(c.x, 24, 336) ||
      !inRange(c.toX, 24, 336) ||
      Math.abs(c.x - c.toX) < 30 ||
      !inRange(c.y, 450, 478) ||
      !inRange(c.start, 0, 85) ||
      !inRange(c.end, c.start + 15, 100)
    )
      throw Error("crossing");
    const { kind, x, toX, y, start, end } = c;
    return { kind, x, toX, y, start, end };
  });
}
export function interactionOf(v: Interaction, count: number) {
  const index = (i: number) => Number.isInteger(i) && i >= 0 && i < count;
  if (!v || !gestures.includes(v.kind) || !index(v.lead) || !inRange(v.at, 35, 65)) throw Error("interaction");
  const touch = v.kind === "handshake" || v.kind === "highFive";
  const target = v.target ?? (touch && count > 2 ? (v.lead + 1 < count ? v.lead + 1 : v.lead - 1) : undefined);
  if (target !== undefined && (!index(target) || target === v.lead || (touch && Math.abs(target - v.lead) !== 1)))
    throw Error("interaction target");
  return { kind: v.kind, lead: v.lead, at: v.at, ...(target !== undefined ? { target } : {}) };
}
export function crossingAt(c: Crossing, t: number) {
  const travel = (c.toX - c.x) * smooth((100 * t - c.start) / (c.end - c.start));
  return { kind: c.kind, x: c.x + travel, y: c.y, travel };
}
export function portraitSize(age: number) {
  return age < 16 ? 0.69 + 0.021 * (age - 3) : age >= 65 ? 0.93 : 1;
}

// Convert a key's time to playback time. The clip and the audio cues share this inverse.
export function keyTime(p: Performance, f: number, seconds: number) {
  const u =
    p.pace === "early"
      ? 1 - (1 - f) ** (2 / 3)
      : p.pace === "pause"
        ? f < 0.21
          ? f / 0.6
          : f < 0.225
            ? 0.35 + (f - 0.21) * 10
            : 0.5 + (f - 0.225) / 1.55
        : f;
  return (u * Math.min(seconds, p.duration)) / Math.max(0.001, seconds);
}

// The planner and renderer must sample the same lanes and the same clock.
// Every participant has a separate lane centred on the interaction beat.
export function formation(p: Performance) {
  const n = p.cast.length;
  const coordinated = n > 2 || !!p.deliveries || !!p.relay || !!(p.interaction && p.cast.some((a) => a.move));
  const zoom = n === 4 ? 0.54 : n === 3 ? 0.71 : 1;
  const spacing = n === 4 ? 76 : n === 3 ? 100 : 140;
  const together = p.cast.every((a) => a.move && a.move.endsWith("Right") === p.cast[0].move?.endsWith("Right"));
  const span = together ? (n === 4 ? 52 : n === 3 ? 72 : 94) : n === 4 ? 20 : n === 3 ? 26 : 38;
  return { coordinated, zoom, span, center: (i: number) => 180 + (i - (n - 1) / 2) * spacing };
}
export function actorStep(
  p: Performance,
  i: number,
  elapsed: number,
  duration: number,
  delay: number,
  path?: ReturnType<typeof floorPath>,
) {
  const { move, person } = p.cast[i];
  if (!move) return;
  const { coordinated, zoom, span, center } = formation(p);
  const scale = portraitSize(person.age) * zoom;
  if (!coordinated)
    return stride(
      move,
      i,
      p.cast.length === 2,
      move === p.cast[1 - i]?.move,
      scale,
      elapsed - delay,
      duration - delay,
      path,
    );
  const lane = { start: center(i) + ((move.endsWith("Right") ? -1 : 1) * span) / 2, span };
  // Keep all legs in motion throughout a relay, including the first and last contacts.
  if (p.relay || p.deliveries)
    return stride(move, i, false, false, scale, elapsed, duration, path, { ...lane, relay: true });
  const available = duration - delay;
  const beat = p.interaction ? keyTime(p, p.interaction.at / 100, duration) * duration : delay;
  const length = Math.min(
    available,
    move.startsWith("run") ? 0.9 : 1.55,
    p.interaction ? 2 * Math.min(beat, duration - beat) : available,
  );
  const start = Math.max(delay, Math.min(duration - length, beat - length / 2));
  return stride(move, i, false, false, scale, elapsed - start, length, path, lane);
}

// Compare swept horizontal intervals, including the time the actor stands
// at the destination. Both paths are monotonic over each time window.
export function planEncounter(p: Performance, seconds: number) {
  const fixed = p.setting?.obstacles ?? [];
  const cue = p.interaction;
  const staging = formation(p);
  const touch = cue && (cue.kind === "highFive" || cue.kind === "handshake") && p.cast.some((a) => a.move);
  const partner = cue?.target ?? (cue?.lead === 0 ? 1 : 0);
  const contact =
    p.relay || p.deliveries
      ? {
          left: staging.center(0) - staging.span / 2 - 20,
          right: staging.center(p.cast.length - 1) + staging.span / 2 + 20,
        }
      : touch && cue
        ? {
            left: staging.center(Math.min(cue.lead, partner)) - 24 * staging.zoom,
            right: staging.center(Math.max(cue.lead, partner)) + 24 * staging.zoom,
          }
        : undefined;
  const path = p.turn || fixed.length ? floorPath(fixed, p.turn, contact) : undefined;
  const moving = p.crossings ?? [];
  if (!moving.length) return { path, delay: 0, barriers: fixed };
  const duration = Math.min(seconds, p.duration);
  if (p.cast.every((a) => a.move)) {
    // Reserve just the portion of each crossing where paths overlap. After
    // bending the path, check it again because arc length changes arrival time.
    const scan = (route: typeof path, delay: number) => {
      const intervals = moving.map(() => ({ low: Infinity, high: -Infinity }));
      p.cast.forEach((_, i) => {
        let last = 0;
        for (let j = 0; j <= 40; j++) {
          const t = j / 40;
          const x = actorStep(p, i, t * duration, duration, delay, route)!.base;
          if (j)
            moving.forEach((c, k) => {
              const a = crossingAt(c, (j - 1) / 40).x,
                b = crossingAt(c, t).x;
              if (Math.min(a, b) < Math.max(last, x) + 46 && Math.max(a, b) > Math.min(last, x) - 46) {
                const range = intervals[k];
                range.low = Math.min(range.low, a, b);
                range.high = Math.max(range.high, a, b);
              }
            });
          last = x;
        }
      });
      return intervals;
    };
    const first = scan(path, 0);
    if (first.every((i) => i.low === Infinity)) return { path, delay: 0, barriers: fixed };
    for (const fraction of p.deliveries || p.interaction || p.relay ? [] : [0.12, 0.24, 0.36]) {
      const delay = duration * fraction;
      if (scan(path, delay).every((i) => i.low === Infinity)) return { path, delay, barriers: fixed };
    }
    const spans = first.map(({ low, high }, i) => ({ x: low - 12, toX: high + 12, y: moving[i].y }));
    const barriers = [...fixed, ...spans.filter((o) => Number.isFinite(o.x))];
    const detour = floorPath(barriers, p.turn, contact);
    if (scan(detour, 0).every(({ low, high }, i) => low >= spans[i].x && high <= spans[i].toX)) {
      return { path: detour, delay: 0, barriers };
    }
  }
  // Conservative fallback for stationary actors and large arrival-time shifts.
  const barriers = [...fixed, ...moving.map((c) => ({ x: c.x, y: c.y, toX: c.toX }))];
  return { path: floorPath(barriers, p.turn, contact), delay: 0, barriers };
}
