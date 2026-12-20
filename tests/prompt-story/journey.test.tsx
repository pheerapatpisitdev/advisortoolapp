import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Acting, solve } from "@/lib/prompt-story/stage/Acting";
import { designStory } from "@/lib/prompt-story/stage/design";
import { performanceOf } from "@/lib/prompt-story/stage/performance";
import { places, details } from "@/lib/prompt-story/stage/setting";
import { signature } from "@/lib/prompt-story/stage/family";

const person = {
  id: "may",
  name: "เมย์",
  role: "ครู",
  age: 33,
  hair: "crop",
  outfit: "shirt",
  tone: 0,
  glasses: false,
};
const keys = [
  [0, 0, 0, 0, 18, 80, -12, 80, 0],
  [100, 8, 5, 0, 28, 65, -10, 82, 1],
];
const shot = { label: "เดินเล่น", weight: 6, item: "none", pass: 0, cast: [{ id: "may", keys, move: "walkRight" }] };
const template = { ...shot, version: 1, duration: 7, holder: 0, pace: "even", cast: [{ person, keys }] };
const setting = { place: "park", light: "sunset", props: [{ kind: "tree", x: 60 }] };
it("keeps AI blocking and reuses the last setting when omitted", async () => {
  const lines = Array.from({ length: 2 }, () => ({ voice: "เมย์เดินเล่น", screen: "สวน", picture: "" }));
  const result = await designStory("เดินในสวน", lines, async (instructions) => {
    expect(instructions).toContain("runLeft");
    return JSON.stringify({ people: [person], scenes: [[{ ...shot, setting }], [shot]] });
  });
  const beat = result[1].shots[0].family!;
  expect(beat).toMatchObject({ performance: { setting, cast: [{ move: "walkRight" }] } });
  if (beat.pose !== "custom") throw Error();
  const original = signature(beat, true);
  beat.performance.setting!.light = "evening";
  expect(signature(beat, true)).not.toEqual(original);
});
it("renders every environment with bounded props, rejects invalid data", () => {
  const markup = new Set(
    places.map((place) => {
      const p = performanceOf({ ...template, setting: { ...setting, place } });
      const html = renderToStaticMarkup(<Acting performance={p} u={0.3} seconds={4} />);
      expect(html).not.toMatch(/Infinity|NaN/);
      return html.replace(/_R_.*?_/g, "id");
    }),
  );
  expect(markup.size).toBe(places.length);
  for (const kind of details) {
    const p = performanceOf({ ...template, setting: { ...setting, props: [{ kind, x: 120 }] } });
    expect(renderToStaticMarkup(<Acting performance={p} u={0.5} seconds={4} />)).not.toMatch(/NaN/);
  }
  for (const bad of [
    { ...setting, place: "<script>" },
    { ...setting, props: [{ kind: "tree", x: 450 }] },
    { ...setting, props: Array(7).fill(setting.props[0]) },
  ]) {
    expect(() => performanceOf({ ...template, setting: bad })).toThrow();
  }
  expect(() => performanceOf({ ...template, cast: [{ person, keys, move: "fly" }] })).toThrow();
});
it("alternates planted feet, only runs have flight and finishes at rest", () => {
  for (const move of ["walkRight", "runRight", "walkLeft", "runLeft"])
    for (const age of [3, 32, 80]) {
      const p = performanceOf({ ...template, cast: [{ person: { ...person, age }, keys, move }] });
      const right = move.endsWith("Right");
      let flight = false;
      const frames = Array.from({ length: 401 }, (_, i) => solve(p, i / 400, 4).bodies[0]);
      expect(frames[0].hip[0]).toBe(right ? 70 : 290);
      expect(frames[400].hip[0]).toBe(right ? 290 : 70);
      for (const [i, b] of frames.entries()) {
        if (b.legs.every((l) => l.wrist[1] < 463.99)) flight = true;
        for (const [k, leg] of b.legs.entries()) {
          const [x, y] = leg.wrist;
          if (!Number.isFinite(x + y) || y > 464.001 || x < 0 || x > 360) throw Error("foot");
          const prev = frames[i - 1]?.legs[k].wrist;
          if (prev && prev[1] > 463.99999 && y > 463.99999 && Math.abs(prev[0] - x) > 0.01) throw Error("slip");
        }
      }
      expect(flight).toBe(move.startsWith("run"));
      for (const leg of frames[400].legs) expect(leg.wrist[1]).toBeCloseTo(464);
    }
});
it("keeps pairs separated and supports handoffs in motion", () => {
  const cast = [
    { person, keys, move: "runRight" },
    { person: { ...person, id: "bee" }, keys, move: "walkLeft" },
  ];
  for (const move of ["walkLeft", "runRight", "stand"]) {
    const p = performanceOf({ ...template, cast: [cast[0], { ...cast[1], move }] });
    for (let t = 0; t <= 50; t++) {
      const [a, b] = solve(p, t / 50, 2).bodies;
      expect(b.head[0] - a.head[0]).toBeGreaterThan(90);
    }
  }
  expect(performanceOf({ ...template, cast, item: "book", pass: 50 }).relay).toEqual([{ to: 1, at: 50 }]);
});

