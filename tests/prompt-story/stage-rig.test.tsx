import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { STAGE_ACTIONS, type StageAction } from "@/lib/prompt-story/types";
import { STAGE_PALETTES } from "@/lib/prompt-story/stage/palette";
import { actionPose, mixPose, POSES, Rig, rigPoints, walkPose, type Pose } from "@/lib/prompt-story/stage/rig";

/** ละครตัวเส้น round 2's jointed figure (spec "Library — actions"): 14 actions as joint-angle poses, drawn as SVG */
const W = STAGE_PALETTES.white;
const D = STAGE_PALETTES.dark;
const svg = (el: ReactElement) => renderToStaticMarkup(<svg>{el}</svg>);
const pure = (html: string) => {
  expect(html).not.toContain("NaN");
  expect(html).not.toContain("Infinity");
  expect(html).not.toMatch(/animation|transition/);
};
const ANGLES = ["tilt", "head", "drop", "rot"] as const;
const LIMBS = ["la", "ra", "ll", "rl"] as const;
/** the largest difference between two poses' numbers, in degrees (units for drop) */
function gap(a: Pose, b: Pose) {
  let g = 0;
  for (const k of ANGLES) g = Math.max(g, Math.abs(a[k] - b[k]));
  for (const k of LIMBS) for (const i of [0, 1]) g = Math.max(g, Math.abs(a[k][i] - b[k][i]));
  return g;
}
const at = (pose: Pose, face: 1 | -1 = 1) => rigPoints({ x: 270, ground: 500, s: 1, face, pose });
const dist = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("the poses", () => {
  it("has a pose for every action but the two that cycle", () => {
    const still = STAGE_ACTIONS.filter((a) => a !== "walk" && a !== "run");
    expect(Object.keys(POSES).sort()).toEqual([...still].sort());
  });
  it("mixPose is a at 0 and b at 1, half way between at 0.5", () => {
    expect(gap(mixPose(POSES.stand, POSES.cheer, 0), POSES.stand)).toBeLessThan(1e-9);
    expect(gap(mixPose(POSES.stand, POSES.cheer, 1), POSES.cheer)).toBeLessThan(1e-9);
    const half = mixPose(POSES.stand, POSES.cheer, 0.5);
    expect(half.ra[0]).toBeCloseTo((POSES.stand.ra[0] + POSES.cheer.ra[0]) / 2, 6);
  });
  it("walkPose moves the legs over time, and a run strides wider and leans further", () => {
    const a = walkPose(0.1, false);
    const b = walkPose(0.4, false);
    expect(Math.abs(a.ll[0] - b.ll[0]) + Math.abs(a.rl[0] - b.rl[0])).toBeGreaterThan(10);
    const stride = (run: boolean) => Math.max(...Array.from({ length: 40 }, (_, i) => Math.abs(walkPose(i / 40, run).rl[0])));
    expect(stride(true)).toBeGreaterThan(stride(false));
    expect(walkPose(0.2, true).tilt).toBeGreaterThan(walkPose(0.2, false).tilt);
  });
  it("then: the first action until 40% of the shot, the second from 75%", () => {
    expect(gap(actionPose("clutch", "kneel", 0.3, 1.2), actionPose("clutch", undefined, 0.3, 1.2))).toBeLessThan(1e-9);
    expect(gap(actionPose("clutch", "kneel", 0.9, 1.2), POSES.kneel)).toBeLessThan(1);
    expect(gap(actionPose("clutch", "kneel", 0.75, 2.7), POSES.kneel)).toBeLessThan(1);
    const mid = actionPose("clutch", "kneel", 0.575, 1.2);
    expect(gap(mid, POSES.kneel)).toBeGreaterThan(5);
    expect(gap(mid, POSES.clutch)).toBeGreaterThan(5);
  });
  it("then: no jump where the blend starts or ends, for any pair of actions", () => {
    for (const a of STAGE_ACTIONS) {
      for (const then of STAGE_ACTIONS) {
        for (const t of [0.5, 2.3]) {
          expect(gap(actionPose(a, then, 0.39, t), actionPose(a, then, 0.41, t)), `${a}→${then} at 0.4`).toBeLessThan(1);
          expect(gap(actionPose(a, then, 0.74, t), actionPose(a, then, 0.76, t)), `${a}→${then} at 0.75`).toBeLessThan(1);
        }
      }
    }
  });
  it("the walk and run cycles join seamlessly: one period later is the same pose", () => {
    for (const [run, period] of [[false, 1 / 1.6], [true, 1 / 2.4]] as const) {
      for (const t of [0, 0.13, 0.41, 3.7]) expect(gap(walkPose(t, run), walkPose(t + period, run))).toBeLessThan(1e-6);
    }
  });
  it("stays finite out of range: u before and after the shot, a very late t", () => {
    for (const a of STAGE_ACTIONS) {
      for (const [u, t] of [[-1, 0], [2, 1], [0.5, 1e6], [2, 1e6]]) {
        const p = actionPose(a, "kneel", u, t);
        const nums = [p.tilt, p.head, p.drop, p.rot, ...p.la, ...p.ra, ...p.ll, ...p.rl];
        expect(nums.every(Number.isFinite), `${a} at u ${u} t ${t}`).toBe(true);
        const q = at(p);
        expect([...q.head, ...q.hand, ...q.hand2, ...q.hip].every(Number.isFinite)).toBe(true);
        pure(svg(<Rig x={270} ground={500} s={1} face={1} pose={p} pal={W} opacity={1} />));
      }
    }
  });
  it("cheer opens its arms in a clear V and carry holds its hands apart", () => {
    expect(POSES.cheer.ra[0]).toBeLessThanOrEqual(145);
    expect(POSES.cheer.la[0]).toBeGreaterThanOrEqual(-145);
    const cheer = at(POSES.cheer);
    expect(Math.abs(cheer.hand[0] - cheer.hand2[0])).toBeGreaterThan(30);
    const carry = at(POSES.carry);
    expect(Math.abs(carry.hand[0] - carry.hand2[0])).toBeGreaterThan(7);
  });
  it("walk then stand settles still", () => {
    expect(gap(actionPose("walk", "stand", 1, 0.37), POSES.stand)).toBeLessThan(1);
  });
});

