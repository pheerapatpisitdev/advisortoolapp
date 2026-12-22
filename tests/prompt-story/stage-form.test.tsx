import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PromptScene, StageLayout } from "@/lib/prompt-story/types";

vi.mock("@/app/studio/quote-video/actions", () => ({
  makeStoryVideo: vi.fn(), myCost: vi.fn(), myVideos: vi.fn(), previewStoryFigure: vi.fn(), previewStoryHealth: vi.fn(),
  previewStoryPension: vi.fn(), voiceQuota: vi.fn(),
}));
vi.mock("@/app/studio/prompt-story/actions", () => ({ redrawPromptPicture: vi.fn(), makePromptStory: vi.fn(), writePromptStory: vi.fn(), rewritePromptScene: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams(), usePathname: () => "/" }));

const { PromptStoryBoard, StyleChips } = await import("@/app/studio/prompt-story/PromptStoryBoard");
const { writeArgs, makeArgs } = await import("@/lib/prompt-story/form-design");
const { totalLine } = await import("@/lib/prompt-story/total");
const { layoutGapAt } = await import("@/lib/prompt-story/editor-state");

const base = { initial: [], cost: null, prices: {} as never, quota: null, pages: [], eleven: [], styles: [{ id: "a1", name: "ภาพหนึ่ง" }] };
const html = renderToStaticMarkup(createElement(PromptStoryBoard, base));
const radios = (label: string) => {
  const at = html.indexOf(`aria-label="${label}"`);
  const group = html.slice(at, html.indexOf("</div>", at));
  return [...group.matchAll(/<button[^>]*aria-checked="(true|false)"[^>]*>(.*?)<\/button>/g)].map((m) => ({ on: m[1], text: m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() }));
};

describe("the form opens on ละครตัวเส้น", () => {
  it("lists ละครตัวเส้น (with a ใหม่ tag) checked first, then โมชันกราฟิก (ใหม่), then หน้าตาเดิม", () => {
    const r = radios("หน้าตาคลิป");
    expect(r).toEqual([{ on: "true", text: "ละครตัวเส้น ใหม่" }, { on: "false", text: "โมชันกราฟิก (ใหม่)" }, { on: "false", text: "หน้าตาเดิม" }]);
    expect(html).toMatch(/ละครตัวเส้น<span[^>]*>ใหม่<\/span>/);
  });
  it("names step 4 เสียงและขนาด in stage so หน้าตาคลิป is not repeated", () => {
    expect(html).toContain("<h2 class=\"font-semibold\">เสียงและขนาด</h2>");
    expect(html.match(/<h2 class="font-semibold">หน้าตาคลิป<\/h2>/g)).toHaveLength(1);
  });
  it("titles the step หน้าตาคลิป and draws no picture choices", () => {
    expect(html).toMatch(/หน้าตาคลิป<\/(span|h\d|div)>/);
    expect(html).not.toContain("หน้าตาคลิป และสไตล์รูป");
    expect(html).not.toContain('aria-label="สไตล์รูป"');
    expect(html).not.toContain('aria-label="คุณภาพรูป"');
    expect(html).not.toContain("ภาพอ้างอิงสไตล์จากคลัง");
    expect(html).toContain('aria-label="จำนวนฉาก"');
  });
});

describe("a stored โมชันกราฟิก or หน้าตาเดิม keeps the picture choices", () => {
  it("the style chips show as before for motion and classic, and none for stage", () => {
    expect(renderToStaticMarkup(createElement(StyleChips, { design: "motion", style: "paper", onPick: () => {} }))).toContain('aria-label="สไตล์รูป"');
    expect(renderToStaticMarkup(createElement(StyleChips, { design: "classic", style: "paper", onPick: () => {} }))).toContain('aria-label="สไตล์รูป"');
    expect(renderToStaticMarkup(createElement(StyleChips, { design: "stage", style: "paper", onPick: () => {} }))).toBe("");
  });
});

describe("the arguments sent to the server", () => {
  it("write and make carry design: stage", () => {
    expect(writeArgs({ brief: "b", scenes: 5, format: "free", figure: null, design: "stage" })).toMatchObject({ design: "stage" });
    expect(makeArgs("stage")).toEqual({ design: "stage", stageLook: "white" });
  });
});

describe("the gap that blocks สร้างคลิป", () => {
  const scene = (o: Partial<PromptScene>): PromptScene => ({ voice: "x", screen: "y", picture: "", ...o });
  const empty: StageLayout = { kind: "rescue", who: "", help: "umbrella", helpWord: "", ticks: ["", ""] };
  it("is a stage scene with an empty required word, only in stage", () => {
    const scenes = [scene({}), scene({ stage: empty })];
    expect(layoutGapAt(scenes, "stage")).toBe(1);
    expect(layoutGapAt(scenes, "motion")).toBeNull();
    expect(layoutGapAt(scenes, undefined)).toBeNull();
  });
});

