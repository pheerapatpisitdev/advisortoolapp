import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  ACTION_NAMES, CAMERA_NAMES, PLACE_NAMES, PROP_NAMES, STAGE_ACTIONS, STAGE_CAMERAS, STAGE_PLACES, STAGE_PROPS, plainShot, type PromptScene,
} from "@/lib/prompt-story/types";

const chat = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ai/client", () => ({ chat: (...a: unknown[]) => chat(...a) }));
import { shotsPass } from "./shots-pass";

const { rewriteScene, writeStory } = await import("@/lib/prompt-story/writer");

const BRIEF = "ครอบครัวอายุ 40 ค่าห้อง 5000";
const passes = (shots: unknown) => shotsPass(shots);

const words = { voice: "วันนี้มาคุยเรื่องดูแลครอบครัวค่ะ", screen: "ดูแลครอบครัว", picture: "", showFigure: false };
const withStage = (stage: unknown, o: Record<string, unknown> = {}) => ({ ...words, stage, ...o });
const withShots = (shots: unknown, o: Record<string, unknown> = {}) => ({ ...words, shots, ...o });
const hook = { kind: "hook", lines: ["", "ถ้าวันหนึ่งป่วยหนักล่ะ"] };
const end = { kind: "end", lines: ["เพราะ", "ร่ม", "ต้องกาง ก่อนป่วย"] };
const walk = { place: "shop", cast: [{ action: "walk", label: "แม่ค้า" }], props: [{ kind: "box" }], camera: "follow", words: ["แม่ค้าออนไลน์", "ขายดีทุกวัน"] };
const fall = { place: "shop", cast: [{ action: "clutch", then: "kneel" }], props: [{ kind: "heart" }], camera: "zoomIn", words: ["วันหนึ่ง", "เจ็บหน้าอกกะทันหัน"] };
const bill = { place: "hospital", cast: [{ action: "lie" }], props: [{ kind: "bill" }, { kind: "number", value: 5000, unit: "บาท" }], camera: "wide", words: ["", "ค่าห้องต่อวัน"] };
const both = {
  place: "shop", cast: [{ action: "sad", label: "ไม่มีประกัน" }, { action: "cheer", label: "มีประกัน" }],
  props: [{ kind: "closed", word: "ปิดร้าน" }, { kind: "umbrella", word: "ประกัน" }], camera: "split", words: ["คนหนึ่งปิดร้าน", "อีกคนยังเปิดต่อ"],
};
const reply = (scenes: unknown[]) => JSON.stringify({ onTopic: true, refusal: "", title: "ดูแลครอบครัว", caption: "คุยกันได้เลย", scenes });

