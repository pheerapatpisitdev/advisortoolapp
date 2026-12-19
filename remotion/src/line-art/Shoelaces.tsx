import { useEffect, useState } from "react";
import { Audio, staticFile, useCurrentFrame, useVideoConfig, delayRender, continueRender, cancelRender } from "remotion";
import {Scene} from "@/lib/prompt-story/stage/FamilyArt";
import {milk} from "./HeadStroke";
import {easeBeat as beat} from "@/lib/prompt-story/stage/family-motion";
import story from "./story.json";
export {Scene};
export function Shoelaces() {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const [ready] = useState(() => delayRender("Thai typefaces"));
  useEffect(() => {
    Promise.all(
      ["IBMPlexSansThai-SemiBold", "Trirong-SemiBold"].map(async (font, i) => {
        const face = await new FontFace(i ? "Book" : "Thai", `url("${staticFile(font + ".ttf")}")`).load();
        document.fonts.add(face);
      }),
    )
      .then(() => continueRender(ready))
      .catch(cancelRender);
  }, [ready]);
  const caption = story.lines.find(([a, b]) => t >= Number(a) && t < Number(b));
  const fade = Math.max(
    1 - beat(t, 0, 0.4),
    beat(t, 55.25, 56),
    ...[20, 28, 33, 38, 44].map((at) => 1 - beat(Math.abs(at - t), 0, 0.36)),
  );
  const title = beat(t, 5.5, 5.91) - beat(t, 7.52, 8) + beat(t, 51.1, 52.7);
  return (
    <>
      <Audio src={staticFile("story.wav")} />
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 360 640"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ background: milk }}
      >
        <Scene t={t} />
        <defs>
          <linearGradient id="shade" x2="0" y2="1">
            <stop stopColor="#142129" stopOpacity="0" />
            <stop offset=".76" stopColor="#142129" stopOpacity=".87" />
          </linearGradient>
        </defs>
        <rect y="478" height="162" width="360" fill="url(#shade)" />
        <g opacity={title}>
          <rect transform="translate(0 202) scale(1 -1)" height="202" width="360" fill="url(#shade)" />
          <text x="180" y="104" fontSize="36" fill={milk} textAnchor="middle" fontFamily="Book">
            เชือกรองเท้า
          </text>
          <path d="M137 123Q200 123 180 112Q156 123 223 123" fill="none" stroke="#ffae6e" strokeWidth="1.8" />
        </g>
        {caption && (
          <g
            opacity={
              beat(t, Number(caption[0]), Number(caption[0]) + 0.18) -
              beat(t, Number(caption[1]) - 0.18, Number(caption[1]))
            }
          >
            {String(caption[2])
              .split("|")
              .map((s, i, arr) => (
                <text
                  key={s}
                  x="180"
                  y={565 + (i - arr.length + 1) * 27}
                  fontSize="18"
                  fontFamily="Thai"
                  textAnchor="middle"
                  fill="white"
                >
                  {s}
                </text>
              ))}
          </g>
        )}
        <rect width="360" height="640" opacity={fade} fill={t > 37 && t < 45 ? milk : "#162531"} />
      </svg>
    </>
  );
}
