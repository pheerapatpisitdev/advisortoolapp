import { describe, expect, it } from "vitest";
import { allowedFor, checkScene, checkStage, deviceAllowed } from "@/lib/prompt-story/check";
import { checkedPromptStory } from "@/lib/prompt-story/checked";
import { isUploadId } from "@/lib/scene-library/upload-rules";
import { paints, type StageLayout } from "@/lib/prompt-story/types";

const brief = "ค่าผ่าตัด 500,000 บาท";
const ok = (m: unknown, b = brief) => checkStage(m, allowedFor(b), deviceAllowed(b));

const layouts: StageLayout[] = [
  { kind: "hook", lines: ["ถ้าป่วยหนัก", "ใครจ่าย?"] },
  { kind: "split", bad: "คนไม่มีประกัน", good: "คนมีประกัน", trouble: "bills", troubleWord: "บิลพุ่ง", help: "shield", helpWord: "มีโล่" },
  { kind: "number", value: 500000, unit: "บาท", tag: "ค่าผ่าตัด", who: "คุณสมชาย", trouble: "hospital" },
  { kind: "rescue", who: "คุณสมชาย", help: "umbrella", helpWord: "มีร่ม", ticks: ["จ่ายแทนให้", "สบายใจ"] },
  { kind: "alone", who: "คุณสมชาย", trouble: "storm", troubleWord: "เจอพายุ" },
  { kind: "end", lines: ["ทักมา", "ปรึกษา", "ฟรีไม่มีเงื่อนไข"] },
];

describe("checkStage", () => {
  it.each(layouts)("passes a $kind layout and returns it equal", (m) => {
    expect(ok(m)).toEqual(m);
  });
  it("trims and single-spaces, and drops unknown keys", () => {
    expect(ok({ kind: "alone", who: "  คุณ   สมชาย ", trouble: "fire", troubleWord: " ไฟ ", extra: 1 })).toEqual({
      kind: "alone", who: "คุณ สมชาย", trouble: "fire", troubleWord: "ไฟ",
    });
  });
  it("passes number 500000 for the brief that gives it, fails for one that does not", () => {
    expect(ok(layouts[2])).toEqual(layouts[2]);
    const r = ok(layouts[2], "กลัวป่วย");
    expect(Array.isArray(r) && r.join(" ")).toContain("stage.value");
  });
  it("fails a trouble or help outside the lists", () => {
    const r = ok({ ...layouts[4], trouble: "flood" });
    expect(Array.isArray(r) && r.join(" ")).toContain("stage.trouble");
    const h = ok({ ...layouts[3], help: "gun" });
    expect(Array.isArray(h) && h.join(" ")).toContain("stage.help");
  });
  it("holds a pill to 16 letters", () => {
    expect(ok({ ...layouts[4], who: "ก".repeat(17) })).toBeInstanceOf(Array);
    expect(ok({ ...layouts[4], who: "ก".repeat(16) })).not.toBeInstanceOf(Array);
  });
  it("fails a forbidden word in a tick", () => {
    const r = ok({ ...layouts[3], ticks: ["เบี้ยถูก", "สบายใจ"] });
    expect(Array.isArray(r) && r.join(" ")).toContain("stage.ticks[0]");
  });
  it("lets a hook's small line be empty but not its big line", () => {
    expect(ok({ kind: "hook", lines: ["", "ทำไม?"] })).toEqual({ kind: "hook", lines: ["", "ทำไม?"] });
    expect(ok({ kind: "hook", lines: ["ทำไม?", ""] })).toBeInstanceOf(Array);
  });
  it("fails a number value of 0 or a string, and a 17-letter split pill", () => {
    const z = ok({ ...layouts[2], value: 0 });
    expect(Array.isArray(z) && z.join(" ")).toContain("stage.value");
    const t = ok({ ...layouts[2], value: "500000" });
    expect(Array.isArray(t) && t.join(" ")).toContain("stage.value");
    const b = ok({ ...layouts[1], bad: "ก".repeat(17) });
    expect(Array.isArray(b) && b.join(" ")).toContain("stage.bad");
    expect(ok({ ...layouts[1], bad: "ก".repeat(16) })).not.toBeInstanceOf(Array);
  });
  it("fails wrong shapes", () => {
    expect(ok({ kind: "nope" })).toBeInstanceOf(Array);
    expect(ok(null)).toBeInstanceOf(Array);
    expect(ok({ ...layouts[5], lines: ["ก", "ข"] })).toBeInstanceOf(Array);
    expect(ok({ ...layouts[3], ticks: ["ก"] })).toBeInstanceOf(Array);
    expect(ok({ ...layouts[5], lines: ["ก".repeat(11), "ข", "ค"] })).toBeInstanceOf(Array);
    expect(ok({ ...layouts[5], lines: ["ก", "ข".repeat(9), "ค"] })).toBeInstanceOf(Array);
    expect(ok({ ...layouts[2], value: 1.5 })).toBeInstanceOf(Array);
  });
  it("fails a stray figure in a word", () => {
    const r = ok({ ...layouts[4], troubleWord: "เสีย 99,999" });
    expect(Array.isArray(r) && r.join(" ")).toContain("99999");
  });
});

