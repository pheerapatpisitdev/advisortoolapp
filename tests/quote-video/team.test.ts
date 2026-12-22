import { beforeEach, describe, expect, it, vi } from "vitest";

// each role's replies, in turn; an Error or nothing left = that model call fails
const replies: Record<string, (string | Error)[]> = { plan: [], write: [], review: [] };
const calls: { role: string; prompt: string }[] = [];
const ROLE: Record<string, string> = { "quote-video-plan": "plan", "quote-video-brief": "write", "quote-video-review": "review" };
vi.mock("@/lib/ai/client", () => ({
  chat: vi.fn(async (o: { task: string; tier: string; messages: { content: string }[] }) => {
    const role = ROLE[o.task] ?? o.task;
    calls.push({ role, prompt: o.messages[0].content });
    // never Claude at runtime (owner, 2026-10-11): every role asks the small tier
    if (o.tier !== "small") throw new Error(`asked the ${o.tier} tier`);
    const r = replies[role]?.shift();
    if (r instanceof Error || r === undefined) throw r ?? new Error("no reply");
    return { text: r, model: `fake-${role}` };
  }),
}));

import { fallbackLines, writtenProblems, type VideoBrief } from "@/lib/quote-video/brief";
import { checkWritten } from "@/lib/quote-video/fact-check";
import { quoteVideoFacts, quoteVideoScript, type QuoteVideoFacts, type VideoInput } from "@/lib/quote-video/script";
import { writeStory } from "@/lib/quote-video/team";

/**
 * The team that writes a staged plan's clip (team.ts; owner, 2026-12-20, choice ข): วางโครงเรื่อง → เขียนบท → ตรวจ, what is
 * refused sent back once, then the stage's own fixed line.
 */

const lp = (age: number, sex: "M" | "F", variant = "WLF19H"): QuoteVideoFacts => quoteVideoFacts({ product: "LIFEPROTECT", variant, age, sex, sumAssured: 1_000_000 } as VideoInput)!;
const boy = lp(10, "M");
const woman = lp(35, "F");
const AUTO: VideoBrief = { hook: "auto", story: "auto" };

const plan = (p: Record<string, unknown>) => JSON.stringify(p);
const giftPlan = plan({ reason: "gift", hook: "story", order: ["price", "cover", "value"], angle: "ของขวัญที่อยู่กับลูกไปทั้งชีวิต" });
/** the mockup's lines for the 10-year-old boy */
const good = {
  hook: "ของขวัญที่อยู่กับลูกไปทั้งชีวิต ไม่ต้องรอให้ลูกโตก่อนค่ะ",
  headline: ["ของขวัญที่อยู่กับลูก", "ไปทั้งชีวิต"],
  close: "ยินดีช่วยวางแผนก้อนแรกให้ลูกค่ะ",
  loopClose: "เพราะของขวัญชิ้นนี้",
  why: {
    price: "เริ่มตอนลูกยังเล็ก ยอดออมจะเบา และไม่ขยับขึ้นตามอายุค่ะ",
    cover: "ความคุ้มครองนี้ติดตัวลูกไปจนโต ถึงวันที่ลูกมีครอบครัวของตัวเองค่ะ",
    value: "ส่วนเงินที่พ่อแม่ออมให้ ก็กลายเป็นทุนตั้งต้นของลูกค่ะ",
  },
  story: "ลองนึกภาพวันที่ลูกเรียนจบ เริ่มงานแรก แล้วรู้ว่าพ่อแม่ออมก้อนนี้ไว้ให้ครบแล้ว ลูกไม่ต้องเริ่มจากศูนย์ค่ะ",
  points: ["ลูกเรียนจบ", "พ่อแม่ออมไว้ครบ", "ไม่เริ่มจากศูนย์"],
};
const write = (over: Record<string, unknown> = {}) => JSON.stringify({ ...good, ...over });
const pass = JSON.stringify({ bad: [] });
const roles = () => calls.map((c) => c.role);
const promptOf = (role: string, nth = 0) => calls.filter((c) => c.role === role)[nth]?.prompt ?? "";

