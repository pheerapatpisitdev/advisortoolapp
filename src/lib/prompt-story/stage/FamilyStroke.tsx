import { useId } from "react";
import { armTo, headStroke, type Point, type Take } from "@/lib/prompt-story/stage/head-stroke";

export const ink = "#302f2d",
  scarlet = "#c7462c",
  milk = "#fff6db";
export const list = (...points: Point[]) => points.map((p) => p.join(",")).join(" ");

export function Morning({ t }: { t: number }) {
  const id = useId();
  return (
    <>
      <defs>
        <linearGradient id={id+"-paper"} x2=".2" y2="1">
          <stop stopColor="#ebc392" />
          <stop offset=".47" stopColor="#fff2d2" />
          <stop offset="1" stopColor="#ecc28c" />
        </linearGradient>
        <linearGradient id={id+"-sky"} x2="0" y2="1">
          <stop stopColor="#b9d6cb" />
          <stop offset=".73" stopColor="#fff5cf" />
        </linearGradient>
        <radialGradient id={id+"-sun"}>
          <stop stopColor="#fffad8" />
          <stop offset="1" stopColor="#fff0b0" stopOpacity="0" />
        </radialGradient>
        <pattern id={id+"-board"} width="360" height="44" patternUnits="userSpaceOnUse">
          <path d="M0 43H360 M42 39Q98 37 150 39 M196 16q42 -3 81 0" fill="none" stroke="#bb7e44" opacity=".17" />
        </pattern>
      </defs>
      <rect width="360" height="640" fill={"url(#"+id+"-paper)"} />
      <rect x="37" y="28" width="286" height="318" rx="5" fill="#ad7747" opacity=".38" />
      <rect x="46" y="38" width="268" height="296" fill={"url(#"+id+"-sky)"} />
      <circle cx="226" cy="124" r="113" fill={"url(#"+id+"-sun)"} />
      <circle cx="226" cy="124" r="32" fill="#fffce0" />
      <g opacity=".53" stroke="#9d805b" fill="none" strokeWidth="1.5">
        {[0, 1, 2].map((i) => (
          <path
            key={i}
            transform={`translate(${104 + i * 24 + t * 2} ${94 - i * 10 + (i % 2) * 19}) scale(${1 - i * 0.16} ${0.8 + 0.2 * Math.sin(4 * t + i)})`}
            d="M-6 -3Q-1 -3 0 0Q3 -4 7 -3"
          />
        ))}
      </g>
      <path d="M46 238Q101 169 150 210T314 181V334H46Z" fill="#dedbac" />
      <path d="M46 298Q88 224 210 255T314 226V334H46Z" fill="#c2c695" />
      <path d="M178 36V337M40 164H316" stroke="#e2b781" strokeWidth="6" />
      <path d="M24 346H336" stroke="#ba8650" strokeWidth="9" />
      {[0, 1].map((i) => (
        <g key={i} transform={i ? "translate(360) scale(-1 1)" : ""}>
          <path d="M0 11H89Q78 166 40 252L62 368Q35 358 0 373Z" fill="#fff1cf" stroke="#e1b682" strokeWidth="1.4" />
          <path
            d="M32 14Q37 187 12 249L21 369M62 14Q53 206 28 248L44 363"
            stroke="#efd5aa"
            fill="none"
            strokeWidth="4"
          />
          <path d="M0 246l43 -3v12l-43 5" fill="#bf8d56" />
        </g>
      ))}
      <path d="M0 435H360V640H0Z" fill="#edc490" />
      <path d="M0 435H360V640H0Z" fill={"url(#"+id+"-board)"} />
      <path d="M0 434H360" stroke="#c89159" strokeWidth="6" />
      <path d="M75 350H317L206 640H-80Z" fill="#fff6cf" opacity=".44" />
      <path d="M195 350L64 640M10 532H282" stroke="#c18752" opacity=".18" strokeWidth="9" />
      <ellipse cx="168" cy="486" rx="207" ry="61" fill="#d09d68" opacity=".36" />
      <ellipse cx="168" cy="480" rx="202" ry="56" fill="#f8e0b3" stroke="#cf9660" strokeWidth="2" />
      <ellipse cx="168" cy="480" rx="192" ry="50" fill="none" stroke="#d2a16b" strokeDasharray="4 4" />
      {Array.from({ length: 25 }, (_, i) => (
        <circle
          key={i}
          cx={30 + ((i * 137) % 300) + 6 * Math.sin(i + t)}
          cy={130 + ((i * 71) % 395) - 4 * t}
          r={0.8 + (i % 3) * 0.25}
          fill="#fffef1"
          opacity={0.48 + 0.4 * Math.sin(t * 2 + i)}
        />
      ))}
    </>
  );
}

