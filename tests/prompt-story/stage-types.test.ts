import { describe, expect, it } from "vitest";
import { HELP_NAMES, STAGE_HELPS, STAGE_KINDS, STAGE_LIMITS, STAGE_TROUBLES, TROUBLE_NAMES, paints, pictureScenes, type PromptScene } from "@/lib/prompt-story/types";
import { designArg, readDesign, staleWords, writeArgs } from "@/lib/prompt-story/form-design";

const sc = (more: Partial<PromptScene> = {}): PromptScene => ({ voice: "v", screen: "s", picture: "p", ...more });

describe("paints in stage", () => {
  it("is false for a scene with picture words", () => {
    expect(paints(sc(), "stage")).toBe(false);
    expect(paints(sc({ showFigure: true }), "stage")).toBe(false);
  });
  it("is false even for a scene carrying a motion card", () => {
    expect(paints(sc({ motion: { kind: "card", tag: "t", chips: ["a", "b"] } }), "stage")).toBe(false);
  });
  it("leaves motion and no-design as before", () => {
    expect(paints(sc({ motion: { kind: "card", tag: "t", chips: ["a", "b"] } }), "motion")).toBe(true);
    expect(paints(sc({ motion: { kind: "hook", lines: ["a"], key: 0, icon: "fever" } }), "motion")).toBe(false);
    expect(paints(sc())).toBe(true);
    expect(paints(sc({ device: {} as never }))).toBe(false);
  });
  it("charges a stage script nothing", () => {
    expect(pictureScenes({ design: "stage", scenes: [sc(), sc(), sc(), sc(), sc()] })).toBe(0);
  });
});

describe("stage vocabulary", () => {
  it("names the kinds in order", () => {
    expect(STAGE_KINDS.map((k) => k.name)).toEqual(["เปิดคำถาม", "เทียบสองคน", "ตัวเลขใหญ่", "ของมาช่วย", "คนเดียวเจอเรื่อง", "คำปิดท้าย"]);
    expect(STAGE_KINDS.map((k) => k.id)).toEqual(["hook", "split", "number", "rescue", "alone", "end"]);
  });
  it("names every trouble and help", () => {
    expect(STAGE_TROUBLES.map((t) => TROUBLE_NAMES[t])).toEqual(["เมฆฝน", "เตียงโรงพยาบาล", "ไฟไหม้", "บิลค่ารักษาปลิว", "ร้านปิด", "ไม้เท้า"]);
    expect(STAGE_HELPS.map((h) => HELP_NAMES[h])).toEqual(["ร่ม", "โล่", "ห่วงชูชีพ", "ตาข่ายนิรภัย", "เสาค้ำบ้าน", "ร้านเปิดไฟ"]);
  });
  it("holds the limits", () => {
    expect(STAGE_LIMITS).toEqual({ small: 22, big: 22, pill: 16, word: 12, tag: 22, unit: 10, tick: 24, endSmall: 10, endBig: 8, endBottom: 26 });
  });
});

describe("the form's design", () => {
  it("reads the remembered design", () => {
    expect(readDesign(undefined)).toBe("stage");
    expect(readDesign("x")).toBe("stage");
    expect(readDesign("motion")).toBe("motion");
    expect(readDesign("classic")).toBe("classic");
  });
  it("sends stage to the server", () => {
    expect(designArg("stage")).toBe("stage");
    expect(writeArgs({ brief: "b", scenes: 5 as never, format: "9:16" as never, figure: null, design: "stage" }).design).toBe("stage");
  });
  it("names both looks when the form changed", () => {
    const w = staleWords("stage", "motion");
    expect(w).toContain("ละครตัวเส้น");
    expect(w).toContain("โมชันกราฟิก");
  });
});