beforeEach(() => { for (const k of Object.keys(replies)) replies[k].length = 0; calls.length = 0; });

describe("the team, when every role answers", () => {
  it("plans, writes and reviews in three calls, and keeps what was written", async () => {
    replies.plan.push(giftPlan);
    replies.write.push(write());
    replies.review.push(pass);
    const w = await writeStory(boy, AUTO, "long", 0);
    expect(roles()).toEqual(["plan", "write", "review"]);
    expect(w.written).toBe(true);
    expect(w.reviewed).toBe(true);
    expect(w.lines).toMatchObject({ kind: "story", reason: "gift", order: ["price", "cover", "value"], hook: good.hook, headline: good.headline, close: good.close, why: good.why, story: good.story, points: good.points });
    // told as the mockup's clip: the reason, then the scene's own figures
    const s = quoteVideoScript(boy, "", "F", "full", { brief: AUTO, lines: w.lines });
    expect(s.map((x) => x.key)).toEqual(["lead", "price", "cover", "value", "contact"]);
    expect(s[0].voice).toBe(`${good.hook} แผนนี้ ลูกชายอายุ 10 ขวบ ทำทุน 1 ล้าน คุ้มครองชีวิตสูงสุดถึง 2 ล้านบาทค่ะ`);
    expect(s[3].voice).toBe(`${good.why.value} ออมครบตอนลูกอายุ 28 แล้วเงินก็ยังโตทุกปี พอลูกอายุ 39 ถ้าอยากได้เงินก้อนคืน ก็ขอคืนได้ 318,000 บาท มากกว่าที่ออมไปทั้งหมดแล้วค่ะ`);
    expect(s[4].voice).toBe(`สนใจ ทักมาคุยกันได้เลยนะคะ ${good.close}`);
  });

  it("tells every role who the customer is and what must not be told", async () => {
    replies.plan.push(giftPlan);
    replies.write.push(write());
    replies.review.push(pass);
    await writeStory(boy, AUTO, "full", 0);
    for (const role of ["plan", "write", "review"]) {
      expect(promptOf(role), role).toMatch(/ผู้เอาประกันเป็นเด็ก \(ลูกชายอายุ 10 ขวบ\) คนซื้อและคนฟังคลิปคือพ่อแม่ของเด็ก/);
      expect(promptOf(role), role).toMatch(/ห้ามเล่าว่าเป็นเสาหลักหรือรายได้หลักของบ้าน/);
      expect(promptOf(role), role).toMatch(/ตกวันละ: 45 บาท/);
    }
    // the planner picks from the stage's list alone
    expect(promptOf("plan")).toMatch(/- gift: ของขวัญให้ลูก/);
    expect(promptOf("plan")).not.toMatch(/- (burden|depend|known|legacy): /);
    // the writer is told the reason, the angle, the voice's rules, and the figures each reason is followed by
    expect(promptOf("write")).toMatch(/เหตุผลหลักของเรื่อง: ของขวัญให้ลูก/);
    expect(promptOf("write")).toMatch(/มุมเปิดเรื่อง: ของขวัญที่อยู่กับลูกไปทั้งชีวิต/);
    expect(promptOf("write")).toMatch(/ห้ามใช้คำว่า เบี้ย/);
    expect(promptOf("write")).toMatch(/value \(มูลค่าของเงินที่ออม\) ตามด้วย: ออมครบตอนลูกอายุ 28/);
    // the reviewer reads the written lines, by id
    expect(promptOf("review")).toMatch(/why:price: เริ่มตอนลูกยังเล็ก/);
  });

  it("keeps the story and the technique the agent chose, whatever the planner says", async () => {
    replies.plan.push(plan({ reason: "gift", hook: "list", order: ["value", "cover", "price"] }));
    replies.write.push(write());
    replies.review.push(pass);
    const w = await writeStory(boy, { hook: "question", story: "capital" }, "full", 0);
    expect(w.lines).toMatchObject({ kind: "question", reason: "capital", order: ["value", "cover", "price"] });
    expect(promptOf("plan")).toMatch(/ตัวแทนเลือกไว้แล้ว ห้ามเปลี่ยน: capital/);
  });

  it("takes the rules' plan when the planner leaves the stage's list", async () => {
    replies.plan.push(plan({ reason: "burden", hook: "sing", order: ["price", "price", "cover"], angle: "วันละ 45 บาท" }));
    replies.write.push(write());
    replies.review.push(pass);
    const w = await writeStory(boy, AUTO, "full", 0);
    // seed 0 at age 10: ทุนตั้งต้นของลูก, a question, the stage's own order
    expect(w.lines).toMatchObject({ kind: "question", reason: "capital", order: ["price", "cover", "value"] });
    // an angle with a figure is not handed on
    expect(promptOf("write")).not.toMatch(/มุมเปิดเรื่อง/);
  });

  it("the 15-second clip asks no planner and writes no scene reasons", async () => {
    replies.write.push(write());
    replies.review.push(pass);
    const w = await writeStory(boy, AUTO, "short", 0);
    expect(roles()).toEqual(["write", "review"]);
    expect(promptOf("write")).not.toMatch(/- why:/);
    expect(w.lines.hook).toBe(good.hook);
  });
});

