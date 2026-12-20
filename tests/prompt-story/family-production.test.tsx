import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { FamilyEditor } from "@/app/studio/prompt-story/FamilyEditor";
import { checkedPromptStory } from "@/lib/prompt-story/checked";
import { stageBody } from "@/lib/prompt-story/stage/layouts";
import { sceneShotAt } from "@/lib/prompt-story/stage/shots";
import { stageSounds } from "@/lib/prompt-story/stage/sound";
import { animate, continuity, poses, revise, type Board, type Pose } from "@/lib/prompt-story/stage/family";
import { direct, matchesApproval, type FamilyRequest } from "@/lib/prompt-story/stage/family-production";
import { shotTimes, type PromptStoryInput } from "@/lib/prompt-story/types";

const state = vi.hoisted(() => ({
  agent: "a",
  ask: vi.fn(),
  row: null as null | { brief: FamilyRequest; script: Board },
}));
const id = "5853e0d0-6fbf-4a38-91d5-474b108a4905";
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/auth/viewer", () => ({
  requireMember: async () => ({ kind: "unitos", agentId: state.agent, staff: { owner: true } }),
}));
vi.mock("@/lib/switches/store", () => ({ closedFor: async () => null }));
vi.mock("@/lib/ai/client", () => ({ chat: state.ask }));
vi.mock("@/lib/quote-video/make", () => ({ createPromptStory: vi.fn(), produce: vi.fn(), redrawScene: vi.fn() }));
vi.mock("@/lib/prompt-story/drafts", () => ({
  draftsUpTo: async () => 1,
  saveDraft: async (_: string, brief: FamilyRequest, script: Board) => {
    state.row = { brief, script };
    return id;
  },
  writeDraft: async (_: string, script: Board) => {
    state.row!.script = script;
  },
  familyDraft: async (agent: string, key: string) => (agent === "a" && key === id ? structuredClone(state.row) : null),
  replaceFamily: async (agent: string, key: string, rev: string, script: Board) => {
    if (agent !== "a" || key !== id || rev !== state.row!.script.revision) return false;
    state.row!.script = structuredClone(script);
    return true;
  },
}));
const { writePromptStory, editFamily, openFamily } = await import("@/app/studio/prompt-story/actions");
const beats = [
  [
    { pose: "think", weight: 11 },
    { pose: "stroke", weight: 5 },
  ],
  [{ pose: "write", weight: 8 }],
  [{ pose: "walk", weight: 8 }],
];
const draft = () => state.row!.script;
async function advance() {
  const b = draft();
  const result = await editFamily(id, b.revision, b.scenes, true);
  expect(result).toHaveProperty("board");
  return draft();
}
beforeEach(async () => {
  state.agent = "a";
  state.ask.mockReset();
  state.ask.mockResolvedValueOnce({
    text: JSON.stringify({
      onTopic: true,
      title: "บ้านของเรา",
      caption: "ดูแลกัน",
      scenes: ["พ่อมองลูก", "พ่อเขียนแผน", "เราเดินกลับบ้าน"].map((voice) => ({ voice, screen: "ครอบครัว" })),
    }),
  });
  const result = await writePromptStory({
    family: true,
    design: "stage",
    brief: "พ่อวางแผนให้ลูก",
    scenes: 3,
    format: "free",
  });
  expect(result.ok).toBe(true);
  expect(draft().notes).toEqual([]);
  expect(state.ask).toHaveBeenCalledTimes(1);
});
describe("family production", () => {
  it("writes words only, directs once after approval and binds the final input to the reviewed content", async () => {
    const first = await advance();
    expect(first.approved).toBe(1);
    state.ask.mockResolvedValueOnce({ text: JSON.stringify({ scenes: beats }) });
    const results = await Promise.all([
      editFamily(id, first.revision, first.scenes, true),
      editFamily(id, first.revision, first.scenes, true),
    ]);
    expect(results.filter((r) => "error" in r)).toHaveLength(1);
    expect(state.ask).toHaveBeenCalledTimes(2);
    expect(draft().scenes[0].shots).toHaveLength(2);
    const b = await advance();
    const request = state.row!.brief;
    const input = checkedPromptStory(
      {
        ...request,
        ...b,
        design: "stage",
        draftId: id,
        familyRevision: b.revision,
        stageLook: "cream",
        size: "portrait",
        style: "paper",
        painter: "standard",
      },
      "F",
    ) as PromptStoryInput;
    expect(matchesApproval(b, request, input)).toBe(true);
    expect(matchesApproval(b, request, { ...input, familyRevision: id })).toBe(false);
    input.scenes[0].voice = "เปลี่ยนคำ";
    expect(matchesApproval(b, request, input)).toBe(false);
    const scenes = structuredClone(b.scenes);
    scenes[0].shots![0] = animate({ pose: "meet", weight: 11 });
    expect(revise(b, scenes).approved).toBe(2);
    expect(await editFamily(id, b.revision, scenes, false)).toHaveProperty("board");
    expect(draft().scenes.slice(1)).toEqual(b.scenes.slice(1));
    expect(draft().scenes[0].shots![1]).toEqual(b.scenes[0].shots![1]);
    expect(draft().approved).toBe(2);
    scenes[1].voice = "ลูกยิ้ม";
    expect(revise(draft(), scenes).approved).toBe(0);
  });
  it("re-directs only the changed line and keeps a manual cut in another scene", async () => {
    await advance();
    state.ask.mockResolvedValueOnce({ text: JSON.stringify({ scenes: beats }) });
    const b = await advance();
    const edit = structuredClone(b.scenes);
    edit[0].shots![0] = animate({ pose: "tie", weight: 9 });
    edit[1].voice = "ลูกมองพ่อ";
    const saved = await editFamily(id, b.revision, edit, true);
    expect(saved).toHaveProperty("board.approved", 1);
    state.ask.mockResolvedValueOnce({
      text: JSON.stringify({ scenes: [beats[0], [{ pose: "smile", weight: 7 }], beats[2]] }),
    });
    const updated = await advance();
    expect(updated.scenes[0]).toEqual(edit[0]);
    expect(updated.scenes[1].shots![0].family?.pose).toBe("smile");
    expect(updated.scenes[2]).toEqual(edit[2]);
  });
  it("rejects stale, cross-account, invalid numbers and unsupported poses", async () => {
    const b = draft();
    await advance();
    expect(await editFamily(id, b.revision, b.scenes, false)).toHaveProperty("error");
    const invalid = structuredClone(b.scenes);
    invalid[0].voice = "ทุน 987654 บาท";
    expect(await editFamily(id, draft().revision, invalid, true)).toHaveProperty("error");
    await expect(
      direct(b.scenes, async () => JSON.stringify({ scenes: [[{ pose: "fly", weight: 10 }], ...beats.slice(1)] })),
    ).rejects.toThrow();
    state.agent = "b";
    expect(await openFamily(id)).toBeNull();
    expect(await editFamily(id, draft().revision, b.scenes, false)).toHaveProperty("error");
  });
  it("keeps a manual storyboard when the director fails, and flags adjacent repeats", async () => {
    await advance();
    state.ask.mockRejectedValueOnce(new Error("offline"));
    const b = await advance();
    expect(b.warning).toContain("สำรอง");
    expect(continuity([b.scenes[0], b.scenes[0]])).toContain("ซ้ำ");
    const html = renderToStaticMarkup(
      <FamilyEditor board={b} busy={false} dirty={false} onChange={vi.fn()} save={vi.fn()} reload={vi.fn()} />,
    );
    expect(html).toContain("อนุมัติสตอรีบอร์ด");
  });
  it("uses the same cut for animation and sound, including after narration changes length", async () => {
    const scenes = await direct(draft().scenes, async () => JSON.stringify({ scenes: beats }));
    const s = scenes[0];
    expect(sceneShotAt(s, 8, 5.49).index).toBe(0);
    expect(sceneShotAt(s, 8, 5.5).index).toBe(1);
    expect(shotTimes(2, 8, s.shots)[1].dur).toBe(2.5);
    s.shots!.forEach((x) => {
      x.family!.weight = 8;
    });
    expect(sceneShotAt(s, 9, 4.5).index).toBe(1);
    const plan = stageSounds({ scenes } as PromptStoryInput, [{ start: 0, dur: 9, voiceSec: 8 }], 9);
    expect(plan.cues[0].at).toBeCloseTo(4.5 + (4.5 * 3.3) / 8, 2);
  });
  it("draws every pose without the pilot's insurance example", () => {
    for (const pose of Object.keys(poses) as Pose[]) {
      const s = { ...draft().scenes[0], shots: [animate({ pose, weight: 4 })] };
      const html = renderToStaticMarkup(stageBody(s, { size: "portrait", dur: 6, figure: null, look: "cream" }, 2));
      expect(html).toContain("0 0 360 640");
      expect(html).not.toMatch(/NaN|Infinity|แผนประกันชีวิต/);
    }
  });
});