describe("checkScene with a stage layout", () => {
  it("passes a good one and reports a failing one", () => {
    const a = allowedFor(brief);
    expect(checkScene({ voice: "ก", screen: "ข", picture: "", stage: layouts[0] }, a, deviceAllowed(brief))).toEqual([]);
    const r = checkScene({ voice: "ก", screen: "ข", picture: "", stage: { ...layouts[4], trouble: "flood" } as never }, a);
    expect(r.join(" ")).toContain("stage.trouble");
  });
});

const DRAFT = "5853e0d0-6fbf-4a38-91d5-474b108a4905";
const form = (scenes: Record<string, unknown>[], over: Record<string, unknown> = {}) => ({
  draftId: DRAFT, brief, title: "ดูแลครอบครัว", caption: "ทักมาคุยกัน", scenes,
  style: "cartoon", painter: "standard", design: "stage", ...over,
});
const base = (o: Record<string, unknown> = {}) => ({ voice: "ประโยค", screen: "คำบนจอ", picture: "a family", stage: layouts[0], ...o });

type Out = { design?: string; scenes: { picture: string; device?: unknown; asset?: unknown; stage?: unknown; showFigure?: boolean }[] };

describe("checkedPromptStory with stage", () => {
  it("keeps design stage and drops picture, device and asset on every scene", () => {
    const device = { layout: "health2", amount: 500000 };
    const v = checkedPromptStory(form([base(), base({ device, asset: "u_x" }), base({ stage: layouts[2] })]), "F") as Out;
    expect(typeof v).toBe("object");
    expect(v.design).toBe("stage");
    for (const s of v.scenes) {
      expect(s.picture).toBe("");
      expect(s.device).toBeUndefined();
      expect(s.asset).toBeUndefined();
      expect(s.stage).toBeDefined();
      expect(paints(s as never, "stage")).toBe(false);
    }
    expect(v.scenes.filter((s) => paints(s as never, v.design as "stage")).length).toBe(0);
  });
  it("refuses a scene without a stage layout, naming the scene and why", () => {
    const r = checkedPromptStory(form([base(), base({ stage: undefined }), base()]), "F");
    expect(r).toBe("ฉากที่ 2: ยังไม่มีแบบฉาก");
  });
  it("refuses a scene whose stage fails, naming the scene and the box", () => {
    const r = checkedPromptStory(form([base(), base({ stage: { ...layouts[4], trouble: "flood" } }), base()]), "F");
    expect(r).toMatch(/^ฉากที่ 2: แบบฉาก เรื่องที่เจอ: /);
  });
  it("names the pill with a forbidden word, and the tick with a figure the brief never gave", () => {
    const pill = checkedPromptStory(form([base(), base({ stage: { ...layouts[1], good: "การันตี" } }), base()]), "F");
    expect(pill).toMatch(/^ฉากที่ 2: แบบฉาก คนที่สอง: /);
    const tick = checkedPromptStory(form([base(), base(), base({ stage: { ...layouts[3], ticks: ["จ่ายแทน 77,777", "สบายใจ"] } })]), "F");
    expect(tick).toMatch(/^ฉากที่ 3: แบบฉาก ข้อ 1: /);
    expect(tick).toContain("77777");
  });
  it("drops a style reference under stage, keeps it elsewhere", () => {
    const ref = "5853e0d0-6fbf-4a38-91d5-474b108a4906";
    const withRef = (design: string) => checkedPromptStory(form([base(), base(), base()], { design, styleRef: ref }), "F") as { styleRef?: string };
    expect(isUploadId(ref)).toBe(true);
    expect(withRef("stage").styleRef).toBeUndefined();
    expect(withRef("motion").styleRef).toBe(ref);
  });
  it("still keeps motion and drops an unknown design", () => {
    expect((checkedPromptStory(form([base(), base(), base()], { design: "motion" }), "F") as Out).design).toBe("motion");
    expect((checkedPromptStory(form([base(), base(), base()], { design: "classic" }), "F") as Out).design).toBeUndefined();
  });
});
