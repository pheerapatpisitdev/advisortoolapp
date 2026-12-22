import { STAGE_LOOK_COLORS, STORY_CLIP_COLORS as C } from "@/lib/card-theme";
import { readStageLook, type StageLook } from "../types";

/**
 * ละครตัวเส้น's looks: every colour the stage draws, including the original white
 * Minimalist Stickman look (off-white ground, black lines, one orange-gold accent; no glow, no spotlight cones — a soft
 * ground shadow instead — and no dust) and for round 1's dark stage, whose values here are round 1's exactly (its
 * markup is held to round 1's by tests/prompt-story/stage-palette.test.tsx).
 *
 * HOW THE PALETTE IS PASSED (Tasks 5–7 build on this):
 * - the stage's entry points take a LOOK, optional, none reading as white (types.ts readStageLook): `StageCtx.look`
 *   (stageBody and whatever draws a scene from its ctx), `stageLayer({ look })`, `stageContact({ look })`,
 *   `stagePill({ look })`, `<StageSubtitle look />`;
 * - each turns it into a palette ONCE with `stagePalette(look)` and hands that down as a required `pal: StagePalette`
 *   prop or argument to every drawing beneath it: `<Figure pal />`, `<Cone pal />`, `<Rain pal />`, `<Trouble pal />`,
 *   `<Help pal />`, `<Pill pal />`, `<Tick pal />`, `<StageDefs pal />`, `<SheetSvg pal />`, frameAir/frameRain/frameDust
 *   ({ pal }), and the rig, places, props and shots to come (`Rig({ pal })`, `Place({ pal })`, `Prop({ pal })`);
 * - drawings take their colours from the palette (the palette test checks).
 * A drawing branches on the palette's features (`pal.glow`, `pal.cones`, `pal.dust`, `pal.sweat`, `pal.paperEdge`,
 * `pal.ringBand`, `pal.edge`), never
 * on `pal.look`.
 */

/** the gold words' gradient id (pieces.tsx GoldWords): the dark look's `goldFill` names it */
export const GOLD_ID = "stGoldGrad";

export type StagePalette = {
  look: StageLook;
  /** the frame's ground */
  ground: string;
  /** background shading shared by the scene, contact card and joins */
  backdrop?: string;
  /** low pools of light and a mirrored actor silhouette */
  reflectiveFloor?: true;
  /** Materials for a perspective floor, shaded figures and the solid faces of the set. */
  depth?: {
    floorFar: string;
    floorNear: string;
    haze: string;
    castShadow: string;
    figureShade: string;
    setFront: string;
    setSide: string;
    setTop: string;
  };
  /** plain words: a heading's small line, a tick's words, a cloud's word */
  words: string;
  /** the figure and every drawn line of a prop; a solid shape's edge */
  ink: string;
  /** the soft line: the split's divider, a bed's rail, a shut awning's other stripe, a window's edge, the net's stage line */
  soft: string;
  /** the look's one accent, flat (Tasks 5–7 draw it where round 1 drew solid gold) */
  accent: string;
  /** a soaked figure's ink, which the figure mixes into as it soaks (white: the ink itself) */
  wet: string;
  /** the puddle a soaked figure stands in */
  puddle: string;
  /** the sweat drops by a soaked figure's head, or none */
  sweat: string | null;
  /** a light solid shape: a pillow, a mattress */
  solid: string;
  /** the glow under a crisp line or shape, warm, cold, gold and a flame's red, or none: crisp lines alone */
  glow: { warm: string; cold: string; gold: string; fire: string } | null;
  /** the spotlights as rgb triples by what they mean, or none: a soft ground shadow under the light's middle instead */
  cones: { red: string; gold: string; white: string } | null;
  /** that ground shadow */
  shadow: string;
  /** big words in gold: the gradient (dark) or the flat accent (white) */
  goldFill: string;
  /** the gold words' top and foot; a bright gold word or ring drawn in one colour */
  goldTop: string;
  goldBottom: string;
  /** a gold surface drawn flat: an umbrella's canopy and stick, a ring, a pillar's caps, an awning stripe */
  goldSolid: string;
  /** a gold shape's edge */
  goldDeep: string;
  /** an umbrella's ribs, behind the word written on its canopy */
  ribs: string;
  /** a small gold word on the bare ground (a help's word with no surface of its own) */
  smallGold: string;
  /** the word in a lit shop window */
  windowWords: string;
  /** words written on gold */
  onGold: string;
  /** the red pill's edge (and the danger red of a sign, a bill's band, a flame) and its words */
  redEdge: string;
  redWords: string;
  /** words written on that red (a shop's ปิด sign) */
  onRed: string;
  /** the gold pill's edge and its words (and a gold word on no surface but the ground) */
  goldEdge: string;
  goldWords: string;
  /** under a pill */
  pillBack: string;
  /** a tick, and the heart-line before it turns red */
  tick: string;
  /** the storm cloud, its edge, and the cloud in its own lightning */
  cloud: string;
  cloudEdge: string;
  flash: string;
  /** the sky in that lightning, and the bolt */
  flashSky: string;
  bolt: string;
  /** a raindrop's line */
  rain: string;
  /** the dust motes' colour as an rgb triple, or none: no dust in this look */
  dust: string | null;
  /** a bill's paper, its printed lines, and its edge (none: no edge) */
  paper: string;
  paperLine: string;
  paperEdge: string | null;
  /** a shop window's light, as an rgb triple */
  shopLight: string;
  /** the shield's ribbon */
  ribbon: string;
  /** the life ring's other band, between its gold ones, or none: a gold ring */
  ringBand: string | null;
  /** a line drawn round a flat gold shape that has no glow to lift it off the ground (the life ring), or none */
  edge: string | null;
  /** the hospital bed's blanket */
  blanket: string;
  /** a parcel's cardboard (the box prop) */
  box: string;
  /** a screen's face: the bedside monitor, the office computer, a phone */
  screen: string;
  /** a flame's outside, middle and heart */
  flame: [string, string, string];
  /** the subtitle's pill, its words and the word being spoken */
  subBack: string;
  subWords: string;
  subNow: string;
  /** the agent's name and lines, the name pill's back and its edge */
  contact: string;
  contactBack: string;
  contactEdge: string;
};

