import { describe, expect, it } from "vitest";
import { allowedFor, checkScene, checkShot, checkShots, deviceAllowed } from "@/lib/prompt-story/check";
import { checkedPromptStory } from "@/lib/prompt-story/checked";
import { shotReason } from "@/lib/prompt-story/motion-words";
import { STAGE_CAMERAS, type ActShot } from "@/lib/prompt-story/types";

const brief = "ค่าผ่าตัด 500,000 บาท";
const ok = (m: unknown, b = brief) => checkShot(m, allowedFor(b), deviceAllowed(b));
const oks = (m: unknown, b = brief) => checkShots(m, allowedFor(b), deviceAllowed(b));
const why = (r: unknown) => (Array.isArray(r) ? r.join(" | ") : "");

const shot: ActShot = {
  place: "hospital", cast: [{ action: "sit", then: "cry", label: "คุณสมชาย" }, { action: "stand" }],
  props: [{ kind: "umbrella", word: "มีร่ม" }, { kind: "number", value: 500000, unit: "บาท" }], camera: "wide", words: ["ถ้าป่วยหนัก", "ใครจ่าย?"],
};

describe("checkShot", () => {
  it.each(STAGE_CAMERAS)("passes a %s shot unchanged", (camera) => {
    expect(ok({ ...shot, camera })).toEqual({ ...shot, camera });
  });
  it("passes a bare shot (no props, no words) and an empty small heading", () => {
    expect(ok({ place: "empty", cast: [{ action: "stand" }], props: [], camera: "wide" })).toEqual({ place: "empty", cast: [{ action: "stand" }], props: [], camera: "wide" });
    expect(ok({ ...shot, words: ["", "ทำไม?"] })).toEqual({ ...shot, words: ["", "ทำไม?"] });
  });
  it("a split shot needs two people, one in each band", () => {
    const one = { ...shot, camera: "split", cast: [{ action: "sad" }] };
    expect(why(ok(one))).toContain("shot.cast: กล้อง split ต้องมี 2 คน");
    expect(why(oks([one]))).toContain("shots[0].cast");
    expect(ok({ ...shot, camera: "wide", cast: [{ action: "sad" }] })).toEqual({ ...shot, camera: "wide", cast: [{ action: "sad" }] });
  });
  it("refuses another insurer's name and a stray figure in an actor label and in a prop word", () => {
    expect(why(ok({ ...shot, cast: [{ action: "sit", label: "ลูกค้า AIA" }, { action: "stand" }] }))).toContain("shot.cast[0].label");
    expect(why(ok({ ...shot, props: [{ kind: "umbrella", word: "ไทยประกันชีวิต" }] }))).toContain("shot.props[0].word");
    expect(why(ok({ ...shot, cast: [{ action: "sit", label: "คุณ 77777" }, { action: "stand" }] }))).toContain("shot.cast[0].label");
    expect(why(ok({ ...shot, props: [{ kind: "umbrella", word: "จ่าย 99999" }] }))).toContain("shot.props[0].word");
  });
  it("fails an empty big heading", () => {
    expect(why(ok({ ...shot, words: ["ก", ""] }))).toContain("shot.words[1]");
  });
  it("names the field of an unknown action, then, place, prop or camera", () => {
    expect(why(ok({ ...shot, cast: [{ action: "fly" }] }))).toContain("shot.cast[0].action");
    expect(why(ok({ ...shot, cast: [{ action: "sit", then: "fly" }] }))).toContain("shot.cast[0].then");
    expect(why(ok({ ...shot, place: "moon" }))).toContain("shot.place");
    expect(why(ok({ ...shot, props: [{ kind: "gun" }] }))).toContain("shot.props[0].kind");
    expect(why(ok({ ...shot, camera: "spin" }))).toContain("shot.camera");
  });
  it("holds the cast to 1-2 and the props to 0-2", () => {
    const a = { action: "stand" };
    expect(why(ok({ ...shot, cast: [a, a, a] }))).toContain("shot.cast");
    expect(why(ok({ ...shot, cast: [] }))).toContain("shot.cast");
    expect(why(ok({ ...shot, props: [{ kind: "heart" }, { kind: "box" }, { kind: "bill" }] }))).toContain("shot.props");
  });
  it("passes number 500000 for the brief that gives it, fails for one that does not", () => {
    expect(ok(shot)).toEqual(shot);
    expect(why(ok(shot, "กลัวป่วย"))).toContain("shot.props[1].value");
  });
  it("needs a unit on number, a word on umbrella/shield/closed/cloud, and drops them elsewhere", () => {
    expect(why(ok({ ...shot, props: [{ kind: "number", value: 500000 }] }))).toContain("shot.props[0].unit");
    expect(why(ok({ ...shot, props: [{ kind: "shield" }] }))).toContain("shot.props[0].word");
    expect(why(ok({ ...shot, props: [{ kind: "cloud", word: "" }] }))).toContain("shot.props[0].word");
    expect(ok({ ...shot, props: [{ kind: "heart", word: "x", value: 5, unit: "y" }] })).toEqual({ ...shot, props: [{ kind: "heart" }] });
  });
  it("holds words to their limits", () => {
    expect(ok({ ...shot, cast: [{ action: "stand", label: "ก".repeat(17) }] })).toBeInstanceOf(Array);
    expect(ok({ ...shot, cast: [{ action: "stand", label: "ก".repeat(16) }] })).not.toBeInstanceOf(Array);
    expect(ok({ ...shot, props: [{ kind: "cloud", word: "ก".repeat(13) }] })).toBeInstanceOf(Array);
    expect(ok({ ...shot, props: [{ kind: "number", value: 500000, unit: "ก".repeat(11) }] })).toBeInstanceOf(Array);
    expect(ok({ ...shot, words: ["ก".repeat(23), "ข"] })).toBeInstanceOf(Array);
    expect(ok({ ...shot, words: ["ก", "ข".repeat(23)] })).toBeInstanceOf(Array);
  });
  it("fails a forbidden word in a label, naming it", () => {
    const r = ok({ ...shot, cast: [{ action: "stand", label: "การันตี" }] });
    expect(why(r)).toContain("shot.cast[0].label");
  });
  it("fails a stray figure in a heading", () => {
    expect(why(ok({ ...shot, words: ["เสีย 99,999", "ข"] }))).toContain("99999");
  });
  it("fails wrong shapes", () => {
    expect(ok(null)).toBeInstanceOf(Array);
    expect(ok("x")).toBeInstanceOf(Array);
    expect(ok({ ...shot, words: ["ก"] })).toBeInstanceOf(Array);
  });
});

