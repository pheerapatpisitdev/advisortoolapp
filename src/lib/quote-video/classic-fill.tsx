import type { CSSProperties } from "react";
import { CARD_PALETTE as P, QUOTE_VIDEO_COLORS as C } from "@/lib/card-theme";
import type { QuoteVideoFacts } from "./script";

/**
 * แบบปกติ's lower band (owner, 2026-12-17: "ใช้จอแนวตั้งให้เต็ม", "ทำตัวเลขให้มีชีวิต"). A portrait scene's content
 * ends well above the subtitle, so the lower part of the phone was empty. The band there now carries:
 *
 * - the figures the voice says, each a navy card that pops in the moment its number is said and counts up to it,
 *   the last two side by side;
 * - on the price scene, the road of life: from the insured's age today to where the cover ends, the years paid in
 *   navy and the years covered after in gold, each age marked as the road reaches it.
 *
 * ClassicClip measures where each scene's own content ends and draws this in what is left. Pure drawing: the
 * scene time and when each word is said come in, no state is kept.
 */

const W = 1080;
const SIDE = 70;
const box = (s: CSSProperties = {}): CSSProperties => ({ display: "flex", ...s });

/** one figure the voice says: its word's index, the number, and the words around it that say what it is */
export interface SpokenFigure { k: number; value: number; decimals: number; label?: string; unit?: string }

/** words that name what the next figure is ("วันละ 79") */
const LABEL = /^(วันละ|เดือนละ|ปีละ|งวดละ|ทุน|อายุ|รวม|ครอบครัวได้|รับ|ได้|สูงสุด|ถึง|เพียง|แค่|ออม|ออมปีละ|ออมแค่วันละ|โรคละ|ตั้งแต่|ปีแรก|คนละ|ห้องวันละ|เหลือ|มากกว่า|ประมาณ)/;
/** words that say what a figure counts ("79 บาท") */
const UNIT = /^(บาท|ล้านบาท|ล้าน|ปี|โรค|เท่า|คน|วัน|เดือน|%)/;

