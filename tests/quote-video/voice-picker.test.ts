import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VoicePicker, type VoicePick } from "@/app/studio/quote-video/VoicePicker";
import { ELEVEN_VOICES } from "@/lib/voice/elevenlabs";
import { GEMINI_VOICES } from "@/lib/voice/gemini";

// เสียงพากย์ as one dropdown (owner, 2026-10-17, mockup ก) with all 30 Gemini voices
const draw = (pick: Partial<VoicePick> = {}, props: Partial<Parameters<typeof VoicePicker>[0]> = {}) =>
  renderToStaticMarkup(createElement(VoicePicker, {
    id: "v", pick: { narrator: "F", voice: "", paxa: "", gemini: "", ...pick }, eleven: ELEVEN_VOICES, extraBaht: "2", onPick: () => undefined, ...props,
  }));

describe("the voice dropdown", () => {
  it("holds Google's women and men, then the ElevenLabs men and women, each group with its price", () => {
    const html = draw();
    expect(html).toContain('<select id="v"');
    expect(html).toContain('label="Google ผู้หญิง · ราคาเดิม"');
    expect(html).toContain('label="Google ผู้ชาย · ราคาเดิม"');
    expect(html).toContain('label="ElevenLabs ผู้ชาย · +2 บาท"');
    expect(html).toContain('label="ElevenLabs ผู้หญิง · +2 บาท"');
    expect(html.match(/<option /g)).toHaveLength(30 + ELEVEN_VOICES.length);
    expect(html.match(/▶ ฟัง/g)).toHaveLength(1);
  });

  it("stands on the narrator's own voice until one is named", () => {
    expect(draw()).toMatch(/<option value="gemini:Kore" selected="">/);
    expect(draw({ narrator: "M" })).toMatch(/<option value="gemini:Orus" selected="">/);
    expect(draw({ narrator: "M", gemini: "Puck" })).toMatch(/<option value="gemini:Puck" selected="">/);
    // a name no longer on the list falls back to the narrator's own
    expect(draw({ narrator: "M", gemini: "Nobody" })).toMatch(/<option value="gemini:Orus" selected="">/);
  });

  it("shows an ElevenLabs voice when one is picked, with its price", () => {
    const html = draw({ voice: "nealpwJT5tCyJFKDzEq8", gemini: "Puck" });
    expect(html).toMatch(/<option value="nealpwJT5tCyJFKDzEq8" selected="">/);
    expect(html).toContain("ElevenLabs · +2 บาท");
  });

  it("leaves out the Thai ElevenLabs voices for a clip in another language, keeping all of Google's", () => {
    const html = draw({ voice: "nealpwJT5tCyJFKDzEq8", narrator: "F", gemini: "Zephyr" }, { foreign: true });
    expect(html.match(/<option /g)).toHaveLength(30);
    expect(html).not.toContain("ElevenLabs ผู้ชาย");
    expect(html).toMatch(/<option value="gemini:Zephyr" selected="">/);
  });

  it("drops the price from Google's groups when no ElevenLabs voice is offered", () => {
    const html = draw({}, { eleven: [] });
    expect(html).toContain('label="Google ผู้หญิง"');
    expect(html.match(/<option /g)).toHaveLength(30);
  });
});

describe("Paxa's voices in the dropdown (owner, 2026-12-20, ข)", () => {
  const first = { paxa: { on: true, first: true } };
  it("stand after Google's and before ElevenLabs', at no extra price", () => {
    const html = draw({}, first);
    const at = (s: string) => html.indexOf(`label="${s}`);
    expect(at("Paxa ผู้หญิง · ราคาเดิม")).toBeGreaterThan(at("Google ผู้ชาย"));
    expect(at("Paxa ผู้ชาย · ราคาเดิม")).toBeLessThan(at("ElevenLabs ผู้ชาย"));
    expect(html.match(/<option /g)).toHaveLength(30 + 12 + ELEVEN_VOICES.length);
  });

  it("no voice picked: the dropdown stands on who will read it, ฝอยทอง or กะเพรา", () => {
    const html = draw({}, first);
    expect(html).toMatch(/<option value="paxa:foithong" selected="">/);
    expect(html).toContain("เสียงไทยจาก Paxa Labs ราคาเดิม");
    expect(draw({ narrator: "M" }, first)).toMatch(/<option value="paxa:kaprao" selected="">/);
    // Paxa held but not first in the order: Google reads, and the form says so
    expect(draw({}, { paxa: { on: true, first: false } })).toMatch(/<option value="gemini:Kore" selected="">/);
  });

  it("a voice picked stands, whoever is first", () => {
    expect(draw({ gemini: "Kore" }, first)).toMatch(/<option value="gemini:Kore" selected="">/);
    expect(draw({ narrator: "M", paxa: "massaman" }, { paxa: { on: true, first: false } })).toMatch(/<option value="paxa:massaman" selected="">/);
    expect(draw({ voice: "nealpwJT5tCyJFKDzEq8" }, first)).toMatch(/<option value="nealpwJT5tCyJFKDzEq8" selected="">/);
  });

  it("are offered in English and Chinese, not in Russian, and never without a key", () => {
    expect(draw({ paxa: "nomyen" }, { ...first, foreign: true, lang: "en" })).toMatch(/<option value="paxa:nomyen" selected="">/);
    const ru = draw({ paxa: "nomyen" }, { ...first, foreign: true, lang: "ru" });
    expect(ru).not.toContain("Paxa");
    expect(ru).toMatch(/<option value="gemini:Kore" selected="">/);
    expect(draw({ paxa: "nomyen" })).not.toContain("Paxa");
  });
});

describe("the 30 Gemini voices", () => {
  it("are 14 women and 16 men, each once, Kore and Orus first, every sample in public/", async () => {
    const { existsSync } = await import("node:fs");
    expect(GEMINI_VOICES).toHaveLength(30);
    expect(new Set(GEMINI_VOICES.map((v) => v.name)).size).toBe(30);
    expect(GEMINI_VOICES.filter((v) => v.sex === "F")).toHaveLength(14);
    expect(GEMINI_VOICES.find((v) => v.sex === "F")!.name).toBe("Kore");
    expect(GEMINI_VOICES.find((v) => v.sex === "M")!.name).toBe("Orus");
    for (const v of GEMINI_VOICES) expect(existsSync(`public${v.sample}`), v.sample).toBe(true);
  });
});