export function Face({
  center,
  r,
  nod,
  blink,
  smile,
  child = false,
  gaze = 1,
  speech = 0,
}: {
  center: Point;
  r: number;
  nod: number;
  blink: number;
  smile: number;
  child?: boolean;
  gaze?: number;
  speech?: number;
}) {
  return (
    <g transform={`translate(${center.join(" ")}) rotate(${nod}) scale(${child ? -r / 40 : r / 40} ${r / 40})`}>
      {child && (
        <g transform={`rotate(${(6 - nod) * 0.42} -29 -22)`}>
          <circle cx="-32" cy="-31" r="14" fill={ink} />
          <path
            d="M-32 -24Q-59 -32 -49 -12Q-43 -9 -32 -24Q-21 -48 -15 -36Q-11 -30 -32 -24"
            fill={scarlet}
            strokeWidth="2"
          />
          <circle cx="-31" cy="-24" r="5" fill="#f6ae49" strokeWidth="2" />
        </g>
      )}
      <circle r="40" fill={milk} strokeWidth="4" />
      {child ? (
        <path d="M-36 13Q-27 3 -28 -11Q-7 -8 7 -28Q17 -11 34 -14A38 38 0 0 0 -36 13" fill={ink} strokeWidth="2" />
      ) : (
        <path
          d="M-38 7Q-48 -9 -39 -28L-49 -30Q-40 -39 -26 -39L-31 -46Q-12 -42 3 -47Q16 -52 31 -47Q41 -46 42 -54Q53 -28 20 -25L-9 -25Q-12 -9 -26 -8L-28 6Z"
          fill={ink}
          strokeWidth="2"
        />
      )}
      {!child && <path d="M-32 -29Q-21 -37 -7 -36M-20 -29L-10 -31" stroke="#706653" strokeWidth="2" />}
      <ellipse cx="2" cy="16" rx="8" ry="4" fill="#ee946c" opacity=".57" stroke="none" />
      {[6, 28].map((x, i) => (
        <g key={x} transform={`translate(${x} ${3 + (child ? -3 : 5 - 4 * gaze)})`}>
          <path d={`M-5 -9q4 ${-3 - smile * 2} ${i ? 8 : 10} 0`} strokeWidth="2.1" />
          <ellipse cx={1.5} rx={i ? 2.5 : 3} ry={4.4 * (1 - blink)} fill={ink} stroke="none" />
          <path d="M-4 1q4 -5 8 0" opacity={blink} strokeWidth="2.7" />
        </g>
      ))}
      <path d={`M12 16q7 ${1 + smile * 10} 14 -1`} strokeWidth="2.7" />
      {speech > 0 && <ellipse cx="19" cy="18" rx="5" ry={speech * 4} stroke="none" fill={ink} />}
      {!child && <path d="M-4 29l1 3m6 -2l1 3m6 -3l1 3m6 -5l1 3" strokeWidth="1.6" opacity=".62" />}
    </g>
  );
}