describe("story-designed cast and motion", () => {
  const people = [
    { id: "a", name: "เมย์", role: "พนักงาน", hair: "bob", outfit: "shirt", tone: 0, age: 32, glasses: false },
    { id: "b", name: "อร", role: "แม่", hair: "bun", outfit: "dress", tone: 0, age: 66, glasses: true },
  ];
  const keys = [
    [0, 0, 0, 0, 13, 80, -10, 75, 0],
    [45, 9, 6, 5, 60, 15, -23, 85, 1],
    [100, 0, 0, 0, 40, 60, -20, 73, 1],
  ];
  const cast = people.map((p) => ({ id: p.id, keys }));
  const pass = { label: "ส่งซอง", pass: 45, weight: 8, item: "envelope", cast };
  const alone = { ...pass, pass: 0, item: "none", label: "โบกมือ" };
  const response = { people, scenes: [[alone], [pass], [alone]] };
  async function start() {
    state.ask.mockReset();
    state.ask.mockResolvedValueOnce({
      text: JSON.stringify({
        onTopic: true,
        title: "ซองแรก",
        caption: "ค่าดูแล",
        scenes: ["ลูกสาว", "ส่งซอง", "แม่รับไว้"].map((voice) => ({ voice, screen: "ดูแลแม่" })),
      }),
    });
    const result = await writePromptStory({
      brief: "ลูกสาววางแผนดูแลแม่",
      scenes: 3,
      family: true,
      dynamic: true,
      design: "stage",
      format: "free",
    });
    expect(result.ok).toBe(true);
    expect(state.ask.mock.calls[0][0].messages[0].content).not.toContain("เล่าผ่านพ่อกับลูกสาวตัวเล็กเท่านั้น");
  }
  it("designs after approval, preserves the recipient and rejects replaced AI poses", async () => {
    await start();
    state.ask.mockResolvedValueOnce({ text: JSON.stringify(response) });
    const b = await advance();
    expect(b.approved).toBe(1);
    expect(b.scenes[2].shots![0].family).toMatchObject({
      pose: "custom",
      performance: { holder: 1, item: "envelope" },
    });
    const edited = structuredClone(b.scenes);
    const motion = edited[1].shots![0].family!;
    if (motion.pose !== "custom") throw Error();
    motion.performance.cast[0].keys[1][1] = 3;
    expect(await editFamily(id, b.revision, edited, false)).toHaveProperty("error");
    const approved = await advance();
    expect(approved.approved).toBe(2);
    const html = renderToStaticMarkup(
      <FamilyEditor board={approved} busy={false} dirty={false} save={vi.fn()} reload={vi.fn()} onChange={vi.fn()} />,
    );
    expect(html).toContain("เมย์");
    expect(html).not.toContain("ลูบหัวช้า");
    const final = await advance();
    expect(state.ask).toHaveBeenCalledTimes(2);
    const req = state.row!.brief;
    const input = checkedPromptStory(
      {
        ...req,
        ...final,
        draftId: id,
        familyRevision: final.revision,
        design: "stage",
        stageLook: "cream",
        size: "portrait",
        style: "paper",
        painter: "standard",
      },
      "F",
    ) as PromptStoryInput;
    expect(matchesApproval(final, req, input)).toBe(true);
    const m = input.scenes[1].shots![0].family!;
    if (m.pose !== "custom") throw Error();
    expect(renderToStaticMarkup(stageBody(input.scenes[1], { size: "portrait", dur: 8, figure: null }, 2))).not.toMatch(
      /NaN|Infinity/,
    );
    m.performance.cast[0].person.name = "อื่น";
    expect(matchesApproval(final, req, input)).toBe(false);
  });
  it("never approves invalid tracks or switches to father and daughter on failure", async () => {
    await start();
    for (const invalid of [
      { ...pass, cast: [{ id: "bad", keys }] },
      { ...pass, cast: [{ id: "a", keys: [[0], [100]] }] },
    ]) {
      state.ask.mockResolvedValueOnce({ text: JSON.stringify({ ...response, scenes: [[alone], [invalid], [alone]] }) });
      const b = await advance();
      expect(b.approved).toBe(0);
      expect(b.warning).toBeTruthy();
    }
  });
  it("keeps feet planted, handoff continuous and sound aligned at all supported speeds", async () => {
    const { designStory } = await import("@/lib/prompt-story/stage/design");
    const { solve } = await import("@/lib/prompt-story/stage/Acting");
    const { keyTime } = await import("@/lib/prompt-story/stage/performance");
    const scenes = await designStory("ดูแลแม่", draft().scenes, async () => JSON.stringify(response));
    const beat = scenes[1].shots[0].family!;
    if (beat.pose !== "custom") throw Error();
    for (const pace of ["pause", "even", "early"] as const) {
      const p = beat.performance;
      p.pace = pace;
      const t = keyTime(p, 0.45, 8);
      const plan = stageSounds({ scenes: [scenes[1]] } as PromptStoryInput, [{ start: 0, dur: 8, voiceSec: 7 }], 8);
      expect(plan.cues[0].at).toBeCloseTo(t * 8, 2);
      const a = solve(p, t - 0.00001, 8),
        b = solve(p, t + 0.00001, 8);
      expect(Math.abs(a.object[0] - b.object[0])).toBeLessThan(0.01);
      for (const actor of a.bodies) expect(Math.abs(actor.front.wrist[0] - a.object[0])).toBeCloseTo(22);
      for (let frame = 0; frame <= 100; frame++) {
        const { bodies } = solve(p, frame / 100, 8);
        for (const actor of bodies) for (const leg of actor.legs) expect(leg.wrist[1]).toBeCloseTo(464, 4);
      }
    }
  });
});