const landscape = {
  name: "สถานีรถไฟ",
  layers: [
    ["arch", 60, 50, 108, 200, "wood"],
    ["box", 82, 80, 68, 140, "gold"],
  ],
};
const obstacles = [
  { kind: "rock", x: 125, y: 450 },
  { kind: "crate", x: 180, y: 464 },
  { kind: "pot", x: 240, y: 478 },
];
const station = { place: "custom", light: "evening", landscape, props: [], obstacles };
it("draws authored layers, retains them across cuts and signs the route and obstacles", async () => {
  const lines = Array.from({ length: 2 }, () => ({ voice: "เดินเลี้ยวหลบลัง", screen: "สถานี", picture: "" }));
  const scenes = await designStory("สถานีรถไฟ", lines, async (instructions) => {
    expect(instructions).toContain("landscape");
    expect(instructions).toContain("obstacles");
    return JSON.stringify({ people: [person], scenes: [[{ ...shot, setting: station, turn: "far" }], [shot]] });
  });
  const b = scenes[0].shots[0].family!;
  if (b.pose !== "custom") throw Error();
  expect(b.performance.turn).toBe("far");
  expect(scenes[1].shots[0].family).toMatchObject({ performance: { setting: station } });
  const svg = renderToStaticMarkup(<Acting performance={b.performance} u={0.25} seconds={5} />);
  expect(svg).toContain("translate(60 50)");
  expect(svg).not.toMatch(/NaN|Infinity/);
  const original = signature(b, true);
  b.performance.turn = "near";
  expect(signature(b, true)).not.toEqual(original);
  b.performance.turn = "far";
  b.performance.setting!.obstacles![0].x++;
  expect(signature(b, true)).not.toEqual(original);
});
it("keeps feet and body clear of obstacles in both directions", () => {
  for (const move of ["walkRight", "runLeft"])
    for (const age of [4, 33])
      for (const turn of ["near", "far", "weave", undefined]) {
        const p = performanceOf({
          ...template,
          setting: station,
          turn,
          cast: [{ person: { ...person, age }, keys, move }],
        });
        let clearance = Infinity,
          largestChange = 0,
          last = 0;
        for (let i = 0; i <= 160; i++) {
          const b = solve(p, i / 160, 4).bodies[0];
          if (i) largestChange = Math.max(largestChange, Math.abs(last - b.ground));
          last = b.ground;
          for (const o of obstacles) {
            clearance = Math.min(clearance, Math.hypot(b.hip[0] - o.x, b.ground - o.y));
            for (const leg of b.legs) {
              const [x, y] = leg.wrist;
              if (!Number.isFinite(x + y + b.hip[1])) throw Error("rig");
            }
          }
        }
        expect(clearance).toBeGreaterThanOrEqual(35.99);
        expect(largestChange).toBeLessThan(10);
      }
});
it("turns without obstacles, preserves straight tracks, rejects injected or excessive geometry", () => {
  const cast = [{ person, keys, move: "walkRight" }];
  const sample = (turn?: string) => solve(performanceOf({ ...template, turn, cast }), 0.2, 7).bodies[0].ground;
  expect(sample()).toBe(464);
  expect(sample("near")).toBeGreaterThan(490);
  expect(sample("far")).toBeLessThan(438);
  expect(() => sample("spin")).toThrow();
  for (const layers of [
    [],
    Array(33).fill(landscape.layers[0]),
    [["box", 0, 0, 4, 8, "url(http://invalid)"]],
    [["script", 0, 0, 1, 1, "gold"]],
    [["box", 0, 0, Infinity, 1, "leaf"]],
  ]) {
    expect(() =>
      performanceOf({ ...template, setting: { ...station, landscape: { ...landscape, layers } } }),
    ).toThrow();
  }
  for (const bad of [
    [...obstacles, ...obstacles],
    [{ kind: "cone", x: -5, y: 460 }],
    [{ kind: "unknown", x: 170, y: 460 }],
  ]) {
    expect(() => performanceOf({ ...template, setting: { ...station, obstacles: bad } })).toThrow();
  }
});

