import { keyTime } from "./encounter";
import { armTo, type Point } from "./head-stroke";
import { smooth } from "./journey";
import type { Performance } from "./performance";
import { relayOf, type Transfer } from "./relay";

export const itemNames = { envelope: "ซอง", cup: "แก้ว", book: "หนังสือ", heart: "หัวใจ" };
export type Delivery = { id: string; item: keyof typeof itemNames; holder: number; relay: Transfer[] };
export function deliveriesOf(value: unknown, count: number): Delivery[] {
  if (!Array.isArray(value) || !value.length || value.length > 2) throw Error("delivery count");
  const ids = new Set<string>();
  return value.map((d) => {
    if (
      !d ||
      typeof d.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,24}$/.test(d.id) ||
      ids.has(d.id) ||
      typeof d.item !== "string" ||
      !Object.hasOwn(itemNames, d.item) ||
      !Number.isInteger(d.holder) ||
      d.holder < 0 ||
      d.holder >= count
    )
      throw Error("delivery");
    ids.add(d.id);
    return {
      id: d.id,
      item: d.item,
      holder: d.holder,
      relay: Array.isArray(d.relay) && !d.relay.length ? [] : relayOf(d.relay, d.holder, count, true),
    };
  });
}
export function deliveryEvents(d: Delivery) {
  return d.relay.map(({ to, at }, i) => {
    const from = i ? d.relay[i - 1].to : d.holder;
    return { from, to, at, air: Math.abs(to - from) > 1 };
  });
}
type Arm = ReturnType<typeof armTo>;
type Actor = { shoulder: Point; head: Point; s: number; d: number; front: Arm; back: Arm; nod: number };
export type Parcel = {
  id: string;
  item: Performance["item"];
  owner: number | null;
  point: Point;
  air: boolean;
  scale: number;
  hand: "front" | "back";
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const blend = (a: Point, b: Point, t: number): Point => [mix(a[0], b[0], t), mix(a[1], b[1], t)];

// Assign one independent arm per track. Arrival times are in pose time,
// flight is evaluated in playback time so easing cannot stall a throw.
export function deliveryPose(
  p: Performance,
  bodies: Actor[],
  zoom: number,
  t: number,
  seconds: number,
  sample: (t: number) => Actor[],
): Parcel[] {
  const end = keyTime(p, 1, seconds);
  return p.deliveries!.map((d, index) => {
    const hand = index ? "back" : "front";
    const scale = zoom * (p.deliveries!.length === 2 ? 0.76 : 0.9);
    const grip = 22 * scale;
    const events = deliveryEvents(d).map((h, i) => {
      const arrive = keyTime(p, h.at / 100, seconds);
      const prior = i ? keyTime(p, d.relay[i - 1].at / 100, seconds) : 0;
      const release = h.air ? arrive - Math.min(0.23 * end, (arrive - prior) * 0.58) : arrive;
      return { ...h, release, arrive };
    });
    const n = events.filter((h) => t >= h.arrive - 1e-9).length;
    const prev = events[n - 1],
      next = events[n];
    const flight = next?.air && t >= next.release;
    const owner = prev?.to ?? d.holder;
    const inSide = prev ? Math.sign(prev.from - owner) : next ? Math.sign(next.to - owner) : index ? -1 : 1;
    const outSide = next ? Math.sign(next.to - owner) : inSide;
    const start = prev?.arrive ?? 0,
      stop = next?.release ?? end;
    const phase = smooth((t - start) / Math.max(0.00001, stop - start));
    const side = mix(inSide, outSide, phase);
    const carry = (b: Actor): Point => {
      const margin = grip + 30 * scale;
      return [
        Math.max(margin, Math.min(360 - margin, b.shoulder[0] + side * 26 * b.s)),
        b.shoulder[1] + (index ? 81 : 16) * b.s,
      ];
    };
    const launch = (b: Actor, dir: number): Point => [
      b.shoulder[0] + dir * 55 * zoom,
      b.shoulder[1] + (index ? 28 : -17) * zoom,
    ];
    const active = events
      .map((e, i) => {
        const before = events[i - 1]?.arrive ?? 0,
          after = events[i + 1]?.release ?? end;
        const pre = Math.min(0.17 * end, (e.release - before) * 0.5);
        const post = Math.min(0.17 * end, (after - e.arrive) * 0.5);
        const weight = smooth((t - e.release + pre) / pre) * smooth((e.arrive + post - t) / post);
        return { ...e, weight };
      })
      .find((e) => e.weight > 0);
    const arms = new Map<number, { point: Point; pole: number }>();
    if (!flight) arms.set(owner, { point: carry(bodies[owner]), pole: side });
    if (active) {
      const { from, to, weight, air, release, arrive } = active;
      const a = bodies[from],
        b = bodies[to],
        dir = Math.sign(to - from);
      const ratio = a.s / (a.s + b.s);
      const common: Point = [
        mix(a.shoulder[0] + dir * grip, b.shoulder[0] - dir * grip, ratio),
        mix(a.shoulder[1], b.shoulder[1], ratio) + (index ? 42 : 0) * zoom,
      ];
      // Clamp the shared grip to the intersection of both arms' reach.
      const room = (body: Actor, sign: number) =>
        Math.sqrt(Math.max(0, (103.95 * body.s) ** 2 - (common[0] - sign * grip - body.shoulder[0]) ** 2));
      const ra = room(a, dir),
        rb = room(b, -dir);
      const lo = Math.max(a.shoulder[1] - ra, b.shoulder[1] - rb);
      const hi = Math.min(a.shoulder[1] + ra, b.shoulder[1] + rb);
      if (lo <= hi) common[1] = Math.max(lo, Math.min(hi, common[1]));
      for (const i of [from, to]) {
        const actor = bodies[i],
          sign = i === from ? dir : -dir;
        const target: Point = air ? launch(actor, sign) : [common[0] - sign * grip, common[1]];
        const follow = air
          ? i === from
            ? 1 - smooth((t - release) / (arrive - release))
            : smooth((t - release) / (arrive - release))
          : 1;
        const w = weight * follow;
        const rest = arms.get(i);
        arms.set(i, {
          point: blend(rest?.point ?? actor[hand].wrist, target, w),
          pole: mix(rest?.pole ?? actor.d, sign, w),
        });
        actor.nod = mix(actor.nod, air ? -15 : 14, w * 0.65);
      }
    }
    for (const [i, { point, pole }] of arms) {
      const b = bodies[i];
      const arm = armTo(b.shoulder, point, 52 * b.s, 52 * b.s, 1);
      const elbow = armTo(b.shoulder, point, 52 * b.s, 52 * b.s, -1).elbow;
      arm.elbow = blend(elbow, arm.elbow, (pole + 1) / 2);
      arm.elbow[1] += 22 * b.s * (1 - pole * pole);
      b[hand] = arm;
    }
    let point: Point;
    if (flight) {
      const dir = Math.sign(next.to - next.from);
      const atRelease = sample(next.release),
        atCatch = sample(next.arrive);
      const a = launch(atRelease[next.from], dir),
        b = launch(atCatch[next.to], -dir);
      a[0] += dir * grip;
      b[0] -= dir * grip;
      const f = (t - next.release) / (next.arrive - next.release);
      point = blend(a, b, f);
      const top = Math.min(...[...atRelease, ...atCatch].map((b) => b.head[1]));
      const apex = Math.max(42, top - (135 + (index ? 0 : 105)) * zoom);
      point[1] -= 4 * f * (1 - f) * ((a[1] + b[1]) / 2 - apex);
    } else {
      const wrist = bodies[owner][hand].wrist;
      point = [wrist[0] + side * grip, wrist[1]];
    }
    return { id: d.id, item: d.item, owner: flight ? null : owner, point, air: !!flight, scale, hand };
  });
}