/** the figures said in a line, in order; a year or an age alone is shown too, a figure over a word's worth of digits as it is written */
export function spokenFigures(words: string[]): SpokenFigure[] {
  const out: SpokenFigure[] = [];
  words.forEach((w, k) => {
    const m = /^(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(w.replace(/[^\d,.ก-๙A-Za-z%]/g, ""));
    if (!m) return;
    const digits = m[1].replace(/,/g, "");
    const value = Number(digits);
    if (!Number.isFinite(value) || value <= 0) return;
    const decimals = digits.includes(".") ? digits.split(".")[1].length : 0;
    const before = words[k - 1];
    const glued = m[2].replace(/(ค่ะ|คะ|ครับ|นะคะ|นะครับ)$/, "");
    const after = glued || words[k + 1]?.replace(/(ค่ะ|คะ|ครับ)$/, "");
    const label = before && !/\d/.test(before) && LABEL.test(before) ? before.replace(/(ค่ะ|คะ|ครับ)$/, "") : undefined;
    const unitMatch = after ? UNIT.exec(after) : null;
    out.push({ k, value, decimals, ...(label ? { label } : {}), ...(unitMatch ? { unit: unitMatch[0] } : {}) });
  });
  return out;
}

/** a figure as it is shown while counting: grouped, with its decimals */
export const figureText = (n: number, decimals: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
/** a pop: overshoots a little and settles */
const pop = (x: number) => {
  const p = clamp01(x);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
};

export const CARD_H = 160;
const POP = 0.35;
const COUNT = 0.75;

/** one figure card at scene time t, `at` being when its number is said */
function FigureCard({ f, at, t, width }: { f: SpokenFigure; at: number; t: number; width: number }) {
  const s = 0.6 + 0.4 * pop((t - at) / POP);
  const shown = f.decimals ? Math.round(f.value * easeOut((t - at) / COUNT) * 10 ** f.decimals) / 10 ** f.decimals : Math.round(f.value * easeOut((t - at) / COUNT));
  return (
    <div style={box({ width, height: CARD_H, borderRadius: 30, background: P.figure, flexDirection: "column", justifyContent: "center", alignItems: "center", transform: `scale(${s})`, opacity: clamp01((t - at) / 0.12), boxShadow: "0 14px 30px rgba(2,33,98,0.22)" })}>
      {f.label ? <div style={box({ fontSize: 32, color: "rgba(255,255,255,0.82)", lineHeight: 1.1 })}>{f.label}</div> : null}
      <div style={box({ alignItems: "baseline" })}>
        <div style={box({ fontSize: 76, fontWeight: 700, color: C.spoken, lineHeight: 1.1 })}>{figureText(shown, f.decimals)}</div>
        {f.unit ? <div style={box({ fontSize: 34, color: C.paper, marginLeft: 12 })}>{f.unit}</div> : null}
      </div>
    </div>
  );
}

/**
 * The figures said so far, the last two: one alone stands in the middle, a second slides it left and pops in
 * on the right, each one after takes the place of the figure two before it.
 */
export function FigureCards({ figures, saidAt, t }: { figures: SpokenFigure[]; saidAt: (k: number) => number; t: number }) {
  const said = figures.map((f) => ({ f, at: saidAt(f.k) })).filter((x) => Number.isFinite(x.at) && x.at <= t);
  if (!said.length) return null;
  const inner = W - SIDE * 2;
  const gap = 28;
  const half = (inner - gap) / 2;
  const n = said.length;
  const slot = (i: number) => (i % 2 === 0 ? 0 : half + gap);
  const last = said.slice(-2);
  return (
    <div style={box({ position: "relative", width: inner, height: CARD_H })}>
      {last.map(({ f, at }, j) => {
        const i = n - last.length + j;
        let x = slot(i);
        // the first figure alone stands in the middle, and moves left as the second comes in
        if (i === 0) {
          const second = said[1];
          const move = second ? easeOut((t - second.at) / POP) : 0;
          x = (inner - half) / 2 * (1 - move);
        }
        return (
          <div key={i} style={box({ position: "absolute", left: x, top: 0 })}>
            <FigureCard f={f} at={at} t={t} width={half} />
          </div>
        );
      })}
    </div>
  );
}

/** the road of life on the price scene: where it starts and ends, the stretch paid, what follows, the ages marked */
export interface Road {
  from: number;
  to: number;
  title: string;
  /** the stretches drawn, in order: navy for paying, gold for what the plan gives after */
  legs: { from: number; to: number; tone: "pay" | "give"; word: string }[];
  marks: { age: number; word: string }[];
}

/** the road for a plan, where it has one: a person's age, and an end past it */
export function roadOf(f: QuoteVideoFacts): Road | null {
  if (!f.sex || f.product === "PA" || f.product === "GROUP" || f.lang && f.lang !== "th") return null;
  const age = f.age;
  if (f.product === "PENSION" && f.pension) {
    const lastPay = f.lastPayAge ?? (f.payYears ? age + f.payYears - 1 : undefined);
    if (!lastPay || f.pension.start <= age) return null;
    return {
      from: age, to: 95, title: `ออม ${f.payYears ?? ""} ปี แล้วรับบำนาญถึงอายุ 95`.replace("  ", " "),
      legs: [{ from: age, to: lastPay, tone: "pay", word: "ออม" }, { from: f.pension.start, to: 95, tone: "give", word: "รับบำนาญทุกปี" }],
      marks: [{ age, word: "วันนี้" }, { age: lastPay, word: "ออมครบ" }, { age: f.pension.start, word: "เริ่มรับ" }, { age: 95, word: "ถึง" }],
    };
  }
  const to = f.coverToAge;
  if (!to || to <= age) return null;
  if (f.payToEnd || !f.payYears) {
    const word = f.product === "IHEALTHY" ? "ต่ออายุได้ถึง" : "คุ้มครองถึง";
    return { from: age, to, title: `${word}อายุ ${to}`, legs: [{ from: age, to, tone: "give", word: f.product === "IHEALTHY" ? "ดูแลค่ารักษา" : "ออม + คุ้มครอง" }], marks: [{ age, word: "วันนี้" }, { age: to, word }] };
  }
  const lastPay = f.lastPayAge ?? age + f.payYears - 1;
  if (lastPay >= to) return { from: age, to, title: `คุ้มครอง ${to - age} ปี`, legs: [{ from: age, to, tone: "pay", word: "คุ้มครอง" }], marks: [{ age, word: "วันนี้" }, { age: to, word: "ครบสัญญา" }] };
  return {
    from: age, to, title: `ออม ${f.payYears} ปี คุ้มครองถึงอายุ ${to}`,
    legs: [{ from: age, to: lastPay, tone: "pay", word: `ออม ${f.payYears} ปี` }, { from: lastPay, to, tone: "give", word: "ไม่ต้องจ่ายแล้ว ยังคุ้มครอง" }],
    marks: [{ age, word: "วันนี้" }, { age: lastPay, word: "ออมครบ" }, { age: to, word: "คุ้มครองถึง" }],
  };
}

export const ROAD_H = 230;
/** the road is drawn from `at`, over this long, the person walking ahead of it */
const ROAD_DRAW = 1.8;
/** two ages marked closer than this along the road would write over each other: the earlier, lesser one goes */
const MARK_ROOM = 170;

export function LifeRoad({ road, t, at }: { road: Road; t: number; at: number }) {
  const inner = W - SIDE * 2;
  const pad = 70;
  const span = Math.max(1, road.to - road.from);
  const xOf = (age: number) => pad + ((age - road.from) / span) * (inner - pad * 2);
  const p = easeOut((t - at) / ROAD_DRAW);
  const head = road.from + span * p;
  const y = 40;
  // the first and last ages always stand; one between them goes when it would crowd the next
  const marks = road.marks.filter((m, i, all) => i === 0 || i === all.length - 1 || all.slice(i + 1).every((n) => Math.abs(xOf(n.age) - xOf(m.age)) >= MARK_ROOM) && Math.abs(xOf(m.age) - xOf(all[0].age)) >= MARK_ROOM);
  return (
    <div style={box({ position: "relative", width: inner, height: ROAD_H, flexDirection: "column" })}>
      <div style={box({ fontSize: 44, fontWeight: 700, color: P.figure, justifyContent: "center", width: inner, opacity: clamp01((t - at) / 0.3) })}>{road.title}</div>
      <svg width={inner} height={160} style={{ position: "absolute", left: 0, top: 66, overflow: "visible" }}>
        <line x1={xOf(road.from)} y1={y} x2={xOf(road.to)} y2={y} stroke={C.roadTrack} strokeWidth={24} strokeLinecap="round" />
        {road.legs.map((l, i) => {
          const end = Math.min(l.to, head);
          if (end <= l.from) return null;
          return <line key={i} x1={xOf(l.from)} y1={y} x2={xOf(end)} y2={y} stroke={l.tone === "pay" ? P.figure : C.roadGive} strokeWidth={24} strokeLinecap="round" />;
        })}
        {marks.map((m, i) => {
          const shown = clamp01((head - m.age) / (span * 0.06) + 1);
          if (shown <= 0) return null;
          const x = xOf(m.age);
          return (
            <g key={i} opacity={shown}>
              <circle cx={x} cy={y} r={20 * (0.6 + 0.4 * pop(shown))} fill="#fff" stroke={P.figure} strokeWidth={7} />
              <text x={x} y={y + 62} textAnchor="middle" fontSize={32} fill={P.mute} fontFamily="Plex">{m.word}</text>
              <text x={x} y={y + 108} textAnchor="middle" fontSize={44} fontWeight={600} fill={P.figure} fontFamily="Plex">{`อายุ ${m.age}`}</text>
            </g>
          );
        })}
        {p < 1 ? <circle cx={xOf(head)} cy={y} r={15} fill={C.spoken} stroke={P.figure} strokeWidth={5} /> : null}
      </svg>
    </div>
  );
}

/** the room each part takes, and the gap between */
export const BAND_GAP = 40;
