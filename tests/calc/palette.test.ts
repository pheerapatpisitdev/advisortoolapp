import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

/**
 * The palette is the only place a colour is decided, and this is what says so.
 *
 * Every colour in this application was re-pointed at one set of `--bot-*` tokens in
 * globals.css, lifted from a Bank of Thailand deck. Nothing enforces that at the type level:
 * `bg-slate-50` compiles, renders, and looks almost right, which is exactly why one would
 * survive a review. A year of those and the palette is back to being a suggestion.
 *
 * So two things are checked here. That no component reaches past the tokens for a colour, and
 * that the tokens themselves still clear the contrast the palette was built to clear — the
 * derived ones exist only for that reason, and a well-meant nudge toward the deck's own
 * values would quietly undo them.
 */

const SRC = path.join(process.cwd(), "src");

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return tsxFiles(full);
    return full.endsWith(".tsx") || full.endsWith(".ts") ? [full] : [];
  });
}

/** Tailwind's own scales — the thing this palette replaced. */
const SCALE =
  /\b(?:bg|text|border|ring|from|to|via|fill|stroke|divide|outline|accent|placeholder|decoration|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}(?:\/\d{1,3})?\b/g;

describe("nothing in the application names a colour Tailwind's way", () => {
  it("has no palette-scale utility classes left anywhere in src", () => {
    const offenders: string[] = [];
    for (const file of tsxFiles(SRC)) {
      const found = readFileSync(file, "utf8").match(SCALE);
      if (found) offenders.push(`${path.relative(process.cwd(), file)}: ${[...new Set(found)].join(", ")}`);
    }
    expect(offenders, "ใช้ token ใน globals.css แทนสีของ Tailwind").toEqual([]);
  });
});

/**
 * Hex literals, and the short list of places one is still the right answer.
 *
 * Three kinds survive and each is a real exception rather than an oversight: a palette has to
 * be written down somewhere; a drawing rendered at a fixed width cannot read a CSS variable;
 * and another company's brand colour is not ours to re-point — a Facebook button in navy is
 * a button people do not recognise.
 */
const MAY_HOLD_LITERALS = [
  "src/app/globals.css",
  "src/lib/card-theme.ts", // the palette a quote card is drawn in
  "src/lib/ihealthy-brochure.ts", // the company brochure's own colours, for the iHealthy table on paper and in a picture (src/lib/card-theme.ts is bundled into the video image)
  "src/lib/shell/menu.ts", // the menu's arc of chip colours
  "src/app/admin/crm/Funnel.tsx", // the funnel's five-step ramp
  "src/app/group-insurance/theme.css", // the risk-level ramp
  "src/components/group-insurance/QuoteSheetDoc.tsx", // a fixed 794px sheet, no variables to read
  "src/app/manifest.ts", // the PWA manifest takes colours, not variables
  // Family A is fixed SVG artwork shared with the standalone renderer. Its exact palette is checked below.
  "src/lib/prompt-story/stage/FamilyArt.tsx",
  "src/lib/prompt-story/stage/FamilyStroke.tsx",
  "src/lib/story/figure.tsx", // มินิมอล's people and grounds: drawn into a clip's frames, and the clothes' colours are the clip's own input
  "src/lib/recruit/art.ts", // Advisor Recruit's paper people: fixed artwork kept as SVG strings, skin, hair and clothes in their own colours
  "src/lib/shotstack/looks.ts", // ดีไซน์พิเศษ's three looks: Shotstack's timeline takes colours, not variables, and the form's thumbnails show the same
  "src/lib/line/rich-menu-image.tsx", // the LINE menu's picture: uploaded to LINE as a PNG, the app's navy and the logo's terracotta written down for a drawing that cannot read them
  "src/lib/line/chat-looks.ts", // ใบเสนอแบบสวย's three looks and the grey of a LINE card: a fixed picture and LINE's own layout, neither of which reads a stylesheet
  "src/app/api/card/gsaving-card/draw.tsx", // Global Savings' whole page as a picture (15/8's and 25/5's routes both draw it): the page's own tokens, written down for a drawing that cannot read them (card-theme.ts is bundled into the video image)
  "src/app/api/group-quote-image/route.ts", // the group quote's pictures as a bare page for LINE and Facebook (press and hold to save): outside the app, no stylesheet to read
  "src/lib/quote-video/whiteboard.tsx", // ไวท์บอร์ด clips: the board and its three inks, drawn into a fixed 1080×1920 frame that cannot read a variable
  "src/lib/quote-video/ipad-looks.ts", // the quote sheet printed on the tablet, in the quote card's own colours
  "src/lib/quote-video/ipad.tsx", // เขียนบน iPad clips: the stylus's inks, highlighters and the note book's bar, drawn into the same kind of fixed frame
];

/**
 * Somebody else's brand, which we do not get to re-colour: Facebook's blue, and Google's
 * sign-in button — the four-colour G on white with its grey edge and ink (src/app/login/LoginForm.tsx).
 */
