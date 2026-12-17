import type { Theme } from "@/lib/content/poster";

/**
 * The palette a quote card is drawn in.
 *
 * A card is the sales page torn off and handed over, so it has to be the page's colours. There
 * used to be four of these, one per sales theme, because there used to be four sales themes.
 * There is one now, so there is one here.
 *
 * Two slots are named for their job rather than their colour, and the names are kept even
 * though nothing swaps ends any more: `figure` is whatever the premium is set in, and `ink` is
 * the body text. They read correctly whatever a later palette does to them.
 */
export interface CardPalette {
  /** the two ends of the card's background wash */
  ground: string;
  groundDeep: string;
  /** the plan's name, and anything else the eye should reach before the body text */
  accent: string;
  /** the premium itself, and the break-even marker: the loudest thing on the card */
  figure: string;
  /** body text */
  ink: string;
  /** labels, small print, axis numbers */
  mute: string;
  /** the hairline above a section */
  hair: string;
  /** the plainer rule: chart axes, the line above the notes */
  rule: string;
  /** the wash behind the quoted column of the value table */
  glow: string;
  /** every other row of the value table */
  stripe: string;
  /** the value table's gridlines */
  grid: string;
  /** the tint marking the quoted row */
  tint: string;
  /** the three series of the cash-value drawing */
  line: { cash: string; premium: string; cover: string };
  /** the yellow of the highlighter stroke behind the one figure a card wants read first */
  highlighter: string;
  /** the surrender figures once the policy is worth more than was paid in */
  gain: string;
  /** the red pen: the loop drawn round the break-even figure */
  pen: string;
  /** the sand fill behind the premium box, the page's --bot-sand-soft */
  box: string;
}

/**
 * Navy and sand on white — the one palette, taken from the same Bank of Thailand deck the
 * application's own pages are drawn from, so a card and the page it was quoted on are plainly
 * the same business.
 *
 * The ground is flat white rather than a wash. A card travels as an image and is read beside
 * chat bubbles and printed on office paper; a gradient is the first thing to band in a JPEG
 * and the first thing to come out grey on a laser printer.
 *
 * Two values are the card's own rather than the page's, and both are here because a card is a
 * picture the reader cannot zoom into:
 *
 * `mute` is darker than the page's muted ink. This drawing fades some cells to 85% — the
 * ceiling row, whose figures sit in a column the age cannot buy but which are real figures all
 * the same — and the page's #5b6472 comes out of that fade at 4.26:1. At this value the faded
 * cells hold 5.1:1 and the difference at full strength is invisible.
 *
 * `accent` is the olive rather than the deck's display olive, for the same reason: a plan name
 * on a card is set small.
 */
export const CARD_PALETTE: CardPalette = {
  ground: "#ffffff",
  groundDeep: "#ffffff",
  /* the plan's name — the deck's second headline line, which is the olive one */
  accent: "#736c42",
  /* the premium — the deck answers its own question in navy, and so does this */
  figure: "#022162",
  ink: "#15181d",
  mute: "#4d5563",
  hair: "#c3c6cd",
  rule: "#7d8490",
  /* the sand wash, which is the deck's one way of saying "this is the block you came for" */
  glow: "rgba(198,188,153,0.28)",
  stripe: "rgba(2,33,98,0.035)",
  grid: "#c3c6cd",
  tint: "rgba(198,188,153,0.35)",
  /* The deck ranks its series navy, grey, sand, every time: the answer leads and the two
     supporting quantities follow it in that order. */
  line: { cash: "#022162", premium: "#7f7f7f", cover: "#c6bc99" },
  /* the one colour on the card that is not the deck's: it has to look like a pen */
  highlighter: "#ffe14d",
  /* 5:1 on white */
  gain: "#15803d",
  pen: "#d62828",
  box: "#e7e3d4",
};

/**
 * The face beside "ชาย 35 ปี" / "หญิง 35 ปี" on every card (owner, 2026-10-09): a cartoon
 * man in blue, a cartoon woman in pink. `ground` fills the round badge, `ring` edges it and
 * dresses the shoulders.
 */
export const FACE_THEME = {
  M: { ground: "#dcebfb", ring: "#3b82c4" },
  F: { ground: "#fce4ef", ring: "#e0679a" },
} as const;

/**
 * The colours of the little people on a chat's value table (src/app/api/card/chart-figures.tsx).
 *
 * A cartoon is not drawn in the card's palette — skin, hair and a pair of trousers have no slot
 * in it — so these are its own, held here for the same reason as the rest: a drawing cannot
 * read a CSS variable. The navy, sand, olive and yellow on them are the palette's.
 */
export const FIGURE_COLORS = {
  skin: "#f3d2b3",
  hair: "#15181d",
  blush: "#f4a6a0",
  grey: "#9aa0ab",
  silver: "#eceef2",
  white: "#ffffff",
  edge: "#c3c6cd",
  suit: "#1f2b4d",
  denim: "#3b4f86",
  slacks: "#4d5563",
  trousers: "#5a5f6b",
  heel: "#7d3b4a",
  lips: "#b23a48",
} as const;

/**
 * The palette to draw this card in.
 *
 * A function rather than the constant itself, because this used to choose by plan code and
 * could again — a plan sold under a second brand would come back through here, and every
 * caller already asks rather than reaching for a value.
 */
export function cardPaletteFor(): CardPalette {
  return CARD_PALETTE;
}

/**
 * A short fingerprint of a card's palette and drawing revision, written into every card link.
 *
 * A card is cached by its address — an hour in the browser, a day at the edge — and the
 * palette is not part of the address, so re-colouring a plan leaves every card already
 * fetched serving the old colours until its cache expires. An agent who sent a quote
 * yesterday would keep getting yesterday's palette for a day after the change went out.
 *
 * Deriving the palette part from the colours keeps it current whenever the palette changes;
 * DRAWING_REVISION is bumped when the card's contents or layout change. The route
 * ignores the parameter: it is an address, not an instruction, and a card asked for under
 * any `v` is drawn in the palette the plan is currently sold under.
 *
 * It covers the colours only, which is what it is named for. Changing the drawing's *shape* —
 * a band's height, a new row — still serves stale pictures for up to a day.
 */
