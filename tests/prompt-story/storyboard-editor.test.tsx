import { createHash } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { checkShot } from "@/lib/prompt-story/check";
import {
  addShot, dropShot, editShot, fitKeys, moveScene, moveSceneAt, moveShot, NUMBER_NEEDS, setCamera, setPropKind, shotGapAt, shotGaps, shotWords, stageGapAt, toShots,
  toShotsAt, toSpecial, toStageKindAt, traded, type StageDraft,
} from "@/lib/prompt-story/editor-state";
import {
  ACTION_NAMES, CAMERA_NAMES, PLACE_NAMES, PROP_NAMES, SHOT_LIMITS, STAGE_KINDS, WORD_PROPS, type ActShot, type PromptScene, type StageLayout,
} from "@/lib/prompt-story/types";

// the actions are server code: the editor is drawn here only for its markup
vi.mock("@/app/studio/prompt-story/actions", () => ({ rewritePromptScene: vi.fn() }));
const { ScriptEditor } = await import("@/app/studio/prompt-story/ScriptEditor");
const { ShotCard } = await import("@/app/studio/prompt-story/ShotCard");
const { StagePreview, SHOT_STILL, PREVIEW_DUR } = await import("@/app/studio/prompt-story/StagePreview");

/** ละครตัวเส้น round 2 (Task 9): the storyboard editor — per voice line 1–3 shot cards, or a special layout */

const scene = (over: Partial<PromptScene> = {}): PromptScene => ({ voice: "แม่ค้าออนไลน์ขายดีทุกวัน", screen: "แม่ค้าออนไลน์ ขายดีทุกวัน", picture: "", ...over });
const walk: ActShot = { place: "shop", cast: [{ action: "walk", then: "carry", label: "แม่ค้า" }], props: [{ kind: "box" }], camera: "follow", words: ["แม่ค้าออนไลน์ อายุ 40", "ขายดีทุกวัน"] };
const pain: ActShot = { place: "home", cast: [{ action: "clutch" }], props: [{ kind: "cloud", word: "ป่วยกะทันหัน" }], camera: "zoomIn" };
const bill: ActShot = { place: "hospital", cast: [{ action: "lie" }], props: [{ kind: "number", value: 500000, unit: "บาท" }], camera: "wide", words: ["", "ค่าผ่าตัดหัวใจ"] };
const hook: StageLayout = { kind: "hook", lines: ["ถ้าป่วยวันนี้", "ร้านใครดูแล"] };

describe("the shot moves", () => {
  it("add → drop → add keeps every typed word of the shots that stay", () => {
    const s0 = scene({ shots: [walk] });
    const s1 = addShot(s0);
    expect(s1.shots).toHaveLength(2);
    expect(s1.shots![0]).toEqual(walk);
    const typed = editShot(s1, 1, { ...s1.shots![1], words: ["", "เจ็บหน้าอก"] });
    const s2 = addShot(typed);
    expect(s2.shots).toHaveLength(3);
    // the fourth is never added
    expect(addShot(s2)).toBe(s2);
    const s3 = dropShot(s2, 2);
    expect(s3.shots!.map((x) => x.words)).toEqual([walk.words, ["", "เจ็บหน้าอก"]]);
    const s4 = addShot(s3);
    expect(s4.shots![0]).toEqual(walk);
    expect(s4.shots![1].words).toEqual(["", "เจ็บหน้าอก"]);
    // a new shot starts where the last one was, one actor standing, nothing typed
    expect(s4.shots![2]).toEqual({ place: "shop", cast: [{ action: "stand" }], props: [], camera: "wide" });
    expect(s4.voice).toBe(s0.voice);
  });

  it("never drops the last shot; a shot index out of range is no move", () => {
    const one = scene({ shots: [walk] });
    expect(dropShot(one, 0)).toBe(one);
    const two = scene({ shots: [walk, pain] });
    expect(dropShot(two, 5)).toBe(two);
    expect(dropShot(two, 0).shots).toEqual([pain]);
    expect(editShot(two, 4, bill)).toBe(two);
  });

  it("moveShot up then down restores the order, and the ends are no move", () => {
    const s = scene({ shots: [walk, pain, bill] });
    const up = moveShot(s, 2, -1);
    expect(up.shots).toEqual([walk, bill, pain]);
    expect(moveShot(up, 1, 1).shots).toEqual([walk, pain, bill]);
    expect(moveShot(s, 0, -1)).toBe(s);
    expect(moveShot(s, 2, 1)).toBe(s);
  });

  it("moveScene keeps each voice with its shots, and up then down restores the script", () => {
    const a = scene({ voice: "หนึ่ง", shots: [walk] });
    const b = scene({ voice: "สอง", shots: [pain, bill] });
    const c = scene({ voice: "สาม", stage: hook });
    const moved = moveScene([a, b, c], 1, -1);
    expect(moved.map((x) => x.voice)).toEqual(["สอง", "หนึ่ง", "สาม"]);
    expect(moved[0]).toBe(b);
    expect(moveScene(moved, 0, 1)).toEqual([a, b, c]);
    const list = [a, b, c];
    expect(moveScene(list, 0, -1)).toBe(list);
    expect(moveScene(list, 2, 1)).toBe(list);
  });

  it("moveSceneAt carries each scene's parked layouts and its place in the written script along", () => {
    const d: StageDraft & { order?: number[] } = {
      scenes: [scene({ voice: "หนึ่ง", shots: [walk] }), scene({ voice: "สอง", stage: hook })],
      parkedStage: { 0: { end: { kind: "end", lines: ["เพราะ", "รัก", "ทักมา"] } } },
      parkedShots: { 1: [pain] },
    };
    const m = moveSceneAt(d, 0, 1);
    expect(m.scenes.map((x) => x.voice)).toEqual(["สอง", "หนึ่ง"]);
    expect(m.parkedStage).toEqual({ 1: d.parkedStage![0] });
    expect(m.parkedShots).toEqual({ 0: [pain] });
    expect(m.order).toEqual([1, 0]);
    const back = moveSceneAt(m, 1, -1);
    expect(back.scenes).toEqual(d.scenes);
    expect(back.order).toEqual([0, 1]);
    expect(back.parkedStage).toEqual(d.parkedStage);
    expect(moveSceneAt(d, 0, -1)).toBe(d);
  });
});

