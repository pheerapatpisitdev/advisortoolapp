import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { checkStage } from "@/lib/prompt-story/check";
import {
  editStageAt, NUMBER_NEEDS, needLayoutWords, stageDefault, stageGapAt, stageGaps, toKindAt, toStage, toStageKindAt, type StageDraft,
} from "@/lib/prompt-story/editor-state";
import { HELP_NAMES, STAGE_KINDS, STAGE_LIMITS, TROUBLE_NAMES, type PromptScene, type StageLayout } from "@/lib/prompt-story/types";

// the actions are server code: the editor is drawn here only for its markup
vi.mock("@/app/studio/prompt-story/actions", () => ({ rewritePromptScene: vi.fn() }));
const { ScriptEditor } = await import("@/app/studio/prompt-story/ScriptEditor");
const { StagePreview } = await import("@/app/studio/prompt-story/StagePreview");

/** ละครตัวเส้น in the script editor (Task 8): a kind per scene, its props and words, and a live preview */

const room = { layout: "room" as const, title: ["ค่าห้อง", "ต่อคืน"] as [string, string], plan: 5500, real: 6000, planName: "Silver" };
const scene = (over: Partial<PromptScene> = {}): PromptScene => ({ voice: "ลูกป่วยต้องนอนโรงพยาบาล", screen: "ลูกป่วย ค่ารักษาเท่าไหร่", picture: "", ...over });
const hook: StageLayout = { kind: "hook", lines: ["ลูกป่วยหนึ่งครั้ง", "ค่ารักษาเท่าไหร่"] };
const split: StageLayout = { kind: "split", bad: "ไม่เตรียม", good: "เตรียมไว้", trouble: "hospital", troubleWord: "นอน รพ.", help: "shield", helpWord: "แผนดูแล" };
const number: StageLayout = { kind: "number", value: 68000, unit: "บาท", tag: "ค่ารักษาเฉลี่ย", who: "คุณพ่อ", trouble: "bills" };
const rescue: StageLayout = { kind: "rescue", who: "คุณแม่", help: "ring", helpWord: "แผนช่วย", ticks: ["วงเงินพอ", "ต่ออายุได้"] };
const alone: StageLayout = { kind: "alone", who: "คนเดียว", trouble: "fire", troubleWord: "ไฟไหม้บ้าน" };
const end: StageLayout = { kind: "end", lines: ["เพราะ", "รักษา", "ไม่ต้องกังวลเรื่องเงิน"] };

describe("stageDefault", () => {
  it("a big number takes the figure the scene says, else the first, else it is refused", () => {
    const m = stageDefault("number", scene({ voice: "ค่าผ่าตัด 500,000 บาท" }), [500000]);
    expect(m).toMatchObject({ kind: "number", value: 500000, unit: "บาท" });
    expect(stageDefault("number", scene(), [5, 68000])).toMatchObject({ kind: "number", value: 5 });
    expect(stageDefault("number", scene(), [])).toBe(NUMBER_NEEDS);
    expect(stageDefault("number", scene(), [0, 1.5])).toBe(NUMBER_NEEDS);
  });

  it("the hook's big line is the screen words, the end's bottom line too with its big word left for the agent", () => {
    expect(stageDefault("hook", scene({ screen: "ลูกป่วย" }), [])).toEqual({ kind: "hook", lines: ["", "ลูกป่วย"] });
    expect(stageDefault("end", scene({ screen: "ทักมาคุยกันได้" }), [])).toEqual({ kind: "end", lines: ["เพราะ", "", "ทักมาคุยกันได้"] });
  });

  it("a split and an alone start in the storm, a rescue and a split's help with the umbrella, every word left empty", () => {
    expect(stageDefault("split", scene(), [])).toEqual({ kind: "split", bad: "", good: "", trouble: "storm", troubleWord: "", help: "umbrella", helpWord: "" });
    expect(stageDefault("alone", scene(), [])).toEqual({ kind: "alone", who: "", trouble: "storm", troubleWord: "" });
    expect(stageDefault("rescue", scene(), [])).toEqual({ kind: "rescue", who: "", help: "umbrella", helpWord: "", ticks: ["", ""] });
  });

  it("never starts from more than a slot holds", () => {
    const long = scene({ screen: "ค่ารักษาพยาบาล ของลูกน้อย แพงขึ้นทุกปีนะ" });
    for (const k of STAGE_KINDS) {
      const m = stageDefault(k.id, long, [68000]);
      expect(typeof m).toBe("object");
      const o = m as Record<string, unknown>;
      for (const v of Object.values(o)) {
        if (typeof v === "string" && v !== o.kind) expect([...v].length).toBeLessThanOrEqual(26);
      }
    }
    const e = stageDefault("end", long, []) as Extract<StageLayout, { kind: "end" }>;
    expect([...e.lines[2]].length).toBeLessThanOrEqual(STAGE_LIMITS.endBottom);
    const n = stageDefault("number", long, [68000]) as Extract<StageLayout, { kind: "number" }>;
    expect([...n.tag].length).toBeLessThanOrEqual(STAGE_LIMITS.tag);
  });
});

