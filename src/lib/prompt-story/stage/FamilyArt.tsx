import { useId } from "react";
import { HeadStroke, Face, Morning, ink, scarlet, milk, list } from "./FamilyStroke";
import { deskPose, easeBeat as beat, lacePose, walkingPair, travelSpeed } from "@/lib/prompt-story/stage/family-motion";
import { type Point, armTo } from "@/lib/prompt-story/stage/head-stroke";
import type { Pose } from "./family";

const { sin, cos } = Math;
const blink = (t: number, a: number) => beat(t, a, a + 0.09) - beat(t, a + 0.15, a + 0.26);
const teal = "#35766d";
function Arm({ pose, width = 8, color = ink }: { pose: ReturnType<typeof armTo>; width?: number; color?: string }) {
  return <polyline points={list(pose.from, pose.elbow, pose.wrist)} fill="none" stroke={color} strokeWidth={width} />;
}
function Scarf({ p }: { p: Point }) {
  return (
    <g transform={`translate(${p})`} strokeWidth="2">
      <path d="M-8 -19L-22 11L-9 7L-4 -10" fill={teal} />
      <path d="M-11 -27q12 7 27 4l-2 10q-13 2 -28 -5Z" fill="#449687" />
    </g>
  );
}

function Tie({ t, alone = false }: { t: number; alone?: boolean }) {
  const a = lacePose(t);
  const y = alone ? 417 : 363;
  return (
    <>
      <Morning t={t} />
      {alone && (
        <g stroke="#885135" strokeWidth="4" fill="#cf9559">
          <path d="M233 369l-5 103h9l8-103M282 369l7 103h9l-5-103" />
          <rect x="285" y="273" width="11" height="103" rx="4" />
          <rect x="207" y="368" width="97" height="13" rx="5" />
        </g>
      )}
      <rect width="360" height="640" fill={alone ? "#253951" : "#fece80"} opacity={alone ? 0.4 : 0.18} />
      <g
        transform={`translate(178 ${y}) scale(${alone ? 0.32 : 1.2 + 0.12 * beat(t, 0, 5)})`}
        stroke={ink}
        strokeWidth="4"
        fill="none"
      >
        {alone && (
          <g strokeWidth="24">
            <path d="M126 -399L252 -152L83 -134L39 -10M252 -152L227 -52L327 -18" />
            <path d="M208 -224L188 -129L292 -139Z" fill={teal} strokeWidth="8" />
            <path d="M289 -8L362 -7L360 -52Q308 -51 289 -8Z" fill={scarlet} strokeWidth="8" />
            <path d="M297 -14H358" stroke={milk} strokeWidth="5" />
            <Face
              center={[87 + 8 * sin(t), -500 + 21 * sin(t)]}
              r={132}
              child
              nod={-32 + 9 * sin(t)}
              blink={blink(t, 1.6)}
              smile={-0.34 + 0.76 * a.pull}
            />
          </g>
        )}
        <path d={alone ? "M81 -50L24 7" : "M86 -340L29 13"} strokeWidth="17" />
        <path d="M25 -62L67 -53L46 18H9Z" fill={milk} />
        <path d="M23 -52L64 -43" stroke={teal} strokeWidth="5" />
        <ellipse cy="85" rx="117" ry="12" stroke="none" fill="#975516" opacity=".24" />
        <path d="M-117 61Q-117 29 -75 28Q-33 25 -18 -2Q-8 -19 9 -5Q27 15 56 -5Q72 -12 73 23L78 61Z" fill={scarlet} />
        <path d="M-117 61H79V75Q-13 82 -117 74Z" fill={milk} />
        <path d="M-112 44Q-62 24 -53 60M53 11L59 53" stroke="#822d23" strokeWidth="3" />
        <path d="M-40 23l24 11m-11 -23l26 12" stroke={milk} strokeWidth="6" />
        {([-1, 1] as const).map((dir) => {
          const [x, h] = dir < 0 ? a.left : a.right;
          const end = dir * (51 + 11 * a.pull);
          const lace = `M0 1Q${x * 0.68} ${h - 3} ${x} ${h} Q${end * 1.25} ${h - 23 * a.bow} 0 1 Q${end * 0.5} 29 ${end} ${37 - 7 * a.pull}`;
          const hand: Point = [x + dir * (alone ? 15 : 165) * a.release, h - (alone ? 22 : 73) * a.release];
          const shoulder: Point = alone ? [162, -328] : [dir * 298, -163];
          const arm = armTo(shoulder, hand, 194, 188, dir);
          return (
            <g key={dir}>
              <path d={lace} strokeWidth="8" />
              <path d={lace} stroke={milk} strokeWidth="4" />
              {alone ? (
                <Arm pose={arm} width={21} />
              ) : (
                <path d={`M${shoulder}Q${dir * 151} -118 ${hand}`} strokeWidth="13" />
              )}
              <g transform={`translate(${hand}) scale(${dir} 1) rotate(${-13 + 28 * a.pull})`}>
                <path d="M-4 -5Q4 -29 21 -14Q34 -4 15 7L6 11Q-13 17 -4 -5" fill={milk} />
                <path d="M-3 -1Q3 -8 12 0" strokeWidth="2.5" />
              </g>
            </g>
          );
        })}
      </g>
    </>
  );
}