describe("shots and special layouts", () => {
  it("toShots puts story shots on the scene in place of a layout, a device, a part and the picture words", () => {
    const s = toShots(scene({ stage: hook, picture: "ภาพเก่า", asset: "11111111-1111-4111-8111-111111111111" }));
    expect(s).not.toHaveProperty("stage");
    expect(s).not.toHaveProperty("asset");
    expect(s.picture).toBe("");
    expect(s.shots).toEqual([{ place: "empty", cast: [{ action: "stand" }], props: [], camera: "wide", words: ["แม่ค้าออนไลน์", "ขายดีทุกวัน"] }]);
    expect(toShots(scene({ screen: "" })).shots![0]).not.toHaveProperty("words");
    expect(toShots(scene(), [pain]).shots).toEqual([pain]);
  });

  it("toSpecial puts a special layout on the scene, its shots gone; a big number with no figure is refused", () => {
    const s = toSpecial(scene({ shots: [walk] }), "hook", []);
    if (typeof s === "string") throw new Error(s);
    expect(s).not.toHaveProperty("shots");
    expect(s.stage?.kind).toBe("hook");
    expect(toSpecial(scene({ shots: [walk] }), "number", [])).toBe(NUMBER_NEEDS);
  });

  it("switching a scene to a special kind and back restores its shots, and the layout it left too", () => {
    let d: StageDraft = { scenes: [scene({ shots: [walk, pain] }), scene({ stage: hook })] };
    d = { ...d, scenes: [editShot(d.scenes[0], 1, { ...pain, words: ["", "แก้แล้ว"] }), d.scenes[1]] };
    const special = toStageKindAt(d, 0, "split", []);
    if (typeof special === "string") throw new Error(special);
    expect(special.scenes[0]).not.toHaveProperty("shots");
    expect(special.scenes[0].stage?.kind).toBe("split");
    const typedSplit = { ...(special.scenes[0].stage as Extract<StageLayout, { kind: "split" }>), bad: "ไม่เตรียม" };
    const edited: StageDraft = { ...special, scenes: [{ ...special.scenes[0], stage: typedSplit }, special.scenes[1]] };
    const back = toShotsAt(edited, 0);
    expect(back.scenes[0]).not.toHaveProperty("stage");
    expect(back.scenes[0].shots).toEqual([walk, { ...pain, words: ["", "แก้แล้ว"] }]);
    const again = toStageKindAt(back, 0, "split", []);
    if (typeof again === "string") throw new Error(again);
    expect(again.scenes[0].stage).toEqual(typedSplit);
    expect(again.scenes[1]).toBe(d.scenes[1]);
    // shots again is no move
    expect(toShotsAt(back, 0)).toBe(back);
  });

  it("a scene that had no shots begins with one from its screen words", () => {
    const r = toShotsAt<StageDraft>({ scenes: [scene({ stage: hook })] }, 0);
    expect(r.scenes[0].shots).toHaveLength(1);
    expect(r.parkedStage?.[0]?.hook).toEqual(hook);
  });
});