const ball = { kind: "ball", x: 140, toX: 336, y: 464, start: 18, end: 48 };
const cart = { kind: "cart", x: 312, toX: 42, y: 465, start: 0, end: 80 };
const walk = [{ person, keys, move: "walkRight" }];
const pair = [
  { person, keys },
  { person: { ...person, id: "bee", age: 4 }, keys },
];
it("anticipates a moving ball, waits only when needed and finishes the walk", () => {
  const p = performanceOf({ ...template, cast: walk, crossings: [ball] });
  const first = solve(p, 0, 4);
  expect(first.delay).toBeGreaterThan(0);
  expect(solve(p, first.delay / 8, 4).bodies[0].hip[0]).toBe(70);
  expect(solve(p, 1, 4).bodies[0].hip[0]).toBe(290);
  expect(solve(p, 0.33, 4).moving[0].x).toBeCloseTo(238);
  expect(solve(performanceOf({ ...p, crossings: [{ ...ball, start: 0, end: 20 }] }), 0, 4).delay).toBe(0);
});
it("avoids crossing traffic for short and long takes including after reaching the destination", () => {
  for (const cast of [walk, [{ person, keys, move: "runLeft" }], pair, [walk[0], { ...pair[1], move: "walkLeft" }]])
    for (const seconds of [1, 9]) {
      const p = performanceOf({
        ...template,
        cast,
        crossings: [cart, ball],
        setting: { ...setting, obstacles: [obstacles[1]] },
      });
      let closest = Infinity;
      for (let j = 0; j <= 80; j++) {
        const { bodies, moving } = solve(p, j / 80, seconds);
        for (const b of bodies)
          for (const o of moving) closest = Math.min(closest, Math.hypot(b.hip[0] - o.x, b.ground - o.y));
      }
      expect(closest).toBeGreaterThanOrEqual(35.99);
      const html = renderToStaticMarkup(<Acting performance={p} u={0.25} seconds={seconds} />);
      expect(html).not.toMatch(/NaN|Infinity/);
    }
});
it("meets hands for different heights and either initiator and delays the answering gesture", () => {
  for (const lead of [0, 1]) {
    for (const kind of ["highFive", "handshake"]) {
      const p = performanceOf({ ...template, cast: pair, interaction: { kind, lead, at: 55 } });
      const [a, b] = solve(p, 0.55, 5).bodies;
      expect(b.front.wrist[0] - a.front.wrist[0]).toBeCloseTo(6);
      expect(b.front.wrist[1]).toBeCloseTo(a.front.wrist[1]);
      expect(a.nod).toBeGreaterThan(b.nod);
    }
    const wave = performanceOf({ ...template, cast: pair, interaction: { kind: "wave", lead, at: 50 } });
    const bodies = solve(wave, 0.35, 4).bodies;
    expect(bodies[lead].front.wrist[1] - bodies[lead].shoulder[1]).toBeLessThan(40);
    expect(bodies[1 - lead].front.wrist[1] - bodies[1 - lead].shoulder[1]).toBeGreaterThan(48);
    const listen = performanceOf({ ...template, cast: pair, interaction: { kind: "listen", lead, at: 50 } });
    expect(solve(listen, 0.66, 4).bodies[1 - lead].nod).toBeGreaterThan(
      solve(listen, 0.56, 4).bodies[1 - lead].nod + 9,
    );
  }
});
it("preserves the AI timing in approval without replaying crossings in the next shot", async () => {
  const lines = Array.from({ length: 2 }, () => ({ voice: "หลบลูกบอล", screen: "สนาม", picture: "" }));
  const interaction = { kind: "handshake", lead: 1, at: 43 };
  const scenes = await designStory("เดินไปทักทาย", lines, async (instructions) => {
    expect(instructions).toContain("crossings");
    return JSON.stringify({
      people: pair.map((a) => a.person),
      scenes: [
        [{ ...shot, crossings: [ball] }],
        [{ ...shot, interaction, cast: pair.map((a) => ({ id: a.person.id, keys })) }],
      ],
    });
  });
  const first = scenes[0].shots[0].family!,
    second = scenes[1].shots[0].family!;
  if (first.pose !== "custom" || second.pose !== "custom") throw Error();
  expect(second.performance.interaction).toEqual(interaction);
  expect(second.performance.crossings).toBeUndefined();
  const sig = signature(first, true);
  first.performance.crossings![0].end = 70;
  expect(signature(first, true)).not.toEqual(sig);
  for (const invalid of [
    { crossings: [{ ...ball, end: 18 }] },
    { crossings: [{ ...cart, x: Infinity }] },
    { crossings: [cart, ball, cart] },
    { interaction },
    { interaction, cast: pair, pass: 45, item: "book" },
    { interaction: { ...interaction, kind: "unknown" }, cast: pair },
  ]) {
    expect(() => performanceOf({ ...template, ...invalid })).toThrow();
  }
});

