import type { CSSProperties, ReactNode } from "react";
import { STICK_COLORS as S } from "@/lib/card-theme";
import type { QuoteVideoFacts } from "./script";
import { clamp01, easeOut, Figure, GROUND, lerp, mix, POSES, ramp, W } from "./stick-rig";

/**
 * แอนิเมชันแบบใหม่'s benefit-table pictures (owner, 2026-12-18: "ลูกเล่นยังน้อยไปคุณอาจจะเอาตารางผลประโยชน์มาเป็นลูกเล่นได้
 * นะ"): the plan's own table, as the quote card prints it, told four ways — written row by row on a board, dealt as
 * cards, its value table as a growing chart, and its years rolling like a counter to the row worth showing. Every
 * figure is the quote's own (QuoteVideoFacts.cover, .rows, .breakEven); none is made up or reworded.
 */

export type TableShape = "ledger" | "cards" | "valuechart" | "slot";
export const TABLE_SHAPES: TableShape[] = ["ledger", "cards", "valuechart", "slot"];

/** what a plan's table holds, as the stage needs it */
export interface StickTable {
  title: string;
  cover: { label: string; amount: string; mark: boolean }[];
  /** the value table, year by year, where the plan has one with money back */
  rows: { age: number; paid: string; cash: string }[] | null;
  breakEven: { age: number; cash: string; index: number } | null;
  total: string | null;
}

/** the table of a quote, or null when it has fewer than two rows to show */
export function tableOf(f: QuoteVideoFacts): StickTable | null {
  const cover = f.cover.filter((r) => r.label && r.amount).slice(0, 5);
  const rows = (f.rows ?? []).filter((r) => r.paid && r.cash !== undefined).map((r) => ({ age: r.age, paid: r.paid!, cash: r.cash! }));
  if (cover.length < 2 && rows.length < 5) return null;
  return {
    title: f.coverTitle || "ตารางผลประโยชน์",
    cover,
    rows: rows.length >= 5 ? rows : null,
    breakEven: f.breakEven && rows.some((r) => r.age === f.breakEven!.age) ? { ...f.breakEven, index: rows.findIndex((r) => r.age === f.breakEven!.age) } : null,
    total: f.totalPaid ?? null,
  };
}

/** which of the table's pictures this plan can draw */
export function tableShapes(t: StickTable | null): TableShape[] {
  if (!t) return [];
  return [...(t.cover.length >= 2 ? ["ledger", "cards"] as TableShape[] : []), ...(t.rows ? ["valuechart", "slot"] as TableShape[] : [])];
}

const box = (s: CSSProperties = {}): CSSProperties => ({ display: "flex", ...s });
const num = (s: string) => (/^[\d,]+(\.\d+)?$/.test(s.trim()) ? Number(s.replace(/,/g, "")) : null);
/** an amount as written, counted up from zero while k goes 0 → 1 when it is a plain figure */
function counted(amount: string, k: number): string {
  const n = num(amount);
  if (n === null) return amount;
  return Math.round(n * easeOut(k)).toLocaleString("en-US");
}
const label = (s: string) => s.replace(/\u2060/g, "");

export interface TableCtx { t: number; u: number; len: number; enter: number; table: StickTable }