describe("keys and words", () => {
  it("fitKeys keeps each key where it is, drops the extra and begins the missing, unique among their fellows", () => {
    const scenes = [scene({ shots: [walk, pain] }), scene({ stage: hook }), scene({ shots: [bill] })];
    const first = fitKeys([], scenes);
    expect(first).toEqual([{ scene: "s0", shots: ["s0-f0", "s0-f1"] }, { scene: "s1", shots: [] }, { scene: "s2", shots: ["s2-f0"] }]);
    // the same in, the same out: it may run on every render
    expect(fitKeys([], scenes)).toEqual(first);
    // a scene moved keeps its keys; a shot moved too
    const moved = traded(first, 0, 1).map((x, i) => (i === 1 ? { ...x, shots: traded(x.shots, 0, 1) } : x));
    const sc = moveScene(scenes, 0, 1).map((x, i) => (i === 1 ? moveShot(x, 0, 1) : x));
    expect(fitKeys(moved, sc)).toEqual(moved);
    // a shot dropped, then two added: the new keys never take a key still in use
    const dropped = [{ scene: "s0", shots: ["s0-f1"] }];
    const grown = fitKeys(dropped, [scene({ shots: [pain, walk, bill] })]);
    expect(grown[0].shots[0]).toBe("s0-f1");
    expect(new Set(grown[0].shots).size).toBe(3);
    expect(fitKeys(first, [scene({ shots: [walk] })])).toEqual([{ scene: "s0", shots: ["s0-f0"] }]);
  });

  it("shotWords shares the voice line among the shots by time, every word once", () => {
    const voice = "วันหนึ่ง เจ็บหน้าอก ขึ้นมา กะทันหัน";
    expect(shotWords(voice, 0, 1)).toEqual(voice.split(" "));
    const parts = [0, 1, 2].map((k) => shotWords(voice, k, 3));
    expect(parts.flat()).toEqual(voice.split(" "));
    expect(parts[0][0]).toBe("วันหนึ่ง");
    expect(parts[2].at(-1)).toBe("กะทันหัน");
  });

  it("the word props are one list, the check's and the editor's", () => {
    expect(WORD_PROPS).toEqual(["umbrella", "shield", "closed", "cloud"]);
  });
});

