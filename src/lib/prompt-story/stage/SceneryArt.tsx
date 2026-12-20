import { LandscapeArt } from "./LandscapeArt";
import { useId } from "react";
import type { Setting } from "./setting";
import { Morning, milk } from "./FamilyStroke";

function Detail({ kind, x, t }: Setting["props"][number] & { t: number }) {
  const y = kind === "clock" ? 112 : kind === "cloud" ? 94 : kind === "boat" ? 307 : 394;
  return (
    <g transform={`translate(${x} ${y})`}>
      {kind === "tree" && (
        <>
          <path d="M-6 0L-3 -124H4L8 0Z" fill="rgb(186,145,98)" />
          <path
            d="M0 -67C-68 -53 -69 -121 -47 -133C-62 -201 31 -231 42 -160C82 -131 57 -58 0 -67Z"
            fill="rgb(164,187,131)"
          />
          <path d="M0 -46V-157M0 -92L34 -125M0 -122L-25 -145" />
        </>
      )}
      {kind === "bench" && <path d="M-43 0V-58H43V0M-43 -35H43M-51 -26H51V-18H-51Z" fill="rgb(217,162,106)" />}
      {kind === "lamp" && (
        <>
          <path d="M0 0V-166M-11 0H11M-12 -164L-18 -202H18L12 -164ZM-22 -202L0 -220L22 -202Z" fill="rgb(255,230,161)" />
          <circle cy="-183" r="34" stroke="none" fill="rgb(255,244,176)" opacity=".35" />
        </>
      )}
      {kind === "building" && (
        <g fill="rgb(231,186,142)">
          <rect x="-40" y="-174" width="80" height="174" rx="4" />
          {Array.from({ length: 8 }, (_, i) => (
            <rect
              key={i}
              x={-28 + 32 * (i % 2)}
              y={-156 + 36 * Math.floor(i / 2)}
              width="22"
              height="23"
              fill={i % 3 ? milk : "rgb(172,203,198)"}
            />
          ))}
        </g>
      )}
      {kind === "flowers" &&
        [-16, 0, 16].map((a, i) => (
          <g key={i} transform={`translate(${a} 0)`}>
            <path d={`M0 0v-${21 + (i % 2) * 14}M0 -5Q-16 -15 -12 -4Z`} fill="rgb(117,157,115)" />
            <circle cy={-21 - (i % 2) * 14} r="8" fill={i % 2 ? "rgb(255,194,86)" : "rgb(229,149,114)"} />
          </g>
        ))}
      {kind === "clock" && (
        <>
          <circle r="23" fill={milk} />
          <path d="M0 -15V0L11 6" />
        </>
      )}
      {kind === "shelf" && (
        <>
          <rect x="-42" y="-178" width="84" height="178" rx="3" fill="rgb(228,188,136)" />
          {[0, 1, 2, 3].map((i) => (
            <g key={i} transform={`translate(0 ${-6 - i * 43})`}>
              <path d="M-41 0H41M-34 0V-32H-21V0M-18 0V-26H-6V0" fill="rgb(155,187,182)" />
              <path d="M11 0L0 -29L12 -33L23 -4Z" fill={milk} />
            </g>
          ))}
        </>
      )}
      {kind === "plant" && (
        <>
          <path
            d="M0 -28Q-58 -53 -39 -84Q-5 -77 0 -28Q-17 -99 8 -105Q24 -79 0 -28Q17 -87 38 -68Q42 -36 0 -28"
            fill="rgb(139,169,134)"
          />
          <path d="M-22 -34H22L15 0H-15Z" fill="rgb(216,140,104)" />
        </>
      )}
      {kind === "cloud" && (
        <path
          transform={`translate(${6 * Math.sin(t * 0.4)} 0)`}
          d="M-44 0Q-57 -26 -24 -22C-19 -60 18 -51 23 -24Q57 -24 44 0Z"
          fill={milk}
          stroke="none"
        />
      )}
      {kind === "boat" && (
        <path
          transform={`translate(0 ${2 * Math.sin(t * 2)})`}
          d="M-28 0H28L16 11H-18ZM0 -4V-54L-25 -4ZM6 -4V-39L23 -4Z"
          fill={milk}
        />
      )}
    </g>
  );
}