const team = [33, 19, 32, 24].map((age, i) => ({
  person: { ...person, id: "team" + i, age, tone: i },
  keys,
  move: "runRight",
}));
it("directs all four participants, retains group cues through approval and rejects impossible partners", async () => {
  const interaction = { kind: "wave", lead: 3, at: 50 };
  const lines = [{ voice: "ทักเพื่อน", screen: "วิ่ง", picture: "" }];
  const scenes = await designStory("วิ่งและโบกมือ", lines, async (instructions) => {
    expect(instructions).toContain("cast 1–4");
    return JSON.stringify({
      people: team.map((x) => x.person),
      scenes: [[{ ...shot, interaction, cast: team.map((x) => ({ id: x.person.id, keys, move: x.move })) }]],
    });
  });
  const b = scenes[0].shots[0].family!;
  if (b.pose !== "custom") throw Error();
  expect(scenes[0].shots[0].cast).toHaveLength(4);
  const p = b.performance;
  const before = signature(b, true);
  const { bodies } = solve(p, 0.54, 3);
  expect(bodies.every((a) => a.front.wrist[1] < a.shoulder[1])).toBe(true);
  p.interaction!.target = 0;
  expect(signature(b, true)).not.toEqual(before);
  for (const bad of [{ lead: 4 }, { lead: 1.5 }, { target: -1 }, { target: 3 }, { kind: "highFive", target: 0 }]) {
    expect(() => performanceOf({ ...p, interaction: { ...interaction, ...bad } })).toThrow();
  }
  expect(() => performanceOf({ ...p, cast: [...team, team[0]] })).toThrow();
  expect(() => performanceOf({ ...p, cast: [team[0], team[1], team[2], team[1]] })).toThrow();
});
it("hits the contact beat while walking or running at every pace", async () => {
  const { keyTime } = await import("@/lib/prompt-story/stage/performance");
  for (const move of ["walkLeft", "runRight"])
    for (const n of [2, 3, 4])
      for (const pace of ["early", "pause", "even"])
        for (const kind of ["highFive", "handshake"]) {
          const cast = team.slice(0, n).map((a) => ({ ...a, move }));
          const p = performanceOf({
            ...template,
            cast,
            pace,
            interaction: { kind, lead: n - 1, target: n - 2, at: 50 },
          });
          const t = keyTime(p, 0.5, 6);
          const { bodies, zoom } = solve(p, t, 6);
          const a = bodies[n - 2],
            b = bodies[n - 1];
          expect(b.front.wrist[0] - a.front.wrist[0]).toBeCloseTo(6 * zoom, 3);
          expect(b.front.wrist[1]).toBeCloseTo(a.front.wrist[1], 3);
          const prev = solve(p, t - 0.015, 6).bodies;
          for (const [i, body] of bodies.entries()) {
            expect(Math.abs(body.hip[0] - prev[i].hip[0])).toBeGreaterThan(1);
            expect(body.d).toBe(move === "walkLeft" ? -1 : 1);
          }
        }
});
it("keeps a mixed-age group in frame, ordered and clear of moving objects", () => {
  for (const moves of [
    ["walkRight", "walkRight", "walkLeft"],
    ["runLeft", "runLeft", "runLeft", "runLeft"],
    ["stand", "walkRight", "runLeft", "stand"],
  ]) {
    const cast = moves.map((move, i) => ({ ...team[i], person: { ...team[i].person, age: [3, 33, 70, 11][i] }, move }));
    const p = performanceOf({
      ...template,
      cast,
      interaction: { kind: "listen", lead: 2, at: 50 },
      crossings: [cart, ball],
      turn: "near",
    });
    let clearance = Infinity,
      headGap = Infinity;
    for (let frame = 0; frame <= 80; frame++) {
      const { bodies, moving, zoom } = solve(p, frame / 80, 3);
      for (const [i, b] of bodies.entries()) {
        if (b.head[0] < 44 * zoom || b.head[0] > 360 - 44 * zoom) throw Error("cropped");
        if (i) headGap = Math.min(headGap, (b.head[0] - bodies[i - 1].head[0]) / zoom);
        for (const o of moving) clearance = Math.min(clearance, Math.hypot(b.hip[0] - o.x, b.ground - o.y));
      }
    }
    expect(clearance).toBeGreaterThanOrEqual(35.99);
    expect(headGap).toBeGreaterThan(88);
    const html = renderToStaticMarkup(<Acting performance={p} u={0.5} seconds={3} />);
    expect(html).not.toMatch(/NaN|Infinity/);
  }
});
it("aligns runners' hands on a bend with a moving obstacle and short timing", async () => {
  const { keyTime } = await import("@/lib/prompt-story/stage/performance");
  for (const at of [35, 65])
    for (const pace of ["early", "pause"])
      for (const target of [0, 2]) {
        const p = performanceOf({
          ...template,
          cast: team.map((a, i) => ({ ...a, person: { ...a.person, age: i === 1 ? 3 : 32 } })),
          turn: "weave",
          pace,
          interaction: { kind: "highFive", lead: 1, target, at },
          crossings: [cart],
        });
        const t = keyTime(p, at / 100, 1);
        const { bodies, zoom } = solve(p, t, 1);
        const [x, y] = bodies[1].front.wrist,
          [u, v] = bodies[target].front.wrist;
        expect(Math.hypot(x - u, y - v)).toBeCloseTo(6 * zoom, 2);
      }
});