describe("writer: ละครตัวเส้น storyboard shots", () => {
  it("the stage prompt names every action, place, prop and camera id with its Thai, the limits, and asks for shots or stage", async () => {
    const ask = vi.fn().mockResolvedValue("x");
    await writeStory({ brief: BRIEF, scenes: 5, design: "stage", ask });
    const sys = ask.mock.calls[0][0] as string;
    expect(sys).toContain('"shots"');
    expect(sys).toContain('"stage"');
    for (const a of STAGE_ACTIONS) expect(sys).toContain(`${a} (${ACTION_NAMES[a]})`);
    for (const p of STAGE_PLACES) expect(sys).toContain(`${p} (${PLACE_NAMES[p]})`);
    for (const p of STAGE_PROPS) expect(sys).toContain(`${p} (${PROP_NAMES[p]})`);
    for (const c of STAGE_CAMERAS) expect(sys).toContain(`${c} (${CAMERA_NAMES[c]})`);
    expect(sys).toContain("ช็อตละ 1–2 คน");
    expect(sys).toContain("ของ 0–2 ชิ้น");
    expect(sys).toContain("ใช้ shots อย่างน้อย 3 ฉาก");
    expect(sys).toContain("ห้ามใส่ทั้งสองอย่าง");
    expect(sys).toContain("then");
    expect(sys).toContain("camera split ต้องมี 2 คน");
    expect(sys).toContain("ต้องมี unit");
    expect(sys).toContain('"shots": [ช็อต 1–3 ช็อต ดูข้างบน] (หรือ "stage": {ฉากพิเศษ ดูข้างบน} แทน)}');
    // 3–5 scenes: the comparison is a wish; more: a rule
    expect(sys).toContain("ถ้าเข้ากับเรื่อง ควรมีการเทียบสองคนอย่างน้อย 1 ฉาก");
    const ask8 = vi.fn().mockResolvedValue("x");
    await writeStory({ brief: BRIEF, scenes: 8, design: "stage", ask: ask8 });
    expect(ask8.mock.calls[0][0]).toContain("- ต้องมีการเทียบสองคนอย่างน้อย 1 ฉาก");
    // a 3-scene clip leaves room for two shot scenes: only the opening is a special one
    const ask3 = vi.fn().mockResolvedValue("x");
    await writeStory({ brief: BRIEF, scenes: 3, design: "stage", ask: ask3 });
    expect(ask3.mock.calls[0][0]).toContain("ใช้ shots อย่างน้อย 2 ฉาก");
    expect(ask3.mock.calls[0][0]).not.toContain("ฉากสุดท้ายต้องเป็น end");
  });

  it("the prompt's one shots example is itself a scene that passes", async () => {
    const ask = vi.fn().mockResolvedValue("x");
    await writeStory({ brief: BRIEF, scenes: 5, design: "stage", ask });
    const line = (ask.mock.calls[0][0] as string).split("\n").filter((l) => l.startsWith("- ตัวอย่างฉากแบบ shots: "));
    expect(line).toHaveLength(1);
    const example = JSON.parse(line[0].slice("- ตัวอย่างฉากแบบ shots: ".length)) as Record<string, unknown>;
    expect(example.stage).toBeUndefined();
    expect(Array.isArray(example.shots) && example.shots.length).toBeGreaterThanOrEqual(2);
    expect(passes(example.shots)).toBe(true);
    // the example carries no figure the model could copy
    expect(line[0]).not.toMatch(/\d/);
  });

  it("a reply mixing special and shot scenes comes back checked, in one call", async () => {
    const ask = vi.fn().mockResolvedValue(reply([withStage(hook), withShots([walk, fall]), withShots([bill]), withShots([both, walk, fall]), withStage(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 5, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(ask).toHaveBeenCalledTimes(1);
    expect(r.notes).toEqual([]);
    expect(r.scenes.map((s) => (s.stage ? s.stage.kind : s.shots?.length))).toEqual(["hook", 2, 1, 3, "end"]);
    expect(r.scenes[1].shots).toEqual([walk, fall]);
    expect(r.scenes[2].shots?.[0].props[1]).toEqual({ kind: "number", value: 5000, unit: "บาท" });
    expect(r.scenes[3].shots?.[0].cast).toHaveLength(2);
    for (const s of r.scenes) expect(Boolean(s.stage) !== Boolean(s.shots)).toBe(true);
    expect(r.scenes.every((s) => s.picture === "" && !s.motion && !s.device)).toBe(true);
  });

  it("a shot with action dance is asked again with its shots[0] reason, then becomes plainShot of the screen", async () => {
    const own = { voice: "แม่ค้าคนนี้ขายดีทุกวันค่ะ", screen: "ขายดีทุกวัน" };
    const dance = { ...walk, cast: [{ action: "dance" }] };
    const ask = vi.fn().mockResolvedValue(reply([withStage(hook), withShots([dance], own), withStage(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(ask).toHaveBeenCalledTimes(2);
    const retry = ask.mock.calls[1].join("\n");
    expect(retry).toContain("ฉากที่ 2");
    expect(retry).toContain("shots[0].cast[0].action");
    expect(r.notes).toEqual([1]);
    expect(r.scenes[1]).toEqual({ ...own, picture: "", shots: [plainShot(own.screen)] });
    expect(passes(r.scenes[1].shots)).toBe(true);
  });

  it("a good retry is kept", async () => {
    const dance = { ...walk, cast: [{ action: "dance" }] };
    const ask = vi.fn()
      .mockResolvedValueOnce(reply([withStage(hook), withShots([dance]), withStage(end)]))
      .mockResolvedValueOnce(reply([withStage(hook), withShots([walk, fall]), withStage(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(ask).toHaveBeenCalledTimes(2);
    expect(r.notes).toEqual([]);
    expect(r.scenes[1].shots).toEqual([walk, fall]);
  });

  it("four shots, or a number the brief lacks, are asked again with the reason", async () => {
    const ask = vi.fn().mockResolvedValue(reply([withShots([walk, fall, walk, fall]), withShots([{ ...bill, props: [{ kind: "number", value: 12345, unit: "บาท" }] }]), withStage(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    const retry = ask.mock.calls[1].join("\n");
    expect(retry).toContain("shots: ใส่ได้ 1–3 ช็อต");
    expect(retry).toContain("shots[0].props[0].value");
    expect(r.notes).toEqual([0, 1]);
    expect(r.scenes[0].shots).toEqual([plainShot(words.screen)]);
    expect(r.scenes[1].shots).toEqual([plainShot(words.screen)]);
  });

  it("a screen too long for the heading keeps the scene's own words, the heading cut to fit", async () => {
    const long = { screen: "ค่ารักษาแพงขึ้นทุกปีไม่หยุดเลย" };
    expect(passes([plainShot(long.screen)])).toBe(false);
    const ask = vi.fn().mockResolvedValue(reply([withStage(hook), withShots([{ ...walk, place: "moon" }], long), withStage(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(r.notes).toEqual([1]);
    expect(r.scenes[1].screen).toBe(long.screen);
    expect(r.scenes[1].voice).toBe(words.voice);
    expect(r.scenes[1].stage).toBeUndefined();
    expect(r.scenes[1].shots).toEqual([{ place: "empty", cast: [{ action: "stand" }], props: [], camera: "wide", words: ["", "ค่ารักษาแพงขึ้นทุกปีไ"] }]);
    expect(passes(r.scenes[1].shots)).toBe(true);
  });

  it("a scene with both: its shots are kept when they pass, else its stage when it passes; never both, and not asked again", async () => {
    const ask = vi.fn().mockResolvedValue(reply([withShots([walk], { stage: hook }), withShots([{ ...walk, camera: "pan" }], { stage: hook }), withStage(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(ask).toHaveBeenCalledTimes(1);
    expect(r.scenes[0]).toEqual({ voice: words.voice, screen: words.screen, picture: "", shots: [walk] });
    expect(r.scenes[1]).toEqual({ voice: words.voice, screen: words.screen, picture: "", stage: hook });
  });

  it("a scene with both failing is asked again with its shots' reasons", async () => {
    const ask = vi.fn().mockResolvedValue(reply([withStage(hook), withShots([{ ...walk, camera: "pan" }], { stage: { kind: "nope" } }), withStage(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(ask.mock.calls[1].join("\n")).toContain("shots[0].camera");
    expect(r.scenes[1].shots).toEqual([plainShot(words.screen)]);
  });

  it("a scene with neither is asked again, naming both", async () => {
    const ask = vi.fn().mockResolvedValue(reply([withStage(hook), { ...words }, withStage(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(ask.mock.calls[1].join("\n")).toContain("stage หรือ shots");
    expect(r.notes).toEqual([1]);
  });

  it("the premium card scene keeps its shots", async () => {
    const figure = { plan: "LIFEPROTECT", variant: "x", sex: "M", age: 40, sumAssured: 3_000_000, annual: 99_999, monthly: 8_400 } as never;
    const ask = vi.fn().mockResolvedValue(reply([withStage(hook), withShots([walk], { showFigure: true }), withStage(end)]));
    const r = await writeStory({ brief: BRIEF, scenes: 3, design: "stage", figure, ask });
    if (!r.ok) throw new Error("not ok");
    expect(r.scenes[1]).toMatchObject({ showFigure: true, shots: [walk], picture: "" });
  });

  it("rewriteScene returns checked shots and tells the model which scenes hold shots", async () => {
    const draft: PromptScene[] = [
      { voice: "หนึ่งค่ะ", screen: "เปิด", picture: "", stage: { kind: "hook", lines: ["", "เปิด"] } },
      { voice: "สองค่ะ", screen: "กลาง", picture: "", shots: [plainShot("กลาง"), plainShot("กลาง")] },
      { voice: "สามค่ะ", screen: "ท้าย", picture: "", stage: { kind: "end", lines: ["เพราะ", "ร่ม", "ต้องกาง ก่อนป่วย"] } },
    ];
    const ask = vi.fn()
      .mockResolvedValueOnce(JSON.stringify({ scene: withShots([{ ...walk, cast: [{ action: "dance" }] }]) }))
      .mockResolvedValueOnce(JSON.stringify({ scene: withShots([fall]) }));
    const r = await rewriteScene({ brief: BRIEF, scenes: draft, scene: 0, design: "stage", ask });
    if (!r.ok) throw new Error("not ok");
    expect(r.scene.shots).toEqual([fall]);
    expect(r.scene.stage).toBeUndefined();
    const [sys, user] = ask.mock.calls[0] as string[];
    expect(sys).toContain('"shots"');
    expect(user).toContain("ช็อตเล่าเรื่อง 2 ช็อต");
    expect(ask.mock.calls[1].join("\n")).toContain("shots[0].cast[0].action");
  });

  it("a 12-scene storyboard of near-full 3-shot scenes fits the reply budget; motion's budget is unchanged", async () => {
    const th = (n: number) => "ก".repeat(n);
    const full = {
      place: "hospital", cast: [{ action: "clutch", then: "kneel", label: th(16) }, { action: "cheer", label: th(16) }],
      props: [{ kind: "umbrella", word: th(12) }, { kind: "number", value: 5000, unit: th(4) }], camera: "split", words: [th(22), th(22)],
    };
    const scene = (x: Record<string, unknown>) => ({ voice: th(120), screen: th(30), picture: "", showFigure: false, ...x });
    const scenes = [scene({ stage: { kind: "hook", lines: [th(22), th(22)] } }), ...Array.from({ length: 10 }, () => scene({ shots: [full, full, full] })), scene({ stage: { kind: "end", lines: [th(10), th(8), th(26)] } })];
    const text = JSON.stringify({ onTopic: true, refusal: "", title: th(28), caption: th(150), scenes }, null, 2);
    // pessimistic: a Thai letter a token, other characters three to a token
    const thai = [...text].filter((c) => /[\u0e00-\u0e7f]/.test(c)).length;
    const tokens = thai + Math.ceil(([...text].length - thai) / 3);
    chat.mockReset();
    chat.mockResolvedValue({ text: "x" });
    await writeStory({ brief: BRIEF, scenes: 12, design: "stage" });
    const stage = chat.mock.calls[0][0] as { maxTokens: number; timeoutMs: number };
    expect(tokens).toBeGreaterThan(900 + 450 * 12); // the round-1 budget would have cut it
    expect(tokens).toBeLessThanOrEqual(stage.maxTokens);
    expect(stage).toMatchObject({ maxTokens: 12_900, timeoutMs: 168_000 });
    chat.mockClear();
    await writeStory({ brief: BRIEF, scenes: 12, design: "motion" });
    expect(chat.mock.calls[0][0]).toMatchObject({ maxTokens: 6300, timeoutMs: 72_000 });
  });

  it("the motion prompt is today's, byte for byte, and names no shots", async () => {
    const out: string[] = [];
    const ask = async (s: string, u: string) => { out.push(s, u); return "x"; };
    await writeStory({ brief: BRIEF, scenes: 5, design: "motion", ask });
    const draft: PromptScene[] = [0, 1, 2].map(() => ({ voice: "ก", screen: "ข", picture: "", motion: { kind: "hook", lines: ["ข"], key: -1, icon: "heart" } }));
    await rewriteScene({ brief: BRIEF, scenes: draft, scene: 1, design: "motion", ask });
    const all = out.join("\n=====\n");
    expect(createHash("sha256").update(all).digest("hex")).toBe("777a912f91b8cb30443d8cb06d8917753bf587325723cf7f63b2dc41563d6673");
    expect(all).not.toContain('"shots"');
  });
});