describe("ตรวจ: what is refused is sent back once", () => {
  it("the reviewer's mockup case: a breadwinner's line in a child's clip is rewritten", async () => {
    replies.plan.push(giftPlan);
    // passes the rules' wording, but the reviewer reads it as an adult's reason
    replies.write.push(write({ why: { ...good.why, cover: "วันที่พ่อแม่ไม่ได้อยู่ดูแล ลูกก็ยังมีหลักประกันค่ะ" } }));
    replies.review.push(JSON.stringify({ bad: [{ id: "why:cover", why: "เล่าเรื่องพ่อแม่จากไป ไม่ใช่เหตุผลของคลิปนี้" }] }));
    replies.write.push(JSON.stringify({ why: { cover: good.why.cover } }));
    replies.review.push(pass);
    const w = await writeStory(boy, AUTO, "full", 0);
    expect(roles()).toEqual(["plan", "write", "review", "write", "review"]);
    expect(promptOf("write", 1)).toMatch(/รอบก่อนใช้ไม่ได้ เขียนใหม่เฉพาะช่องเหล่านี้/);
    expect(promptOf("write", 1)).toMatch(/- why\.cover: เล่าเรื่องพ่อแม่จากไป/);
    // only what was sent back is asked for and read again
    expect(promptOf("write", 1)).not.toMatch(/- hook:/);
    expect(promptOf("review", 1)).toMatch(/why:cover:/);
    expect(promptOf("review", 1)).not.toMatch(/why:price:/);
    expect(w.lines.why).toEqual(good.why);
    expect(w.lines.hook).toBe(good.hook);
    expect(w.reviewed).toBe(true);
  });

  it("the rules' mockup cases never reach the reviewer: the breadwinner's question, a figure not the quote's", async () => {
    replies.plan.push(giftPlan);
    replies.write.push(write({ hook: "ถ้าวันหนึ่งคุณไม่อยู่ ใครจะดูแลครอบครัวต่อคะ", why: { ...good.why, price: "เริ่มวันนี้ ออมแค่วันละ 40 บาทเองค่ะ" } }));
    replies.review.push(pass);
    replies.write.push(JSON.stringify({ hook: good.hook, headline: good.headline, why: { price: good.why.price } }));
    replies.review.push(pass);
    const w = await writeStory(boy, AUTO, "full", 0);
    expect(promptOf("review")).not.toMatch(/^hook: |^headline\d: |^why:price: |40 บาท/m);
    expect(promptOf("review")).toMatch(/^why:cover: /m);
    expect(promptOf("write", 1)).toMatch(/- hook: พูดเหมือนผู้ฟังเป็นผู้เอาประกัน/);
    expect(promptOf("write", 1)).toMatch(/- why\.price: /);
    expect(w.lines.hook).toBe(good.hook);
    expect(w.lines.why?.price).toBe(good.why.price);
  });

  it("what is refused twice is the stage's own fixed line, the rest stays", async () => {
    replies.plan.push(giftPlan);
    replies.write.push(write({ hook: "ถ้าวันหนึ่งคุณไม่อยู่ ใครจะดูแลครอบครัวต่อคะ" }));
    replies.review.push(pass);
    replies.write.push(JSON.stringify({ hook: "ลูกคือเสาหลักของบ้านในวันหน้าค่ะ", headline: ["เสาหลักของบ้าน"] }));
    replies.review.push(pass);
    const w = await writeStory(boy, AUTO, "full", 0);
    const fixed = fallbackLines(boy, { hook: "story", story: "gift" }, 0);
    expect(w.lines.hook).toBe(fixed.hook);
    expect(w.lines.headline).toEqual(fixed.headline);
    expect(w.lines.close).toBe(good.close);
    expect(w.lines.why).toEqual(good.why);
    expect(w.written).toBe(true);
  });

  it("a line sent back that the writer does not send again is not kept", async () => {
    replies.plan.push(giftPlan);
    replies.write.push(write());
    replies.review.push(JSON.stringify({ bad: [{ id: "close", why: "ไม่เข้ากับลูกค้า" }] }));
    replies.write.push(JSON.stringify({}));
    const w = await writeStory(boy, AUTO, "full", 0);
    expect(w.lines.close).toBe(fallbackLines(boy, { hook: "story", story: "gift" }, 0).close);
    expect(w.lines.hook).toBe(good.hook);
  });

  it("the plan's own rules read a line the wording passes: a life plan pays no hospital bill", async () => {
    replies.plan.push(giftPlan);
    replies.write.push(write({ why: { ...good.why, cover: "ลูกเข้าโรงพยาบาลเมื่อไหร่ แผนนี้ดูแลให้ค่ะ" } }));
    replies.review.push(pass);
    replies.write.push(JSON.stringify({ why: { cover: good.why.cover } }));
    replies.review.push(pass);
    const w = await writeStory(boy, AUTO, "full", 0);
    expect(promptOf("write", 1)).toMatch(/- why\.cover: แผนนี้ไม่มีเรื่องค่ารักษา/);
    expect(w.lines.why?.cover).toBe(good.why.cover);
  });
});