const relay = [
  { to: 1, at: 25 },
  { to: 2, at: 50 },
  { to: 3, at: 75 },
];
it("keeps one object attached through running and walking relays in either direction", async () => {
  const { keyTime } = await import("@/lib/prompt-story/stage/performance");
  for (const pace of ["even", "early", "pause"])
    for (const move of ["walkLeft", "runRight"])
      for (const reverse of [true, false]) {
        const cast = team.map((a, i) => ({ ...a, move, person: { ...a.person, age: [3, 35, 75, 5][i] } }));
        const delivery = relay.map((h) => ({ ...h, to: reverse ? 3 - h.to : h.to }));
        const p = performanceOf({
          ...template,
          cast,
          holder: reverse ? 3 : 0,
          item: "book",
          relay: delivery,
          pace,
          turn: "near",
          crossings: [ball],
          duration: 3,
        });
        let owner = p.holder;
        for (const h of delivery) {
          const time = keyTime(p, h.at / 100, 4);
          const prev = solve(p, time - 0.000001, 4),
            at = solve(p, time, 4),
            after = solve(p, time + 0.000001, 4);
          expect(prev.owner).toBe(owner);
          expect(at.owner).toBe(h.to);
          expect(after.owner).toBe(h.to);
          expect(Math.hypot(prev.object[0] - after.object[0], prev.object[1] - after.object[1])).toBeLessThan(0.01);
          for (const i of [owner, h.to]) {
            const b = at.bodies[i];
            expect(Math.abs(b.front.wrist[0] - at.object[0])).toBeCloseTo(22 * at.zoom, 3);
            expect(b.front.wrist[1]).toBeCloseTo(at.object[1], 3);
            expect(Math.abs(b.hip[0] - solve(p, time - 0.01, 4).bodies[i].hip[0])).toBeGreaterThan(0.01);
          }
          owner = h.to;
        }
        expect(solve(p, 1, 4).owner).toBe(owner);
      }
});
it("keeps the recipient by ID across cuts, syncs each paper cue, signs and validates every recipient", async () => {
  const { stageSounds } = await import("@/lib/prompt-story/stage/sound");
  const { keyTime } = await import("@/lib/prompt-story/stage/performance");
  const cast = team.map((a) => ({ id: a.person.id, keys, move: a.move }));
  const order = [cast[2], cast[3], cast[0]];
  const lines = Array.from({ length: 3 }, () => ({ voice: "ส่งซอง", screen: "วิ่ง", picture: "" }));
  const result = await designStory("ส่งซองต่อกัน", lines, async (instructions) => {
    expect(instructions).toContain("relay");
    return JSON.stringify({
      people: team.map((x) => x.person),
      scenes: [
        [{ ...shot, cast, item: "envelope", relay }],
        [{ ...shot, cast: order }],
        [{ ...shot, cast: order, relay: [{ to: 2, at: 55 }] }],
      ],
    });
  });
  const beat = result[0].shots[0].family!;
  if (beat.pose !== "custom") throw Error();
  const p = beat.performance;
  expect(result[1].shots[0].family).toMatchObject({ performance: { item: "envelope", holder: 1 } });
  expect(result[2].shots[0].family).toMatchObject({
    performance: { item: "envelope", holder: 1, relay: [{ to: 2, at: 55 }] },
  });
  p.pace = "early";
  const plan = stageSounds(
    { scenes: [result[0]] } as import("@/lib/prompt-story/types").PromptStoryInput,
    [{ start: 0, dur: 6, voiceSec: 5 }],
    6,
  );
  expect(plan.cues).toHaveLength(3);
  relay.forEach(({ at }, i) => expect(plan.cues[i].at).toBeCloseTo(6 * keyTime(p, at / 100, 6), 2));
  const original = signature(beat, true);
  p.relay![2].to = 1;
  expect(signature(beat, true)).not.toEqual(original);
  for (const invalid of [
    [],
    [{ to: 0, at: 20 }],
    [{ to: 2, at: 40 }],
    [relay[0], { to: 2, at: 30 }],
    [...relay, { to: 2, at: 81 }],
    [{ to: 1, at: NaN }],
  ]) {
    expect(() => performanceOf({ ...p, relay: invalid })).toThrow();
  }
  expect(() => performanceOf({ ...p, item: "none" })).toThrow();
  expect(() => performanceOf({ ...p, interaction: { kind: "wave", lead: 1, at: 50 } })).toThrow();
});

