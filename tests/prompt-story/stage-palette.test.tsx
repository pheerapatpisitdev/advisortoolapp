import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { STORY_CLIP_COLORS as C } from "@/lib/card-theme";
import { STAGE_PALETTES, stagePalette } from "@/lib/prompt-story/stage/palette";
import { StageSubtitle, stageContact, stagePill } from "@/lib/prompt-story/stage/chrome";
import { stageLayer } from "@/lib/prompt-story/stage/clip";
import { stageBody } from "@/lib/prompt-story/stage/layouts";
import type { PromptScene, StageLayout } from "@/lib/prompt-story/types";
import { CONTACT, contextFor, DUR, hashOf, HEADING, KINDS, scene, SIZE_LIST, stageCases } from "./stage-looks.cases";

/**
 * ละครตัวเส้น's two looks (owner, 2026-11-30, round 2 spec "Looks"): the white Minimalist Stickman look — off-white
 * ground, black lines, one orange-gold accent, no glow, no cones, no dust — beside round 1's dark stage, which draws
 * exactly as it did before the looks existed.
 */

const FIXTURE = JSON.parse(readFileSync(path.join(__dirname, "fixtures/stage-dark-round1.json"), "utf8")) as Record<string, string>;

const WORDS: Record<StageLayout["kind"], string[]> = {
  hook: [...HEADING],
  split: ["ไม่มีประกันสุขภาพ", "มีประกันสุขภาพ", "ป่วยหนัก", "ประกันสุขภาพ"],
  number: ["ค่าผ่าตัดหัวใจ", "บาท", "ไม่มีประกันสุขภาพ", "500,000"],
  rescue: ["มีประกันสุขภาพ", "ร้านยังเปิด", "ค่ารักษา ประกันจ่าย", "ร้านเปิดต่อได้"],
  alone: ["คนหาเงินคนเดียว", "นอนโรงพยาบาล"],
  end: ["เพราะ", "ร่ม", "ต้องกาง ก่อนป่วย"],
};
const pure = (html: string) => {
  expect(html).not.toContain("NaN");
  expect(html).not.toContain("Infinity");
  expect(html).not.toMatch(/animation|transition/);
};
/** a white drawing: its ground, none of the dark's, no glow, no spotlight, no dust */
const whiteOnly = (html: string, at: string) => {
  expect(html, at).toContain("background:#f7f6f2");
  expect(html, at).not.toContain("#05070b");
  expect(html, at).not.toContain(C.stGround);
  expect(html, at).not.toMatch(/filter=|url\(#stGlow\)|feGaussianBlur/);
  expect(html, at).not.toMatch(/stCone|stGoldGrad/);
  expect(html, at).not.toContain("data-mote");
  pure(html);
};

describe("the palettes", () => {
  it("white holds the spec's ground, ink, soft line, accent and subtitle pill", () => {
    const w = STAGE_PALETTES.white;
    expect(w.look).toBe("white");
    expect([w.ground, w.ink, w.soft, w.accent]).toEqual(["#f7f6f2", "#1c1c1c", "#d8d4ca", "#e8892b"]);
    expect([w.subBack, w.subWords]).toEqual(["rgba(28,28,28,0.82)", C.white]);
    expect(w.glow).toBeNull();
    expect(w.cones).toBeNull();
    expect(w.dust).toBeNull();
    expect(w.goldFill).toBe(w.accent);
  });
  it("dark is round 1's stage", () => {
    const d = STAGE_PALETTES.dark;
    expect([d.look, d.ground, d.ink, d.words, d.goldFill]).toEqual(["dark", C.stGround, C.stFigure, C.stWords, "url(#stGoldGrad)"]);
    expect(d.cones).toEqual({ red: C.stRed, gold: C.stGold, white: C.stWhite });
    expect(d.glow).not.toBeNull();
    expect(d.dust).toBe("255,238,212");
  });
  it("no look reads as white", () => {
    expect(stagePalette(undefined)).toBe(STAGE_PALETTES.white);
    expect(stagePalette("dark")).toBe(STAGE_PALETTES.dark);
  });
});

describe("the dark look draws exactly as round 1 did", () => {
  const cases = stageCases("dark");
  it("covers every round-1 case", () => {
    expect(cases.map(([n]) => n).sort()).toEqual(Object.keys(FIXTURE).sort());
  });
  it.each(cases)("%s", (name, draw) => {
    expect(hashOf(draw()), name).toBe(FIXTURE[name]);
  });
});

describe("the reference looks", () => {
  const shot: PromptScene = {
    voice: "เริ่มวันนี้", screen: "เริ่มวันนี้", picture: "",
    shots: [{ place: "empty", cast: [{ action: "walk" }], props: [], camera: "follow", words: ["", "เริ่มวันนี้"] }],
  };

  it.each(["reflection", "cream"] as const)("%s reaches both scene types and the contact card", (look) => {
    const pal = stagePalette(look);
    const c = contextFor("portrait");
    const layers = [shot, scene(KINDS.hook), null].map((sc) =>
      renderToStaticMarkup(stageLayer({ scene: sc, c, t: 3, dur: DUR, figure: null, rainy: false, look })),
    );
    for (const html of layers) {
      expect(html).toContain(`background:${pal.backdrop}`);
      pure(html);
    }
    for (const html of layers.slice(0, 2)) {
      expect(html).toContain(`stroke="${pal.ink}"`);
      if (look === "reflection") {
        expect(html).toContain('mask="url(#stReflectionMask)"');
        expect(html).toContain("stPool-");
      } else {
        expect(html).toContain('data-shadow="1"');
        expect(html).not.toMatch(/stReflectionMask|stGlow|stCone/);
      }
    }
    expect(layers[2]).toContain(CONTACT.name);
  });

  it.each(SIZE_LIST)("cinematic builds a perspective floor and shades the cast on %s", (size) => {
    const ctx = { size, dur: DUR, figure: null, look: "cinematic" as const };
    const withBox: PromptScene = {
      ...shot,
      shots: [{ place: "shop", cast: [{ action: "carry" }], props: [{ kind: "box" }], camera: "follow" }],
    };
    const html = renderToStaticMarkup(stageBody(withBox, ctx, 3));
    expect(html).toContain('data-stage-depth="room"');
    expect(html).toContain('data-stage-depth="light"');
    expect(html).toContain('data-stage-depth="shop"');
    expect(html).toContain('data-stage-depth="box"');
    expect(html).toContain('fill="url(#stDepthHead)"');
    expect(html.match(/fill="url\(#stDepthFloor\)"/g)).toHaveLength(1);
    pure(html);
    const split = renderToStaticMarkup(stageBody(scene(KINDS.split), ctx, 3));
    expect(split.match(/fill="url\(#stDepthFloor\)"/g)).toHaveLength(2);
    pure(split);
    const card = renderToStaticMarkup(stageContact({ contact: CONTACT, customer: "", narrator: "F", size, t: 3, look: "cinematic" }));
    expect(card).toContain('data-stage-depth="room"');
    expect(card).toContain(CONTACT.name);
  });
});

describe("the white look", () => {
  for (const [kind, m] of Object.entries(KINDS) as [StageLayout["kind"], StageLayout][]) {
    it(`${kind}: white ground, every word, in every size and air`, () => {
      for (const size of SIZE_LIST) {
        for (const air of ["rain", "dust"] as const) {
          for (const t of [0.5, 2.6, DUR - 0.3]) {
            const html = renderToStaticMarkup(stageBody(scene(m), { size, dur: DUR, figure: null, heading: HEADING, clipT: t + 3, air, look: "white" }, t));
            whiteOnly(html, `${kind} ${size} ${air} ${t}`);
            if (t === DUR - 0.3) for (const w of WORDS[kind]) expect(html, `${kind} ${size} ${w}`).toContain(`>${w}<`);
          }
        }
      }
    });
  }

  it("every white case draws on the white ground with no glow, cone or dust", () => {
    for (const [name, draw] of stageCases("white")) {
      const html = draw();
      if (name.startsWith("pill") || name.startsWith("subtitle")) {
        expect(html, name).not.toMatch(/filter=|#05070b/);
        continue;
      }
      whiteOnly(html, name);
    }
  });

  it("a scene with no look is white", () => {
    const html = renderToStaticMarkup(stageBody(scene(KINDS.split), { size: "portrait", dur: DUR, figure: null }, 3));
    whiteOnly(html, "split, no look");
    expect(renderToStaticMarkup(stageBody(scene(KINDS.split), { size: "portrait", dur: DUR, figure: null, look: "white" }, 3))).toBe(html);
    const layer = renderToStaticMarkup(stageLayer({ scene: null, c: contextFor("portrait"), t: 3, dur: 5, figure: null, rainy: false }));
    whiteOnly(layer, "card layer, no look");
  });

  it("rain falls as grey lines; dust air draws no motes and no drops", () => {
    const drops = (html: string) => (html.match(/<line /g) ?? []).length;
    for (const size of SIZE_LIST) {
      const rain = renderToStaticMarkup(stageBody(scene(KINDS.split), { size, dur: DUR, figure: null, clipT: 7, air: "rain", look: "white" }, 3));
      expect(drops(rain), size).toBeGreaterThan(20);
      expect(rain).toContain(`stroke="${STAGE_PALETTES.white.rain}"`);
      const still = renderToStaticMarkup(stageBody(scene(KINDS.number), { size, dur: DUR, figure: null, clipT: 7, air: "dust", look: "white" }, 3));
      expect(still).not.toContain("data-mote");
      expect(drops(still), size).toBe(0);
      const card = renderToStaticMarkup(stageContact({ contact: CONTACT, customer: "", narrator: "F", size, t: 3, air: "dust", look: "white" }));
      expect(card).not.toContain("data-mote");
    }
  });

  it("figures stand on a soft ground shadow in place of a spotlight", () => {
    const html = renderToStaticMarkup(stageBody(scene(KINDS.hook), { size: "portrait", dur: DUR, figure: null, look: "white" }, 3));
    expect(html).toMatch(new RegExp(`<ellipse [^>]*fill="${STAGE_PALETTES.white.shadow}"`));
  });

  it("the struck figure stays in black ink, and the gold words are the flat accent", () => {
    const html = renderToStaticMarkup(stageBody(scene(KINDS.number), { size: "portrait", dur: DUR, figure: null, look: "white" }, DUR - 0.3));
    expect(html).not.toContain(C.stWet);
    expect(html).toContain(`stroke="${STAGE_PALETTES.white.ink}"`);
    expect(html).toMatch(new RegExp(`fill="${STAGE_PALETTES.white.accent}"[^>]*>500,000<`));
  });

  it("the subtitle is white words on a dark pill, the spoken word in the accent", () => {
    const words = contextFor("portrait").words;
    const html = renderToStaticMarkup(<StageSubtitle words={words} voiceSec={4} size="portrait" t={1.6} look="white" />);
    expect(html).toContain("background:rgba(28,28,28,0.82)");
    expect(html).toContain(`color:${C.white}`);
    expect(html).toContain(`color:${STAGE_PALETTES.white.accent}`);
    expect(renderToStaticMarkup(<StageSubtitle words={words} voiceSec={4} size="portrait" t={1.6} />)).toBe(html);
  });

  it("the name pill and the agent's card are edged in the accent", () => {
    const pill = renderToStaticMarkup(stagePill({ contact: CONTACT, size: "portrait", look: "white" }));
    expect(pill).toContain(`solid ${STAGE_PALETTES.white.accent}`);
    expect(pill).toContain(`color:${STAGE_PALETTES.white.contact}`);
    const card = renderToStaticMarkup(stageContact({ contact: CONTACT, customer: "", narrator: "F", size: "portrait", t: 3, look: "white" }));
    whiteOnly(card, "card");
    expect(card).toContain(CONTACT.name);
    expect(card).toContain(`LINE ${CONTACT.line}`);
    expect(card).toContain(`border:8px solid ${STAGE_PALETTES.white.accent}`);
  });
});