describe("where the figure's parts are", () => {
  it("every action but lie stands on the ground: its lowest foot or knee at the ground, its head well above", () => {
    for (const a of STAGE_ACTIONS) {
      if (a === "lie") continue;
      for (const t of [0, 0.31, 0.77]) {
        const p = at(actionPose(a, undefined, 0.5, t));
        expect(Math.max(...p.low.map((q) => q[1])), `${a} at ${t}`).toBeLessThanOrEqual(500.5);
        if (a !== "cheer" && a !== "run") expect(Math.max(...p.low.map((q) => q[1])), `${a} at ${t}`).toBeGreaterThan(498);
        expect(p.head[1], a).toBeLessThan(500 - 80);
      }
    }
  });
  it("lie lays the body flat on the ground, centred on x", () => {
    const p = at(POSES.lie);
    const foot = p.low.reduce((m, q) => (Math.abs(q[0] - p.head[0]) > Math.abs(m[0] - p.head[0]) ? q : m));
    expect(Math.abs(p.head[1] - foot[1])).toBeLessThan(12);
    expect(Math.abs(p.head[0] - foot[0])).toBeGreaterThan(120);
    expect(p.head[1] + p.headR).toBeLessThanOrEqual(500.5);
    expect(p.head[1] + p.headR).toBeGreaterThan(495);
    expect(Math.abs((p.head[0] + foot[0]) / 2 - 270)).toBeLessThan(25);
  });
  it("carry holds both hands out in front of the torso, between head and knees, either way it faces", () => {
    for (const face of [1, -1] as const) {
      const p = at(POSES.carry, face);
      for (const h of [p.hand, p.hand2]) {
        expect((h[0] - p.hip[0]) * face).toBeGreaterThan(14);
        expect(h[1]).toBeGreaterThan(p.head[1]);
        expect(h[1]).toBeLessThan(500 - 40);
      }
    }
  });
  it("hands go where the action says", () => {
    const phone = at(POSES.phone);
    expect(dist(phone.hand, phone.head)).toBeLessThan(phone.headR + 8);
    const think = at(POSES.think);
    expect(dist(think.hand, think.head)).toBeLessThan(think.headR + 10);
    expect(think.hand[1]).toBeGreaterThan(think.head[1]);
    const cry = at(POSES.cry);
    for (const h of [cry.hand, cry.hand2]) expect(dist(h, cry.head)).toBeLessThan(cry.headR + 8);
    const clutch = at(POSES.clutch);
    expect(dist(clutch.hand, clutch.chest)).toBeLessThan(8);
    const cheer = at(POSES.cheer);
    for (const h of [cheer.hand, cheer.hand2]) expect(h[1]).toBeLessThan(cheer.head[1] - 10);
    const point = at(POSES.point);
    expect(point.hand[0] - point.hip[0]).toBeGreaterThan(45);
    const sad = at(POSES.sad);
    expect(sad.head[0] - sad.hip[0]).toBeGreaterThan(8);
  });
  it("a scale and a facing carry the points with the figure", () => {
    const a = rigPoints({ x: 100, ground: 300, s: 1, face: 1, pose: POSES.point });
    const b = rigPoints({ x: 100, ground: 300, s: 0.5, face: -1, pose: POSES.point });
    expect(b.hand[0] - 100).toBeCloseTo(-(a.hand[0] - 100) / 2, 6);
    expect(b.hand[1] - 300).toBeCloseTo((a.hand[1] - 300) / 2, 6);
    expect(b.headR).toBeCloseTo(a.headR / 2, 6);
  });
});