describe("the team, when a model is down", () => {
  it("every role down: the stage's fixed lines, in the rules' plan", async () => {
    const w = await writeStory(boy, AUTO, "long", 1);
    expect(roles()).toEqual(["plan", "write"]);
    expect(w.written).toBe(false);
    expect(w.reviewed).toBeUndefined();
    expect(w.lines).toEqual(fallbackLines(boy, AUTO, 1));
    expect(writtenProblems(w.lines, boy, { loop: false, story: true, why: ["price", "cover", "value"] })).toEqual({});
    const said = quoteVideoScript(boy, "", "F", "long", { brief: AUTO, lines: w.lines }).map((s) => s.voice).join(" ");
    expect(said).not.toMatch(/คุณไม่อยู่|เสาหลัก|ภาระ|ครอบครัวได้|ถ้าเป็นอะไรไป/);
  });

  it("the planner down: the rules' plan is written to", async () => {
    replies.write.push(write());
    replies.review.push(pass);
    const w = await writeStory(boy, AUTO, "full", 0);
    expect(w.lines).toMatchObject({ kind: "question", reason: "capital", hook: good.hook });
    expect(promptOf("write")).toMatch(/เหตุผลหลักของเรื่อง: ทุนตั้งต้นของลูก/);
  });

  it("the reviewer down: what passed the rules is kept, and left for the check before the clip is voiced", async () => {
    replies.plan.push(giftPlan);
    replies.write.push(write());
    const w = await writeStory(boy, AUTO, "full", 0);
    expect(w.lines.hook).toBe(good.hook);
    expect(w.written).toBe(true);
    expect(w.reviewed).toBeUndefined();
  });

  it("the rewrite down: the first round's passing lines stay, the refused ones are fixed", async () => {
    replies.plan.push(giftPlan);
    replies.write.push(write({ close: "สนใจ ทักมาคุยกันได้เลยค่ะ" }));
    replies.review.push(pass);
    const w = await writeStory(boy, AUTO, "full", 0);
    expect(w.lines.hook).toBe(good.hook);
    expect(w.lines.close).toBe(fallbackLines(boy, { hook: "story", story: "gift" }, 0).close);
    expect(w.reviewed).toBeUndefined();
  });
});

