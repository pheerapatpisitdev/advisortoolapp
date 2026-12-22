import { VIDEO_THEME_EXTRA } from "@/lib/card-theme";
import { StageDefs } from "@/lib/prompt-story/stage/pieces";
import { stagePalette } from "@/lib/prompt-story/stage/palette";
import { actionPose, POSES, Rig } from "@/lib/prompt-story/stage/rig";
import { look, type Anim } from "./motion";

const pal = stagePalette("cinematic");
const SHIELD = "M160 25 L264 66 V127 C264 183 219 223 160 246 C101 223 56 183 56 127 V66 Z";

/** The quote's opening illustration fits in the existing hero slot, leaving its headline and figures in place. */
export function cinematicHero(s: Record<string, Anim>, t: number, w: number, h: number) {
  const shield = look(s.shield, t);
  const family = look(s.family, t);
  return (
    <svg width={w} height={h} viewBox="0 0 320 300" data-cinematic-hero="true" aria-hidden="true">
      <StageDefs pal={pal} />
      <defs>
        <linearGradient id="quoteShieldFace" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={VIDEO_THEME_EXTRA.cinematicShieldFace} />
          <stop offset="1" stopColor={pal.ground} />
        </linearGradient>
        <radialGradient id="quoteShieldLight">
          <stop stopColor={pal.goldTop} stopOpacity="0.38" />
          <stop offset="1" stopColor={pal.goldTop} stopOpacity="0" />
        </radialGradient>
      </defs>
      <g opacity={shield.p} transform={`translate(0 ${12 * (1 - shield.p)})`}>
        <ellipse cx="140" cy="137" rx="135" ry="123" fill="url(#quoteShieldLight)" />
        <ellipse cx="172" cy="271" rx="124" ry="13" fill={pal.depth?.castShadow} opacity="0.56" />
        <path d="M70 243 H250 L283 258 H37 Z" fill={pal.depth?.setTop} />
        <path d="M37 258 H283 V272 H37 Z" fill={pal.depth?.setSide} />
        <path d="M37 258 H283" stroke={pal.goldSolid} strokeWidth="2" />
        <path d={SHIELD} transform="translate(11 7)" fill={pal.goldDeep} stroke={pal.goldDeep} strokeWidth="6" strokeLinejoin="round" />
        <path d={SHIELD} fill="url(#quoteShieldFace)" stroke={pal.goldFill} strokeWidth="6" strokeLinejoin="round" />
        <path d={SHIELD} transform="translate(12.8 10.8) scale(0.92)" fill="none" stroke={pal.goldTop} strokeOpacity="0.36" strokeWidth="1.4" />
      </g>
      <g opacity={family.opacity * shield.p} transform={`translate(0 ${10 * (1 - family.p)})`}>
        <ellipse cx="160" cy="174" rx="61" ry="10" fill={pal.depth?.castShadow} opacity="0.58" />
        <Rig pal={pal} x={128} ground={175} s={0.48} face={1} pose={POSES.stand} opacity={1} />
        <Rig pal={pal} x={192} ground={175} s={0.45} face={-1} pose={POSES.stand} opacity={1} />
        <Rig pal={pal} x={161} ground={180} s={0.32} face={1} pose={actionPose("cheer", undefined, family.p, t)} opacity={1} />
      </g>
    </svg>
  );
}
