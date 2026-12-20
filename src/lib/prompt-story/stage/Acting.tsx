import { deliveryPose, type Parcel } from "./deliveries";
import { exchange, relayPose } from "./relay";
import { planEncounter, crossingAt, portraitSize, actorStep, formation } from "./encounter";
export { portraitSize } from "./encounter";
import { ObstacleArt } from "./LandscapeArt";

import { Scenery } from "./SceneryArt";
import { armTo, type Point } from "./head-stroke";
import { ink, milk, scarlet, list, Morning } from "./FamilyStroke";
import { progress, sampleTrack, smooth, swatches, type Person, type Performance } from "./performance";

const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const blend = (a: Point, b: Point, u: number): Point => [mix(a[0], b[0], u), mix(a[1], b[1], u)];
const rad = Math.PI / 180;
function rigAt(p: Performance, time: number, seconds: number) {
  const u = progress(
    Math.min(1, Math.max(0, (time * seconds) / Math.max(0.001, Math.min(p.duration, seconds)))),
    p.pace,
  );
  const at = p.pass / 100;
  const contact = p.pass ? smooth((u - at + 0.23) / 0.18) * (1 - smooth((u - at - 0.05) / 0.18)) : 0;
  const { path, delay, barriers: obstacles } = planEncounter(p, seconds);
  const elapsed = time * seconds;
  const duration = Math.min(seconds, p.duration);
  const moving = (p.crossings ?? []).map((c) => crossingAt(c, elapsed / Math.max(0.001, duration)));
  const relay = p.relay ? exchange(p, u) : undefined;
  const cue = p.interaction;
  const { coordinated, zoom, center: laneCenter } = formation(p);
  const lead = cue?.lead ?? 0;
  const partner = cue?.target ?? (lead === 0 ? 1 : lead - 1);
  const selected = (i: number) => !cue || cue.target === undefined || i === lead || i === partner;
  const beat = cue ? cue.at / 100 : at;
  const touch = cue?.kind === "handshake" || cue?.kind === "highFive";
  const windowAt = (t: number, start: number, end: number, fade: number) =>
    smooth((t - start) / fade) * smooth((end - t) / fade);
  const contactWeight = touch ? windowAt(u, beat - 0.24, beat + (cue.kind === "highFive" ? 0.21 : 0.32), 0.18) : 0;
  const bodies = p.cast.map(({ person, keys }, i) => {
    const [, tilt, nod, bend, x, y, bx, by, smile] = sampleTrack(keys, u);

    const s = portraitSize(person.age) * zoom;
    const step = actorStep(p, i, elapsed, duration, delay, path);
    const lookAt = i === lead ? partner : lead;
    const meeting = relay && (i === relay.from || i === relay.to) ? relay.reach : selected(i) ? contactWeight : 0;
    const focus = p.deliveries
      ?.flatMap((d) => d.relay.map((h, k) => ({ from: k ? d.relay[k - 1].to : d.holder, to: h.to, at: h.at })))
      .filter((h) => h.from === i || h.to === i)
      .sort((a, b) => Math.abs(u * 100 - a.at) - Math.abs(u * 100 - b.at))[0];
    const facing = focus
      ? (focus.from === i ? focus.to : focus.from) > i
        ? 1
        : -1
      : relay
        ? i <= (relay.from + relay.to) / 2
          ? 1
          : -1
        : cue
          ? lookAt > i
            ? 1
            : -1
          : (step?.d ?? (i < p.cast.length / 2 ? 1 : -1));
    const d = step?.d ?? (relay || p.deliveries ? (i < p.cast.length / 2 ? 1 : -1) : facing);
    const base =
      step?.base ??
      (coordinated ? laneCenter(i) : p.cast.length === 1 ? 177 : 180 - d * (p.cast.some((a) => a.move) ? 114 : 82));
    // Keep a stationary handoff on one plane even when the previous shot had a detour.
    const ground =
      path && !p.cast.some((a) => a.move)
        ? obstacles.some((o) => o.y >= 464)
          ? Math.min(...obstacles.map((o) => o.y)) - 36
          : Math.max(...obstacles.map((o) => o.y)) + 36
        : (path?.floor(base) ?? 464);
    const heading = path && step ? (path.floor(base + d * 8) - path.floor(base - d * 8)) / 16 : 0;
    const active = step?.strength ?? 0;
    const raw = mix(Math.min(p.cast.length >= 2 ? 15 : 30, tilt), 13, contact);
    const natural = mix(raw, step?.run ? 13 : 5, active);
    const limit =
      coordinated && Math.abs(base - laneCenter(i)) > 0
        ? 6 - 4 * smooth(Math.abs(base - laneCenter(i)) / (18 * zoom))
        : 6;
    const lean = mix(
      coordinated ? Math.max(-limit, Math.min(limit, natural)) : natural,
      coordinated ? limit * d * facing : 12,
      meeting,
    );
    const margin = 60 * zoom;
    const angle =
      coordinated || step || p.cast.some((a) => a.move)
        ? Math.asin(
            Math.max(margin - base, Math.min(360 - margin - base, d * 99 * s * Math.sin(lean * rad))) / (d * 99 * s),
          )
        : lean * rad;
    const hip: Point = [base, ground - mix(104 - bend * 0.65 * (1 - meeting), step?.height ?? 104, active) * s];
    if (step)
      for (const foot of step.feet) {
        const reach = Math.sqrt((105.99 * s) ** 2 - (foot[0] - base) ** 2);
        hip[1] = Math.max(hip[1], foot[1] - reach);
      }
    const shoulder: Point = [
      base + d * 99 * s * Math.sin(angle),
      hip[1] - s * (99 * Math.cos(angle) + 1.4 * Math.sin(time * seconds * 3 + i)),
    ];
    const head: Point = [shoulder[0] + d * 12 * zoom * Math.sin(angle), shoulder[1] - 47 * s - 9 * zoom];
    const leg = (k: number) =>
      armTo(hip, step?.feet[k === -1 ? 0 : 1] ?? [base + s * 17 * k, ground], 53 * s, 53 * s, step ? -d : -k);
    const reach = (x: number, y: number, side: number) => {
      const pad = holding && (step || coordinated) ? 52 * zoom : 12;
      const target: Point = [Math.max(pad, Math.min(360 - pad, shoulder[0] + d * s * x)), shoulder[1] + s * y];
      return armTo(shoulder, target, 52 * s, 52 * s, d * side);
    };
    // Keep raised wrists clear of the face and leave room for the carried object.
    const nearFace = smooth((20 - y) / 35);
    const holding = !relay && p.item !== "none" && i === (p.pass && u >= at ? 1 : p.holder);
    const wristX = mix(mix(x, Math.max(x, 60), nearFace), Math.max(x, 38), holding ? 1 : 0);
    const swing = (step?.swing ?? 0) * (step?.run ? 54 : 38);
    const pump = step?.run ? 45 : 82;
    const front = holding
      ? reach(wristX, Math.max(15, y), 1)
      : reach(mix(wristX, 16, active) + swing, mix(y, pump, active), 1);
    // Let the free arm counterbalance the exchange without crossing the object.
    const balance = relay ? meeting : 0;
    const back = reach(
      mix(mix(bx, 16, active) - swing, -facing * d * 44, balance),
      mix(mix(by, pump, active), 76, balance),
      1,
    );
    return {
      person,
      head,
      shoulder,
      hip,
      s,
      d,
      ground,
      facing,
      nod: nod + heading * active * 9,
      smile,
      front,
      back,
      legs: [leg(-1), leg(1)],
    };
  });
  const shared: Point = [180, bodies.reduce((v, b) => v + b.shoulder[1], 0) / bodies.length + 10];
  if (p.pass) {
    for (const b of bodies) {
      const target = blend(b.front.wrist, [shared[0] - b.d * 22, shared[1]], contact);
      b.front = armTo(b.shoulder, target, 52 * b.s, 52 * b.s, b.facing);
    }
  }
  if (cue || p.pass) {
    const left = bodies[Math.min(lead, partner)],
      right = bodies[Math.max(lead, partner)];
    const fraction = left.s / (left.s + right.s);
    const center = blend(left.shoulder, right.shoulder, fraction);
    // Offset perpendicular to the shoulders so hands meet within both arm spans.
    const dx = right.shoulder[0] - left.shoulder[0],
      dy = right.shoulder[1] - left.shoulder[1];
    const span = Math.max(1, Math.hypot(dx, dy));
    const high = cue?.kind === "highFive";
    const lift = zoom * (high ? -36 : 24 + 4 * Math.sin((u - beat) * Math.PI * 14));
    const room = Math.sqrt(Math.max(0, 103 ** 2 - (span / (left.s + right.s)) ** 2)) * Math.min(left.s, right.s);
    const offset = Math.sign(lift) * Math.min(Math.abs(lift), room);
    // For unequal heights the perpendicular can put a high five over the
    // smaller face. Move it into the gap, then intersect the two reach ranges.
    const contactPoint: Point = [center[0] - (dy / span) * offset, center[1] + (dx / span) * offset];
    if (high) {
      const middle = Math.max(left.head[0] + 58 * zoom, Math.min(right.head[0] - 58 * zoom, contactPoint[0]));
      const vertical = (b: typeof left) =>
        Math.sqrt(Math.max(0, (103.9 * b.s) ** 2 - (middle - b.facing * 3 * zoom - b.shoulder[0]) ** 2));
      const lo = Math.max(left.shoulder[1] - vertical(left), right.shoulder[1] - vertical(right));
      const hi = Math.min(left.shoulder[1] + vertical(left), right.shoulder[1] + vertical(right));
      if (lo <= hi) {
        contactPoint[0] = middle;
        contactPoint[1] = Math.max(lo, Math.min(hi, contactPoint[1]));
      }
    }
    bodies.forEach((b, i) => {
      const other = bodies[i === lead ? partner : lead];
      const lag = i === lead ? 0 : !selected(i) ? 0.14 : i === partner ? 0.09 : 0.09 + 0.034 * Math.abs(i - partner);
      const t = u - beat - lag;
      const attention = windowAt(t, -0.34, 0.39, 0.13);
      const targetY = p.pass ? mix(other.head[1], shared[1], contact) : other.head[1];
      const gaze = Math.atan2(targetY - b.head[1], Math.abs(other.head[0] - b.head[0])) / rad;
      const nod = windowAt(t, -0.01, 0.16, 0.08) * (cue?.kind === "listen" && lag ? 14 : 6);
      b.nod = mix(b.nod, Math.max(-20, Math.min(22, gaze)), attention * 0.68) + nod;
      if (!cue) return;
      if (cue.kind !== "listen") b.smile = mix(b.smile, 0.92, attention * 0.8);
      if (!selected(i)) return;
      if (cue.kind === "wave") {
        const wave = windowAt(t, -0.24, 0.25, 0.14);
        const wrist: Point = [
          b.shoulder[0] +
            b.facing *
              (coordinated
                ? (54 + 4 * Math.sin(t * 35)) * zoom
                : Math.max(57 * zoom, (68 + 9 * Math.sin(t * 35)) * b.s)),
          b.shoulder[1] - (coordinated ? 56 : 44) * b.s,
        ];
        b.front = armTo(b.shoulder, blend(b.front.wrist, wrist, wave), 52 * b.s, 52 * b.s, b.facing);
      } else if (touch) {
        const wrist: Point = [contactPoint[0] - b.facing * 3 * zoom, contactPoint[1]];
        const reach = windowAt(u - beat, -0.29 + lag, 0.25 + (high ? 0 : 0.09) + lag * 0.45, 0.18);
        b.front = armTo(b.shoulder, blend(b.front.wrist, wrist, reach), 52 * b.s, 52 * b.s, b.facing);
      }
    });
  }
  if (relay) return { bodies, object: relayPose(bodies, relay, zoom), owner: relay.owner, u, moving, delay, zoom };
  const owner = p.pass && u >= at ? 1 : p.holder;
  const holder = bodies[owner];
  const object: Point = [holder.front.wrist[0] + holder.d * 22 * zoom, holder.front.wrist[1]];
  return { bodies, object, owner, u, moving, delay, zoom };
}
export function solve(p: Performance, time: number, seconds: number) {
  const frame = rigAt(p, time, seconds);
  const parcels: Parcel[] = p.deliveries
    ? deliveryPose(p, frame.bodies, frame.zoom, time, seconds, (t) => rigAt(p, t, seconds).bodies)
    : p.item === "none"
      ? []
      : [
          {
            id: "single",
            item: p.item,
            owner: frame.owner,
            point: frame.object,
            air: false,
            scale: frame.zoom,
            hand: "front",
          },
        ];
  return { ...frame, parcels };
}
export function Portrait({ person: p, blink = 0, smile = 0.6 }: { person: Person; blink?: number; smile?: number }) {
  const hair = p.age >= 60 ? "rgb(135,124,112)" : ink;
  return (
    <g stroke={ink} fill="none" strokeWidth="3.7" strokeLinecap="round" strokeLinejoin="round">
      {p.hair === "bun" && <circle cx="-25" cy="-33" r="15" fill={hair} />}
      {p.hair === "ponytail" && <path d="M-30 -25Q-65 -29 -49 25Q-32 10 -30 -25" fill={hair} />}
      {p.hair === "bob" && <path d="M-39 17Q-53 -42 -7 -44Q39 -48 41 -4L43 23Q18 35 -42 23Z" fill={hair} />}
      <circle r="40" fill={milk} />
      {p.hair !== "bald" && (
        <path
          d={
            p.hair === "crop"
              ? "M-38 5Q-48 -22 -34 -33L-42 -38Q-17 -43 -8 -41Q5 -49 30 -39L40 -44Q44 -23 18 -24H-12L-30 -3Z"
              : p.hair === "wave"
                ? "M-38 6Q-51 -16 -38 -24Q-35 -45 -9 -41Q10 -54 22 -39Q46 -37 39 -13Q21 -5 6 -23Q-6 -6 -27 -9Z"
                : "M-38 6C-49 -27 -18 -51 10 -40Q33 -36 38 -11Q19 -12 8 -26Q-9 -5 -27 -6L-32 7Z"
          }
          fill={hair}
          strokeWidth="2.4"
        />
      )}
      <ellipse cx="1" cy="16" rx="8" ry="4" fill="rgb(239,160,123)" stroke="none" />
      {[5, 27].map((x) => (
        <g key={x} transform={"translate(" + x + " 4)"}>
          <path d="M-4 -9q4 -4 9 0" strokeWidth="2" />
          <ellipse rx="2.6" ry={4 * (1 - blink)} stroke="none" fill={ink} />
          <path d="M-4 1q4 -4 8 0" opacity={blink} strokeWidth="2" />
          {p.glasses && <circle r="10" strokeWidth="1.9" />}
        </g>
      ))}
      {p.glasses && <path d="M15 4h2M-5 4L-26 -1" strokeWidth="2" />}
      <path d={"M10 18q7 " + smile * 10 + " 14 -1"} strokeWidth="2.6" />
    </g>
  );
}
export function Acting({ performance: p, u, seconds }: { performance: Performance; u: number; seconds: number }) {
  const { bodies, parcels, moving, zoom } = solve(p, u, seconds);
  const t = u * seconds;
  const obstacles = [...(p.setting?.obstacles ?? []), ...moving];
  const inFront = (o: (typeof obstacles)[number]) => {
    const closest = bodies.reduce((a, b) => (Math.abs(a.hip[0] - o.x) < Math.abs(b.hip[0] - o.x) ? a : b));
    return o.y > closest.ground;
  };
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 360 640"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ background: milk }}
    >
      {p.setting ? <Scenery setting={p.setting} t={t} /> : <Morning t={t} />}
      <ObstacleArt obstacles={obstacles.filter((o) => !inFront(o))} />
      {bodies.map(({ person, hip, ground, legs, shoulder, head, nod, smile, s, d, facing, front, back }, i) => {
        const tone = swatches[person.tone],
          style = person.outfit;
        const blink = Math.pow(Math.max(0, Math.cos((t - 0.9 - i * 0.56) * 2.15)), 120);
        return (
          <g key={person.id} fill="none" stroke={ink} strokeWidth={8 * s}>
            <ellipse cx={hip[0]} cy={ground + 5} rx={44 * s} ry="6" fill={ink} opacity=".16" stroke="none" />
            {legs.map(({ from, elbow, wrist }, k) => (
              <polyline key={k} points={list(from, elbow, wrist, [wrist[0] + d * 14 * s, wrist[1]])} />
            ))}
            <polyline points={list(back.wrist, back.elbow, shoulder)} strokeWidth={7 * s} />
            <polyline points={list(hip, shoulder, head)} />
            <g
              transform={`translate(${shoulder}) rotate(${Math.atan2(shoulder[0] - hip[0], hip[1] - shoulder[1]) / rad}) scale(${s})`}
              strokeWidth="3"
            >
              {style === "dress" && <path d="M0 56L-24 112H24Z" fill={tone} />}
              {style === "tie" && <path d="M0 2L-7 42L0 57L7 42Z" fill={tone} />}
              {style === "shirt" && <path d="M-17 -2L-11 23 0 13 12 23 17 -2Z" fill={tone} />}
              {style === "apron" && <path d="M-8 10L-19 105H19L8 10ZM-9 68H9V85H-9Z" fill={tone} />}
              {style === "coat" && (
                <>
                  <path d="M-14 0L-19 107H19L14 0Z" fill={milk} />
                  <path d="M-11 3L0 24L11 3M0 24V99" stroke={tone} />
                </>
              )}
              {style === "dress" && <path d="M-9 0L-21 23L1 12L18 17L10 0Z" fill={tone} />}
            </g>
            <g transform={`translate(${head}) scale(${facing * 1.09 * zoom} ${1.09 * zoom}) rotate(${nod})`}>
              <Portrait person={person} smile={smile} blink={blink} />
            </g>
            <polyline points={list(shoulder, front.elbow, front.wrist)} />
          </g>
        );
      })}
      {parcels.map(({ id, item, point: object, scale }) => (
        <g key={id} transform={`translate(${object}) scale(${scale})`} stroke={ink} fill={milk} strokeWidth="2.7">
          {item === "envelope" && (
            <>
              <rect x="-26" y="-16" width="52" height="32" rx="3" />
              <path d="M-25 -14L0 3 25 -14" fill="rgb(247,224,181)" />
            </>
          )}
          {item === "cup" && <path d="M-23 -19H23L18 21H-18ZM-25 -19V-24H25V-19Z" fill={swatches[0]} />}
          {item === "book" && (
            <>
              <rect x="-24" y="-28" width="48" height="56" rx="3" fill={swatches[2]} />
              <path d="M-16 -27V27M-8 -14H13" stroke={milk} />
            </>
          )}
          {(item === "heart" || item === "envelope") && (
            <path
              transform={item === "heart" ? "scale(3)" : "scale(1)"}
              d="M0 8C-16 -1 -4 -6 0 -1C4 -6 16 -1 0 8"
              fill={scarlet}
              stroke="none"
            />
          )}
        </g>
      ))}
      {parcels.length > 1 &&
        bodies.map(({ person, back }) => (
          <ellipse
            key={person.id}
            cx={back.wrist[0]}
            cy={back.wrist[1]}
            rx={8 * zoom}
            ry={6 * zoom}
            fill={milk}
            stroke={ink}
            strokeWidth={2.5 * zoom}
          />
        ))}
      {bodies.map(({ person, front }) => (
        <ellipse
          key={person.id}
          cx={front.wrist[0]}
          cy={front.wrist[1]}
          rx={8 * zoom}
          ry={6 * zoom}
          fill={milk}
          stroke={ink}
          strokeWidth="2.5"
        />
      ))}
      <ObstacleArt obstacles={obstacles.filter(inFront)} />
    </svg>
  );
}
