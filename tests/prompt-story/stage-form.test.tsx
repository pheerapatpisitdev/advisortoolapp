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
    expect(makeArgs("stage")).toEqual({ design: "stage" });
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