/** one of the table's pictures at the shot's moment: what it draws on the stage, and over it */
export function tableArt(shape: TableShape, c: TableCtx): { art: ReactNode; spot: number; html?: ReactNode } | null {
  const { t, u, len, enter, table } = c;
  const hero = (pose = POSES.point) => <Figure x={150} scale={0.82} pose={mix(POSES.stand, pose, ramp(u, 0.2, 0.7))} opacity={enter} />;
  switch (shape) {
    case "ledger": {
      const rows = table.cover;
      const step = Math.max(0.55, (len - 1.2) / rows.length);
      const h = 120 + rows.length * 78;
      const top = GROUND - 30 - h;
      return {
        spot: 600,
        art: (
          <>
            {hero()}
            <rect x={280} y={top + (1 - easeOut(enter)) * 60} width={760} height={h} rx={28} fill={S.stageTop} stroke={S.gold} strokeWidth={4} opacity={enter} filter="url(#st-soft)" />
          </>
        ),
        html: (
          <div style={box({ position: "absolute", left: 310, top: top + 24 + (1 - easeOut(enter)) * 60, width: 700, height: h - 40, flexDirection: "column", fontFamily: "Prompt", opacity: enter })}>
            <div style={box({ fontSize: 30, fontWeight: 600, color: S.gold, marginBottom: 14 })}>{table.title}</div>
            {rows.map((r, i) => {
              const at = 0.5 + i * step;
              const k = ramp(u, at, at + 0.45);
              const lit = r.mark && u > at + 0.45;
              return (
                <div key={i} style={box({ alignItems: "center", justifyContent: "space-between", padding: "12px 0", borderTop: `2px solid ${S.dim}`, opacity: 0.15 + 0.85 * k, transform: `translateX(${(1 - easeOut(k)) * 40}px)` })}>
                  <div style={box({ fontSize: 27, color: S.soft, maxWidth: 420, lineHeight: 1.3 })}>{label(r.label)}</div>
                  <div style={box({ alignItems: "center" })}>
                    <div style={box({ fontSize: 36, fontWeight: 700, color: lit ? S.gold : S.ink })}>{counted(r.amount, ramp(u, at, at + 0.8))}</div>
                    <div style={box({ width: 22, height: 22, marginLeft: 14, borderRadius: 11, background: S.gold, opacity: ramp(u, at + 0.5, at + 0.8) })} />
                  </div>
                </div>
              );
            })}
          </div>
        ),
      };
    }
    case "cards": {
      const rows = table.cover.slice(0, 4);
      const step = Math.max(0.5, (len - 1.4) / rows.length);
      const cols = rows.length > 2 ? 2 : rows.length;
      const cw = 330;
      const ch = 230;
      return {
        spot: 640,
        art: hero(POSES.open),
        html: (
          <div style={{ position: "absolute", left: 0, top: 0, width: W, height: GROUND }}>
            {rows.map((r, i) => {
              const at = 0.4 + i * step;
              const fly = easeOut(ramp(u, at, at + 0.55));
              const turn = ramp(u, at + 0.35, at + 0.75);
              const tx = 330 + (i % cols) * (cw + 30);
              const ty = GROUND - 560 + Math.floor(i / cols) * (ch + 26);
              const x = lerp(170, tx, fly);
              const y = lerp(GROUND - 420, ty, fly) - Math.sin(fly * Math.PI) * 80;
              const face = turn > 0.5;
              const sx = Math.abs(Math.cos(turn * Math.PI));
              return (
                <div key={i} style={box({ position: "absolute", left: x, top: y, width: cw, height: ch, borderRadius: 24, border: `3px solid ${r.mark ? S.gold : S.dim}`, background: face ? S.stageTop : S.goldDeep, flexDirection: "column", justifyContent: "center", padding: "0 24px", fontFamily: "Prompt", opacity: ramp(u, at, at + 0.15), transform: `scale(${Math.max(0.04, sx) * (0.6 + 0.4 * fly)}, ${0.6 + 0.4 * fly}) rotate(${(1 - fly) * -14}deg)` })}>
                  {face ? (
                    <>
                      <div style={box({ fontSize: 23, color: S.soft, lineHeight: 1.3, minHeight: 60 })}>{label(r.label)}</div>
                      <div style={box({ fontSize: 40, fontWeight: 700, color: r.mark ? S.gold : S.ink, marginTop: 8 })}>{counted(r.amount, ramp(u, at + 0.6, at + 1.3))}</div>
                    </>
                  ) : <div style={box({ width: 90, height: 90, margin: "0 auto", borderRadius: 45, border: `6px solid ${S.gold}` })} />}
                </div>
              );
            })}
          </div>
        ),
      };
    }
    case "valuechart": {
      const rows = table.rows!;
      const x0 = 330;
      const x1 = 1010;
      const y0 = GROUND - 60;
      const y1 = GROUND - 560;
      const nums = rows.map((r) => ({ age: r.age, paid: num(r.paid) ?? 0, cash: num(r.cash) ?? 0 }));
      const max = Math.max(1, ...nums.map((r) => Math.max(r.paid, r.cash)));
      const px = (i: number) => lerp(x0, x1, i / Math.max(1, nums.length - 1));
      const py = (v: number) => lerp(y0, y1, v / max);
      const line = (key: "paid" | "cash") => nums.map((r, i) => `${i ? "L" : "M"}${px(i).toFixed(1)} ${py(r[key]).toFixed(1)}`).join(" ");
      const draw = easeOut(ramp(u, 0.3, Math.max(1.2, len * 0.75)));
      const be = table.breakEven;
      const beK = be ? ramp(draw, be.index / Math.max(1, nums.length - 1), be.index / Math.max(1, nums.length - 1) + 0.08) : 0;
      const head = Math.min(nums.length - 1, Math.floor(draw * (nums.length - 1)));
      const ticks = nums.filter((_, i) => i === 0 || i === nums.length - 1 || nums[i].age % 10 === 0);
      return {
        spot: 640,
        art: (
          <>
            {hero(POSES.pointUp)}
            <g opacity={enter}>
              <line x1={x0} y1={y0} x2={x1} y2={y0} stroke={S.dim} strokeWidth={4} />
              {ticks.map((r) => { const i = nums.indexOf(r); return <text key={r.age} x={px(i)} y={y0 + 40} fontFamily="Prompt" fontSize={24} fill={S.mute} textAnchor="middle">{`อายุ ${r.age}`}</text>; })}
              <path d={line("paid")} fill="none" stroke={S.mute} strokeWidth={5} strokeDasharray="12 10" pathLength={1} strokeDashoffset={0} opacity={0.8} clipPath="url(#st-vc)" />
              <path d={line("cash")} fill="none" stroke={S.gold} strokeWidth={8} strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - draw} filter="url(#st-soft)" />
              <clipPath id="st-vc"><rect x={x0 - 10} y={y1 - 40} width={(x1 - x0 + 20) * draw} height={y0 - y1 + 60} /></clipPath>
              <circle cx={px(head)} cy={py(nums[head].cash)} r={14} fill={S.gold} />
              {be ? <circle cx={px(be.index)} cy={py(nums[be.index]?.cash ?? 0)} r={22 + 8 * Math.sin(t * 5)} fill="none" stroke={S.gold} strokeWidth={5} opacity={beK} /> : null}
            </g>
          </>
        ),
        html: (
          <div style={box({ position: "absolute", left: x0, top: y1 - 70, width: x1 - x0, justifyContent: "space-between", fontFamily: "Prompt", opacity: enter })}>
            <div style={box({ flexDirection: "column" })}>
              <div style={box({ fontSize: 24, color: S.mute })}>{`อายุ ${nums[head].age} · ออมรวม ${rows[head].paid}`}</div>
              <div style={box({ fontSize: 30, fontWeight: 600, color: S.gold })}>{`ขอคืนได้ ${rows[head].cash} บาท`}</div>
            </div>
            {be ? <div style={box({ fontSize: 26, fontWeight: 600, color: S.onGold, background: S.gold, borderRadius: 24, padding: "6px 18px", alignSelf: "flex-start", opacity: beK })}>{`อายุ ${be.age} คืนมากกว่าที่ออม`}</div> : null}
          </div>
        ),
      };
    }
    case "slot": {
      const rows = table.rows!;
      const stop = table.breakEven?.index ?? rows.length - 1;
      const run = Math.max(1.2, Math.min(3.2, len * 0.65));
      const k = easeOut(clamp01((u - 0.3) / run));
      const pos = k * stop;
      /** the lit row sits mid-window, lower when the table ends soon after it, so the window never shows empty rows */
      const hi = lerp(2, Math.min(4, Math.max(2, 4 - (rows.length - 1 - stop))), k);
      const rh = 76;
      const top = GROUND - 520;
      const done = u > 0.3 + run;
      return {
        spot: 640,
        art: (
          <>
            {hero(done ? POSES.cheer : POSES.point)}
            <rect x={300} y={top - 90} width={740} height={rh * 5 + 110} rx={28} fill={S.stageTop} stroke={S.dim} strokeWidth={4} opacity={enter} />
            <rect x={306} y={top + rh * hi} width={728} height={rh} rx={14} fill={S.gold} opacity={(done ? 0.35 : 0.15) * enter} />
          </>
        ),
        html: (
          <div style={box({ position: "absolute", left: 300, top: top - 80, width: 740, flexDirection: "column", fontFamily: "Prompt", opacity: enter })}>
            <div style={box({ height: 70, alignItems: "center", fontSize: 24, color: S.mute })}>
              <div style={box({ width: 160, justifyContent: "center" })}>อายุ</div>
              <div style={box({ width: 290, justifyContent: "flex-end" })}>ออมรวม</div>
              <div style={box({ width: 270, justifyContent: "flex-end" })}>ขอคืนได้</div>
            </div>
            <div style={{ position: "relative", height: rh * 5, overflow: "hidden" }}>
              {rows.map((r, i) => {
                const y = (i - pos + hi) * rh;
                if (y < -rh || y > rh * 5) return null;
                const here = Math.abs(i - pos) < 0.5;
                return (
                  <div key={i} style={box({ position: "absolute", left: 0, top: y, height: rh, width: 740, alignItems: "center", fontSize: here ? 36 : 30, fontWeight: here ? 700 : 400, color: here && done ? S.gold : here ? S.ink : S.mute })}>
                    <div style={box({ width: 160, justifyContent: "center" })}>{r.age}</div>
                    <div style={box({ width: 290, justifyContent: "flex-end" })}>{r.paid}</div>
                    <div style={box({ width: 270, justifyContent: "flex-end" })}>{r.cash}</div>
                  </div>
                );
              })}
            </div>
          </div>
        ),
      };
    }
    default:
      return null;
  }
}