const packages = [
  { id: "letter", item: "envelope", holder: 0, relay: [{ to: 2, at: 55 }] },
  { id: "love", item: "heart", holder: 3, relay: [{ to: 1, at: 55 }] },
];
it("throws two objects past middle runners with continuous releases and catches at every pace", async () => {
  const { keyTime } = await import("@/lib/prompt-story/stage/performance");
  for (const pace of ["even", "early", "pause"]) {
    const p = performanceOf({ ...template, cast: team, deliveries: packages, pace, duration: 4 });
    const arrive = keyTime(p, 0.55, 4),
      release = arrive - Math.min(0.23, arrive * 0.58);
    const frame = (t: number) => solve(p, t, 4);
    expect(frame(0).parcels.map((d) => d.owner)).toEqual([0, 3]);
    expect(frame(arrive).parcels.map((d) => d.owner)).toEqual([2, 1]);
    const mid = frame((release + arrive) / 2);
    expect(mid.parcels.map((d) => d.owner)).toEqual([null, null]);
    for (const parcel of mid.parcels)
      expect(parcel.point[1]).toBeLessThan(Math.min(...mid.bodies.map((b) => b.head[1])) - 60 * mid.zoom);
    for (const t of [release, arrive])
      for (const i of [0, 1]) {
        const a = frame(t - 1e-7).parcels[i].point,
          b = frame(t + 1e-7).parcels[i].point;
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(0.005);
      }
    const html = renderToStaticMarkup(<Acting performance={p} u={(release + arrive) / 2} seconds={4} />);
    expect(html).not.toMatch(/NaN|Infinity/);
  }
});
it("assigns separate hands to simultaneous exchanges, including two items received by one person", () => {
  for (const holders of [
    [0, 0],
    [0, 2],
  ]) {
    const p = performanceOf({
      ...template,
      cast: team,
      deliveries: packages.map((d, i) => ({ ...d, holder: holders[i], relay: [{ to: 1, at: 50 }] })),
    });
    const { bodies, parcels } = solve(p, 0.5, 4);
    expect(parcels.map((d) => d.hand)).toEqual(["front", "back"]);
    expect(parcels.map((d) => d.owner)).toEqual([1, 1]);
    for (const [i, d] of parcels.entries())
      for (const actor of [holders[i], 1]) {
        const wrist = bodies[actor][d.hand].wrist;
        expect(Math.abs(wrist[0] - d.point[0])).toBeCloseTo(22 * d.scale);
        expect(wrist[1]).toBeCloseTo(d.point[1]);
      }
    expect(Math.abs(parcels[0].point[1] - parcels[1].point[1])).toBeGreaterThan(18);
  }
});
it("retains both identities across cuts and signs each delivery", async () => {
  const cast = team.map((a) => ({ id: a.person.id, keys, move: a.move }));
  const reordered = cast.slice().reverse();
  const lines = Array.from({ length: 3 }, () => ({ screen: "สนาม", voice: "ส่งให้เพื่อน", picture: "" }));
  const result = await designStory("ส่งของสองชิ้น", lines, async (instructions) => {
    expect(instructions).toContain("deliveries");
    return JSON.stringify({
      people: team.map((a) => a.person),
      scenes: [
        [{ ...shot, cast, deliveries: packages }],
        [{ ...shot, cast: reordered, deliveries: [{ ...packages[1], holder: 2, relay: [{ to: 0, at: 50 }] }] }],
        [{ ...shot, cast: reordered }],
      ],
    });
  });
  const b = result[2].shots[0].family!;
  if (b.pose !== "custom") throw Error();
  expect(b.performance.deliveries?.map((d) => [d.id, d.holder])).toEqual([
    ["letter", 1],
    ["love", 0],
  ]);
  const orig = signature(b, true);
  b.performance.deliveries![1].holder = 1;
  expect(signature(b, true)).not.toEqual(orig);
  for (const bad of [
    [...packages, packages[0]],
    [packages[0], packages[0]],
    [{ ...packages[0], holder: 2 }],
    [{ ...packages[0], item: "script" }],
    [{ ...packages[0], relay: [{ to: 4, at: 40 }] }],
  ]) {
    expect(() => performanceOf({ ...template, cast: team, deliveries: bad })).toThrow();
  }
});
