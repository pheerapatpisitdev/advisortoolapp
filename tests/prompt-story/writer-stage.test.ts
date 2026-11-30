import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkShots, checkStage } from "@/lib/prompt-story/check";
import { pictureScenes, plainShot, plainStage, STAGE_KINDS, type PromptScene } from "@/lib/prompt-story/types";

const chat = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ai/client", () => ({ chat: (...a: unknown[]) => chat(...a) }));
const { rewriteScene, writeStory } = await import("@/lib/prompt-story/writer");

const BRIEF = "ครอบครัวอายุ 40 ค่าห้อง 5000";
const sc = (stage: unknown, o: Record<string, unknown> = {}) => ({ voice: "วันนี้มาคุยเรื่องดูแลครอบครัวค่ะ", screen: "ดูแลครอบครัว", picture: "", showFigure: false, stage, ...o });
const hook = { kind: "hook", lines: ["", "ถ้าวันหนึ่งป่วยหนักล่ะ"] };
const split = { kind: "split", bad: "ไม่ได้เตรียม", good: "เตรียมไว้แล้ว", trouble: "storm", troubleWord: "ป่วยหนัก", help: "umbrella", helpWord: "ประกัน" };
const number = (value: number) => ({ kind: "number", value, unit: "บาท", tag: "ค่าห้องต่อวัน", who: "คนไม่ได้เตรียม", trouble: "bills" });
const rescue = { kind: "rescue", who: "คนที่เตรียมไว้", help: "umbrella", helpWord: "ประกัน", ticks: ["ค่าห้องมีคนช่วย", "เงินเก็บยังอยู่"] };
const end = { kind: "end", lines: ["เพราะ", "ร่ม", "ต้องกาง ก่อนป่วย"] };
const reply = (scenes: unknown[]) => JSON.stringify({ onTopic: true, refusal: "", title: "ดูแลครอบครัว", caption: "คุยกันได้เลย", scenes });
const ok = (stage: unknown) => !Array.isArray(checkStage(stage, new Set([40, 5000]), new Set([40, 5000])));
// round 2: a scene failing twice falls back to story shots, not a hook
const shotsOk = (shots: unknown) => { const r = checkShots(shots, new Set([40, 5000]), new Set([40, 5000])); return !(r.length && typeof r[0] === "string"); };