export function HeadStroke({ t, take }: { t: number; take: Take }) {
  const { dad: d, child: k } = headStroke(t, take);
  const [foot, front, knee, high] = d.low;
  const swing = 4 * Math.sin(t * 3.2) * (1 - k.respond);
  const leg = (i: number): Point => {
    const [x, y] = k.low[i + 2];
    const a = (i ? -0.26 : 0.045) + swing / 54;
    return [x + 52 * Math.sin(a), y + 52 * Math.cos(a)];
  };
  const far = armTo(d.shoulder, [177, 405], 69, 67, -1);
  const small = armTo(k.shoulder, [227, 383], 42, 40, -1);
  return (
    <svg width="100%" height="100%" viewBox="0 0 360 640" strokeLinecap="round" strokeLinejoin="round">
      <Morning t={t} />
      <g transform="translate(22 24) scale(.91)" stroke={ink} fill="none" strokeWidth="8">
        <g stroke="none" fill="#8e5429" opacity=".2">
          <ellipse cx="93" cy="501" rx="109" ry="8" />
          <ellipse cx="266" cy="501" rx="70" ry="7" />
        </g>
        <g stroke="#89542e" strokeWidth="3" fill="#daa064">
          <path d="M240 403L234 502H244L251 403ZM296 403L305 502H315L307 403Z" />
          <rect x="301" y="319" width="10" height="84" rx="4" />
          <rect x="291" y="304" width="28" height="53" rx="7" />
          <rect x="224" y="394" width="94" height="14" rx="6" />
        </g>
        <polyline points={list(far.from, far.elbow, far.wrist)} stroke="#685849" />
        <ellipse cx="178" cy="405" rx="9" ry="5" fill={milk} strokeWidth="2.5" />
        <polyline points={list(foot, knee, d.hip, high, front)} strokeWidth="10" />
        <path d="M-4 491l-3 -19M175 498l24 1" strokeWidth="12" />
        <polyline points={list(d.hip, d.shoulder, d.head)} strokeWidth="10" />
        <g transform={`translate(${d.shoulder.join(" ")}) rotate(${d.nod})`}>
          <path d="M-12 -20L-22 14L-11 9L-8 -15" fill="#32746a" strokeWidth="2" />
          <path d="M-10 -28q12 7 28 4l-1 10q-13 3 -30 -5Z" fill="#449687" strokeWidth="2" />
        </g>
        <Face center={d.head} r={d.radius} {...{ nod: d.nod, blink: d.blink, smile: d.smile, gaze: d.gaze }} />
        {[0, 1].map((i) => (
          <g key={i}>
            <polyline points={list(k.hip, k.low[i + 2], leg(i))} stroke={i ? ink : "#665544"} strokeWidth="6" />
            <g transform={`translate(${leg(i).join(" ")}) rotate(${i ? 8 + swing : -7 - swing})`} strokeWidth="2">
              <path d="M-5 -7Q-21 -5 -18 5H5V-8Z" fill={scarlet} />
              <path d="M-14 1H2" stroke={milk} />
            </g>
          </g>
        ))}
        <polyline points={list(k.hip, k.shoulder, k.head)} strokeWidth="7" />
        <path d="M265 363l-20 29h39Z" fill="#436a65" strokeWidth="3" />
        <polyline points={list(small.from, small.elbow, small.wrist)} strokeWidth="6" />
        <circle cx="227" cy="383" r="4" fill={milk} strokeWidth="2.5" />
        <Face center={k.head} r={k.radius} nod={k.nod} blink={k.blink} smile={k.smile} child />
        <polyline points={list(d.arm.from, d.arm.elbow, d.arm.wrist)} strokeWidth="8" />
        <g transform={`translate(${d.palm.join(" ")}) rotate(${(d.rot * 180) / Math.PI})`}>
          <path d="M-23 0H-10" />
          <path d="M-14 2Q-13 -5 -4 -7Q7 -8 13 -1Q15 5 9 5Q1 2 -4 5Q-12 7 -14 2Z" strokeWidth="2.7" fill={milk} />
          <path d="M4 -2l6 2" strokeWidth="1.6" />
        </g>
      </g>
    </svg>
  );
}
