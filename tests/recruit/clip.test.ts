import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { clipMaking } from "@/lib/home/clip-making";
import { boardOf } from "@/lib/quote-video/board";
import { LEAD } from "@/lib/quote-video/timeline";
import { isRecruitInput, phraseTimes, recruitPlans, recruitScript, type RecruitVideoInput } from "@/lib/quote-video/recruit";
import { clipTopic } from "@/lib/quote-video/topic";
import { ANGLES, CLIP_LOOKS, clipPages, previewPath, previewScenes, suits, WHO, type ClipPage } from "@/lib/recruit/clip";
import { QUESTIONS, type Brief } from "@/lib/recruit/ticks";

const NAT: Brief = { nick: "นัท", a: { job: ["salary"], pay: ["b"], time: ["eve"], good: ["talk", "care"], mind: ["50"], want: ["money", "passive", "grow"], fear: ["sell", "busy"] } };
const STORY = { was: "ผมเคยเป็นพนักงานบัญชี 8 ปี", why: "ตอนพ่อป่วย ผมไม่ได้เตรียมอะไรไว้เลย", proud: "พี่หน่อย วันที่เขาได้กลับบ้าน" };
const JOBS = QUESTIONS.find((q) => q.id === "job")!.options.map((o) => o.id);
const every = JOBS.flatMap((job) => WHO.flatMap((w) => ANGLES.map((a) => ({ job, who: w.id, angle: a.id, pages: clipPages(a.id, { ...NAT, a: { ...NAT.a, job: [job] } }, STORY, w.id) }))));
const words = (pages: ClipPage[]) => pages.flatMap((p) => [...p.say, ...p.scene.t, ...(p.scene.items ?? []).flatMap((i) => [i.big, i.sub ?? ""]), p.scene.foot ?? "", ...(p.scene.years ?? []), ...(p.scene.list ?? []).flat()]).join("\n");
/** the pictures the library had before this clip, and the twenty drawn for it */
const MEN = ["desk", "contact", "answer", "calendar", "phone", "tree", "walk", "think", "tax", "m-shop", "m-free", "m-new"];
const video = (over: Partial<RecruitVideoInput> = {}): RecruitVideoInput => ({ product: "RECRUIT", deckId: "d1", angle: "grow", who: "n", look: "board", pages: clipPages("grow", NAT, STORY, "n"), ...over });

describe("the clip's words", () => {
  it("greet by name and praise the present work first, whatever it is", () => {
    for (const { pages, job, angle } of every) {
      const first = pages[0].say.join(" ");
      expect(first, `${job} ${angle}`).toMatch(/^สวัสดีค่ะ คุณนัท /);
      expect(first, `${job} ${angle}`).toMatch(/น่านับถือ|น่าชื่นชม|ชื่นชมจริง|ดีมาก|พื้นฐานที่ดี/);
      expect(pages).toHaveLength(5);
    }
  });
  it("never belittle it, promise an income, or use the words a clip may not", () => {
    for (const { pages, job, angle } of every) {
      const all = words(pages);
      expect(all, `${job} ${angle}`).not.toMatch(/เบี้ย|เสียชีวิต|เวนคืน|ความยั่งยืน|ลูกจ้าง|เงินเดือนน้อย|แค่พนักงาน|รวย|การันตี/);
      expect(all, `${job} ${angle}`).not.toMatch(/บาท|%|เปอร์เซ็นต์|\d{3,}/);
      // written on the board, nothing speaks as a woman or a man
      expect(words(pages.map((p) => ({ ...p, say: [] }))), angle).not.toMatch(/ค่ะ|คะ|ครับ/);
    }
  });
  it("say something for each thing drawn", () => {
    for (const { pages, angle } of every) for (const { say, scene: s } of pages) {
      const groups = s.stairs?.length ?? s.years?.length ?? s.list?.length ?? s.items?.length ?? 0;
      if (s.stairs || s.years) expect(say.length, `${angle} ${s.t}`).toBe(groups + 1);
      // the list's own first line may be the page's first words (recruit-draw.ts)
      if (s.list) expect(say.length, `${angle} ${s.t}`).toBe(groups);
      expect(say.every((p) => p.trim()), angle).toBe(true);
    }
  });
  it("go on without a nickname", () => {
    expect(clipPages("faq", { ...NAT, nick: "" }, STORY, "n")[0].say[0]).toMatch(/^สวัสดีค่ะ คุณ/);
    expect(words(clipPages("build", { ...NAT, nick: "" }, STORY, "n"))).not.toContain("นัท");
  });
  it("tell เรื่องของผู้จัดการ from what was filled in, and nothing else", () => {
    expect(clipPages("me", NAT, { was: "", why: "", proud: "" }, "n")).toEqual([]);
    const only = clipPages("me", NAT, { ...STORY, was: "", why: "" }, "n");
    expect(only).toHaveLength(3);
    expect(only[0].say[0]).toMatch(/^สวัสดีค่ะ คุณนัท/);
    expect(only[0].scene.tale).toBe(STORY.proud);
  });
});