describe("the layout moves", () => {
  it("toStage puts the layout on the scene and drops a device, a part, a motion layout and the picture", () => {
    const s = scene({ device: room, asset: "11111111-1111-4111-8111-111111111111", picture: "แม่กอดลูก", showFigure: true });
    const t = toStage(s, hook);
    expect(t).toEqual({ voice: s.voice, screen: s.screen, picture: "", showFigure: true, stage: hook });
    expect(toStage({ ...s, motion: { kind: "full", lines: ["x"], key: -1 } }, hook)).not.toHaveProperty("motion");
  });

  it("switching scene 1 hook → split → hook restores the typed line, and the split it left too", () => {
    let d: StageDraft = { scenes: [scene({ stage: hook }), scene({ stage: number })] };
    d = editStageAt(d, 0, { ...hook, lines: ["แก้แล้ว", "ค่ารักษาเท่าไหร่"] });
    const toSplit = toStageKindAt(d, 0, "split", [68000]);
    if (typeof toSplit === "string") throw new Error(toSplit);
    expect(toSplit.scenes[0].stage?.kind).toBe("split");
    const back = toStageKindAt(editStageAt(toSplit, 0, { ...split }), 0, "hook", [68000]);
    if (typeof back === "string") throw new Error(back);
    expect(back.scenes[0].stage).toEqual({ kind: "hook", lines: ["แก้แล้ว", "ค่ารักษาเท่าไหร่"] });
    const again = toStageKindAt(back, 0, "split", [68000]);
    if (typeof again === "string") throw new Error(again);
    expect(again.scenes[0].stage).toEqual(split);
    expect(again.scenes[1]).toBe(d.scenes[1]);
  });

  it("the same kind again changes nothing; a big number with no figure is refused and the layout stays", () => {
    const d: StageDraft = { scenes: [scene({ stage: hook })] };
    expect(toStageKindAt(d, 0, "hook", [])).toBe(d);
    expect(toStageKindAt(d, 0, "number", [])).toBe(NUMBER_NEEDS);
  });

  it("a stale device or picture goes when a kind is chosen, and the motion shelf is not touched", () => {
    const d: StageDraft = { scenes: [scene({ device: room, picture: "ภาพเก่า" })] };
    const r = toStageKindAt(d, 0, "hook", []);
    if (typeof r === "string") throw new Error(r);
    expect(r.scenes[0]).not.toHaveProperty("device");
    expect(r.scenes[0].picture).toBe("");
    // toKindAt (motion) is the same shape and unaffected
    expect(typeof toKindAt({ scenes: [scene()] }, 0, "hook", [])).toBe("object");
  });
});

describe("stageGapAt", () => {
  it("counts the words still empty, a hook's small line excepted, and each default passes checkStage once filled", () => {
    expect(stageGaps({ kind: "hook", lines: ["", "ลูกป่วย"] })).toBe(0);
    expect(stageGaps({ kind: "hook", lines: ["", ""] })).toBe(1);
    expect(stageGaps(stageDefault("split", scene(), []) as StageLayout)).toBe(4);
    expect(stageGaps(stageDefault("rescue", scene(), []) as StageLayout)).toBe(4);
    expect(stageGaps(stageDefault("alone", scene(), []) as StageLayout)).toBe(2);
    expect(stageGaps(stageDefault("end", scene(), []) as StageLayout)).toBe(1);
    for (const m of [hook, split, number, rescue, alone, end]) {
      expect(stageGaps(m)).toBe(0);
      expect(Array.isArray(checkStage(m, new Set(), new Set([68000])))).toBe(false);
    }
  });

  it("names the first scene with an empty required word, never the premium card's", () => {
    expect(stageGapAt([scene({ stage: hook }), scene({ stage: split })])).toBeNull();
    expect(stageGapAt([scene({ stage: hook }), scene({ stage: { ...split, helpWord: " " } }), scene({ stage: { ...alone, who: "" } })])).toBe(1);
    expect(stageGapAt([scene({ stage: { ...alone, who: "" }, showFigure: true }), scene({ stage: hook })])).toBeNull();
    expect(stageGapAt([scene()])).toBeNull();
    expect(needLayoutWords(2)).toMatch(/^ฉากที่ 2 /);
  });
});