describe("the other plans and ages", () => {
  it("an unstaged plan is written by the one writer, in one call", async () => {
    // Protection Life has no table of life stages yet (iShield's is in life-stage-ishield.test.ts)
    const plb = quoteVideoFacts({ product: "PLB", variant: "PLB12", age: 35, sex: "M", sumAssured: 1_000_000 } as VideoInput)!;
    replies.write.push(JSON.stringify({ hook: "ถ้าพรุ่งนี้คุณไม่อยู่ ภาระที่ยังเหลือ ใครจะดูแลต่อคะ", headline: ["ถ้าพรุ่งนี้คุณไม่อยู่", "ใครดูแลต่อ?"], close: "ยินดีช่วยดูแผนให้ค่ะ" }));
    const w = await writeStory(plb, { hook: "question" }, "full", 0);
    expect(roles()).toEqual(["write"]);
    expect(w.lines.why).toBeUndefined();
  });

  it("a 35-year-old's lines guess no home loan or child unless the agent said so", async () => {
    const guess = { hook: "บ้านยังผ่อน ลูกยังเล็ก ถ้าวันหนึ่งคุณไม่อยู่ ใครจะดูแลคะ", headline: ["บ้านยังผ่อน ลูกยังเล็ก", "ใครจะดูแล?"], close: "ยินดีช่วยดูแผนให้คนที่คุณดูแลอยู่ค่ะ",
      why: { price: "ออมจบก่อนวัยเกษียณ ไม่ต้องส่งต่อในวันที่รายได้ลดลงค่ะ", cover: "ช่วงที่ภาระยังเยอะ แผนนี้ดูแลให้มากเป็นพิเศษค่ะ", value: "ถึงวันหนึ่ง เงินก้อนนี้ก็กลับมาเป็นของคุณเองได้ค่ะ" } };
    replies.plan.push(plan({ reason: "depend", hook: "question", order: ["cover", "price", "value"] }));
    replies.write.push(JSON.stringify(guess));
    replies.review.push(pass);
    const alone = await writeStory(woman, AUTO, "full", 0);
    expect(promptOf("write", 1)).toMatch(/- hook: เดาสถานะครอบครัวของลูกค้าเอง/);
    expect(alone.lines.hook).not.toBe(guess.hook);
    calls.length = 0;
    replies.plan.push(plan({ reason: "depend", hook: "question", order: ["cover", "price", "value"] }));
    replies.write.push(JSON.stringify(guess));
    replies.review.push(pass);
    const told = await writeStory(woman, { ...AUTO, audience: "parents" }, "full", 0);
    expect(roles()).toEqual(["plan", "write", "review"]);
    expect(told.lines.hook).toBe(guess.hook);
  });
});

describe("the check before a clip is voiced (fact-check.ts)", () => {
  it("puts a caught scene reason back to the stage's own, and keeps the story's plan", async () => {
    const b: VideoBrief = { hook: "story", story: "gift" };
    const lines = { ...fallbackLines(boy, b, 0), order: ["value", "price", "cover"] as ("price" | "cover" | "value")[], why: { ...good.why, cover: "ลูกเข้าโรงพยาบาลเมื่อไหร่ แผนนี้ดูแลให้ค่ะ" } };
    const script = quoteVideoScript(boy, "", "F", "full", { brief: b, lines });
    replies["quote-video-fact-check"] = [pass];
    const c = await checkWritten(boy, lines, script, b, 0);
    expect(c.caught.map((x) => x.id)).toEqual(["why:cover"]);
    expect(c.lines.why?.cover).toBe(fallbackLines(boy, b, 0).why?.cover);
    expect(c.lines.why?.price).toBe(good.why.price);
    expect(c.lines.order).toEqual(["value", "price", "cover"]);
    expect(c.lines.reason).toBe("gift");
  });
});