const dark: StagePalette = {
  look: "dark",
  ground: C.stGround,
  words: C.stWords,
  ink: C.stFigure,
  soft: C.stLine,
  accent: C.stGoldPill,
  wet: C.stWet,
  puddle: C.stPuddle,
  sweat: null,
  solid: C.stFigure,
  glow: { warm: C.stWarmGlow, cold: C.stColdGlow, gold: C.stGoldGlow, fire: `rgba(${C.stRed},0.8)` },
  cones: { red: C.stRed, gold: C.stGold, white: C.stWhite },
  shadow: C.stLine,
  goldFill: `url(#${GOLD_ID})`,
  goldTop: C.stGoldTop,
  goldBottom: C.stGoldBottom,
  goldSolid: `rgb(${C.stGold})`,
  goldDeep: C.stGoldDeep,
  ribs: C.stGoldDeep,
  smallGold: `url(#${GOLD_ID})`,
  windowWords: C.stOnGold,
  onGold: C.stOnGold,
  redEdge: C.stRedPill,
  redWords: C.stRedWords,
  onRed: C.stWords,
  goldEdge: C.stGoldPill,
  goldWords: C.stGoldWords,
  pillBack: C.stPillBack,
  tick: C.stTick,
  cloud: C.stCloud,
  cloudEdge: C.stCloudEdge,
  flash: C.stFlash,
  flashSky: C.stFlashSky,
  bolt: C.stWords,
  rain: C.stRain,
  dust: C.stDust,
  paper: C.stPaper,
  paperLine: C.stPaperLine,
  paperEdge: null,
  shopLight: C.stShopLight,
  ribbon: C.stDark,
  ringBand: C.stFigure,
  edge: null,
  blanket: C.blanket,
  box: C.stBox,
  screen: C.stDark,
  flame: [C.stRedPill, C.stGoldBottom, C.stGoldTop],
  subBack: C.stSubBack,
  subWords: C.white,
  subNow: C.stGoldTop,
  contact: C.stContact,
  contactBack: C.stContactBack,
  contactEdge: `rgba(${C.stGold},0.5)`,
};

/**
 * the white look, in the mockup's spirit: black ink on off-white; the danger red and the accent carry what the dark
 * stage's red and gold lights said; gold surfaces flat accent with black edges and white words; the soaked figure keeps
 * its ink and sweats; rain grey lines; the subtitle dark on white
 */
const white: StagePalette = {
  look: "white",
  ground: C.stwGround,
  words: C.stwInk,
  ink: C.stwInk,
  soft: C.stwSoft,
  accent: C.stwAccent,
  wet: C.stwInk,
  puddle: C.stwSoft,
  sweat: C.stwInk,
  solid: C.stwSoft,
  glow: null,
  cones: null,
  shadow: C.stwSoft,
  goldFill: C.stwAccent,
  goldTop: C.stwAccent,
  goldBottom: C.stwAccent,
  goldSolid: C.stwAccent,
  goldDeep: C.stwInk,
  ribs: C.stwRib,
  smallGold: C.stwAccentDeep,
  windowWords: C.stwInk,
  onGold: C.stwPaper,
  redEdge: C.stwRed,
  redWords: C.stwRed,
  onRed: C.stwPaper,
  goldEdge: C.stwAccent,
  goldWords: C.stwAccentDeep,
  pillBack: C.stwPillBack,
  tick: C.stwTick,
  cloud: C.stwSoft,
  cloudEdge: C.stwInk,
  flash: C.stwPaper,
  flashSky: C.stwFlashSky,
  bolt: C.stwAccent,
  rain: C.stwRain,
  dust: null,
  paper: C.stwPaper,
  paperLine: C.stwInk,
  paperEdge: C.stwInk,
  shopLight: C.stwAccentRgb,
  ribbon: C.stwPaper,
  ringBand: null,
  edge: C.stwInk,
  blanket: C.stwBlanket,
  box: C.stBox,
  screen: C.stwPaper,
  flame: [C.stwRed, C.stwAccent, C.stwAccentPale],
  subBack: C.stwSub,
  subWords: C.white,
  subNow: C.stwAccent,
  contact: C.stwContact,
  contactBack: C.stwPillBack,
  contactEdge: C.stwAccent,
};

const reflection: StagePalette = {
  ...dark,
  ...STAGE_LOOK_COLORS.reflection,
  look: "reflection",
  reflectiveFloor: true,
};

const cream: StagePalette = {
  ...white,
  ...STAGE_LOOK_COLORS.cream,
  look: "cream",
};

const cinematic: StagePalette = {
  ...dark,
  ...STAGE_LOOK_COLORS.cinematic,
  look: "cinematic",
};

export const STAGE_PALETTES: Record<StageLook, StagePalette> = { white, dark, reflection, cream, cinematic };

/** A missing look uses the white palette. */
export const stagePalette = (look?: StageLook): StagePalette => STAGE_PALETTES[readStageLook(look)];