const FOREIGN_BRANDS = /#06C755|#0866FF|#0653cc|#048A3D|#4285F4|#EA4335|#FBBC05|#34A853|#dadce0|#3c4043|#f8f9fa/i;

describe("hex literals are confined to the places that must hold them", () => {
  it("leaves none loose in a component", () => {
    const offenders: string[] = [];
    for (const file of tsxFiles(SRC)) {
      const rel = path.relative(process.cwd(), file);
      if (MAY_HOLD_LITERALS.includes(rel)) continue;
      const text = readFileSync(file, "utf8");
      const hits = (text.match(/#[0-9a-fA-F]{6}\b/g) ?? []).filter((h) => !FOREIGN_BRANDS.test(h));
      // an SVG data-URI encodes its stroke as %23xxxxxx, which is the same literal
      if (hits.length) offenders.push(`${rel}: ${[...new Set(hits)].join(", ")}`);
    }
    expect(offenders, "ย้ายสีไปไว้ใน globals.css").toEqual([]);
  });
});

// Keep the approved illustration swatches fixed even without the application stylesheet.
// The Studio editor itself remains subject to both palette checks above.
describe("family A artwork", () => {
  it("keeps the approved FamilyArt swatches", () => {
    const source = readFileSync("src/lib/prompt-story/stage/FamilyArt.tsx", "utf8");
    const colors = [...new Set(source.match(/#[0-9a-fA-F]{6}\b/g) ?? [])].sort();
    expect(colors).toEqual([
      "#052339", "#0e2031", "#102939", "#112536", "#132638", "#192d39", "#19394d", "#253951",
      "#283d49", "#294454", "#35766d", "#449687", "#526573", "#584e41", "#603d2b", "#615144",
      "#655544", "#66855b", "#769461", "#7d482d", "#806e4c", "#822d23", "#83b9b2", "#86492c",
      "#865737", "#885135", "#8d9795", "#935e3a", "#95502d", "#975516", "#9d623e", "#a4724a",
      "#a76f37", "#a7ab69", "#b97c4a", "#b98e61", "#c65532", "#cf9559", "#cfb996", "#d29351",
      "#d58036", "#d69f62", "#d7c982", "#efa75e", "#f5cd8d", "#f9ad39", "#fece80", "#ffc572",
      "#ffc664", "#ffda76", "#ffda92", "#ffdb83", "#ffe399", "#ffedb1", "#fff1c1", "#fff7cb",
      "#fff9ce",
    ]);
  });
  it("keeps the approved FamilyStroke swatches", () => {
    const source = readFileSync("src/lib/prompt-story/stage/FamilyStroke.tsx", "utf8");
    const colors = [...new Set(source.match(/#[0-9a-fA-F]{6}\b/g) ?? [])].sort();
    expect(colors).toEqual([
      "#302f2d", "#32746a", "#436a65", "#449687", "#665544", "#685849", "#706653", "#89542e",
      "#8e5429", "#9d805b", "#ad7747", "#b9d6cb", "#ba8650", "#bb7e44", "#bf8d56", "#c18752",
      "#c2c695", "#c7462c", "#c89159", "#cf9660", "#d09d68", "#d2a16b", "#daa064", "#dedbac",
      "#e1b682", "#e2b781", "#ebc392", "#ecc28c", "#edc490", "#ee946c", "#efd5aa", "#f6ae49",
      "#f8e0b3", "#fff0b0", "#fff1cf", "#fff2d2", "#fff5cf", "#fff6cf", "#fff6db", "#fffad8",
      "#fffce0", "#fffef1",
    ]);
  });
});

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function ratio(a: string, b: string): number {
  const lum = (hex: string) => {
    const h = hex.replace("#", "");
    const [r, g, bl] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(bl);
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** the `--bot-*` declarations, which are plain hex by design so this can read them */
function palette(): Record<string, string> {
  const css = readFileSync(path.join(SRC, "app/globals.css"), "utf8");
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/(--bot-[\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2];
  return out;
}

/**
 * The one ramp that is allowed a palette of its own, and the price of the permission.
 *
 * iHealthy Ultra's six plans wear the company's own six colours, so that the printed benefit
 * sheet and this page are the same scale in the same order. What the printed sheet does not
 * have to answer for is contrast: white type on its own bands reads between 2.15 and 2.93,
 * which is under half of what a screen owes a reader. So the hues are the company's and the
 * lightness is ours, and this is what keeps it that way — a well-meant nudge back toward the
 * sheet's own swatches would undo it silently, which is exactly how the rest of the palette
 * came to need a test.
 */
function planRamp(): { name: string; band: string; wash: string }[] {
  const css = readFileSync(path.join(SRC, "app/ihealthy-ultra/theme.css"), "utf8");
  const found = new Map<string, string>();
  for (const m of css.matchAll(/(--ihu-[\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) found.set(m[1], m[2]);
  return [...found]
    .filter(([token]) => !token.endsWith("-wash"))
    .map(([token, band]) => ({
      name: token.replace("--ihu-", ""),
      band,
      wash: found.get(`${token}-wash`)!,
    }));
}

describe("the six plans' colours are the company's hues at our contrast", () => {
  it("names a band and a wash for each of the six", () => {
    expect(planRamp().map((p) => p.name)).toEqual([
      "smart", "bronze", "silver", "gold", "diamond", "platinum",
    ]);
    expect(planRamp().every((p) => p.wash !== undefined)).toBe(true);
  });

  it("carries white type on every band, and the page's ink on every wash", () => {
    const tokens = palette();
    const failures: string[] = [];
    for (const { name, band, wash } of planRamp()) {
      const onBand = ratio(tokens["--bot-surface"], band);
      if (onBand < 4.5) failures.push(`${name}: ขาวบนแถบ ${onBand.toFixed(2)}`);
      for (const ink of ["--bot-ink", "--bot-ink-mute"] as const) {
        const onWash = ratio(tokens[ink], wash);
        if (onWash < 4.5) failures.push(`${name}: ${ink} บนพื้น ${onWash.toFixed(2)}`);
      }
    }
    expect(failures, "แถบสีแผนต้องอ่านออกที่ 4.5:1").toEqual([]);
  });
});

/**
 * The pairs the palette promises.
 *
 * Text is held to 4.5:1 and the edge of a control to 3:1. The three surfaces are all listed
 * for anything that lands on more than one of them, because the panel is the darkest and is
 * the one a line is easiest to lose against — checking only white would pass a token that
 * disappears inside a table.
 */
const MUST_HOLD: [fg: string, bg: string, least: number][] = [
  ["--bot-ink", "--bot-surface", 4.5],
  ["--bot-ink", "--bot-band", 4.5],
  ["--bot-ink", "--bot-panel", 4.5],
  ["--bot-ink-mute", "--bot-surface", 4.5],
  ["--bot-ink-mute", "--bot-band", 4.5],
  ["--bot-ink-mute", "--bot-panel", 4.5],
  ["--bot-ink-foot", "--bot-surface", 4.5],
  ["--bot-navy", "--bot-surface", 4.5],
  ["--bot-navy", "--bot-band", 4.5],
  ["--bot-navy", "--bot-panel", 4.5],
  ["--bot-navy", "--bot-sand", 4.5],
  ["--bot-navy", "--bot-sand-soft", 4.5],
  ["--bot-navy", "--bot-navy-soft", 4.5],
  ["--bot-navy-lift", "--bot-surface", 4.5],
  ["--bot-surface", "--bot-navy", 4.5],
  ["--bot-surface", "--bot-navy-deep", 4.5],
  ["--bot-surface", "--bot-ok", 4.5],
  ["--bot-olive-ink", "--bot-surface", 4.5],
  ["--bot-olive-ink", "--bot-band", 4.5],
  ["--bot-red-ink", "--bot-surface", 4.5],
  ["--bot-red-ink", "--bot-red-soft", 4.5],
  ["--bot-ok", "--bot-surface", 4.5],
  ["--bot-ok", "--bot-ok-soft", 4.5],
  ["--bot-sand-ink", "--bot-sand-soft", 4.5],
  ["--bot-sand-ink", "--bot-surface", 4.5],
  // the edges of controls, which only have to be found rather than read
  ["--bot-line-strong", "--bot-surface", 3],
  ["--bot-line-strong", "--bot-band", 3],
  ["--bot-line-strong", "--bot-panel", 3],
  ["--bot-sand-line", "--bot-surface", 3],
  ["--bot-ink-faint", "--bot-surface", 3],
  ["--bot-ink-faint", "--bot-band", 3],
];

describe("the palette still clears what it was built to clear", () => {
  const p = palette();

  it("declares every token these checks name", () => {
    const named = new Set(MUST_HOLD.flatMap(([a, b]) => [a, b]));
    expect([...named].filter((n) => !p[n])).toEqual([]);
  });

  for (const [fg, bg, least] of MUST_HOLD) {
    it(`${fg} on ${bg} holds ${least}:1`, () => {
      expect(ratio(p[fg], p[bg])).toBeGreaterThanOrEqual(least);
    });
  }

  /**
   * The two that cannot carry small text, asserted as the limits they are.
   *
   * A later hand might see 3.49:1 as a near miss and nudge --bot-olive darker to "fix" it.
   * That token is the deck's own display colour and is meant to stay where the deck put it;
   * the fix for small olive text is --bot-olive-ink, which is checked above. The same goes
   * for the blue, which is a bar in a chart and never a word.
   */
  it("keeps the two display-only colours honest about being display-only", () => {
    expect(ratio(p["--bot-olive"], p["--bot-surface"])).toBeLessThan(4.5);
    expect(ratio(p["--bot-blue"], p["--bot-surface"])).toBeLessThan(3);
    // and what to reach for instead clears the bar with room
    expect(ratio(p["--bot-olive-ink"], p["--bot-surface"])).toBeGreaterThanOrEqual(4.5);
    expect(ratio(p["--bot-ink"], p["--bot-blue"])).toBeGreaterThanOrEqual(4.5);
  });
});