function Night({ t }: { t: number }) {
  return (
    <>
      <Morning t={t} />
      <rect width="360" height="640" fill="#102939" opacity=".85" />
      <rect x="47" y="38" width="266" height="296" fill="#19394d" />
      <circle cx="226" cy="124" r="30" fill="#fff1c1" />
      <circle cx="236" cy="115" r="26" fill="#19394d" />
      {Array.from({ length: 31 }, (_, i) => (
        <circle
          key={i}
          cx={57 + ((i * 47) % 247)}
          cy={52 + ((i * 71) % 150)}
          r={i % 2 ? 0.85 : 1.3}
          fill={milk}
          opacity={0.65 + 0.28 * sin(t * 1.8 + i)}
        />
      ))}
      {Array.from({ length: 11 }, (_, i) => (
        <g key={i} transform={`translate(${47 + i * 24} ${235 + ((i * 41) % 66)})`}>
          <rect width="26" height="100" fill={i % 2 ? "#112536" : "#0e2031"} />
          {[0, 1, 2].map((j) => (
            <rect
              key={j}
              x={j % 2 ? 5 : 13}
              y={9 + 16 * j}
              width="5"
              height="8"
              fill={j === i % 3 ? "#ffc572" : "#294454"}
            />
          ))}
        </g>
      ))}
      <path d="M178 36V337M40 164H316M32 345H329" stroke="#132638" strokeWidth="7" />
      <rect x="0" y="350" width="360" height="290" fill="#283d49" />
      <path d="M0 435H360" stroke="#192d39" strokeWidth="6" />
    </>
  );
}

function Picture() {
  return (
    <g transform="translate(270 331) rotate(7)" strokeWidth="2.5">
      <rect x="-52" y="-57" width="104" height="121" rx="4" fill="#d29351" />
      <rect x="-44" y="-49" width="88" height="104" fill="#ffda92" />
      <path d="M-16 45V-2M23 49V24" strokeWidth="6" />
      <path d="M-23 15L-8 17" stroke={teal} strokeWidth="6" />
      <Face center={[-18, -12]} r={23} blink={1} smile={1} nod={12} />
      <Face center={[16, 14]} r={18} child blink={1} smile={1} nod={4} />
    </g>
  );
}