describe("the clip's pictures", () => {
  it("show no man alone in a woman's clip, and take no side when nothing is chosen", () => {
    for (const { pages, who, angle } of every) for (const p of pages) if (p.scene.art) {
      if (who === "w") expect(MEN, `${angle} ${p.scene.art}`).not.toContain(p.scene.art);
      if (who === "n") expect(p.scene.art, angle).not.toMatch(/^[wm]-/);
    }
  });
  it("have a still for every choice on the page, and no still left over", () => {
    const want = new Set(CLIP_LOOKS.flatMap((l) => ANGLES.flatMap((a) => JOBS.flatMap((j) => WHO.flatMap((w) => previewScenes(a.id, j, w.id).map((s) => previewPath(l.id, s)))))));
    const dir = path.resolve(__dirname, "../../public");
    for (const p of want) expect(existsSync(path.join(dir, p)), `${p}: node remotion/recruit-previews.mjs draws it`).toBe(true);
    for (const l of CLIP_LOOKS) for (const f of readdirSync(path.join(dir, "recruit/clip", l.id))) expect(want, f).toContain(`/recruit/clip/${l.id}/${f}`);
  });
});

it("suggests the angle that fits the answers", () => {
  const a = (over: Partial<Brief["a"]>) => suits({ ...NAT, a: { ...NAT.a, want: [], fear: ["none"], good: ["talk"], mind: ["75"], ...over } });
  expect(suits(NAT)).toBe("grow");
  expect(a({ want: ["help"] })).toBe("help");
  expect(a({ want: ["money"] })).toBe("comm");
  expect(a({ mind: ["25"] })).toBe("faq");
  expect(a({ fear: ["busy"] })).toBe("build");
  expect(a({ fear: ["know"] })).toBe("start");
  expect(a({})).toBe("day");
});

describe("the clip as one of the app's", () => {
  it("speaks a page a line, in the narrator's own way", () => {
    const f = recruitScript(video(), "F"), m = recruitScript(video(), "M");
    expect(f).toHaveLength(5);
    expect(m.map((s) => s.voice).join()).not.toMatch(/ค่ะ|นะคะ/);
    expect(m.map((s) => s.voice.split(" ").length)).toEqual(f.map((s) => s.voice.split(" ").length));
  });
  it("starts each phrase when it is said", () => {
    const v = video(), secs = [6, 10, 5, 6, 7], script = recruitScript(v, "F"), { plans } = recruitPlans(v, "F", secs);
    v.pages.forEach((p, i) => {
      const at = phraseTimes(p, plans[i], script[i].voice, secs[i]);
      expect(at).toHaveLength(p.say.length);
      expect(at[0]).toBeCloseTo(plans[i].start + LEAD, 2);
      at.slice(1).forEach((t, k) => expect(t).toBeGreaterThan(at[k]));
      expect(at.at(-1)!).toBeLessThan(plans[i].start + plans[i].dur);
    });
    // heard in the voice, a phrase starts where its first word is heard
    const said = script[1].voice.split(" ").map((_, i) => ({ from: i * 0.5 }));
    expect(phraseTimes(v.pages[1], plans[1], script[1].voice, 10, said)[1]).toBeCloseTo(plans[1].start + LEAD + v.pages[1].say[0].split(" ").length * 0.5, 2);
  });
  it("is on none of Studio's boards, and is never named after the person", () => {
    const v = video();
    expect(isRecruitInput(v)).toBe(true);
    expect(boardOf(v)).toBe("recruit");
    expect(clipTopic(v)).toBe("คลิปชวนคน · เส้นทางเติบโต");
    expect(clipMaking(v, null)).toEqual({ label: expect.not.stringContaining("นัท"), href: "/recruit/decks/d1" });
  });
});
