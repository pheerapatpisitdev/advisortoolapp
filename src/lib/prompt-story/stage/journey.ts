import type { floorPath } from "./route";
import type { Point } from "./head-stroke";
export const smooth = (u: number) => {
  const a = Math.min(1, Math.max(0, u));
  return a * a * (3 - 2 * a);
};

export type Travel = "walkRight" | "walkLeft" | "runRight" | "runLeft";
export function travelOf(v: unknown): Travel | undefined {
  if (v === undefined || v === "stand") return;
  if (v === "walkRight" || v === "walkLeft" || v === "runRight" || v === "runLeft") return v;
  throw Error("travel");
}

// Footprints in world coordinates. A foot stays on its print until toe-off.
// For running the next toe-off precedes landing, creating a brief flight phase.
export function stride(
  move: Travel,
  index: number,
  pair: boolean,
  tandem: boolean,
  scale: number,
  time: number,
  seconds: number,
  route?: ReturnType<typeof floorPath>,
  lane?: { start: number; span: number; relay?: boolean },
) {
  const d = move.endsWith("Right") ? 1 : -1,
    run = move.startsWith("run");
  const start = lane
    ? lane.start
    : pair
      ? tandem
        ? (d === 1 ? 66 : 142) + index * 152
        : index
          ? 294
          : 66
      : d === 1
        ? 70
        : 290;
  const span = lane ? lane.span : pair ? (tandem ? 76 : (index ? -1 : 1) === d ? 46 : 0) : 220;
  const distance = route ? Math.abs(route.lengths[start + d * span] - route.lengths[start]) : span;
  const at = (pos: number) => (route ? route.xAt(route.lengths[start] + d * pos) : start + d * pos);
  // Alternate the leading foot and step count so a group does not march in lockstep.
  const shorterStride = lane && index % 2 === 1 && distance > 70 * scale;
  // A long exchange needs several strides even if the camera tracks the group.
  const cadence = lane?.relay ? Math.round(seconds / (run ? 0.38 : 0.61)) + (shorterStride ? 1 : 0) : 0;
  const n = Math.max(cadence, shorterStride ? 3 : 2, Math.round(distance / ((run ? 68 : 44) * scale)));
  const length = lane ? seconds : Math.min(seconds, n * (run ? 0.285 : 0.51));
  const t = Math.max(0, Math.min(1, time / Math.max(0.001, length)));
  // Ease the first and final quarter-step without changing cruising cadence.
  const ramp = 0.25 / n;
  const f =
    (t < ramp ? (t * t) / (2 * ramp) : t > 1 - ramp ? 1 - ramp - (1 - t) ** 2 / (2 * ramp) : t - ramp / 2) / (1 - ramp);
  const phase = n * f,
    strength = smooth(phase * 2) * smooth((n - phase) * 2);
  const print = (j: number) =>
    j === 0
      ? -17 * scale
      : j === n + 1
        ? distance + 17 * scale
        : 17 * scale + ((j - 1) * (distance - 34 * scale)) / (n - 1);
  const feet = ([0, 1] as const).map((k) => {
    let pos = print(k),
      lift = 0;
    for (let j = k; j < n; j += 2) {
      const margin = run ? 0.15 : -0.055;
      const a = j === 0 ? 0 : j - margin,
        b = j === n - 1 ? n : j + 1 + margin;
      const u = Math.max(0, Math.min(1, (phase - a) / (b - a)));
      pos += (print(j + 2) - print(j)) * smooth(u);
      if (run) pos -= 27 * scale * Math.sin(Math.PI * u) ** 2;
      lift += Math.sin(Math.PI * u) ** 2 * (run ? 44 : 17);
    }
    const x = at(pos);
    return [x, (route?.floor(x) ?? 464) - lift * scale] as Point;
  });
  const base = at(distance * f);
  const height =
    104 + strength * (run ? -7 + 10 * Math.cos(phase * 2 * Math.PI) : -7 - 4 * Math.cos(phase * 2 * Math.PI));
  const swing = strength * Math.cos(phase * Math.PI) * (lane && index % 2 ? -1 : 1);
  return { base, d, feet, height, swing, strength, run };
}
