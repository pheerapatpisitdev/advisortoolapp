import { POSES, rigPoints, type RigPlace } from "./rig";

export type Take = "A" | "B";
export type Point = [number, number];
export const duration = 8;
export const beats = {
  A: { lift: 1.2, touch: 2.8, stroke: 3.3, settle: 5.3, release: 5.6, rest: 7.1 },
  B: { lift: 1.65, touch: 2.85, stroke: 3, settle: 3.95, release: 4.2, rest: 5.55 },
};

const rad = Math.PI / 180;
function ease(x: number) {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
}
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
function blend(a: Point, b: Point, u: number): Point {
  return [mix(a[0], b[0], u), mix(a[1], b[1], u)];
}
function arc(a: Point, via: Point, b: Point, u: number) {
  return blend(blend(a, via, u), blend(via, b, u), u);
}

// Both actors share stage coordinates. Solve the bend on the same side throughout
// the gesture, with variable limb lengths for the child and adult.
export function armTo(from: Point, target: Point, upper: number, lower: number, side: number) {
  const dx = target[0] - from[0], dy = target[1] - from[1];
  const angle = Math.atan2(dy, dx);
  const d = Math.max(Math.abs(upper - lower) + 0.001, Math.min(upper + lower - 0.001, Math.hypot(dx, dy)));
  const bend = angle + side * Math.acos((upper ** 2 + d ** 2 - lower ** 2) / (2 * upper * d));
  const elbow: Point = [from[0] + upper * Math.cos(bend), from[1] + upper * Math.sin(bend)];
  const wrist: Point = [from[0] + d * Math.cos(angle), from[1] + d * Math.sin(angle)];
  return { from, elbow, wrist };
}

function actor(base: RigPlace, radius: number) {
  const { hip, head, low } = rigPoints(base);
  const tilt = base.pose.tilt * rad;
  const shoulder: Point = [hip[0] + base.face * 50 * base.s * Math.sin(tilt), hip[1] - 50 * base.s * Math.cos(tilt)];
  return { hip, head, shoulder, radius, low };
}

export function headStroke(t: number, take: Take) {
  const { lift, touch, stroke, settle, release, rest } = beats[take];
  const beat = (a: number, b: number) => ease((t - a) / (b - a));
  const blink = (at: number) => beat(at, at + .075) - beat(at + .09, at + .21);
  const leaning = beat(lift - .38, touch - .24) - beat(release + .24, rest + .12);
  const respond = beat(touch + .12, touch + .86) - beat(release + .08, rest - .18);
  const gaze = beat(.18, .96);
  const breath = Math.sin(t * 1.88);
  const dad = actor({ x: 93, ground: 498, s: 2.55, face: 1,
    pose: { ...POSES.kneel, tilt: 6 + 8 * leaning + breath * .45, head: 18 - 13 * gaze - 6 * leaning + 4 * respond } }, 42);
  const child = actor({ x: 265, ground: 448, s: 1.54, face: -1,
    pose: { ...POSES.sit, tilt: 1 + 3 * respond + .48 * Math.sin(t * 2.65), head: -7 + 17 * respond - 4 * beat(rest, rest + .5) } }, 36);

  // Palm centre follows the moving skull. The underside of the rounded palm
  // grazes the outline. Keep the wrist behind the palm along its tangent.
  const theta = mix(-.87, -.22, beat(stroke, settle));
  const angle = theta * .74;
  const radius = child.radius + 5;
  const brush: Point = [child.head[0] + radius * Math.sin(theta), child.head[1] - radius * Math.cos(theta)];
  const home: Point = [177, 402];
  const up = beat(lift, touch), down = beat(release, rest);
  const palm = t < touch ? arc(home, [187, 223], brush, up) : arc(brush, [216, 194], home, down);
  const rot = mix(.23, angle, up - down);
  const wrist: Point = [palm[0] - 23 * Math.cos(rot), palm[1] - 23 * Math.sin(rot)];
  const arm = armTo(dad.shoulder, wrist, 69, 67, 1);
  return {
    dad: { ...dad, arm, palm, rot, gaze, smile: beat(.47, 1.43) + respond * .25,
      nod: 14 - 12 * gaze + respond * 7, blink: blink(.48) + blink(release + .5) + .91 * (beat(touch + .66, touch + .92) - beat(settle - .08, settle + .26)) },
    child: { ...child, respond, nod: 6 - 19 * respond + 5 * beat(rest, rest + .5),
      blink: blink(1.33) + blink(7.56) + beat(touch + .12, touch + .38) - beat(release + .1, release + .46),
      smile: .2 + .82 * (beat(touch + .16, touch + .74) - .41 * beat(rest, rest + .8)) },
  };
}