function Desk({ t, write = false, empty = false }: { t: number; write?: boolean; empty?: boolean }) {
  const id = useId();
  const p = deskPose(t, write);
  return (
    <>
      <Night t={t} />
      <defs>
        <radialGradient id={id+"-lamp"}>
          <stop stopColor="#ffdb83" stopOpacity=".64" />
          <stop offset="1" stopColor="#ffc664" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="208" cy="342" r="234" fill={"url(#"+id+"-lamp)"} opacity={empty ? 0.14 : 1} />
      <g stroke={ink} fill="none" strokeWidth="4">
        <path d="M322 400L343 198L261 124" strokeWidth="8" />
        <circle cx="255" cy="187" r="15" fill={empty ? "#8d9795" : milk} />
        <path d="M198 184Q255 55 313 184Z" fill={empty ? "#526573" : "#c65532"} />
        {!empty && <path d="M204 186L21 410H410L303 186Z" fill="#ffda76" stroke="none" opacity=".15" />}
        <path d="M32 487V237Q32 218 51 224L89 241V470M32 420H156V485" stroke="#935e3a" strokeWidth="12" />
        <rect x="25" y="232" width="73" height="47" rx="8" fill="#a4724a" />
        {!empty && (
          <>
            <polyline points={list([87, 420], p.shoulder, p.head)} strokeWidth="10" />
            <Arm pose={armTo(p.shoulder, [184, 381], 68, 64, -1)} color="#584e41" />
            <Scarf p={p.shoulder} />
            <Face
              center={p.head}
              r={48}
              nod={7 + 14 * p.attention}
              blink={blink(t, 1.6) + blink(t, 4.5)}
              gaze={1 - p.attention}
              smile={write ? 0.92 - p.attention : -0.38}
            />
          </>
        )}
        <path d="M-40 376H390V430H-40Z" fill="#b97c4a" />
        <path d="M-40 410H390V452H-40Z" fill="#7d482d" />
        <path d="M23 452V640M328 452V640" strokeWidth="17" />
        <path d="M70 399L101 381H199L217 402Z" fill={milk} strokeWidth="2" />
        <path d="M150 382L143 400" stroke="#b98e61" strokeWidth="1.5" />
        <Picture />
        {!empty && (
          <>
            <Arm pose={p.arm} />
            {write && <path d={`M${p.tip}l-27 -54`} strokeWidth="6" />}
            <circle cx={p.arm.wrist[0]} cy={p.arm.wrist[1]} r="9" fill={milk} strokeWidth="3" />
          </>
        )}
      </g>
      {empty && <rect width="360" height="640" fill="#052339" opacity=".32" />}
    </>
  );
}

function Notes({ t, pilot }: { t: number; pilot: boolean }) {
  const progress = (i: number) => beat(t, 0.22 + 0.8 * i, 0.8 + 0.8 * i);
  const n = Number(t > 1.02) + Number(t > 1.82);
  const x = progress(n) * 26 + 300 * beat(t, 2.4, 2.95);
  const y = 240 + 68 * (beat(t, 0.8, 1.02) + beat(t, 1.6, 1.82)) + 9 * sin(progress(n) * Math.PI) - 12 * progress(n);
  return (
    <g transform="rotate(-7 180 320)">
      <rect x="-100" y="-100" width="600" height="850" fill="#9d623e" />
      {Array.from({ length: 9 }, (_, i) => (
        <path key={i} d={`M-100 ${i * 85}h660`} stroke="#86492c" strokeWidth="3" />
      ))}
      <rect x="27" y="111" width="312" height="424" fill="#603d2b" rx="10" />
      <rect x="24" y="102" width="309" height="420" fill={milk} rx="9" stroke={ink} strokeWidth="3" />
      {Array.from({ length: 14 }, (_, i) => (
        <path key={i} d={`M17 ${126 + i * 28}h21`} stroke={ink} strokeWidth="5" />
      ))}
      <text x="184" y="175" textAnchor="middle" fontSize="24" fill={ink} fontFamily="Book">
        เพื่ออนาคตของลูก
      </text>
      {(pilot ? ["ค่าเล่าเรียน", "ค่าใช้จ่ายที่บ้าน", "แผนประกันชีวิต"] : ["วันนี้", "วันพรุ่งนี้", "อนาคต"]).map(
        (label, i) => (
          <g key={label} transform={`translate(67 ${240 + i * 68})`}>
            <path d="M-6 19H232" stroke="#cfb996" />
            <rect x="-3" y="-11" width="21" height="21" fill="none" stroke={teal} strokeWidth="2" />
            <text x="44" y="7" fontSize="20" fill={ink} fontFamily="Thai">
              {label}
            </text>
            <path
              d="M0 0l8 8 18 -21"
              fill="none"
              stroke={scarlet}
              strokeWidth="4"
              pathLength="1"
              strokeDasharray={`${progress(i)} 1`}
            />
          </g>
        ),
      )}
      <path d="M175 475C106 425 164 410 175 438C188 410 241 425 175 475Z" fill={scarlet} />
      <g transform={`translate(${67 + x} ${y})`} stroke={ink} strokeWidth="3">
        <path d="M66 28L300 312" strokeWidth="19" />
        <ellipse cx="61" cy="16" rx="38" ry="26" fill={milk} />
        <path d="M0 0L117 -54" strokeWidth="9" />
        <path d="M14 -6L110 -51" stroke="#f9ad39" strokeWidth="5" />
        <path d="M72 5Q25 -35 21 -7Q18 7 47 14" fill={milk} />
      </g>
    </g>
  );
}