describe("writer: ละครตัวเส้น", () => {
  it("the stage prompt names every kind, the troubles and helps with their Thai, and asks for stage", async () => {
    const ask = vi.fn().mockResolvedValue("x");
    await writeStory({ brief: BRIEF, scenes: 5, design: "stage", ask });
    const sys = ask.mock.calls[0][0] as string;
    expect(sys).toContain('"stage"');
    for (const k of STAGE_KINDS) expect(sys).toContain(`"kind":"${k.id}"`);
    for (const k of STAGE_KINDS) expect(sys).toContain(k.name);
    expect(sys).toContain("storm (เมฆฝน)");
    expect(sys).toContain("umbrella (ร่ม)");
    expect(sys).toContain("ฉากแรกต้องเป็น hook");
    expect(sys).toContain("ฉากสุดท้ายต้องเป็น end");
    expect(sys).toContain("การเทียบสองคนอย่างน้อย 1 ฉาก");
    expect(sys).toContain("5000");
    expect(sys).toContain("<<<BRIEF_DATA>>>");
    expect(sys).toContain("ห้ามมีคำเหล่านี้");
    // no device, no motion, no picture words in this look
    expect(sys).not.toContain('"device"');
    expect(sys).not.toContain('"motion"');
    expect(sys).not.toContain("อุปกรณ์: ภาพที่ระบบวาดเอง");
  });

  it("a brief with no figure tells the model never to use number", async () => {
    const ask = vi.fn().mockResolvedValue("x");
    await writeStory({ brief: "อยากเล่าเรื่องการดูแลครอบครัว", scenes: 3, design: "stage", ask });
    expect(ask.mock.calls[0][0]).toContain("ห้ามใช้ number");
  });

  it("two scenes: no end asked for", async () => {
    const ask = vi.fn().mockResolvedValue("x");
    await rewriteScene({ brief: BRIEF, scenes: [{ voice: "ก", screen: "ข", picture: "", stage: plainStage("ข") }, { voice: "ก", screen: "ข", picture: "", stage: plainStage("ข") }], scene: 1, design: "stage", ask });
    expect(ask.mock.calls[0][0]).not.toContain("ฉากสุดท้ายต้องเป็น end");
  });

  it("the motion prompt is today's, byte for byte, and names no stage", async () => {
    const out: string[] = [];
    const ask = async (s: string, u: string) => { out.push(s, u); return "x"; };
    await writeStory({ brief: BRIEF, scenes: 5, design: "motion", ask });
    const draft: PromptScene[] = [0, 1, 2].map(() => ({ voice: "ก", screen: "ข", picture: "", motion: { kind: "hook", lines: ["ข"], key: -1, icon: "heart" } }));
    await rewriteScene({ brief: BRIEF, scenes: draft, scene: 1, design: "motion", ask });
    const all = out.join("\n=====\n");
    expect(createHash("sha256").update(all).digest("hex")).toBe("777a912f91b8cb30443d8cb06d8917753bf587325723cf7f63b2dc41563d6673");
    expect(all).not.toContain('"stage"');
  });

  it("a valid 5-scene reply comes back with its layouts, and no scene keeps picture words", async () => {
    const ask = vi.fn().mockResolvedValue(reply([sc(hook, { picture: "ห้องพัก" }), sc(split), sc(number(5000)), sc(rescue, { picture: "ร่มสีทอง" }), sc(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 5, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(ask).toHaveBeenCalledTimes(1);
    expect(r.notes).toEqual([]);
    expect(r.scenes.map((s) => s.stage?.kind)).toEqual(["hook", "split", "number", "rescue", "end"]);
    expect(r.scenes[2].stage).toEqual(number(5000));
    expect(r.scenes.every((s) => s.picture === "")).toBe(true);
    expect(r.scenes.every((s) => s.motion === undefined && s.device === undefined && s.asset === undefined)).toBe(true);
    expect(pictureScenes({ scenes: r.scenes, design: "stage" })).toBe(0);
  });

  it("a number the brief lacks is asked again with stage.value, then the scene keeps its words as plainShot of its screen", async () => {
    const own = { voice: "ค่าห้องวันนี้แพงกว่าที่คิดนะคะ", screen: "ค่าห้องแพง" };
    const ask = vi.fn().mockResolvedValue(reply([sc(hook), sc(split), sc(rescue), sc(number(12345), own), sc(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 5, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(ask).toHaveBeenCalledTimes(2);
    expect(ask.mock.calls[1].join("\n")).toContain("stage.value");
    expect(r.notes).toEqual([3]);
    expect(r.scenes[3]).toEqual({ ...own, picture: "", shots: [plainShot(own.screen)] });
    expect(plainShot(own.screen).words).toEqual(["", "ค่าห้องแพง"]);
    expect(shotsOk(r.scenes[3].shots)).toBe(true);
    expect(r.scenes[4].stage?.kind).toBe("end");
  });

  it("plainStage: a screen within the big line stays whole; a 30-letter one with a space splits at the last space that fits", () => {
    expect(plainStage("ค่าห้องแพง")).toEqual({ kind: "hook", lines: ["", "ค่าห้องแพง"] });
    const spaced = "ค่ารักษาแพงขึ้นทุกปี ไม่หยุดนะ";
    expect([...spaced].length).toBe(30);
    expect(plainStage(spaced)).toEqual({ kind: "hook", lines: ["ค่ารักษาแพงขึ้นทุกปี", "ไม่หยุดนะ"] });
    expect(ok(plainStage(spaced))).toBe(true);
    // the last space leaves a small line over 22, so an earlier one is taken
    const late = "ค่ารักษาพยาบาลแพง ทุกปี ไม่หยุดเลยนะคะ";
    expect(plainStage(late)).toEqual({ kind: "hook", lines: ["ค่ารักษาพยาบาลแพง", "ทุกปี ไม่หยุดเลยนะคะ"] });
    expect(ok(plainStage(late))).toBe(true);
    // no space: left whole, and fails the check
    expect(ok(plainStage("ค่ารักษาแพงขึ้นทุกปีไม่หยุดเลย"))).toBe(false);
  });

  it("a 30-letter screen with a space, its layout failing twice, keeps its own words as a split shot heading", async () => {
    const own = { voice: "ค่ารักษาขึ้นทุกปีนะคะ", screen: "ค่ารักษาแพงขึ้นทุกปี ไม่หยุดนะ" };
    const ask = vi.fn().mockResolvedValue(reply([sc(hook), sc({ kind: "nope" }, own), sc(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(r.notes).toEqual([1]);
    expect(r.scenes[1]).toEqual({ ...own, picture: "", shots: [{ place: "empty", cast: [{ action: "stand" }], props: [], camera: "wide", words: ["ค่ารักษาแพงขึ้นทุกปี", "ไม่หยุดนะ"] }] });
  });

  it("a 30-letter screen with no space, failing twice, takes the fixed outline with a shot that passes", async () => {
    const long = { screen: "ค่ารักษาแพงขึ้นทุกปีไม่หยุดเลย" };
    expect([...long.screen].length).toBe(30);
    const ask = vi.fn().mockResolvedValue(reply([sc(hook), sc({ kind: "nope" }, long), sc(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(r.notes).toEqual([1]);
    expect(r.scenes[1].picture).toBe("");
    expect(r.scenes[1].screen).toBe("ช่วยให้ครอบครัวไปต่อได้");
    expect(r.scenes[1].stage).toBeUndefined();
    expect(r.scenes[1].shots?.[0].words).toEqual(["ช่วยให้ครอบครัว", "ไปต่อได้"]);
    expect(shotsOk(r.scenes[1].shots)).toBe(true);
  });

  it("a scene whose own words fail twice takes the fixed outline, its shot one that passes", async () => {
    const ask = vi.fn().mockResolvedValue(reply([sc(hook), sc(split, { voice: "ค่าห้อง 99999 บาท" }), sc(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(r.notes).toEqual([1]);
    expect(r.scenes[1].voice).toBe("ประกันช่วยให้ครอบครัวยังไปต่อได้ เมื่อมีเรื่องไม่คาดคิดเกิดขึ้น");
    expect(r.scenes[1].picture).toBe("");
    expect(r.scenes[1].motion).toBeUndefined();
    expect(shotsOk(r.scenes[1].shots)).toBe(true);
  });

  it("a scene with no stage is asked again, and a good retry is kept", async () => {
    const ask = vi.fn().mockResolvedValueOnce(reply([sc(hook), sc(undefined), sc(end)])).mockResolvedValueOnce(reply([sc(hook), sc(split), sc(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(ask).toHaveBeenCalledTimes(2);
    expect(r.notes).toEqual([]);
    expect(r.scenes[1].stage).toEqual(split);
  });

  it("a device, a library part or a motion on a reply scene never comes back", async () => {
    const device = { layout: "room", title: ["ค่าห้อง", "ต่อคืน"], plan: 5000, planName: "" };
    const ask = vi.fn().mockResolvedValue(reply([sc(hook), sc(split, { device, asset: "x", motion: { kind: "hook", lines: ["ก"], key: -1, icon: "heart" } }), sc(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(ask).toHaveBeenCalledTimes(1);
    expect(r.scenes[1]).toEqual({ voice: "วันนี้มาคุยเรื่องดูแลครอบครัวค่ะ", screen: "ดูแลครอบครัว", picture: "", stage: split });
  });

  it("the premium card scene keeps its stage (the make check wants one on every stage scene)", async () => {
    const figure = { plan: "LIFEPROTECT", variant: "x", sex: "M", age: 40, sumAssured: 3_000_000, annual: 99_999, monthly: 8_400 } as never;
    const ask = vi.fn().mockResolvedValue(reply([sc(hook), sc(split, { showFigure: true }), sc(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", figure, ask });
    if (!r.ok) throw new Error("not ok");
    expect(ask).toHaveBeenCalledTimes(1);
    expect(r.scenes[1]).toMatchObject({ showFigure: true, stage: split, picture: "" });
  });

  it("the model: the call motion makes", async () => {
    chat.mockReset();
    chat.mockResolvedValue({ text: "x" });
    await writeStory({ brief: BRIEF, scenes: 5, design: "stage" });
    expect(chat).toHaveBeenCalledWith(expect.objectContaining({
      tier: "small", task: "prompt-story-script", json: true, prefer: "claude-sonnet-5", within: ["gemini-3.7-flash", "gpt-5"], effort: "low",
      maxTokens: 3150, timeoutMs: 60_000,
    }));
  });

  describe("rewriteScene", () => {
    const draft: PromptScene[] = [
      { voice: "หนึ่งค่ะ", screen: "เปิด", picture: "", stage: { kind: "hook", lines: ["", "เปิด"] } },
      { voice: "สองค่ะ", screen: "กลาง", picture: "", stage: { kind: "hook", lines: ["", "กลาง"] } },
      { voice: "สามค่ะ", screen: "ท้าย", picture: "", stage: { kind: "end", lines: ["เพราะ", "ร่ม", "ต้องกาง ก่อนป่วย"] } },
    ];
    beforeEach(() => chat.mockReset());
    it("returns a scene with a checked stage, no picture words, no device", async () => {
      const device = { layout: "room", title: ["ค่าห้อง", "ต่อคืน"], plan: 5000, planName: "" };
      const ask = vi.fn().mockResolvedValue(JSON.stringify({ scene: sc({ ...number(5000), tag: "  ค่าห้อง  " }, { picture: "บิล", device }) }));
      const r = await rewriteScene({ brief: BRIEF, scenes: draft, scene: 1, design: "stage", ask });
      if (!r.ok) throw new Error("not ok");
      expect(r.scene.stage).toEqual({ ...number(5000), tag: "ค่าห้อง" });
      expect(r.scene.picture).toBe("");
      expect(r.scene.device).toBeUndefined();
      const [sys, user] = ask.mock.calls[0] as string[];
      expect(sys).toContain('"stage"');
      expect(user).toContain("แบบฉาก end");
      expect(user).not.toContain("อุปกรณ์");
    });
    it("a layout that fails twice is refused", async () => {
      const ask = vi.fn().mockResolvedValue(JSON.stringify({ scene: sc(number(12345)) }));
      const r = await rewriteScene({ brief: BRIEF, scenes: draft, scene: 1, design: "stage", ask });
      expect(r.ok).toBe(false);
      expect(ask).toHaveBeenCalledTimes(2);
      expect(ask.mock.calls[1].join("\n")).toContain("stage.value");
    });
  });
});
