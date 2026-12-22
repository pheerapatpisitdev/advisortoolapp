import { armTo, type Point } from "./head-stroke";
import { smooth } from "./journey";
import type { Performance } from "./performance";

export type Transfer = { to: number; at: number };
export function relayOf(value: unknown, holder: number, count: number, allowThrow = false): Transfer[] {
  if (!Array.isArray(value) || !value.length || value.length > 3) throw Error("relay length");
  let from = holder,
    last = 0;
  return value.map((step) => {
    if (
      !step ||
      !Number.isInteger(step.to) ||
      step.to < 0 ||
      step.to >= count ||
      step.to === from ||
      (!allowThrow && Math.abs(from - step.to) !== 1) ||
      !Number.isFinite(step.at) ||
      step.at - last < 18 ||
      step.at > 82
    )
      throw Error("relay step");
    from = step.to;
    last = step.at;
    return { to: step.to, at: step.at };
  });
}
export function transfers(p: Performance): Transfer[] {
  return p.relay ?? (p.pass ? [{ to: 1, at: p.pass }] : []);
}
export function exchange(p: Performance, u: number) {
  const steps = p.relay!;
  const t = u * 100;
  const next = steps.findIndex((a) => a.at > t + 1e-8);
  const n = next < 0 ? steps.length : next;
  const owner = n ? steps[n - 1].to : p.holder;
  const before = n ? steps[n - 1] : undefined,
    after = steps[n];
  const previous = n > 1 ? steps[n - 2].to : p.holder;
  const incoming = before ? previous - owner : after.to - owner;
  const outgoing = after ? after.to - owner : incoming;
  const turn = before && after ? smooth(((t - before.at) / (after.at - before.at) - 0.15) / 0.7) : 0;
  const side = incoming + (outgoing - incoming) * turn;
  const k = before && (!after || t - before.at < after.at - t) ? n - 1 : n;
  const from = k ? steps[k - 1].to : p.holder,
    to = steps[k].to;
  const dt = t - steps[k].at;
  const gap = dt < 0 ? steps[k].at - (steps[k - 1]?.at ?? 0) : (steps[k + 1]?.at ?? 100) - steps[k].at;
  const window = Math.min(20, gap / 2);
  const reach = 1 - smooth((Math.abs(dt) - 1.5) / (window - 1.5));
  return { owner, side, from, to, reach };
}

type Actor = { s: number; d: number; shoulder: Point; front: ReturnType<typeof armTo>; nod: number; smile: number };
// Blend both wrists toward opposite edges of one object. Only the owner
// carries it outside contact. Grip changes side gradually between transfers.
export function relayPose(bodies: Actor[], plan: ReturnType<typeof exchange>, zoom: number) {
  const { owner, side, from, to, reach } = plan;
  const giver = bodies[from],
    receiver = bodies[to];
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const grip = 22 * zoom;
  const dir = Math.sign(to - from);
  const ratio = giver.s / (giver.s + receiver.s);
  const center: Point = [
    mix(giver.shoulder[0] + dir * grip, receiver.shoulder[0] - dir * grip, ratio),
    mix(giver.shoulder[1], receiver.shoulder[1], ratio) + 18 * zoom,
  ];
  for (const [i, b] of bodies.entries()) {
    if (i !== owner && i !== from && i !== to) continue;
    const hand: Point =
      i === owner ? [b.shoulder[0] + side * 27 * b.s, b.shoulder[1] + (43 - 8 * Math.abs(side)) * b.s] : b.front.wrist;
    const target: Point = [
      mix(hand[0], center[0] + (i === from ? -1 : 1) * dir * grip, reach),
      mix(hand[1], center[1], reach),
    ];
    // Project the elbow through the near plane as the grip changes sides.
    // A fixed pole would lift the receiver's forearm across their face.
    const gripSide = i === owner ? side : i === from ? dir : -dir;
    const pole = i === owner ? gripSide : mix(b.d, gripSide, reach);
    const arm = armTo(b.shoulder, target, 52 * b.s, 52 * b.s, 1);
    if (pole < 1) {
      const opposite = armTo(b.shoulder, target, 52 * b.s, 52 * b.s, -1);
      const w = (1 - pole) / 2;
      arm.elbow = [
        mix(arm.elbow[0], opposite.elbow[0], w),
        mix(arm.elbow[1], opposite.elbow[1], w) + 22 * b.s * (1 - pole * pole),
      ];
    }
    b.front = arm;
    b.nod = mix(b.nod, Math.max(-18, Math.min(23, (center[1] - b.shoulder[1] + 45 * b.s) * 0.3)), reach);
    b.smile = mix(b.smile, 0.75, reach * 0.55);
  }
  const wrist = bodies[owner].front.wrist;
  return [wrist[0] + grip * side, wrist[1]] as Point;
}