describe("the price line in ละครตัวเส้น", () => {
  const prices = { videoPrompt: 500, drawStandard: 100, drawSharp: 200, drawGemini: 500, elevenExtra: 200 } as never;
  it("charges the clip alone when no picture is counted", () => {
    const t = totalLine({ scenes: 5, pictures: 0, painter: "standard", prices, kind: "wallet" });
    expect(t.baht).toBe("5");
    expect(t.text).toBe("ค่าคลิป ฿5 + รูป 0 × ฿1 = ฿5 · เสียง ElevenLabs +฿2 (ถ้าเลือก)");
  });
  it("reads ค่ารูป ฿0 (ระบบวาด) in stage, on a paid clip and on a free one; other looks keep รูป n × ฿y", () => {
    const paid = totalLine({ scenes: 5, pictures: 0, painter: "standard", prices, kind: "wallet", design: "stage" });
    expect(paid.baht).toBe("5");
    expect(paid.text).toBe("ค่าคลิป ฿5 + ค่ารูป ฿0 (ระบบวาด) = ฿5 · เสียง ElevenLabs +฿2 (ถ้าเลือก)");
    const withVoice = totalLine({ scenes: 5, pictures: 0, painter: "standard", prices, kind: "wallet", design: "stage", voice: "abc" });
    expect(withVoice.text).toBe("ค่าคลิป ฿5 + ค่ารูป ฿0 (ระบบวาด) + เสียง ElevenLabs ฿2 = ฿7");
    const free = totalLine({ scenes: 5, pictures: 0, painter: "standard", prices, kind: "free", design: "stage" });
    expect(free.text).toContain("ใช้สิทธิ์ฟรี 1 ครั้งกับค่าคลิป · ค่ารูป ฿0 (ระบบวาด) = ฿");
    expect(free.text).not.toContain("รูป 0 ×");
    expect(totalLine({ scenes: 5, pictures: 0, painter: "standard", prices, kind: "wallet", design: "motion" }).text).toContain("รูป 0 × ฿1");
  });
});

describe("the look of ละครตัวเส้น (Task 10)", () => {
  it("offers five looks, with พื้นขาว เส้นดำ as the default", () => {
    expect(radios("หน้าตาละครตัวเส้น")).toEqual([
      { on: "true", text: "พื้นขาว เส้นดำ" },
      { on: "false", text: "เวทีมืด" },
      { on: "false", text: "พื้นดำ เงาสะท้อน ใหม่" },
      { on: "false", text: "กระดาษครีม เส้นหมึก ใหม่" },
      { on: "false", text: "ฉากลึก แสงภาพยนตร์ ใหม่" },
    ]);
  });
  it("is drawn by the stage form only", async () => {
    const { StageLookChips } = await import("@/app/studio/prompt-story/PromptStoryBoard");
    expect(renderToStaticMarkup(createElement(StageLookChips, { design: "motion", look: "white", onPick: () => {} }))).toBe("");
    expect(renderToStaticMarkup(createElement(StageLookChips, { design: "classic", look: "white", onPick: () => {} }))).toBe("");
    expect(renderToStaticMarkup(createElement(StageLookChips, { design: "stage", look: "dark", onPick: () => {} }))).toContain('aria-label="หน้าตาละครตัวเส้น"');
  });
  it("write and make carry stageLook for stage only", () => {
    const a = { brief: "b", scenes: 5 as const, format: "free" as const, figure: null };
    expect(writeArgs({ ...a, design: "stage", stageLook: "dark" })).toMatchObject({ design: "stage", stageLook: "dark" });
    expect(writeArgs({ ...a, design: "stage", stageLook: "white" })).toMatchObject({ stageLook: "white" });
    expect("stageLook" in writeArgs({ ...a, design: "motion", stageLook: "dark" })).toBe(false);
    expect("stageLook" in writeArgs({ ...a, design: "classic", stageLook: "dark" })).toBe(false);
    expect(makeArgs("stage", "dark")).toEqual({ design: "stage", stageLook: "dark" });
    expect(makeArgs("stage", "reflection")).toEqual({ design: "stage", stageLook: "reflection" });
    expect(makeArgs("stage", "cream")).toEqual({ design: "stage", stageLook: "cream" });
    expect(makeArgs("stage", "cinematic")).toEqual({ design: "stage", stageLook: "cinematic" });
    expect(makeArgs("stage")).toEqual({ design: "stage", stageLook: "white" });
    expect(makeArgs("motion", "dark")).toEqual({ design: "motion" });
    expect(makeArgs("classic", "dark")).toEqual({});
  });
  it("reads the remembered look or uses white as the default", async () => {
    const { readStageLook } = await import("@/lib/prompt-story/types");
    expect(readStageLook("dark")).toBe("dark");
    expect(readStageLook("reflection")).toBe("reflection");
    expect(readStageLook("cream")).toBe("cream");
    expect(readStageLook("cinematic")).toBe("cinematic");
    expect(readStageLook(undefined)).toBe("white");
  });
  it("changing the look needs no rewrite: the stale notice ignores it", async () => {
    const { isStale } = await import("@/lib/prompt-story/form-design");
    const w = { brief: "b", scenes: 5 as const, format: "free" as const, design: "stage" as const, figure: null };
    expect(isStale(w, { ...w })).toBe(false);
    expect(isStale(w, { ...w, design: "motion" })).toBe(true);
    expect(isStale(w, { ...w, brief: "c" })).toBe(true);
  });
});