export function Scenery({ setting, t }: { setting: Setting; t: number }) {
  const { place, light, props } = setting;
  const sky = useId();
  const inside = ["home", "school", "office", "clinic"].includes(place);
  const [top, glow] =
    light === "morning"
      ? ["rgb(166,206,201)", "rgb(255,243,201)"]
      : light === "sunset"
        ? ["rgb(228,145,119)", "rgb(255,223,155)"]
        : ["rgb(83,102,129)", "rgb(197,191,213)"];
  return (
    <>
      <defs>
        <linearGradient id={sky} x2="0" y2="1">
          <stop stopColor={top} />
          <stop offset="1" stopColor={glow} />
        </linearGradient>
      </defs>
      {place === "home" && light === "morning" ? (
        <Morning t={t} />
      ) : (
        <>
          <rect width="360" height="640" fill="rgb(246,228,196)" />
          <rect width="360" height="398" fill={`url(#${sky})`} />
          <circle
            cx={light === "morning" ? 258 : 86}
            cy={light === "sunset" ? 210 : 97}
            r="35"
            fill={light === "evening" ? milk : "rgb(255,242,191)"}
          />
          {setting.landscape ? (
            <LandscapeArt scene={setting.landscape} />
          ) : (
            <>
              <path d="M0 274Q68 200 175 256T360 222V410H0Z" fill="rgb(155,173,149)" />
              <path d="M0 300Q98 253 198 309T360 272V406H0Z" fill="rgb(191,199,143)" />
              {place === "beach" && (
                <>
                  <path d="M0 284H360V383Q184 412 0 377Z" fill="rgb(143,195,191)" />
                  <path
                    d="M0 371Q96 361 171 379T360 369M55 313h42m110 20h82"
                    stroke={milk}
                    strokeWidth="5"
                    fill="none"
                  />
                </>
              )}
              {place === "street" && <path d="M0 392H360V640H0Z" fill="rgb(212,196,180)" />}
              {place === "park" && <path d="M0 399Q104 371 360 405V640H0Z" fill="rgb(237,210,159)" />}
              {inside && (
                <g stroke="rgb(188,145,106)" strokeWidth="5">
                  <path
                    fill={place === "clinic" ? "rgb(224,235,223)" : "rgb(244,220,183)"}
                    fillRule="evenodd"
                    d="M-4 -5H364V398H-4ZM26 48H334V300H26Z"
                  />
                  <path d="M180 48V300M26 153H334M0 396H360" />
                </g>
              )}
              {place === "school" && (
                <g>
                  <rect
                    x="65"
                    y="77"
                    width="230"
                    height="139"
                    rx="5"
                    fill="rgb(82,132,123)"
                    stroke="rgb(185,129,86)"
                    strokeWidth="8"
                  />
                  <path d="M87 174L125 112L163 174ZM202 125h62m-62 20h43" fill="none" stroke={milk} strokeWidth="3" />
                </g>
              )}
              {place === "clinic" && (
                <path
                  d="M166 82h28v27h27v28h-27v27h-28v-27h-27v-28h27Z"
                  fill="rgb(196,107,85)"
                  stroke={milk}
                  strokeWidth="4"
                />
              )}
              {place === "office" && (
                <path
                  d="M5 372V270H355V372M0 270H360M118 270V251H153V270M88 251V190H183V251Z"
                  fill="rgb(198,155,114)"
                  stroke="rgb(136,111,85)"
                  strokeWidth="4"
                />
              )}
            </>
          )}
          <path d="M0 421H360M0 518H360M0 604H360" stroke="rgb(146,116,80)" opacity=".14" />
        </>
      )}
      <g stroke="rgb(128,110,86)" fill="none" strokeWidth="2" opacity=".86">
        {props.map((p, i) => (
          <Detail key={i} {...p} t={t} />
        ))}
      </g>
    </>
  );
}