describe("the shot's fields", () => {
  it("a split camera adds the second actor; other cameras keep the cast", () => {
    const one: ActShot = { place: "shop", cast: [{ action: "sad", label: "ไม่เตรียม" }], props: [], camera: "wide" };
    const split = setCamera(one, "split");
    expect(split.camera).toBe("split");
    expect(split.cast).toEqual([{ action: "sad", label: "ไม่เตรียม" }, { action: "stand" }]);
    expect(setCamera(split, "zoomIn").cast).toHaveLength(2);
    expect(setCamera(one, "follow").cast).toEqual(one.cast);
  });

  it("a prop's kind: a word kind keeps the word, a number takes the figure the scene says, none and it is refused", () => {
    const base: ActShot = { place: "shop", cast: [{ action: "stand" }], props: [{ kind: "umbrella", word: "แผนดูแล" }], camera: "wide" };
    const shield = setPropKind(base, 0, "shield", scene(), []);
    if (typeof shield === "string") throw new Error(shield);
    expect(shield.props[0]).toEqual({ kind: "shield", word: "แผนดูแล" });
    const box = setPropKind(base, 0, "box", scene(), []);
    if (typeof box === "string") throw new Error(box);
    expect(box.props[0]).toEqual({ kind: "box" });
    const n = setPropKind(base, 0, "number", scene({ voice: "ค่าผ่าตัด 500,000 บาท" }), [5, 500000]);
    if (typeof n === "string") throw new Error(n);
    expect(n.props[0]).toEqual({ kind: "number", value: 500000, unit: "บาท" });
    expect(setPropKind(base, 0, "number", scene(), [])).toBe(NUMBER_NEEDS);
    // a new prop at the end, up to two
    const two = setPropKind(base, 1, "heart", scene(), []);
    if (typeof two === "string") throw new Error(two);
    expect(two.props).toEqual([base.props[0], { kind: "heart" }]);
  });

  it("shotGaps names an empty prop word where one is needed, never an empty actor label", () => {
    expect(shotGaps(walk)).toBe(0);
    expect(shotGaps({ ...walk, cast: [{ action: "stand", label: "" }, { action: "sit" }] })).toBe(0);
    for (const kind of ["umbrella", "shield", "closed", "cloud"] as const) expect(shotGaps({ ...walk, props: [{ kind, word: " " }] }), kind).toBe(1);
    for (const kind of ["box", "bill", "phone", "money", "heart"] as const) expect(shotGaps({ ...walk, props: [{ kind }] }), kind).toBe(0);
    expect(shotGaps({ ...bill, props: [{ kind: "number", value: 500000, unit: "" }] })).toBe(1);
    expect(shotGaps({ ...walk, words: ["แม่ค้า", ""] })).toBe(1);
    expect(shotGaps({ ...walk, camera: "split" })).toBe(1);
  });

  it("each test shot with no gap passes checkShot", () => {
    for (const s of [walk, pain, bill]) {
      expect(shotGaps(s)).toBe(0);
      expect(Array.isArray(checkShot(s, new Set([40]), new Set([500000])))).toBe(false);
    }
  });

  it("stageGapAt counts the shots' gaps, never the premium card's", () => {
    expect(stageGapAt([scene({ stage: hook }), scene({ shots: [walk, pain] })])).toBeNull();
    expect(stageGapAt([scene({ shots: [walk] }), scene({ shots: [walk, { ...pain, props: [{ kind: "cloud", word: "" }] }] })])).toBe(1);
    expect(stageGapAt([scene({ shots: [{ ...walk, cast: [{ action: "stand", label: "" }] }] })])).toBeNull();
    expect(stageGapAt([scene({ showFigure: true, shots: [{ ...pain, props: [{ kind: "cloud", word: "" }] }] })])).toBeNull();
    expect(shotGapAt(scene({ shots: [walk, { ...pain, props: [{ kind: "cloud", word: "" }] }] }))).toBe(1);
    expect(shotGapAt(scene({ shots: [walk] }))).toBeNull();
  });
});

