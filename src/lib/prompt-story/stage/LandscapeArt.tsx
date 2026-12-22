import type { crossingAt } from "./encounter";
import { useId } from "react";
import type { Landscape, Obstacle, Shape } from "./landscape";
import { milk, ink } from "./FamilyStroke";

const colours: Record<Shape[5], string> = {
  cream: milk,
  sand: "rgb(227,194,147)",
  clay: "rgb(191,106,72)",
  rose: "rgb(227,154,139)",
  leaf: "rgb(158,184,121)",
  pine: "rgb(75,126,112)",
  water: "rgb(134,190,193)",
  slate: "rgb(102,126,151)",
  night: "rgb(60,71,95)",
  gold: "rgb(241,186,83)",
  white: "rgb(255,253,238)",
  wood: "rgb(156,112,80)",
};
export function LandscapeArt({ scene }: { scene: Landscape }) {
  const id = useId();
  return (
    <>
      <defs>
        <clipPath id={id}>
          <rect width="360" height="400" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`} stroke="rgb(95,77,62)" strokeOpacity=".42" strokeWidth="1.6">
        {scene.layers.map(([form, x, y, w, h, colour], i) => {
          const fill = colours[colour];
          if (form === "box")
            return <rect key={i} x={x} y={y} width={w} height={h} rx={Math.min(4, w / 4, h / 4)} fill={fill} />;
          if (form === "oval")
            return <ellipse key={i} cx={x + w / 2} cy={y + h / 2} rx={w / 2} ry={h / 2} fill={fill} />;
          if (form === "line")
            return <line key={i} x1={x} y1={y} x2={x + w} y2={y + h} stroke={fill} strokeOpacity="1" strokeWidth="3" />;
          const d =
            form === "roof"
              ? "M0 100L20 0H80L100 100Z"
              : form === "arch"
                ? "M0 100V50A50 50 0 0 1 100 50V100Z"
                : form === "peak"
                  ? "M0 100L50 0L100 100Z"
                  : "M0 35Q25 0 50 35T100 35V100H0Z";
          return (
            <path
              key={i}
              transform={`translate(${x} ${y}) scale(${w / 100} ${h / 100})`}
              vectorEffect="non-scaling-stroke"
              fill={fill}
              d={d}
            />
          );
        })}
      </g>
    </>
  );
}

export function ObstacleArt({ obstacles }: { obstacles: (Obstacle | ReturnType<typeof crossingAt>)[] }) {
  return (
    <>
      {obstacles.map(({ kind, x, y, ...motion }, i) => (
        <g key={i} transform={`translate(${x} ${y})`} stroke={ink} strokeWidth="2.5">
          <ellipse rx="23" ry="5" fill={ink} opacity=".14" stroke="none" />
          {kind === "ball" && "travel" in motion && (
            <g transform={`translate(0 -15) rotate(${(motion.travel * 180) / (15 * Math.PI)})`}>
              <circle r="15" fill={colours.gold} />
              <path d="M-14 0H14M0 -14Q-13 0 0 14M0 -14Q13 0 0 14" strokeWidth="2" fill="none" />
            </g>
          )}
          {kind === "cart" && "travel" in motion && (
            <g>
              <path d="M-19 -33H19L16 -11H-16Z" fill={colours.water} />
              <path d="M-8 -33V-41H8V-33M-20 -25H20" fill="none" />
              {[-12, 12].map((x) => (
                <g key={x} transform={`translate(${x} -6) rotate(${(motion.travel * 180) / (6 * Math.PI)})`}>
                  <circle r="6" fill={milk} />
                  <path d="M0 -4V4" />
                </g>
              ))}
            </g>
          )}
          {kind === "puddle" && (
            <>
              <path d="M-20 1Q-24 -9 -6 -8T21 0Q17 10 -2 7T-20 1Z" stroke={colours.slate} fill={colours.water} />
              <path d="M-13 -2h9M4 3h7" stroke={milk} />
            </>
          )}
          {kind === "crate" && (
            <>
              <rect x="-19" y="-39" width="38" height="39" rx="3" fill={colours.sand} />
              <path d="M-15 -35L15 -4M15 -35L-15 -4" stroke={colours.wood} strokeWidth="5" />
            </>
          )}
          {kind === "rock" && (
            <path d="M-20 0L-16 -15L-6 -24L12 -20L20 -7L17 0ZM-16 -15L3 -11L12 -20" fill={colours.slate} />
          )}
          {kind === "cone" && (
            <>
              <path d="M-14 -4L-3 -43H3L14 -4Z" fill={colours.clay} />
              <path d="M-6 -24H6M-10 -12H10" stroke={milk} strokeWidth="6" />
              <rect x="-20" y="-5" width="40" height="6" rx="2" fill={colours.clay} />
            </>
          )}
          {kind === "pot" && (
            <>
              <path d="M0 -24Q-35 -50 -12 -55Q0 -52 0 -24Q3 -67 16 -56Q22 -39 0 -24Z" fill={colours.leaf} />
              <path d="M-16 -29H16L11 0H-11ZM-18 -29V-35H18V-29Z" fill={colours.clay} />
            </>
          )}
        </g>
      ))}
    </>
  );
}