describe("the rig's drawing", () => {
  it("draws every action, alone and into each other, at the shot's start, middle and end, in both looks", () => {
    for (const pal of [W, D]) {
      for (const a of STAGE_ACTIONS) {
        for (const then of [undefined, "stand", "lie"] as (StageAction | undefined)[]) {
          for (const u of [0, 0.5, 1]) {
            const html = svg(<Rig x={270} ground={500} s={1} face={1} pose={actionPose(a, then, u, u * 4)} pal={pal} opacity={1} />);
            pure(html);
            expect(html).toContain("<circle");
          }
        }
      }
    }
  });
  it("lines 6 wide at scale 1, the head round and filled with the ground", () => {
    const html = svg(<Rig x={270} ground={500} s={1} face={1} pose={POSES.stand} pal={W} opacity={1} />);
    expect(html).toContain('stroke-width="6"');
    expect(html).toMatch(new RegExp(`<circle[^>]*fill="${W.ground}"`));
    expect(html).toContain(`stroke="${W.ink}"`);
  });
  it("glows in the dark look, warm or cold; crisp lines alone in the white", () => {
    expect(svg(<Rig x={270} ground={500} s={1} face={1} pose={POSES.stand} pal={W} opacity={1} />)).not.toContain("filter");
    const warm = svg(<Rig x={270} ground={500} s={1} face={1} pose={POSES.stand} pal={D} opacity={1} />);
    expect(warm).toContain('filter="url(#stGlow)"');
    expect(warm).toContain(D.glow!.warm);
    const cold = svg(<Rig x={270} ground={500} s={1} face={1} pose={POSES.stand} pal={D} cold opacity={1} />);
    expect(cold).toContain(D.glow!.cold);
  });
  it("draws nothing unseen, and a faded figure fades", () => {
    expect(svg(<Rig x={270} ground={500} s={1} face={1} pose={POSES.stand} pal={W} opacity={0} />)).toBe("<svg></svg>");
    expect(svg(<Rig x={270} ground={500} s={1} face={1} pose={POSES.stand} pal={W} opacity={0.4} />)).toContain('opacity="0.4"');
  });
  it("faces left by mirroring", () => {
    expect(svg(<Rig x={270} ground={500} s={1.2} face={-1} pose={POSES.point} pal={W} opacity={1} />)).toContain("scale(-1.2 1.2)");
  });
});