export function cardPaletteVersion(palette: CardPalette): string {
  const canonical = [
    palette.ground, palette.groundDeep, palette.accent, palette.figure, palette.ink,
    palette.mute, palette.hair, palette.rule, palette.glow, palette.stripe,
    palette.grid, palette.tint, palette.line.cash, palette.line.premium, palette.line.cover, palette.box,
  ].join("|");
  // FNV-1a: a few lines, no dependency, and the same answer in the browser and on the server —
  // the link is written in both. Math.imul keeps the multiply in 32 bits.
  let h = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    h ^= canonical.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** the owner's blue pen on the value table, beside the palette's red one (2026-10-11) */
export const BLUE_PEN = "#1f5fbf";

/** บำนาญ 95's filled notes on its yearly table (owner's picture, 2026-11-04), with the words on them */
export const NOTE_BUBBLE = {
  green: { fill: "#0b9f4f", ink: "#ffffff" },
  lime: { fill: "#bdf06c", ink: "#10210f" },
} as const;
/** a line's size against the note's, where a line is set larger */
export const NOTE_BIG = 36 / 32;

/** Bump when a card gains or removes visible content without changing its palette. */
const DRAWING_REVISION = "31";

/** The fingerprint of the palette and layout this card will be drawn in. */
export function cardVersionFor(): string {
  return `${cardPaletteVersion(cardPaletteFor())}-${DRAWING_REVISION}`;
}

/**
 * The content posters' themes (src/lib/content/poster.ts), drawn by the same library as the
 * quote card and so held here for the same reason: a drawing cannot read a CSS variable.
 * The first three are --bot-* tokens from globals.css; the other seventeen are the ad tones
 * the owner picked on 2026-09-24, for posters only. tests/content/poster-themes.test.ts
 * holds every theme's words to a readable contrast on both ends of its ground.
 */
export interface PosterColors {
  from: string;
  to: string;
  headline: string;
  sub: string;
  footer: string;
  badgeBg: string;
  badgeInk: string;
  /**
   * The wash laid over a poster's photograph on the side its words sit, as "r, g, b" —
   * Maryjane's scrim (poster-render.tsx), tinted to the theme: light words need the photo
   * darkened, dark words need it lightened. Null lays nothing over the photo (ภาพล้วน).
   */
  scrim: string | null;
  /** a shadow under the words, for a theme that has no wash to read them against */
  textShadow?: string;
}

export const POSTER_THEMES: Record<Theme, PosterColors> = {
  // --bot-navy → --bot-navy-deep, white words, sand accents
  navy: { from: "#022162", to: "#01143d", headline: "#ffffff", sub: "#dde3f0", footer: "#c6bc99", badgeBg: "#c6bc99", badgeInk: "#01143d", scrim: "1, 20, 61" },
  // --bot-sand-soft → --bot-sand, navy words
  sand: { from: "#e7e3d4", to: "#c6bc99", headline: "#022162", sub: "#15181d", footer: "#5f5436", badgeBg: "#022162", badgeInk: "#ffffff", scrim: "231, 227, 212" },
  // --bot-surface → --bot-band, navy words
  white: { from: "#ffffff", to: "#f2f2f2", headline: "#022162", sub: "#5b6472", footer: "#5f5436", badgeBg: "#022162", badgeInk: "#ffffff", scrim: "255, 255, 255" },
  noir: { from: "#1a1a1a", to: "#050505", headline: "#ffffff", sub: "#e5e5e5", footer: "#d4af37", badgeBg: "#d4af37", badgeInk: "#1a1a1a", scrim: "5, 5, 5" },
  champagne: { from: "#f7ecd0", to: "#e6c77a", headline: "#3b2a08", sub: "#5c4412", footer: "#5c4412", badgeBg: "#3b2a08", badgeInk: "#f7ecd0", scrim: "247, 236, 208" },
  emerald: { from: "#0f5132", to: "#0a3622", headline: "#ffffff", sub: "#d1f0e0", footer: "#f2c94c", badgeBg: "#f2c94c", badgeInk: "#0a3622", scrim: "10, 54, 34" },
  mint: { from: "#e6f7f0", to: "#b8ead6", headline: "#0b4d3b", sub: "#1f5f4c", footer: "#1f5f4c", badgeBg: "#0b4d3b", badgeInk: "#ffffff", scrim: "230, 247, 240" },
  sky: { from: "#e8f3ff", to: "#bcdcff", headline: "#0b3d91", sub: "#1e3a5f", footer: "#1e3a5f", badgeBg: "#0b3d91", badgeInk: "#ffffff", scrim: "232, 243, 255" },
  royal: { from: "#1d4ed8", to: "#1e3a8a", headline: "#ffffff", sub: "#dbeafe", footer: "#fbbf24", badgeBg: "#fbbf24", badgeInk: "#1e3a8a", scrim: "30, 58, 138" },
  violet: { from: "#4c1d95", to: "#2e1065", headline: "#ffffff", sub: "#ede9fe", footer: "#f5d0fe", badgeBg: "#f5d0fe", badgeInk: "#2e1065", scrim: "46, 16, 101" },
  lavender: { from: "#f3e8ff", to: "#ddd6fe", headline: "#4c1d95", sub: "#5b3a8c", footer: "#5b3a8c", badgeBg: "#4c1d95", badgeInk: "#ffffff", scrim: "243, 232, 255" },
  blush: { from: "#fde8ef", to: "#f9c5d5", headline: "#831843", sub: "#9d2a57", footer: "#9d2a57", badgeBg: "#831843", badgeInk: "#ffffff", scrim: "253, 232, 239" },
  red: { from: "#c81e1e", to: "#7f1d1d", headline: "#ffffff", sub: "#fee2e2", footer: "#fde047", badgeBg: "#fde047", badgeInk: "#7f1d1d", scrim: "127, 29, 29" },
  orange: { from: "#c2410c", to: "#9a3412", headline: "#ffffff", sub: "#ffedd5", footer: "#ffedd5", badgeBg: "#1f2937", badgeInk: "#ffffff", scrim: "154, 52, 18" },
  peach: { from: "#ffe4d6", to: "#ffc4a8", headline: "#7c2d12", sub: "#8a3b1c", footer: "#8a3b1c", badgeBg: "#7c2d12", badgeInk: "#ffffff", scrim: "255, 228, 214" },
  sunny: { from: "#fde68a", to: "#facc15", headline: "#1f2937", sub: "#374151", footer: "#374151", badgeBg: "#1f2937", badgeInk: "#fde68a", scrim: "253, 230, 138" },
  teal: { from: "#0f766e", to: "#134e4a", headline: "#ffffff", sub: "#ccfbf1", footer: "#fde68a", badgeBg: "#fde68a", badgeInk: "#134e4a", scrim: "19, 78, 74" },
  terracotta: { from: "#a3542f", to: "#6b2f1a", headline: "#ffffff", sub: "#f5e6c8", footer: "#f5e6c8", badgeBg: "#f5e6c8", badgeInk: "#6b2f1a", scrim: "107, 47, 26" },
  charcoal: { from: "#374151", to: "#111827", headline: "#ffffff", sub: "#e5e7eb", footer: "#93c5fd", badgeBg: "#93c5fd", badgeInk: "#111827", scrim: "17, 24, 39" },
  cream: { from: "#fffaf0", to: "#f5ecd9", headline: "#3f3f46", sub: "#52525b", footer: "#92400e", badgeBg: "#92400e", badgeInk: "#ffffff", scrim: "255, 250, 240" },
  // ภาพล้วน: white words on the photograph itself, held up by a shadow; a plain dark ground
  // until a photograph is drawn
  photo: {
    from: "#2b2b2b", to: "#111111", headline: "#ffffff", sub: "#f5f5f5", footer: "#ffffff", badgeBg: "#111111", badgeInk: "#ffffff",
    scrim: null, textShadow: "0 2px 14px rgba(0, 0, 0, 0.75), 0 1px 3px rgba(0, 0, 0, 0.9)",
  },
};

export function posterScrim(theme: Theme, layout: "top" | "center" | "bottom"): string {
  const c = POSTER_THEMES[theme].scrim;
  if (c === null) return "none";
  const a = (alpha: number) => `rgba(${c}, ${alpha})`;
  if (layout === "center") return `linear-gradient(180deg, ${a(0.25)} 0%, ${a(0.8)} 50%, ${a(0.25)} 100%)`;
  const toward = layout === "top" ? "180deg" : "0deg";
  return `linear-gradient(${toward}, ${a(0.85)} 0%, ${a(0.55)} 40%, ${a(0.05)} 100%)`;
}

/** The words laid on a clip, drawn at a fixed width like the posters; the "page" style takes POSTER_THEMES instead. */
export interface ClipStyleColors {
  boxBg: string | null;
  color: string;
  stroke: string | null;
  hookTopBg: string;
  hookTopInk: string;
  hookMainBg: string;
  hookMainInk: string;
}
export const CLIP_STYLE_COLORS: Record<"box" | "outline" | "yellow", ClipStyleColors> = {
  box: { boxBg: "rgba(0,0,0,0.62)", color: "#ffffff", stroke: null, hookTopBg: "#facc15", hookTopInk: "#111111", hookMainBg: "rgba(17,24,39,0.88)", hookMainInk: "#ffffff" },
  outline: { boxBg: null, color: "#ffffff", stroke: "6px #000000", hookTopBg: "#ffffff", hookTopInk: "#111111", hookMainBg: "rgba(0,0,0,0)", hookMainInk: "#ffffff" },
  yellow: { boxBg: "#facc15", color: "#111111", stroke: null, hookTopBg: "#111111", hookTopInk: "#facc15", hookMainBg: "#facc15", hookMainInk: "#111111" },
};

/**
 * The วิดีโอนำเสนอ clip's own colours (owner, 2026-10-11), beside the card palette it is drawn in:
 * the white of its ground and subtitle words, the yellow of the word being said, the paler navy
 * of the cover's second bar and the wash behind an agent with no photo.
 */
export const QUOTE_VIDEO_COLORS = {
  paper: "#ffffff",
  spoken: "#ffe14d",
  barAfter: "#4c6fbf",
  noPhoto: "#e9edf6",
  /* the Motion Graphic style (owner, 2026-10-11): a navy world, gold figures, sky shapes */
  motionNavy: "#022162",
  motionGold: "#ffd23f",
  motionSky: "#4c7fd6",
  motionRed: "#e5484d",
  motionGreen: "#1f9d55",
  /* the pen notes on the Motion chart (owner, 2026-10-13): the card's red and blue, lifted to read on navy */
  motionPen: "#ff6b6b",
  motionBluePen: "#8cc4ff",
  coinSide: "#e8b923",
  coinTop: "#ffe680",
  /* แบบปกติ's life road (owner, 2026-12-17): the empty track, and the years the plan pays out in gold */
  roadTrack: "#e3e6ee",
  roadGive: "#e0a800",
} as const;

/**
 * วิดีโอนำเสนอ's แอนิเมชันแบบใหม่ (owner, 2026-12-17: "ใช้แนวนี้ต่อ", "ปรับใช้ทุกประกันได้เลยไหมครับ"; quote-video/stick.tsx):
 * a black stage under a spotlight, the figure and the words in warm white, one gold for what the plan gives
 */
export const STICK_COLORS = {
  ink: "#F3EFE6",
  gold: "#F4B740",
  goldDeep: "#7a5512",
  onGold: "#1a1408",
  dim: "#3A3D45",
  mute: "#8C8F98",
  soft: "#C9C6BE",
  faint: "#5d6068",
  stageTop: "#15171C",
  stageEdge: "#040506",
  black: "#000000",
  cone: "#fff5e0",
  pool: "#fff2d6",
} as const;

/** iHealthy Ultra's plan colours (the company's sheet, as /ihealthy-ultra's theme.css has them), for วิดีโอเทียบ 4 แผน */
export const IHEALTHY_PLAN_HUES = {
  SMART: "#3D6B5B",
  BRONZE: "#7B3C46",
  SILVER: "#5B5F63",
  GOLD: "#7E6520",
} as const;

/**
 * คลิปเล่าเรื่อง's palette (owner, 2026-10-15, mockup https://claude.ai/artifact/FmDZmdTf6Mwgb2Dza8hQtM):
 * the paper the cartoon faces were brought to (public/story/faces), the pen's ink and red ring,
 * the coins, a note's paper, the agent's navy button, and the subtitle's spoken word.
 */
export const STORY_CLIP_COLORS = {
  paper: "#ece8df",
  ink: "#22252b",
  red: "#c2412d",
  coin: "#d6a63a",
  navy: "#022162",
  note: "#fbf8f0",
  jar: "#f6f2e9",
  white: "#ffffff",
  spoken: "#f2c75c",
  /* ความรู้ประกัน 1 นาที: the fact's stamp and a promise kept, and a belief's struck-out words */
  green: "#2f7d4f",
  struck: "#8b8c90",
  /* อินโฟกราฟิก (story-info-motion.tsx): a tick on the navy, and a recap card's small line */
  infoTick: "#5fe39a",
  infoMute: "#4a5265",
  /* the phone around the form's preview */
  bezel: "#111317",
  /* หลังการขาย: the birthday cake's icing, and a Songkran bowl of water */
  cake: "#f3c9c0",
  water: "#cfe3ea",
  waterInk: "#3b7ea1",
  /* ชุดประกันสุขภาพ (story-knowledge-motion.tsx): the hospital bed's blanket */
  blanket: "#9cc3df",
  /* สต็อปโมชันกระดาษ (story-motion.tsx paper): the wooden table and its grain, the kraft sheet pinned to it,
     the white edge and the shadow of a cut piece, and the coloured tiles a title's words sit on */
  wood: "#6e4a30",
  woodGrain: "#5a3b25",
  kraft: "#dcc7a3",
  cutEdge: "#ffffff",
  cutShadow: "rgba(42,26,14,0.45)",
  tiles: ["#f2c75c", "#9fc5b8", "#e9a48f", "#b9a6d6", "#f3e3b1"],
  /* its people (owner chose ค, 2026-11-12): whole figures of bright cut paper, a shirt and trousers by who they are */
  paperShirts: ["#e4572e", "#f2b632", "#3fa7a3", "#5b8def", "#e77fa6", "#7bb661", "#9b6fd0", "#f08a4b"],
  paperPants: ["#2f3a5f", "#5a4636", "#3d5a4c", "#6b4a7a", "#39424e"],
  paperChair: "#b08a5e",
  /* ฉากกระดาษใต้แสงอุ่น (story-motion.tsx storyBackground): the lamp's glow on the backdrop, the dark toward the
     edges and the foot of the stage, the lamp's shade, cord and bulb */
  warmGlow: "rgba(255,244,214,0.95)",
  warmGlowFar: "rgba(255,244,214,0)",
  warmShade: "rgba(74,52,30,0.42)",
  warmShadeFar: "rgba(74,52,30,0)",
  lampShade: "#f2c75c",
  lampCord: "#3d3a38",
  lampBulb: "#fff6dc",
  /* ปากกาพล็อตเตอร์ (story-info-motion.tsx): the sheet, the one pen's ink and its soft and faint, the line being
     spoken, and the machine: its rail, the carriage, the pen's blue barrel */
  plotPaper: "#f3efe4",
  plotInk: "#1f2126",
  plotSoft: "rgba(31,33,38,0.74)",
  plotDim: "rgba(31,33,38,0.4)",
  plotOn: "rgba(194,65,45,0.08)",
  plotRail: "#b9bcc2",
  plotRailEdge: "#6d7077",
  plotHead: "#2b2d33",
  plotPen: "#1d4fb8",
  /* ไวต์บอร์ด (owner, 2026-11-14, spec 2026-11-14-story-looks-board-neon-blueprint): the pale wall, the board's grey
     frame and its white face, the dark ink, the blue and red markers, the tick's green, muted words, the subtitle's
     band (the ink) and the footer */
  boardWall: "#cfd6df",
  boardFrame: "#9aa6b5",
  boardBoard: "#fbfcfd",
  boardInk: "#1d2b44",
  boardBlue: "#2f7de1",
  boardRed: "#d64545",
  boardGreen: "#2e9d5b",
  boardMuted: "#5a6580",
  boardSub: "#1d2b44",
  boardFooter: "#4b5668",
  /** the shine of the light on the board's face, top right (the mockup's sketch) */
  boardShine: "#e9edf2",
  /* นีออน: the dark violet ground from its centre to its edges, lavender for plain words, the cyan and pink tubes,
     neon red for bad news, the tick's green, muted words, the subtitle's band and the footer */
  neonCentre: "#1c1236",
  neonEdge: "#07060f",
  neonInk: "#c9c3e6",
  neonCyan: "#33f0ff",
  neonPink: "#ff4fd8",
  neonRed: "#ff4f6d",
  neonGreen: "#5dff9b",
  neonMuted: "#8f86b8",
  neonSub: "#1a1230",
  neonFooter: "#6f6699",
  /** the faint horizontal lines low down on the ground */
  neonLine: "#2a1f4d",
  /* บลูพริ้นท์: the blueprint blue, its fine and coarse grid, the white ink, the light cyan of a heading and a tick,
     amber for the agent's share, muted words (the footer's too) and the subtitle's band */
  bpGround: "#1f5aa6",
  bpGridFine: "#3c78c4",
  bpGridCoarse: "#4f8ad3",
  bpInk: "#eaf3ff",
  bpCyan: "#9fd0ff",
  bpAmber: "#ffd27a",
  bpMuted: "#a9c8ee",
  bpSub: "#0f3d78",
  /* โมชันกราฟิก (owner, 2026-11-26, prompt-story design "motion"): navy ground and gradient, cream card, gold, coral, teal, ink, grey, the quieter words, the subtitle's scrim */
  mgNavy: "#06235f",
  mgNavy2: "#0d3a8c",
  mgCream: "#fbf6ec",
  mgDot: "rgba(6,35,95,0.09)",
  mgGold: "#f2c75c",
  mgCoral: "#e4572e",
  mgRed: "#c2412d",
  mgTeal: "#2f9c97",
  mgInk: "#1d2433",
  mgGrey: "#e6dfd2",
  mgMute: "#8a8f9c",
  mgScrim: "rgba(6,14,36,0.78)",
  mgFoot: "rgba(255,255,255,0.55)",
  /* การ์ตูนลายเส้น (story-motion.tsx line): its clean ground, the smudge a figure stands on, the word being spoken */
  lineGround: "#fbfaf6",
  lineSmudge: "#e3e1da",
  lineSpoken: "#f7d23e",
  /* the paper doll (lib/story/paper-doll.tsx): its skin, its face's ink, its cheeks, its shoes, a coin in its hand, and the dashes of someone gone */
  dollSkin: "#f6d7c3",
  dollInk: "#2a2420",
  dollBlush: "#f0a3a0",
  dollShoe: "#3a3531",
  dollCoin: "#e2b24a",
  dollGone: "#8b8c90",
  /* ละครตัวเส้น (owner, 2026-11-29, prompt-story design "stage", mockup v2): the near-black stage; the red, gold and white
     spotlights as rgb triples (a cone fades them down); the gold words' gradient; the stick figure, dry and soaked;
     the red pill and its words, the gold pill and its words; the storm cloud and its edge; the rain; the divider
     between two stages; a tick; the agent's name and LINE */
  stGround: "#05070b",
  stRed: "214,54,46",
  stGold: "240,176,40",
  stWhite: "235,235,240",
  stGoldTop: "#ffd36b",
  stGoldBottom: "#e79b16",
  stFigure: "#f4efe2",
  stWet: "#96c4f5",
  stRedPill: "#e0574c",
  stRedWords: "#ffb4ab",
  stGoldPill: "#e5aa2e",
  stGoldWords: "#ffe2a3",
  stCloud: "#2b3343",
  stCloudEdge: "#5a6680",
  stRain: "rgba(210,220,235,0.5)",
  stLine: "#7d8696",
  stTick: "#6fd39d",
  stContact: "#e8d6a8",
  /* the mockup's in-between shades the dark look draws with (stage/palette.ts): plain words on the dark, a soaked
     figure's puddle, the cloud in its own lightning, an umbrella's ribs and a gold edge, words on gold, a bill's paper
     and its printed lines, a dark window or ribbon */
  stWords: "#f2f4f8",
  stPuddle: "#5d7ea8",
  stFlash: "#55617a",
  stGoldDeep: "#c98a12",
  stOnGold: "#3a2600",
  stPaper: "#e9e4d6",
  stPaperLine: "#9a927f",
  stDark: "#0d1118",
  /* round 1's see-through shades and light triples (were pieces.tsx STAGE_INK; stage/palette.ts dark): the warm, cold
     and gold glows, under a pill, the sky in lightning, a dust mote's and a shop window's light as rgb triples, the
     subtitle's faint pill and the name pill's back */
  stWarmGlow: "rgba(255,240,210,0.7)",
  stColdGlow: "rgba(140,180,230,0.7)",
  stGoldGlow: "rgba(242,181,58,0.6)",
  stPillBack: "rgba(0,0,0,0.35)",
  stFlashSky: "rgba(200,215,240,0.35)",
  stDust: "255,238,212",
  stShopLight: "255,214,120",
  stSubBack: "rgba(255,255,255,0.08)",
  stContactBack: "rgba(255,255,255,0.06)",
  /* ละครตัวเส้น's white look (owner, 2026-11-30, round 2 "Minimalist Stickman", stage/palette.ts): the off-white
     ground, the black ink, the soft line, the one orange-gold accent and its deep shade for small words on white
     (and its pale one, a flame's heart); the red that says danger; white paper; a tick; a blanket; the agent's
     name; the rain's grey lines, the subtitle's dark pill, the name pill's back and a storm's flash on white */
  stwGround: "#f7f6f2",
  stwInk: "#1c1c1c",
  stwSoft: "#d8d4ca",
  stwAccent: "#e8892b",
  stwAccentDeep: "#a95a16",
  stwAccentPale: "#f6c890",
  stwRed: "#c8463c",
  stwPaper: "#ffffff",
  stwTick: "#2f8f5b",
  stwBlanket: "#cfe0ef",
  stwContact: "#6b5a3a",
  stwRain: "rgba(28,28,28,0.3)",
  stwSub: "rgba(28,28,28,0.82)",
  stwPillBack: "rgba(255,255,255,0.85)",
  stwFlashSky: "rgba(232,137,43,0.12)",
  /* the accent as an rgb triple (a lit shop window), and an umbrella's soft ribs */
  stwAccentRgb: "232,137,43",
  stwRib: "#f3b06c",
  /* ละครตัวเส้น round 2's props (stage/sets.tsx): a parcel's cardboard, the same in both looks (the storyboard mockup's) */
  stBox: "#d8a465",
} as const;

const CINEMATIC_COLORS = {
  ground: "#121b29",
  skyGlow: "#42536a",
  words: "#f1f5ff",
  goldTop: "#ffe4ad",
  goldBottom: "#efa450",
} as const;

/** Colors for the reference-inspired stages, shared by previews and video renders. */
export const STAGE_LOOK_COLORS = {
  reflection: {
    ground: "#080807",
    backdrop: "radial-gradient(ellipse at 50% 64%, #211a14 0%, #080807 66%)",
    words: "#f7f1e7",
    ink: "#fff6e8",
    soft: "#63564b",
    accent: "#ffb052",
    glow: { warm: "rgba(255,228,186,0.54)", cold: STORY_CLIP_COLORS.stColdGlow, gold: "rgba(255,174,78,0.63)", fire: `rgba(${STORY_CLIP_COLORS.stRed},0.8)` },
    cones: { red: "237,86,59", gold: "255,176,82", white: "237,223,199" },
    goldTop: "#ffe2a6",
    goldBottom: "#f29947",
    goldSolid: "#ffb052",
    goldDeep: "#ae5b27",
    goldEdge: "#ffb052",
    goldWords: "#ffe2a6",
    rain: "rgba(181,199,219,0.35)",
    subBack: "rgba(255,244,218,0.09)",
    subNow: "#ffe2a6",
    contact: "#e8d1ab",
    contactEdge: "rgba(255,176,82,0.55)",
  },
  cream: {
    ground: "#efe5ce",
    backdrop: "radial-gradient(ellipse at 47% 34%, #f9f2df 8%, #eee2c7 67%, #d6c3a3 100%)",
    words: "#302820",
    ink: "#302820",
    wet: "#302820",
    sweat: "#685040",
    soft: "#b8a487",
    shadow: "#c9b89d",
    solid: "#e2d2b8",
    puddle: "#9eb8bb",
    accent: "#a15321",
    goldFill: "#8a4c21",
    goldTop: "#8a4c21",
    goldBottom: "#e6bb7d",
    goldSolid: "#e6bb7d",
    goldDeep: "#674429",
    ribs: "#bd8b51",
    smallGold: "#804420",
    windowWords: "#302820",
    onGold: "#302820",
    redEdge: "#9b3f2d",
    redWords: "#9b3f2d",
    onRed: "#fff4df",
    goldEdge: "#ad703e",
    goldWords: "#804420",
    pillBack: "rgba(255,248,229,0.9)",
    tick: "#397363",
    cloud: "#c4beb0",
    cloudEdge: "#685040",
    paper: "#fff4df",
    paperLine: "#685040",
    paperEdge: "#685040",
    blanket: "#a7c2c3",
    box: "#c49a68",
    rain: "rgba(65,96,103,0.35)",
    subBack: "#382b22",
    subNow: "#f4c681",
    contact: "#594332",
    contactBack: "rgba(255,248,229,0.9)",
    contactEdge: "#ad703e",
  },
  cinematic: {
    ground: CINEMATIC_COLORS.ground,
    backdrop: `radial-gradient(ellipse at 50% 62%, ${CINEMATIC_COLORS.skyGlow} 0%, #27374e 45%, #101925 100%)`,
    depth: {
      floorFar: "#495266",
      floorNear: "#142031",
      haze: "#b2cce9",
      castShadow: "#081019",
      figureShade: "#68788e",
      setFront: "#414e62",
      setSide: "#263244",
      setTop: "#78869b",
    },
    words: CINEMATIC_COLORS.words,
    ink: "#eee0c9",
    soft: "#8e9eb2",
    wet: "#adcce5",
    accent: "#edac55",
    glow: null,
    dust: null,
    cones: { red: "239,136,97", gold: "255,186,100", white: "235,216,185" },
    goldTop: CINEMATIC_COLORS.goldTop,
    goldBottom: CINEMATIC_COLORS.goldBottom,
    goldSolid: "#d49145",
    goldDeep: "#805326",
    ribs: "#805326",
    redEdge: "#d37162",
    redWords: "#ffbbb0",
    goldEdge: "#edac55",
    goldWords: "#ffe0a6",
    subBack: "rgba(10,18,30,0.85)",
    subNow: "#ffd898",
    contact: "#e5e8f3",
    contactBack: "rgba(10,18,30,0.72)",
    contactEdge: "#8899b3",
  },
} as const;

/**
 * วิดีโอนำเสนอ's themes (owner, 2026-10-17; src/lib/quote-video/themes.tsx repaints the navy drawing
 * in these). What each colour does: ink on the ground, accent for the figures and lines drawn, fill
 * a pill and onFill its words, card a white card and onCard its words, the subtitle's band and words.
 */
export interface VideoThemePalette {
  /** words on the ground, and the rgb its faint lines and muted words are made from */
  ink: string; inkRgb: string;
  /** the gold of the figures and the lines drawn */
  accent: string;
  /** a gold pill or band, and the words on it */
  fill: string; onFill: string;
  /** a white card, and the words on it */
  card: string; onCard: string; onCardRgb: string;
  second: string; red: string; green: string; pen: string; bluePen: string;
  /** Darker status fills when those colors sit behind light text. */
  statusFill?: { red: string; green: string };
  /** the subtitle's band, its words and the word being said */
  subBg: string; subInk: string; subRgb: string; subAccent: string;
  /** the face every word is set in: Plex unless the theme has its own (renderPng loads it) */
  font?: "Mali" | "Sriracha";
  /** the ground under the drawing: a colour and its soft round shapes */
  ground: string; shapes: { color: string; opacity: number }[];
  /** a paper picture as the ground instead of the colour and shapes (public/collage, themes.tsx) */
  texture?: "paper-light";
  /** ไวท์บอร์ด: each piece written in left to right behind a marker, in place of its own entrance (motion.tsx El) */
  marker?: true;
  /** กระจกใส: white cards and the subtitle frosted over the ground, one big glass panel behind each scene (themes.tsx) */
  glass?: true;
  /** โน้ตแปะ: the white cards as paper notes in these colours in turn, tilted and taped (themes.tsx) */
  notes?: string[];
  /** a squared pad under the ground: the grid line's colour and the square's side at 1920 high */
  grid?: { line: string; step: number };
  /** the ground's round shapes as soft light rather than flat discs, over a sky running from top to foot */
  glow?: { top: string; foot: string };
  /** the squared pad's lighter middle and darker edge */
  pad?: { middle: string; edge: string };
}

export const VIDEO_THEME_COLORS = {
  cinematic: {
    ink: CINEMATIC_COLORS.words, inkRgb: "241,245,255", accent: CINEMATIC_COLORS.goldTop, fill: "#eeb166", onFill: "#22202a",
    card: "#f5f1e8", onCard: "#172436", onCardRgb: "23,36,54", second: "#a9c8e9", red: "#ffb9aa", green: "#9fe2c3", pen: "#9f3e2e", bluePen: "#315883",
    statusFill: { red: "#883d35", green: "#225a4b" },
    subBg: "rgba(10,18,30,0.88)", subInk: CINEMATIC_COLORS.words, subRgb: "241,245,255", subAccent: CINEMATIC_COLORS.goldTop,
    ground: CINEMATIC_COLORS.ground, shapes: [],
  },
  paper: {
    ink: "#22252b", inkRgb: "34,37,43", accent: "#c2412d", fill: "#f2c75c", onFill: "#22252b",
    card: "#fbf8f0", onCard: "#22252b", onCardRgb: "34,37,43", second: "#d6a63a", red: "#c2412d", green: "#2f7d4f", pen: "#c2412d", bluePen: "#2f5fa8",
    subBg: "rgba(251,248,240,0.94)", subInk: "#22252b", subRgb: "34,37,43", subAccent: "#c2412d",
    font: "Mali", ground: "#ece8df", shapes: [{ color: "#e3ddd0", opacity: 0.8 }, { color: "#f3efe6", opacity: 0.8 }, { color: "#e3ddd0", opacity: 0.6 }, { color: "#f3efe6", opacity: 0.7 }],
    // the crumpled paper (owner chose ค, 2026-10-17)
    texture: "paper-light",
  },
  // ไวท์บอร์ด (owner, 2026-10-20): black and navy marker on a white board, the red pen for what to remember
  board: {
    ink: "#1a1a1a", inkRgb: "26,26,26", accent: "#022162", fill: "#fde68a", onFill: "#1a1a1a",
    card: "#ffffff", onCard: "#1a1a1a", onCardRgb: "26,26,26", second: "#7aa0d8", red: "#c2412d", green: "#2f7d4f", pen: "#c2412d", bluePen: "#022162",
    subBg: "rgba(26,26,26,0.85)", subInk: "#ffffff", subRgb: "255,255,255", subAccent: "#fde68a",
    font: "Sriracha", ground: "#fbfbf8", shapes: [{ color: "#f1f2ee", opacity: 0.8 }, { color: "#ffffff", opacity: 0.9 }, { color: "#eef0ec", opacity: 0.6 }, { color: "#f6f7f3", opacity: 0.8 }],
    marker: true,
  },
  // กระจกใส (owner chose ข first, 2026-10-23; HyperFrames sample): frosted cards on a night-blue ground lit
  // from behind in blue, teal and violet; gold for money, mint for what comes back
  glass: {
    ink: "#ffffff", inkRgb: "255,255,255", accent: "#ffd36b", fill: "#ffd36b", onFill: "#1a1405",
    card: "rgba(255,255,255,0.13)", onCard: "#ffffff", onCardRgb: "255,255,255", second: "#9fc3ff", red: "#ff8a80", green: "#7df2c4", pen: "#ff8a80", bluePen: "#9fc3ff",
    subBg: "rgba(10,16,40,0.5)", subInk: "#ffffff", subRgb: "255,255,255", subAccent: "#ffd36b",
    ground: "#070d24", shapes: [{ color: "#4078ff", opacity: 0.85 }, { color: "#00d2b4", opacity: 0.6 }, { color: "#be5aff", opacity: 0.55 }, { color: "#4078ff", opacity: 0.5 }],
    glow: { top: "#0b1a4d", foot: "#120a2e" }, glass: true,
  },
  // โน้ตแปะ (owner chose ก, 2026-10-23; HyperFrames sample): a squared desk pad, paper notes taped on, the marker
  // set of a desk: black for the words, blue for the figures and lines, red for what to remember
  sticky: {
    ink: "#1d1f24", inkRgb: "29,31,36", accent: "#2f6fd1", fill: "#ffe36e", onFill: "#1d1f24",
    card: "#ffe36e", onCard: "#1d1f24", onCardRgb: "29,31,36", second: "#7a8496", red: "#d23a2c", green: "#1f8a55", pen: "#d23a2c", bluePen: "#2f6fd1",
    subBg: "rgba(29,31,36,0.92)", subInk: "#ffffff", subRgb: "255,255,255", subAccent: "#ffe36e",
    font: "Sriracha", ground: "#f7f5ef", shapes: [],
    grid: { line: "rgba(34,52,90,0.08)", step: 72 }, pad: { middle: "#fbfaf6", edge: "#ebe7dc" },
    notes: ["#ffe36e", "#ffb3cf", "#a9eccb", "#b9d7ff"],
  },
} satisfies Record<string, VideoThemePalette>;

/**
 * ธีมเทศกาล (owner, 2026-10-20; quote-video/festival.ts): each festival's colours, the Motion Graphic
 * drawing repainted into them as a theme is (themes.tsx), over its own ground.
 */
const SHAPES = (a: string, b: string) => [{ color: a, opacity: 0.7 }, { color: b, opacity: 0.8 }, { color: a, opacity: 0.5 }, { color: b, opacity: 0.7 }];
export const VIDEO_FESTIVAL_COLORS = {
  // ปีใหม่: the navy night under gold fireworks
  newyear: {
    ink: "#ffffff", inkRgb: "255,255,255", accent: "#f2c75c", fill: "#f2c75c", onFill: "#01143d",
    card: "#ffffff", onCard: "#022162", onCardRgb: "2,33,98", second: "#9fc3ff", red: "#ff8a80", green: "#6ee7a8", pen: "#ff8a80", bluePen: "#9fc3ff",
    subBg: "rgba(0,0,0,0.45)", subInk: "#ffffff", subRgb: "255,255,255", subAccent: "#f2c75c",
    ground: "#0a1a4a", shapes: SHAPES("#12266a", "#071238"),
  },
  // ตรุษจีน: red and gold, the lanterns'
  cny: {
    ink: "#ffffff", inkRgb: "255,255,255", accent: "#fde047", fill: "#fde047", onFill: "#7f1d1d",
    card: "#fff7e6", onCard: "#7f1d1d", onCardRgb: "127,29,29", second: "#fca5a5", red: "#ffd0c2", green: "#bbf7d0", pen: "#fde047", bluePen: "#fde68a",
    subBg: "rgba(60,0,0,0.55)", subInk: "#ffffff", subRgb: "255,255,255", subAccent: "#fde047",
    ground: "#a51b1b", shapes: SHAPES("#b92525", "#8c1414"),
  },
  // สงกรานต์: water blue on light, flowers
  songkran: {
    ink: "#0b3d6b", inkRgb: "11,61,107", accent: "#0e7ac4", fill: "#0e7ac4", onFill: "#ffffff",
    card: "#ffffff", onCard: "#0b3d6b", onCardRgb: "11,61,107", second: "#7cc4ef", red: "#d64045", green: "#1f9d55", pen: "#e0457b", bluePen: "#0e7ac4",
    subBg: "rgba(11,61,107,0.88)", subInk: "#ffffff", subRgb: "255,255,255", subAccent: "#ffd23f",
    ground: "#e3f3fc", shapes: SHAPES("#cbe8f8", "#f1f9fe"),
  },
  // วันแม่: a soft blue, jasmine falling
  mother: {
    ink: "#1e3a5f", inkRgb: "30,58,95", accent: "#2563eb", fill: "#2563eb", onFill: "#ffffff",
    card: "#ffffff", onCard: "#1e3a5f", onCardRgb: "30,58,95", second: "#93c5fd", red: "#d64045", green: "#1f9d55", pen: "#d64045", bluePen: "#2563eb",
    subBg: "rgba(30,58,95,0.88)", subInk: "#ffffff", subRgb: "255,255,255", subAccent: "#ffd23f",
    ground: "#e8f1fb", shapes: SHAPES("#d6e6f8", "#f4f8fd"),
  },
  // ลอยกระทง: the full moon's night, candle gold
  loykrathong: {
    ink: "#ffffff", inkRgb: "255,255,255", accent: "#ffd27a", fill: "#ffd27a", onFill: "#0d1b3d",
    card: "#ffffff", onCard: "#0d1b3d", onCardRgb: "13,27,61", second: "#8fb3ff", red: "#ff8a80", green: "#7ee2a8", pen: "#ffb86b", bluePen: "#8fb3ff",
    subBg: "rgba(0,0,0,0.5)", subInk: "#ffffff", subRgb: "255,255,255", subAccent: "#ffd27a",
    ground: "#0d1b3d", shapes: SHAPES("#152a5a", "#08122a"),
  },
  // วันพ่อ: yellow, the canna's
  father: {
    ink: "#3d2e00", inkRgb: "61,46,0", accent: "#a16207", fill: "#f5c400", onFill: "#3d2e00",
    card: "#ffffff", onCard: "#3d2e00", onCardRgb: "61,46,0", second: "#e0b84a", red: "#c2410c", green: "#3f7d20", pen: "#c2410c", bluePen: "#1d4ed8",
    subBg: "rgba(61,46,0,0.88)", subInk: "#ffffff", subRgb: "255,255,255", subAccent: "#ffd84d",
    ground: "#fff6cf", shapes: SHAPES("#fdeba0", "#fffbe8"),
  },
} satisfies Record<string, VideoThemePalette>;

/** what each festival's decorations are drawn in (themes.tsx festivalLayer) */
export const FESTIVAL_DECOR = {
  gold: "#f2c75c", white: "#ffffff", lantern: "#ef4444", lanternGold: "#fde047", drop: "#3b7ea1", petal: "#f9a8d4",
  petalHeart: "#fde047", moon: "#fff3c4", leaf: "#2f7d4f", flame: "#ffb347", jasmine: "#ffffff", jasmineHeart: "#fde68a",
  canna: "#f5c400", cannaDeep: "#e09a00",
} as const;

/** ตัวหนังสือเด้ง (owner, 2026-10-20; quote-video/kinetic.tsx): the grounds the scenes take in turn, their words and figures */
export const KINETIC_COLORS = [
  { ground: "#111111", ink: "#ffffff", figure: "#facc15", soft: "rgba(255,255,255,0.6)" },
  { ground: "#facc15", ink: "#111111", figure: "#022162", soft: "rgba(17,17,17,0.6)" },
  { ground: "#022162", ink: "#ffffff", figure: "#f2c75c", soft: "rgba(255,255,255,0.6)" },
] as const;

/**
 * สูตรคลิป Motion (owner, 2026-11-11, mockup https://claude.ai/artifact/2yaTZU2RVFVmMn9VNi9K88, ก ก ก; quote-video/recipe-*.tsx):
 * each recipe's own colours, as the mockup has them (3: every recipe its own colours and face, not the themes')
 */
export const RECIPE_COLORS = {
  // เปิดด้วยคำถาม: a yellow poster in black ink, the 2nd and 4th scenes swapped; one red mark
  ask: { yellow: "#ffd23f", ink: "#111", mark: "#e63946", onMark: "#fff", rowInk: "#fff", footOnYellow: "rgba(17,17,17,0.6)", footOnInk: "rgba(255,210,63,0.6)" },
  // เส้นชีวิต: deep green, cream words, a gold rail on a faint cream track, the dot's gold halo
  life: { ground: "#0f3d3a", ink: "#f6efe0", gold: "#f2b84b", track: "rgba(246,239,224,0.18)", halo: "rgba(242,184,75,0.25)", foot: "rgba(246,239,224,0.6)" },
  // เทียบให้เห็น: an off-white sheet, navy words; the paid half pale, the cash half blue in white; one orange pill;
  // the foot line in white where it crosses the blue half
  versus: { sheet: "#fbfaf7", ink: "#1b2a4a", blue: "#1e56d6", onBlue: "#fff", grey: "#c9d2e3", pale: "#e9edf5", pill: "#ff5a3c", onPill: "#fff", foot: "rgba(27,42,74,0.6)", footOnBlue: "rgba(255,255,255,0.7)" },
} as const;

/**
 * วิดีโอโฆษณา's photo scenes (owner, 2026-11-22; ad-video/draw.tsx): the photo darkened toward the foot so the white
 * words and the Motion clip's gold read over any picture, the figure's band, the agent's white card in the clip's
 * navy, and the regulator's line on a dark pill that reads over a photo, the navy ground and the white board alike
 */
export const AD_COLORS = {
  ground: "#000000",
  scrimClear: "rgba(0,0,0,0)",
  scrim: "rgba(0,0,0,0.82)",
  shadow: "0 4px 18px rgba(0,0,0,0.6)",
  band: "rgba(0,0,0,0.58)",
  ink: QUOTE_VIDEO_COLORS.paper,
  gold: QUOTE_VIDEO_COLORS.motionGold,
  card: QUOTE_VIDEO_COLORS.paper,
  onCard: QUOTE_VIDEO_COLORS.motionNavy,
  noPhoto: QUOTE_VIDEO_COLORS.noPhoto,
  note: "rgba(0,0,0,0.55)",
} as const;

/** แชทถาม-ตอบ (owner, 2026-10-20; quote-video/chat.tsx): a plain chat, nobody's brand */
export const CHAT_COLORS = {
  ground: "#eef1f6", head: "#022162", headInk: "#ffffff", online: "#4ade80", avatar: "#f5e6c8",
  mine: "#1f5bd6", mineInk: "#ffffff", theirs: "#ffffff", theirsInk: "#141a26", dots: "#9aa4b8", dotsMine: "#cfe0ff",
  mark: "#facc15", cardHead: "#022162", cardInk: "#141a26", rule: "#e5e7eb", mute: "#8a93a6", pen: "#c2412d", button: "#1f5bd6",
} as const;

/**
 * สีของฉัน (owner, 2026-10-20, idea 7 on https://claude.ai/artifact/MsvkeeeepPz4XG4TDvhN9n): the agent's own
 * colour for every clip, one of the quote cards' sets (POSTER_THEMES), made into a video palette.
 */
export const MY_COLORS = ["emerald", "royal", "violet", "red", "orange", "teal", "terracotta", "charcoal", "noir", "sky", "mint", "blush", "sunny", "champagne"] as const;
export type MyColor = (typeof MY_COLORS)[number];
const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",");
export function myColorPalette(key: MyColor): VideoThemePalette {
  const c = POSTER_THEMES[key];
  const shapes = [{ color: c.to, opacity: 0.7 }, { color: c.from, opacity: 0.8 }, { color: c.to, opacity: 0.5 }, { color: c.from, opacity: 0.7 }];
  // white words on a dark set; the set's own dark words on a light one
  return c.headline === "#ffffff"
    ? {
      ink: "#ffffff", inkRgb: "255,255,255", accent: c.badgeBg, fill: c.badgeBg, onFill: c.badgeInk,
      card: "#ffffff", onCard: c.to, onCardRgb: rgbOf(c.to), second: c.sub, red: "#ff8a80", green: "#6ee7a8", pen: "#ff8a80", bluePen: c.sub,
      subBg: "rgba(0,0,0,0.45)", subInk: "#ffffff", subRgb: "255,255,255", subAccent: c.badgeBg, ground: c.from, shapes,
    }
    : {
      ink: c.headline, inkRgb: rgbOf(c.headline), accent: c.badgeBg, fill: c.badgeBg, onFill: c.badgeInk,
      card: "#ffffff", onCard: c.headline, onCardRgb: rgbOf(c.headline), second: c.sub, red: "#d64045", green: "#1f9d55", pen: "#d64045", bluePen: c.headline,
      subBg: `rgba(${rgbOf(c.headline)},0.88)`, subInk: "#ffffff", subRgb: "255,255,255", subAccent: "#ffd23f", ground: c.from, shapes,
    };
}

/** น้องโล่ (owner, 2026-10-20; quote-video/mascot.tsx): the brand's shield, the same in every look */
export const MASCOT_COLORS = { body: "#1f5bd6", rim: "#c6bc99", eye: "#ffffff", pupil: "#01143d", cheek: "#f9a8d4", mouth: "#ffffff", hand: "#ffffff" } as const;

/** the rest a theme draws in: each theme's chip in the form */
export const VIDEO_THEME_EXTRA = {
  swatch: {
    navy: "#022162", paper: "#ece8df", festival: "#e0457b", kinetic: "#facc15", board: "#fbfbf8", mine: "#0f5132", glass: "#3a4fa8", sticky: "#ffe36e",
    cinematic: `linear-gradient(135deg,${CINEMATIC_COLORS.ground} 15%,${CINEMATIC_COLORS.skyGlow} 65%,${CINEMATIC_COLORS.goldBottom})`,
  },
  cinematicShieldFace: "#546a86",
  /** ไวท์บอร์ด's marker: its body, cap band and tip */
  marker: { body: "#022162", band: "#c2412d", tip: "#1a1a1a" },
} as const;