describe("ScriptEditor in ละครตัวเส้น", () => {
  const draft = {
    id: "d", title: "ลูกป่วย", caption: "", left: 3,
    scenes: [
      scene({ stage: hook }), scene({ stage: split }), scene({ voice: "ค่ารักษา 68,000 บาท", stage: number }),
      scene({ stage: rescue }), scene({ stage: alone }), scene({ stage: end }),
      scene({ voice: "เช่น ปีละ 5,500 บาท", showFigure: true, stage: hook }),
      scene({ device: room, picture: "ภาพเก่า" }),
    ],
  };
  const html = renderToStaticMarkup(createElement(ScriptEditor, { draft, notes: [], onChange: () => {}, forDevice: new Set([68000, 5500, 6000]), design: "stage" }));

  it("names each scene's choice แบบของฉาก with the six kinds only, the scene's own checked", () => {
    expect(html).toContain('aria-label="แบบของฉาก 1"');
    expect(html).toContain("เปิดคำถาม");
    for (const k of STAGE_KINDS) expect(html.match(new RegExp(`>${k.name}<`, "g"))?.length).toBeGreaterThanOrEqual(draft.scenes.length);
    expect(html).toMatch(/<button[^>]*role="radio"[^>]*aria-checked="true"[^>]*>เปิดคำถาม</);
    expect(html).toMatch(/<button[^>]*role="radio"[^>]*aria-checked="true"[^>]*>คำปิดท้าย</);
  });

  it("has no picture, device or library choice, nor their words", () => {
    expect(html).not.toContain("ภาพ AI");
    expect(html).not.toContain("อุปกรณ์");
    expect(html).not.toContain("ภาพจากคลัง");
    expect(html).not.toContain('aria-label="ภาพฉาก');
    expect(html).not.toContain("คำบรรยายภาพ");
  });

  it("says every scene is drawn by the system, free", () => {
    expect(html).toContain("ละครตัวเส้น 8 ฉาก · ระบบวาดทุกฉาก (ไม่คิดค่ารูป)");
    expect(html).toContain("ระบบวาดทุกฉาก");
    expect(html).toContain("เขียนฉากนี้ใหม่ได้อีก 3 ครั้ง");
    expect(html).not.toContain("ใส่คำบรรยายภาพของฉาก");
  });

  it("shows each kind's fields with the owner's labels and the limits", () => {
    for (const label of [
      "บรรทัดบน", "คำถามใหญ่", "ป้ายคนไม่เตรียม", "ป้ายคนเตรียมไว้", "เรื่องร้าย", "คำบนเรื่องร้าย", "ของช่วย", "คำบนของช่วย", "ตัวเลขนี้คือ",
      "ตัวเลข (มาจากโจทย์ แก้ไม่ได้)", "หน่วย", "ป้ายคน", "ติ๊กที่ 1", "ติ๊กที่ 2", "บรรทัดเล็ก", "คำใหญ่", "บรรทัดล่าง",
    ]) expect(html, label).toContain(label);
    for (const name of [...Object.values(TROUBLE_NAMES), ...Object.values(HELP_NAMES)]) expect(html, name).toContain(`>${name}<`);
    expect(html).toMatch(/<input[^>]*aria-label="คำถามใหญ่ ฉาก 1"[^>]*maxLength="22"/);
    expect(html).toMatch(/<input[^>]*aria-label="ป้ายคนไม่เตรียม ฉาก 2"[^>]*maxLength="16"/);
    expect(html).toMatch(/<input[^>]*aria-label="คำบนเรื่องร้าย ฉาก 2"[^>]*maxLength="12"/);
    expect(html).toMatch(/<input[^>]*aria-label="ตัวเลข \(มาจากโจทย์ แก้ไม่ได้\) ฉาก 3"[^>]*readOnly=""[^>]*value="68,000"/);
    expect(html).toMatch(/<input[^>]*aria-label="ติ๊กที่ 1 ฉาก 4"[^>]*maxLength="24"/);
    expect(html).toMatch(/<input[^>]*aria-label="คำใหญ่ ฉาก 6"[^>]*maxLength="8"/);
    expect(html).toMatch(/<input[^>]*aria-label="บรรทัดล่าง ฉาก 6"[^>]*maxLength="26"/);
  });

  it("each scene gets a live preview, the figure card's too", () => {
    expect(html.match(/ภาพตัวอย่างฉาก \d/g)?.length).toBe(draft.scenes.length);
    expect(html).toContain("family=Kanit:wght@500;800");
  });

  it("an empty box says so", () => {
    const gapped = renderToStaticMarkup(createElement(ScriptEditor, {
      draft: { ...draft, scenes: [scene({ stage: { ...split, helpWord: "" } })] }, notes: [], onChange: () => {}, forDevice: new Set<number>(), design: "stage",
    }));
    expect(gapped).toContain("ยังมีช่องว่าง");
  });
});

describe("StagePreview", () => {
  it("draws the scene in a framed box with Kanit, and the figure card as itself", () => {
    const html = renderToStaticMarkup(createElement(StagePreview, { scene: scene({ stage: hook }), size: "portrait", label: "ตัวอย่าง", still: true }));
    expect(html).toContain('role="img"');
    expect(html).toContain("family=Kanit:wght@500;800");
    expect(html).toContain("ค่ารักษาเท่าไหร่");
  });

  it("the premium card's scene is said, not drawn", () => {
    const html = renderToStaticMarkup(createElement(StagePreview, { scene: scene({ stage: hook, showFigure: true }), size: "square" }));
    expect(html).toContain("การ์ดเบี้ยจริง (ระบบวาด)");
    expect(html).not.toContain("<svg");
  });
});