function Walk({ t }: { t: number }) {
  const id = useId();
  const { dad, child, hold, adultArm, childArm } = walkingPair(t);
  return (
    <>
      <defs>
        <linearGradient id={id+"-dawn"} x2="0" y2="1">
          <stop stopColor="#83b9b2" />
          <stop offset=".53" stopColor="#ffedb1" />
          <stop offset="1" stopColor="#efa75e" />
        </linearGradient>
        <radialGradient id={id+"-air"}>
          <stop stopColor="#fff9ce" />
          <stop offset="1" stopColor="#ffe399" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="360" height="640" fill={"url(#"+id+"-dawn)"} />
      <circle cx={272 - t * 2} cy="152" r="112" fill={"url(#"+id+"-air)"} />
      <circle cx={272 - t * 2} cy="152" r="45" fill="#fff7cb" />
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          d={`M${108 - t * 2 + i * 29} ${96 + i * 8}q6 ${-6 + sin(t * 5)} 11 1q5 -8 12 -6`}
          fill="none"
          stroke="#806e4c"
          strokeWidth="1.6"
        />
      ))}
      {[0, 1].map((row) => (
        <g key={row} fill={row ? "#a7ab69" : "#d7c982"}>
          {Array.from({ length: 18 }, (_, i) => (
            <circle key={i} cx={i * 51 - 23 - t * (row + 1) * 7} cy={344 + row * 40 + sin(i * 7 + row) * 26} r={75} />
          ))}
        </g>
      ))}
      <rect y="417" width="360" height="223" fill="#f5cd8d" />
      <g transform={`translate(${-t * travelSpeed})`} stroke="#a76f37" opacity=".37">
        {Array.from({ length: 18 }, (_, i) => (
          <path key={i} d={`M${i * 80} 418l-83 222m37 -100l16 -4m-18 -20l9 1`} />
        ))}
        <path d="M0 455H1250M0 514H1250M0 597H1250" />
      </g>
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(${325 * i - 60 - 43 * t} 421)`}>
          <path d="M0 0Q8 -190 -96 -322M-10 -119L108 -342" stroke="#865737" fill="none" strokeWidth="14" />
          {Array.from({ length: 10 }, (_, j) => (
            <circle
              key={j}
              cx={107 * sin(j * 4)}
              cy={-408 + cos(j * 7) * 68}
              r={79}
              fill={j % 2 ? "#66855b" : "#769461"}
            />
          ))}
        </g>
      ))}
      <g stroke={ink} strokeWidth="8" fill="none">
        {[dad, child].map((a, i) => (
          <g key={i}>
            <ellipse cx={a.hip[0]} cy="484" rx={i ? 40 : 58} ry="6" fill="#95502d" opacity=".34" stroke="none" />
            {a.legs.map((leg, j) => (
              <g key={j}>
                <Arm pose={leg} color={j ? ink : "#655544"} width={i ? 6 : 9} />
                <path d={`M${leg.wrist}l${i ? 12 : 16} 0`} stroke={i ? scarlet : ink} strokeWidth={i ? 9 : 11} />
                {i === 1 && <path d={`M${leg.wrist}l12 0`} stroke={milk} strokeWidth="1.5" />}
              </g>
            ))}
            <polyline points={list(a.hip, a.shoulder, a.head)} strokeWidth={i ? 7 : 10} />
            {i ? (
              <path transform={`translate(${a.hip})`} d="M0 -31L-20 1H20Z" fill={teal} strokeWidth="3" />
            ) : (
              <Scarf p={a.shoulder} />
            )}
            <Arm pose={a.free} width={i ? 6 : 8} color={i ? ink : "#615144"} />
            <Face
              center={a.head}
              child={!!i}
              r={i ? 34 : 42}
              smile={0.75 + 0.25 * beat(t, 2, 4)}
              blink={blink(t, 1.5 + i * 0.4) + blink(t, 6.5 - i * 0.6)}
              nod={i ? 12 + 5 * beat(t, 1.1, 2.9) : 3 + 10 * beat(t, 1, 3)}
            />
          </g>
        ))}
        <Arm pose={adultArm} />
        <Arm pose={childArm} width={6} />
        <ellipse cx={hold[0]} cy={hold[1]} rx="10" ry="7" fill={milk} strokeWidth="3" />
      </g>
      {Array.from({ length: 12 }, (_, i) => (
        <ellipse
          key={i}
          rx="5"
          ry="2"
          transform={`translate(${((i * 57 + 1200 - t * 32) % 460) - 40} ${(i * 79 + t * 43) % 670}) rotate(${i * 51 + t * 112})`}
          fill="#d58036"
          opacity=".8"
        />
      ))}
    </>
  );
}

export function Scene({ t, pilot = true }: { t: number; pilot?: boolean }) {
  if (t < 5.5) return <Tie t={t} />;
  if (t < 8)
    return (
      <g transform={`translate(180 320) scale(${1.16 - 0.16 * beat(t, 5.5, 8)}) translate(-180 -320)`}>
        <HeadStroke t={0.5 * beat(t, 5.5, 8)} take="A" />
      </g>
    );
  if (t < 12)
    return (
      <g transform={`translate(180 320) scale(${1.82 + 0.16 * beat(t, 8, 12)}) translate(-261 -295)`}>
        <Morning t={t} />
        <g stroke={ink} fill="none" strokeWidth="7">
          <rect x="215" y="387" width="94" height="14" rx="4" fill="#d69f62" strokeWidth="3" />
          <path d="M270 283V388L213 389V443" />
          <path d="M270 323L260 354L226 382" />
          <path d="M270 362l-20 29h40Z" fill={teal} strokeWidth="3" />
          <Face
            center={[266, 274 + sin(t * 4)]}
            child
            r={45}
            smile={0.55}
            blink={blink(t, 9.3)}
            nod={9 + 5 * beat(t, 10, 11.3)}
            speech={t < 11.32 ? Math.abs(sin(t * 13) * cos(t * 5)) : 0}
          />
        </g>
      </g>
    );
  if (t < 20) return <HeadStroke t={t - 12} take="A" />;
  if (t < 25.5) return <Desk t={t - 20} />;
  if (t < 28)
    return (
      <g transform={`translate(180 320) scale(${2.36 + 0.32 * beat(t, 25.5, 28)}) translate(-266 -326)`}>
        <Desk t={t - 20} />
      </g>
    );
  if (t < 33)
    return (
      <g
        transform={`translate(180 320) scale(${1.4 - 0.4 * beat(t, 28, 33)}) translate(${-142 - 38 * beat(t, 28, 33)} -320)`}
      >
        <Desk t={t - 28} empty />
      </g>
    );
  if (t < 38) return <Tie t={t - 33} alone />;
  if (t < 41) return <Desk t={t - 38} write />;
  if (t < 44) return <Notes pilot={pilot} t={t - 41} />;
  return <Walk t={t - 44} />;
}

// Reuse the approved motion curves without the pilot's captions, music or product examples.
const spans: Record<Pose, [number, number]> = {
  tie: [0, 5.5],
  meet: [5.5, 8],
  ask: [8, 12],
  stroke: [12, 20],
  smile: [17.4, 20],
  think: [20, 25.5],
  photo: [25.5, 28],
  empty: [28, 33],
  alone: [33, 38],
  write: [38, 41],
  notes: [41, 44],
  walk: [44, 56],
};
export function FamilyArt({ pose, u, seconds }: { pose: Pose; u: number; seconds: number }) {
  const [start, end] = spans[pose];
  const elapsed = Math.max(0, Math.min(1, u)) * seconds;
  const t = pose === "walk" ? start + elapsed : Math.min(end - 0.001, start + Math.max(0, u) * (end - start));
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 360 640"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ background: milk }}
    >
      <Scene t={t} pilot={false} />
    </svg>
  );
}
