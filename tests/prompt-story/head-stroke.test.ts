import { describe, expect, it } from "vitest";
import { armTo, beats, duration, headStroke, type Point } from "@/lib/prompt-story/stage/head-stroke";

const distance = (a: Point, b: Point) => Math.hypot(a[0]-b[0], a[1]-b[1]);
function clearance(start: Point, end: Point, center: Point) {
  const x = end[0]-start[0], y = end[1]-start[1];
  const k = Math.max(0, Math.min(1, ((center[0]-start[0])*x + (center[1]-start[1])*y)/(x*x+y*y)));
  return distance(center, [start[0]+k*x,start[1]+k*y]);
}

describe.each(["A","B"] as const)("head stroke %s", (take) => {
  const timing = beats[take];
  const frames = Array.from({length: duration*30}, (_,i)=>headStroke(i/30,take));
  it("keeps the knee planted and the elbow on one side without stretching", () => {
    frames.forEach(({dad, child},i) => {
      const {from,elbow,wrist}=dad.arm;
      expect(distance(from,elbow)).toBeCloseTo(69);
      expect(distance(elbow,wrist)).toBeCloseTo(67);
      expect(distance(wrist,dad.palm)).toBeCloseTo(23);
      expect(dad.low[2]).toEqual(frames[0].dad.low[2]);
      expect((wrist[0]-from[0])*(elbow[1]-from[1])-(wrist[1]-from[1])*(elbow[0]-from[0])).toBeGreaterThan(0);
      if (i) expect(distance(elbow,frames[i-1].dad.arm.elbow)).toBeLessThan(12);
      // Allow for the 8-unit forearm and 4-unit head outline.
      for(const actor of [child,dad]) expect(clearance(elbow,wrist,actor.head)).toBeGreaterThan(actor.radius+6);
    });
  });
  it("strokes across the moving crown and waits for contact before the child's reaction", () => {
    let start: Point | undefined, last: Point | undefined;
    frames.forEach(({dad,child},i)=>{
      const t=i/30;
      const gap=distance(dad.palm,child.head)-child.radius-5;
      expect(gap).toBeGreaterThanOrEqual(-.001);
      if(t<timing.touch) expect(child.respond).toBe(0);
      if(t>=timing.touch && t<=timing.release) {
        expect(Math.abs(gap)).toBeLessThan(.001);
        const relative: Point=[dad.palm[0]-child.head[0],dad.palm[1]-child.head[1]];
        start ??= relative;
        if(last) expect(relative[0]).toBeGreaterThanOrEqual(last[0]-.001);
        last=relative;
      }
    });
    expect(distance(start!,last!)).toBeGreaterThan(frames[0].child.radius/2);
    expect(headStroke(timing.settle,take).child.blink).toBe(1);
    expect(frames.at(-1)!.child.blink).toBe(0);
  });
});
it("limits unreachable and coincident targets without changing bone lengths",()=>{
  for(const target of [[0,0],[400,0]] as Point[]) {
    const {from,elbow,wrist}=armTo([0,0],target,69,67,1);
    expect(distance(from,elbow)).toBeCloseTo(69);
    expect(distance(elbow,wrist)).toBeCloseTo(67);
  }
});