describe("ScriptEditor storyboard in ละครตัวเส้น", () => {
  const draft = {
    id: "d", title: "แม่ค้า", caption: "", left: 3,
    scenes: [scene({ shots: [walk, pain] }), scene({ voice: "ค่าผ่าตัด 500,000 บาท", shots: [bill] }), scene({ stage: hook }), scene({ voice: "เช่น ปีละ 5,500 บาท", showFigure: true, shots: [walk] })],
  };
  const html = renderToStaticMarkup(createElement(ScriptEditor, { draft, notes: [], onChange: () => {}, forDevice: new Set([500000, 5500]), design: "stage" }));

  it("each shot is a card with its own heading and the owner's labels", () => {
    expect(html).toContain("ช็อตที่ 1");
    expect(html).toContain("ช็อตที่ 2");
    for (const label of ["สถานที่", "มุมกล้อง", "ท่าทางตัวละคร", "ของในฉาก", "คำบนจอ", "เสียงพากย์"]) expect(html, label).toContain(label);
    expect(html).toMatch(/<textarea[^>]*aria-label="เสียงพากย์ ฉาก 1"/);
    expect(html).toMatch(/<button[^>]*aria-label="\+ เพิ่มช็อต ฉาก 1"/);
    expect(html).toMatch(/<select[^>]*aria-label="สถานที่ ช็อตที่ 1 ฉาก 1"/);
    expect(html).toMatch(/<select[^>]*aria-label="มุมกล้อง ช็อตที่ 2 ฉาก 1"/);
    expect(html).toMatch(/<select[^>]*aria-label="ท่าทางตัวละคร ช็อตที่ 1 ฉาก 1"/);
    for (const name of [...Object.values(PLACE_NAMES), ...Object.values(CAMERA_NAMES), ...Object.values(ACTION_NAMES), ...Object.values(PROP_NAMES)]) {
      expect(html, name).toContain(`>${name}</option>`);
    }
  });

  it("the switch offers ช็อตเล่าเรื่อง and the six special kinds, each scene's own checked", () => {
    expect(html.match(/>ช็อตเล่าเรื่อง</g)?.length).toBe(draft.scenes.length);
    for (const k of STAGE_KINDS) expect(html.match(new RegExp(`>${k.name}<`, "g"))?.length).toBeGreaterThanOrEqual(draft.scenes.length);
    expect(html).toMatch(/<button[^>]*role="radio"[^>]*aria-checked="true"[^>]*>ช็อตเล่าเรื่อง</);
    expect(html).toMatch(/<button[^>]*role="radio"[^>]*aria-checked="true"[^>]*>เปิดคำถาม</);
  });

  it("limits are the boxes' maxLength; the big number is shown, never typed", () => {
    expect(html).toMatch(/<input[^>]*aria-label="ป้ายชื่อ ช็อตที่ 1 ฉาก 1"[^>]*maxLength="16"/);
    expect(html).toMatch(/<input[^>]*aria-label="คำบนของ 1 ช็อตที่ 2 ฉาก 1"[^>]*maxLength="12"/);
    expect(html).toMatch(/<input[^>]*aria-label="คำบนจอ บรรทัดเล็ก ช็อตที่ 1 ฉาก 1"[^>]*maxLength="22"/);
    expect(html).toMatch(/<input[^>]*aria-label="คำบนจอ บรรทัดใหญ่ ช็อตที่ 1 ฉาก 1"[^>]*maxLength="22"/);
    expect(html).toMatch(/<input[^>]*aria-label="หน่วย 1 ช็อตที่ 1 ฉาก 2"[^>]*maxLength="10"/);
    expect(html).toMatch(/<input[^>]*aria-label="ตัวเลข \(มาจากโจทย์ แก้ไม่ได้\) 1 ช็อตที่ 1 ฉาก 2"[^>]*readOnly=""[^>]*value="500,000"/);
    expect(SHOT_LIMITS).toMatchObject({ label: 16, word: 12, small: 22, big: 22, unit: 10 });
  });

  it("has buttons to add, remove and move shots and to move scenes, shut at their ends", () => {
    expect(html).toMatch(/<button[^>]*>\+ เพิ่มช็อต<\/button>/);
    expect(html).toMatch(/<button[^>]*aria-label="เลื่อนฉาก 1 ขึ้น"[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*aria-label="เลื่อนฉาก 1 ลง"/);
    expect(html).toMatch(/<button[^>]*aria-label="เลื่อนฉาก 4 ลง"[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*aria-label="เลื่อนช็อตที่ 1 ขึ้น ฉาก 1"[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*aria-label="เลื่อนช็อตที่ 2 ลง ฉาก 1"[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*aria-label="ลบช็อตที่ 1 ฉาก 2"[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*>\+ เพิ่มตัวละคร<\/button>/);
  });

  it("each shot has its own looping preview; the special scene and the premium card keep the scene's", () => {
    expect(html.match(/ภาพตัวอย่างช็อตที่ \d ฉาก \d/g)?.length).toBe(3);
    expect(html.match(/ภาพตัวอย่างฉาก \d/g)?.length).toBe(2);
    expect(html).toContain("การ์ดเบี้ยจริง (ระบบวาด)");
  });

  it("a shot with an empty needed word says so", () => {
    const gapped = renderToStaticMarkup(createElement(ScriptEditor, {
      draft: { ...draft, scenes: [scene({ shots: [{ ...pain, props: [{ kind: "cloud", word: "" }] }] })] }, notes: [], onChange: () => {}, forDevice: new Set<number>(), design: "stage",
    }));
    expect(gapped).toContain("ยังมีช่องว่าง");
  });
});

describe("ShotCard", () => {
  const card = (shot: ActShot, look?: "white" | "dark", more: { k?: number; count?: number; voice?: string; playing?: boolean } = {}) => renderToStaticMarkup(createElement(ShotCard, {
    shot, sceneKey: "s0", shotKey: "s0-f0", k: more.k ?? 0, count: more.count ?? 1, n: 1, voice: more.voice ?? "แม่ค้าออนไลน์ขายดีทุกวัน", screen: "แม่ค้า",
    numbers: [500000], size: "portrait", look, playing: more.playing, onShot: () => {},
  }));

  it("is memoised, as is the preview", () => {
    const memo = Symbol.for("react.memo");
    expect((ShotCard as unknown as { $$typeof: symbol }).$$typeof).toBe(memo);
    expect((StagePreview as unknown as { $$typeof: symbol }).$$typeof).toBe(memo);
  });

  it("the preview waits mid-shot for a tap, says so, and names the shot it plays", () => {
    expect(SHOT_STILL).toBe(PREVIEW_DUR / 2);
    const html = card(walk);
    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*aria-label="เล่นช็อตที่ 1 ฉาก 1"/);
    expect(html).toContain("แตะภาพเพื่อเล่น");
    const on = card(walk, undefined, { playing: true });
    expect(on).toMatch(/<button[^>]*aria-pressed="true"[^>]*aria-label="หยุดช็อตที่ 1 ฉาก 1"/);
    expect(on).toContain("กำลังเล่น แตะเพื่อหยุด");
  });

  it("the preview's subtitle is the shot's share of the voice line", () => {
    const voice = "หนึ่ง สอง สาม สี่ ห้า หก";
    const second = card(walk, undefined, { k: 1, count: 2, voice });
    expect(second).toContain(">สี่<");
    expect(second).not.toContain(">หนึ่ง<");
  });

  it("names its add buttons and says a gap as a status", () => {
    const html = card({ ...pain, props: [{ kind: "cloud", word: "" }] });
    expect(html).toMatch(/<button[^>]*aria-label="\+ เพิ่มตัวละคร ช็อตที่ 1 ฉาก 1"/);
    expect(html).toMatch(/<button[^>]*aria-label="\+ เพิ่มของในฉาก ช็อตที่ 1 ฉาก 1"/);
    expect(html).toMatch(/<p role="status"[^>]*>ยังมีช่องว่าง/);
  });

  it("draws the shot alone in the look it is given, white by default", () => {
    const white = card(walk);
    expect(white).toContain('aria-label="ภาพตัวอย่างช็อตที่ 1 ฉาก 1"');
    expect(white).toContain("family=Kanit:wght@500;800");
    expect(white.toLowerCase()).toContain("#f7f6f2");
    expect(card(walk, "dark").toLowerCase()).not.toContain("#f7f6f2");
  });

  it("two actors: each its own fields, the second removable unless the camera is split", () => {
    const two: ActShot = { ...walk, cast: [{ action: "sad" }, { action: "cheer" }] };
    const html = card(two);
    expect(html).toContain('aria-label="ท่าทางตัวละคร 1 ช็อตที่ 1 ฉาก 1"');
    expect(html).toContain('aria-label="ท่าทางตัวละคร 2 ช็อตที่ 1 ฉาก 1"');
    expect(html).toMatch(/<button[^>]*aria-label="ลบตัวละคร 2 ช็อตที่ 1 ฉาก 1"(?![^>]*disabled="")/);
    expect(card({ ...two, camera: "split" })).toMatch(/<button[^>]*aria-label="ลบตัวละคร 2 ช็อตที่ 1 ฉาก 1"[^>]*disabled=""/);
    expect(html).not.toContain("+ เพิ่มตัวละคร");
  });

  it("two props: no third is offered", () => {
    expect(card({ ...walk, props: [{ kind: "box" }, { kind: "heart" }] })).not.toContain("+ เพิ่มของในฉาก");
    expect(card(walk)).toContain("+ เพิ่มของในฉาก");
  });
});

/** the โมชันกราฟิก editor drawn before Task 9: not one byte differs */
describe("ScriptEditor in โมชันกราฟิก, after Task 9", () => {
  const draft = {
    id: "d", title: "ลูกป่วย", caption: "", left: 3,
    scenes: [
      scene({ motion: { kind: "hook", lines: ["ลูกป่วยหนึ่งครั้ง", "ค่ารักษาเท่าไหร่"], key: 1, icon: "fever" } }),
      scene({ motion: { kind: "number", value: 68000, unit: "บาท", tag: "ค่ารักษาเฉลี่ย", bill: "ใบเสร็จ" } }),
      scene({ voice: "เช่น ปีละ 5,500 บาท", showFigure: true, picture: "x" }),
      scene({ picture: "แม่ค้าเปิดร้าน" }),
    ],
  };
  const html = renderToStaticMarkup(createElement(ScriptEditor, { draft, notes: [2], onChange: () => {}, forDevice: new Set([68000, 5500]), design: "motion", size: "square" }));

  it("is exactly the editor it was", () => {
    expect(html).not.toContain("ช็อต");
    expect(html).not.toContain("เลื่อนฉาก");
    expect(createHash("sha256").update(html).digest("hex").slice(0, 16)).toBe("28c8484d4957f6d5");
  });
});