describe("checkShots", () => {
  it("passes 1-3 shots and fails 0 or 4", () => {
    expect(oks([shot])).toEqual([shot]);
    expect(oks([shot, shot, shot])).toHaveLength(3);
    expect(why(oks([shot, shot, shot, shot]))).toContain("shots");
    expect(oks([])).toBeInstanceOf(Array);
    expect(oks("x")).toBeInstanceOf(Array);
  });
  it("prefixes a reason with its shot", () => {
    expect(why(oks([shot, { ...shot, place: "moon" }]))).toContain("shots[1].place");
  });
});

describe("checkScene with shots", () => {
  it("passes good shots and reports a failing one", () => {
    const a = allowedFor(brief);
    expect(checkScene({ voice: "ก", screen: "ข", picture: "", shots: [shot] }, a, deviceAllowed(brief))).toEqual([]);
    expect(checkScene({ voice: "ก", screen: "ข", picture: "", shots: [{ ...shot, camera: "spin" } as never] }, a).join(" ")).toContain("shots[0].camera");
  });
});

describe("shotReason", () => {
  it("names the shot and the box in Thai", () => {
    expect(shotReason("shots[1].cast[0].action: ไม่รู้จักตัวนี้")).toBe("ช็อตที่ 2 ตัวละคร 1 ท่าทาง: ไม่รู้จักตัวนี้");
    expect(shotReason("shots[0].props[1].value: x")).toBe("ช็อตที่ 1 ของประกอบฉาก 2 ตัวเลข: x");
    expect(shotReason("shots: ใส่ได้ 1–3 ช็อต")).toBe("ช็อต: ใส่ได้ 1–3 ช็อต");
    expect(shotReason("shots[0].words[1]: x")).toBe("ช็อตที่ 1 หัวข้อใหญ่: x");
    expect(shotReason("shot.place: x")).toBe("ช็อต สถานที่: x");
    expect(shotReason("stage.x: y")).toBe("stage.x: y");
  });
});

const DRAFT = "5853e0d0-6fbf-4a38-91d5-474b108a4905";
const form = (scenes: Record<string, unknown>[], over: Record<string, unknown> = {}) => ({
  draftId: DRAFT, brief, title: "ดูแลครอบครัว", caption: "ทักมาคุยกัน", scenes,
  style: "cartoon", painter: "standard", design: "stage", ...over,
});
const stage = { kind: "hook", lines: ["ถ้าป่วยหนัก", "ใครจ่าย?"] };
const base = (o: Record<string, unknown> = {}) => ({ voice: "ประโยค", screen: "คำบนจอ", picture: "", shots: [shot], ...o });
type Out = { stageLook?: string; scenes: { stage?: unknown; shots?: unknown }[] };

describe("checkedPromptStory with shots", () => {
  it("keeps shots on a stage scene, beside a layout scene", () => {
    const v = checkedPromptStory(form([base(), base({ shots: undefined, stage }), base()]), "F") as Out;
    expect(v.scenes[0].shots).toEqual([shot]);
    expect(v.scenes[0].stage).toBeUndefined();
    expect(v.scenes[1].stage).toEqual(stage);
    expect(v.scenes[1].shots).toBeUndefined();
  });
  it("refuses a scene with both stage and shots, and one with neither", () => {
    expect(checkedPromptStory(form([base(), base({ stage }), base()]), "F")).toMatch(/^ฉากที่ 2: /);
    expect(checkedPromptStory(form([base(), base({ shots: undefined }), base()]), "F")).toBe("ฉากที่ 2: ยังไม่มีแบบฉาก");
  });
  it("refuses bad shots naming the scene, shot and box in Thai", () => {
    const r = checkedPromptStory(form([base(), base({ shots: [shot, { ...shot, cast: [{ action: "fly" }] }] }), base()]), "F");
    expect(r).toMatch(/^ฉากที่ 2: ช็อตที่ 2 ตัวละคร 1 ท่าทาง: /);
    expect(checkedPromptStory(form([base({ shots: [shot, shot, shot, shot] }), base(), base()]), "F")).toMatch(/^ฉากที่ 1: ช็อต: /);
  });
  it("keeps recognized stage looks, falls back to white, and stores them for stage only", () => {
    for (const stageLook of ["white", "dark", "reflection", "cream", "cinematic"]) {
      expect((checkedPromptStory(form([base(), base(), base()], { stageLook }), "F") as Out).stageLook).toBe(stageLook);
    }
    expect((checkedPromptStory(form([base(), base(), base()], { stageLook: "x" }), "F") as Out).stageLook).toBe("white");
    expect((checkedPromptStory(form([base(), base(), base()]), "F") as Out).stageLook).toBe("white");
    expect("stageLook" in (checkedPromptStory(form([1, 2, 3].map(() => ({ voice: "ก", screen: "ข", picture: "a" })), { design: "motion", stageLook: "dark" }), "F") as object)).toBe(false);
  });
});
