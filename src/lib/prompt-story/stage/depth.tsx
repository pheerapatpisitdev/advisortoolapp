import { r2 } from "../motion/ease";
import type { StagePalette } from "./palette";
import { LOWER, SHEET, UPPER, WHOLE, type StageBand } from "./sheet";

type Depth = NonNullable<StagePalette["depth"]>;

export const DEPTH_HEAD = "url(#stDepthHead)";

export function DepthHead({ lit, shade }: { lit: string; shade: string }) {
  return (
    <radialGradient id="stDepthHead" cx="34%" cy="28%" r="69%">
      <stop offset="0.2" stopColor={lit} />
      <stop offset="1" stopColor={shade} />
    </radialGradient>
  );
}

/** The wall and the projected floor behind the action. The horizon follows camera pans more slowly than the cast. */
export function DepthRoom({ depth, seam, x0, y0, w, h, split, shift }: {
  depth: Depth; seam: string; x0: number; y0: number; w: number; h: number; split: boolean; shift: number;
}) {
  const bands = split ? [UPPER, LOWER] : [WHOLE];
  const vp = r2(SHEET.w / 2 + shift);
  return (
    <g data-stage-depth="room" aria-hidden="true">
      <defs>
        <linearGradient id="stDepthFloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={depth.floorFar} />
          <stop offset="1" stopColor={depth.floorNear} />
        </linearGradient>
        <radialGradient id="stDepthHaze">
          <stop offset="0" stopColor={depth.haze} stopOpacity="0.25" />
          <stop offset="1" stopColor={depth.haze} stopOpacity="0" />
        </radialGradient>
      </defs>
      {bands.map((band, i) => {
        const top = i ? LOWER.y0 : y0;
        const bottom = split && !i ? band.y1 : y0 + h;
        const horizon = band.ground - (split ? 62 : 122);
        const floor = bottom - horizon;
        return (
          <g key={band.ground}>
            <ellipse cx={vp} cy={r2((top + horizon) / 2)} rx={r2(w * 0.46)} ry={r2((horizon - top) * 0.53)} fill="url(#stDepthHaze)" />
            <path d={[-0.39, -0.21, 0.21, 0.39].map((p) => {
              const x = r2(vp + w * p);
              return `M${x} ${top}V${horizon}`;
            }).join(" ")} stroke={seam} strokeOpacity="0.15" fill="none" />
            <rect x={x0} y={horizon} width={w} height={floor} fill="url(#stDepthFloor)" />
            <g stroke={seam} strokeWidth="0.9" fill="none">
              <path d={[-0.85, -0.52, -0.21, 0.21, 0.52, 0.85].map((p) =>
                `M${r2(vp + p * w * 0.12)} ${horizon}L${r2(vp + p * w)} ${r2(bottom)}`,
              ).join(" ")} opacity="0.24" />
              <path d={[0, 0.11, 0.26, 0.47, 0.72].map((p) => `M${x0} ${r2(horizon + floor * p)}h${w}`).join(" ")} opacity="0.21" />
            </g>
          </g>
        );
      })}
    </g>
  );
}

/** A soft key light and a flattened directional shadow in the plane of the floor. */
export function DepthLight({ depth, stage, rgb, tone, x, spread, opacity }: {
  depth: Depth; stage: StageBand; rgb: string; tone: string; x: number; spread: number; opacity: number;
}) {
  const pool = `stDepthKey-${tone}`;
  return (
    <g opacity={r2(opacity)} data-stage-depth="light">
      <defs>
        <radialGradient id={pool}>
          <stop offset="0" stopColor={`rgb(${rgb})`} stopOpacity="0.46" />
          <stop offset="1" stopColor={`rgb(${rgb})`} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="stDepthShadow">
          <stop offset="0.16" stopColor={depth.castShadow} stopOpacity="0.9" />
          <stop offset="1" stopColor={depth.castShadow} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={r2(x - 38)} cy={stage.ground - 92} rx={r2(spread * 1.48)} ry="115" fill={`url(#${pool})`} opacity="0.65" />
      <ellipse cx={r2(x - 22)} cy={stage.ground + 3} rx={r2(spread * 1.24)} ry="20" fill={`url(#${pool})`} />
      <ellipse cx={r2(x + 28)} cy={stage.ground + 7} rx={r2(spread * 0.53)} ry="10" fill="url(#stDepthShadow)" transform={`rotate(10 ${r2(x + 28)} ${stage.ground + 7})`} />
    </g>
  );
}
