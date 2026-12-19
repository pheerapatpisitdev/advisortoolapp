import { armTo, type Point } from "./head-stroke";

export const easeBeat = (t: number, start: number, end: number) => {
  const x = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return x * x * (3 - 2 * x);
};
const { sin, cos, PI } = Math;

// The lace ends, fingers and loops use the same two control points.
export function lacePose(t: number) {
  const cross = easeBeat(t, 0.22, 1.4);
  const bow = easeBeat(t, 1.5, 2.65);
  const pull = easeBeat(t, 2.66, 3.69);
  const release = easeBeat(t, 3.84, 4.95);
  const side = (direction: number): Point => [
    direction * (72 - 100 * cross + 60 * bow + 34 * pull),
    -49 + 32 * cross - 37 * bow + 26 * pull + direction * 13 * sin(PI * cross),
  ];
  return { left: side(-1), right: side(1), bow, pull, release };
}

// Seated poses are expressed relative to the tabletop, with the pencil
// and the supporting hand following their respective targets.
export function deskPose(t: number, writing: boolean) {
  const attention = writing ? 1 - easeBeat(t, 1.55, 2.95) : easeBeat(t, 0.4, 3.65);
  const breath = sin(2 * t);
  const shoulder: Point = [95 + 13 * attention, 300 + 3 * attention + breath];
  const head: Point = [shoulder[0] + 8 + 19 * attention, shoulder[1] - 63 + 6 * attention];
  const tip: Point = [149 + 40 * easeBeat(t, 0, 2.5), 389 + sin(25 * t) * 2.3 - 13 * easeBeat(t, 1.84, 2.5)];
  const target: Point = writing ? [tip[0] - 12, tip[1] - 23] : [head[0] + 11, head[1] + 45];
  return { head, shoulder, tip, attention, arm: armTo(shoulder, target, 68, 64, 1) };
}

export const strideSeconds = 1.18;
export const travelSpeed = 68;
export function walkingPair(t: number) {
  const phase = (2 * PI * t) / strideSeconds;
  const body = (kid: boolean) => {
    const x = kid ? 248 : 109,
      hipY = kid ? 385 : 347;
    const hip: Point = [x + 1.4 * sin(phase), hipY + 2.8 * cos(phase * 2)];
    const shoulder: Point = [hip[0] + 5, hip[1] - (kid ? 68 : 112)];
    const head: Point = [shoulder[0] + 6, shoulder[1] - (kid ? 40 : 60)];
    const legs = [0, 0.5].map((offset) => {
      // The planted foot moves opposite the camera at the speed of the road.
      const u = (t / strideSeconds + offset + (kid ? 0.15 : 0)) % 1;
      const swing = Math.max(0, (u - 0.5) * 2);
      const dx = (0.25 - u + easeBeat(swing, 0, 1)) * strideSeconds * travelSpeed;
      const foot: Point = [x + dx, 480 - (kid ? 16 : 21) * sin(PI * swing) ** 2];
      return { ...armTo(hip, foot, kid ? 51 : 70, kid ? 50 : 69, -1), planted: u < 0.5 };
    });
    const free = armTo(
      shoulder,
      [shoulder[0] + (kid ? 29 : -22) + 19 * sin(phase), shoulder[1] + (kid ? 55 : 96) + 4 * cos(phase)],
      kid ? 39 : 58,
      kid ? 37 : 57,
      -1,
    );
    return { hip, shoulder, head, legs, free };
  };
  const dad = body(false),
    child = body(true);
  const hold: Point = [198 + 4 * sin(phase), 308 + 3 * sin(2 * phase + 0.4)];
  return {
    dad,
    child,
    hold,
    adultArm: armTo(dad.shoulder, hold, 58, 57, 1),
    childArm: armTo(child.shoulder, hold, 39, 37, -1),
  };
}
