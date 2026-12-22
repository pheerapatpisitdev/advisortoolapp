import { beforeEach, describe, expect, it, vi } from "vitest";

// each role's replies, in turn; nothing left = that model call fails
const replies: Record<string, string[]> = { plan: [], write: [], review: [] };
const calls: { role: string; prompt: string }[] = [];
const ROLE: Record<string, string> = { "quote-video-plan": "plan", "quote-video-brief": "write", "quote-video-review": "review" };
vi.mock("@/lib/ai/client", () => ({
  chat: vi.fn(async (o: { task: string; tier: string; messages: { content: string }[] }) => {
    const role = ROLE[o.task] ?? o.task;
    calls.push({ role, prompt: o.messages[0].content });
    if (o.tier !== "small") throw new Error(`asked the ${o.tier} tier`);
    const r = replies[role]?.shift();
    if (r === undefined) throw new Error("no reply");
    return { text: r, model: `fake-${role}` };
  }),
}));

import { AUDIENCES, cleanBrief, fallbackLines, formStories, lineProblem, sceneOf, storiesFor, WRITTEN_HOOKS, writtenProblems, type Audience, type VideoBrief } from "@/lib/quote-video/brief";
import { checked } from "@/lib/quote-video/check-input";
import { gsTablePlan } from "@/lib/quote-video/gsaving-table";
import { cleanOrder, GSAVING_STAGES, ordersFor, reasonsFor, stageAudiences, stageNote, stageOf, stageProblem, sumProblem, type StageCtx } from "@/lib/quote-video/life-stage";
import { pageCaption, quoteVideoFacts, quoteVideoScript, type QuoteVideoFacts, type VideoInput } from "@/lib/quote-video/script";
import { TABLE } from "@/lib/quote-video/table-geo";
import { writeStory } from "@/lib/quote-video/team";
import { wordTimes } from "@/lib/quote-video/timeline";
import { extraOf } from "@/lib/quote-video/told";

/**
 * วิดีโอนำเสนอ Global Savings told by the insured's life stage (owner, 2026-12-20: "เพิ่มอายุตอนครบสัญญาตามที่แนะนำ
 * ตารางโอเค"; mockup https://claude.ai/artifact/U7AJqV249uz3oRgVDqZDn7). What is Global Savings' own: the bonus always
 * told last, what may be told hangs on the age the money comes at, and tax is said from 20 to 65 only.
 */

const gs = (age: number, sex: "M" | "F", more: Record<string, unknown> = {}): QuoteVideoFacts => {
  const f = quoteVideoFacts({ product: "GSAVING", age, sex, premium: age > 70 ? 250_000 : 50_000, rate: 3, ...more } as VideoInput);
  if (!f) throw new Error(`no facts at ${age}`);
  return f;
};
const P25 = { plan: "25/5", premium: 100_000 };
const baby = gs(0, "F");
const man = gs(35, "M");
const woman = gs(50, "F");
const old = gs(70, "F");
const SAMPLES: [string, QuoteVideoFacts][] = [
  ["child", baby], ["child", gs(6, "M")], ["child", gs(10, "M")], ["child", gs(19, "F")], ["child", gs(0, "M", P25)],
  ["starter", gs(20, "F")], ["starter", gs(30, "M", { premium: 25_000 })], ["family", man], ["family", gs(45, "F")], ["family", gs(35, "M", P25)],
  ["settled", gs(46, "M")], ["settled", woman], ["settled", gs(55, "F")], ["settled", gs(50, "M", P25)],
  ["preretire", gs(56, "F")], ["preretire", gs(65, "M")], ["preretire", gs(60, "F", P25)], ["senior", gs(66, "M")], ["senior", old], ["senior", gs(75, "M")],
];
const spoken = (f: QuoteVideoFacts, b: VideoBrief, length: "short" | "full" | "long" | "max" = "full", name = "") => quoteVideoScript(f, name, "F", length, { brief: b, lines: fallbackLines(f, b) });
const ctx = (f: QuoteVideoFacts, more: Partial<StageCtx> = {}): StageCtx => ({ endAge: f.coverToAge, lastPayAge: f.lastPayAge, ...more });

beforeEach(() => { for (const k of Object.keys(replies)) replies[k].length = 0; calls.length = 0; });

describe("Global Savings' table", () => {
  it("is the approved one: six stages, the bonus always last", () => {
    expect(GSAVING_STAGES.map((s) => [s.name, s.from, s.to, s.speaksTo, s.order.join()])).toEqual([
      ["เด็ก", 0, 19, "parents", "price,cover,index"], ["เริ่มทำงาน", 20, 30, "self", "price,cover,index"], ["สร้างครอบครัว", 31, 45, "self", "cover,price,index"],
      ["มั่นคง", 46, 55, "self", "cover,price,index"], ["ใกล้เกษียณ", 56, 65, "self", "cover,price,index"], ["สูงวัย", 66, 75, "self", "cover,price,index"],
    ]);
    for (const [key, f] of SAMPLES) expect(stageOf(f)?.key, `${f.age}`).toBe(key);
    expect(ordersFor(stageOf(man)!)).toEqual([["cover", "price", "index"], ["price", "cover", "index"]]);
    expect(cleanOrder(["index", "price", "cover"], stageOf(man)!.order)).toEqual(["price", "cover", "index"]);
  });

  it("offers each age its own stories, by when the money comes", () => {
    const names = (f: QuoteVideoFacts, a?: Audience) => storiesFor(f, a).map((s) => s.name).filter((n) => n !== "ให้ระบบเลือก");
    expect(names(baby)).toEqual(["ทุนเรียนของลูก", "พ่อแม่ออมจบตั้งแต่ลูกยังไม่โต", "เงินก้อนของลูก แยกไว้ต่างหาก"]);
    expect(names(gs(6, "M"))).toEqual(["ทุนเรียนของลูก", "ทุนตั้งต้นตอนลูกโต", "พ่อแม่ออมจบตั้งแต่ลูกยังไม่โต", "เงินก้อนของลูก แยกไว้ต่างหาก"]);
    expect(names(gs(19, "F"))).toEqual(["ทุนตั้งต้นตอนลูกโต", "เงินก้อนของลูก แยกไว้ต่างหาก"]);
    // 25/5 bought at birth comes at 25, after school
    expect(names(gs(0, "M", P25))).not.toContain("ทุนเรียนของลูก");
    expect(names(gs(25, "F"))).toEqual(["เงินก้อนแรกที่เก็บเองได้จริง", "ออมไม่กี่ปีก็จบ ตั้งแต่อายุยังน้อย", "ลดหย่อนภาษี"]);
    expect(names(gs(25, "F", { premium: 25_000 }))).toContain("แบ่งเก็บวันละนิด");
    expect(names(man)).toEqual(["เงินก้อนสำหรับเป้าหมายข้างหน้า", "ส่วนที่แน่นอน โบนัสเป็นส่วนเพิ่ม", "ลดหย่อนภาษี"]);
    expect(names(man, "parents")).toContain("ทุนเรียนของลูก");
    expect(formStories(man).find((s) => s.key === "gkidstudy")?.needs).toBe("parents");
    expect(names(woman)).toEqual(["เงินก้อนครบตอนเริ่มเกษียณ", "ออมจบก่อนเกษียณ", "ส่วนที่แน่นอน โบนัสเป็นส่วนเพิ่ม", "ลดหย่อนภาษี"]);
    expect(names(gs(55, "F"))).not.toContain("ออมจบก่อนเกษียณ");
    expect(names(gs(50, "M", P25))).not.toContain("เงินก้อนครบตอนเริ่มเกษียณ");
    expect(names(gs(60, "M"))).toContain("เงินก้อนไว้ใช้หลังเกษียณ");
    expect(names(gs(60, "F", P25))).not.toContain("เงินก้อนไว้ใช้หลังเกษียณ");
    expect(names(old)).toEqual(["ส่งต่อให้ลูกหลานแบบรู้จำนวน", "เงินเก็บส่วนที่อยากให้แน่นอน"]);
  });

  it("offers each age only the customers that fit it, as savers", () => {
    const keys = (f: QuoteVideoFacts) => stageAudiences(stageOf(f)!).keys;
    expect(stageAudiences(stageOf(baby)!)).toEqual({ keys: [], locked: "พ่อแม่ซื้อให้ลูก" });
    for (const f of [gs(20, "F"), man]) expect(keys(f)).toEqual(["parents", "owner", "employee", "single"]);
    for (const f of [woman, gs(60, "M")]) expect(keys(f)).toEqual(["owner", "employee", "retiring"]);
    expect(keys(old)).toEqual(["owner"]);
    expect(cleanBrief({ hook: "question", audience: "parents" }, old)?.audience).toBeUndefined();
    for (const a of AUDIENCES) expect(sceneOf(man, a)).not.toMatch(/รายได้หลัก|พึ่ง/);
    expect(stageNote(baby, stageOf(baby)!)).toBe("ช่วงวัย: เด็ก · คลิปนี้พูดกับพ่อแม่ เรียกผู้เอาประกันว่า ลูก");
    expect(stageNote(woman, stageOf(woman)!)).toBe("ช่วงวัย: มั่นคง · คลิปนี้พูดกับตัวลูกค้า เรียก คุณผู้หญิง");
  });
});

describe("what no Global Savings clip says", () => {
  it("the plan's own rules, at every age", () => {
    const BAD = [
      "ถอนออกมาใช้เมื่อไหร่ก็ได้ค่ะ", "มีไว้เป็นเงินสำรองฉุกเฉินค่ะ", "ขอเงินคืนได้ก่อนครบค่ะ", "เงินส่วนที่แน่นอนจากดัชนีค่ะ", "เงินออมงอกเงยค่ะ",
      "เงินเก็บโตขึ้นเรื่อยๆ ค่ะ", "ให้เงินทำงานแทนเราค่ะ", "ดีกว่าฝากธนาคารค่ะ", "ไม่ต้องเสี่ยงกับหุ้นค่ะ", "มีเงินคืนให้ใช้ทุกปีค่ะ",
      "คุ้มครองคนข้างหลังค่ะ", "ถ้าเป็นอะไรไปก็มีเงินก้อนค่ะ", "สู้เงินเฟ้อได้ค่ะ", "ดัชนีโลกกำลังโตค่ะ", "ไม่กี่ปีก็ได้เงินก้อนค่ะ",
      // real replies of the live rounds, 2026-12-20
      "ออมน้อย ครบไว", "ส่วนเงินก้อนใหญ่เตรียมไว้ให้ชัวร์ค่ะ", "โบนัสเป็นส่วนเกินจากเงินต้นค่ะ", "เราก็ได้ส่วนแบ่งเพิ่มค่ะ", "นำไปลดหย่อนภาษีได้ทุกปีค่ะ", "เปลี่ยนภาษีให้เป็นเงินก้อน", "ให้ลูกมีเงินก้อนสำรองไว้ค่ะ", "ต้องส่งไปจนแก่ค่ะ", "พ่อแม่หลายคนเริ่มออมเงินให้ลูกค่ะ",
    ];
    const FINE = [
      "รู้จำนวนไว้ล่วงหน้า วางแผนต่อได้สบายใจค่ะ", "ส่วนที่แน่นอนรู้จำนวนแล้ว ส่วนนี้คือโอกาสเพิ่มค่ะ", "ออมไม่กี่ปีก็จบ แล้วรอรับตอนครบสัญญาค่ะ",
      "โบนัสตามดัชนีเป็นส่วนเพิ่มที่ไม่แน่นอนค่ะ", "เงินก้อนนี้แยกไว้ต่างหากค่ะ",
    ];
    for (const s of GSAVING_STAGES) {
      for (const t of BAD) expect(stageProblem(t, s), `${s.key} ${t}`).not.toBeNull();
      for (const t of FINE) expect(stageProblem(t, s), `${s.key} ${t}`).toBeNull();
    }
  });

  it("each stage's own", () => {
    const [child, starter, family, settled, pre, senior] = GSAVING_STAGES;
    expect(stageProblem("ถ้าพ่อแม่ไม่อยู่ บริษัทออมต่อให้ค่ะ", child)).not.toBeNull();
    expect(stageProblem("คุณแม่เตรียมไว้ให้ลูกค่ะ", child)).toMatch(/ใครฟัง/);
    expect(stageProblem("เตรียมทุนเรียนไว้ให้ลูกค่ะ", child, ctx(baby))).toBeNull();
    expect(stageProblem("เตรียมทุนเรียนไว้ให้ลูกค่ะ", child, ctx(gs(15, "M")))).toMatch(/ทุนเรียน/);
    expect(stageProblem("เงินตั้งต้นตอนลูกเริ่มทำงานค่ะ", child, ctx(baby))).toMatch(/ตั้งต้น/);
    expect(stageProblem("วันที่ลูกสาวตัวน้อยเข้ามหาลัย มีเงินก้อนพร้อมให้ค่ะ", child, ctx(baby))).toMatch(/มหาวิทยาลัย/);
    expect(stageProblem("วันที่ลูกเข้ามหาวิทยาลัย มีเงินก้อนพร้อมให้ค่ะ", child, ctx(gs(4, "F")))).toBeNull();
    expect(stageProblem("บ้านยังผ่อน ลูกยังเล็กค่ะ", starter)).not.toBeNull();
    expect(stageProblem("เก็บไว้เป็นทุนเรียนของลูกค่ะ", family, ctx(man))).not.toBeNull();
    expect(stageProblem("เก็บไว้เป็นทุนเรียนของลูกค่ะ", family, ctx(man, { audience: "parents" }))).toBeNull();
    expect(stageProblem("ออมจบก่อนเกษียณค่ะ", settled, ctx(woman))).toBeNull();
    expect(stageProblem("ออมจบก่อนเกษียณค่ะ", settled, ctx(gs(55, "F")))).toMatch(/ก่อนเกษียณ/);
    expect(stageProblem("เงินก้อนมาถึงตอนเริ่มเกษียณค่ะ", settled, ctx(woman))).toBeNull();
    expect(stageProblem("เงินก้อนมาถึงตอนเริ่มเกษียณค่ะ", settled, ctx(gs(50, "M", P25)))).toMatch(/เกษียณ/);
    expect(stageProblem("รีบทำก่อนสายค่ะ", settled)).toMatch(/โอกาสสุดท้าย/);
    expect(stageProblem("อายุมากขึ้น ร่างกายก็เสื่อมค่ะ", pre)).toMatch(/ขู่/);
    expect(stageProblem("ช่วงที่ยังมีรายได้ค่ะ", senior)).not.toBeNull();
    expect(stageProblem("ทำงานมาทั้งชีวิตแล้วค่ะ", senior)).toBeNull();
  });

  it("no tax for a child or from 66, no bonus figure, and a sum said as what is received", () => {
    for (const f of [baby, gs(19, "F"), gs(66, "M"), old]) {
      expect(lineProblem("แถมลดหย่อนภาษีได้ค่ะ", f, 150), `${f.age}`).toMatch(/ภาษี/);
      expect(f.pills.join()).not.toMatch(/ภาษี/);
      expect(pageCaption(f)).not.toMatch(/ภาษี/);
      expect(extraOf(f, { brief: { hook: "question", story: "auto" } }).qas.map((q) => q.key)).not.toContain("tax");
      for (const length of ["short", "full", "long", "max"] as const) expect(spoken(f, { hook: "auto", story: "auto" }, length).map((s) => s.voice).join(" ")).not.toMatch(/ภาษี/);
    }
    for (const f of [gs(20, "F"), gs(65, "M")]) {
      expect(lineProblem("ยอดออมลดหย่อนภาษีได้ค่ะ", f, 150)).toBeNull();
      expect(f.pills.join()).toMatch(/ลดหย่อนภาษี/);
      expect(spoken(f, { hook: "auto", story: "auto" }).map((s) => s.voice).join(" ")).toMatch(/ลดหย่อนภาษี/);
    }
    expect(lineProblem("รับรวม 585,666 บาทค่ะ", man, 150)).toMatch(/โบนัส/);
    expect(lineProblem("ครบสัญญารับรวม 407,916 บาทค่ะ", man, 150)).toBeNull();
    expect(sumProblem("มีมูลค่าถึง 407,916 บาทค่ะ", stageOf(man))).toMatch(/ครบสัญญา/);
  });
});

describe("each stage's fixed lines", () => {
  it("pass their own checks at every stage, customer, technique and reason", () => {
    for (const [key, f] of SAMPLES) {
      const stage = stageOf(f)!;
      for (const audience of [undefined, ...stage.audiences]) for (const hook of WRITTEN_HOOKS) for (const r of reasonsFor(f, stage, audience)) for (const loop of [false, true]) {
        const w = fallbackLines(f, { hook, story: r.key, loop, ...(audience ? { audience } : {}) }, 2);
        expect(writtenProblems(w, f, { loop, story: true, why: ["price", "cover", "index"], ...(audience ? { audience } : {}) }), `${key} ${f.age} ${audience} ${hook} ${r.key}`).toEqual({});
        expect(w.reason).toBe(r.key);
        expect(w.order?.at(-1)).toBe("index");
        for (const t of Object.values(w.why ?? {})) expect(t).not.toMatch(/\d/);
      }
    }
  });

  it("a child's clip always names ลูก and never speaks as an adult's", () => {
    for (const f of [baby, gs(10, "M"), gs(19, "F")]) for (const hook of WRITTEN_HOOKS) for (const length of ["short", "full", "long", "max"] as const) {
      const said = spoken(f, { hook, story: "auto" }, length, "สมชาย").map((s) => s.voice).join(" ");
      expect(said, `${f.age} ${hook} ${length}`).not.toMatch(/รายได้|ภาระ|ภาษี|เป็นอะไรไป|คุณผู้ชาย|คุณผู้หญิง|เกษียณ/);
      expect(said).toContain(f.sex === "M" ? "ลูกชาย" : "ลูกสาว");
      expect(said).not.toMatch(/ขวบ ปี|แรกเกิด ปี/);
    }
  });
});

describe("the clip as it is told (the mockup's customers)", () => {
  it("a newborn girl, 15/8 at 50,000 a year", () => {
    const s = spoken(baby, { hook: "question", story: "gstudy" }, "long");
    expect(s.map((x) => x.key)).toEqual(["lead", "story", "price", "cover", "index", "contact"]);
    expect(s.map((x) => x.voice)).toEqual([
      "วันที่ลูกโตพอจะเลือกทางเรียนเอง พ่อแม่อยากมีเงินก้อนเตรียมไว้ให้ไหมคะ แผนออมนี้ ลูกสาววัยแรกเกิด ออมเพียง 8 ปี รับเงินการันตีรวม 407,916 บาท แถมมีโบนัสตามดัชนีโลกด้วยค่ะ",
      "ลองนึกภาพนะคะ วันที่ลูกมาบอกว่าอยากเรียนต่อทางที่ชอบ แล้วพ่อแม่ตอบได้ว่า เตรียมเงินก้อนนี้ไว้ให้ตั้งแต่หนูเกิดแล้วค่ะ",
      "พ่อแม่ออมให้จบตั้งแต่ลูกยังเล็ก พอลูกเรียนสูงขึ้นก็ไม่ต้องออมก้อนนี้ต่อแล้วค่ะ ออมแค่วันละ 137 บาท หรือปีละ 50,000 บาท ออมเพียง 8 ปีก็ครบ ยอดออมเท่าเดิมทุกปีค่ะ",
      "เงินก้อนนี้แยกไว้เป็นของลูก ไม่ปนกับเงินใช้จ่ายในบ้านค่ะ ระหว่างทางรับเงินคืน 1% ของทุนทุกปี ครบ 15 ปี ตอนลูกอายุ 15 รับอีก 400,909 บาท รวมเงินการันตี 407,916 บาท ได้แน่นอนค่ะ ระหว่างนี้ยังคุ้มครองชีวิตสูงสุด 417,926 บาทด้วยค่ะ",
      "ส่วนที่แน่นอนเตรียมไว้ให้ลูกแล้ว ที่เหลือคือโอกาสเพิ่มค่ะ มีโบนัสตามดัชนีโลก ถ้าดัชนีโตเฉลี่ยปีละ 3% รับโบนัสสิ้นปีที่ 10 ประมาณ 37,143 บาท และตอนครบสัญญาอีกประมาณ 140,608 บาท รวมรับทั้งหมดประมาณ 585,666 บาท ส่วนโบนัสนี้ไม่การันตีนะคะ",
      "สนใจ ทักมาคุยกันได้เลยนะคะ ยินดีช่วยวางแผนออมให้ลูกค่ะ",
    ]);
  });

  it("a 50-year-old woman: the money at 65", () => {
    const s = spoken(woman, { hook: "question", story: "gretire" }, "long");
    expect(s.map((x) => x.key)).toEqual(["lead", "story", "cover", "price", "index", "contact"]);
    expect(s[2].voice).toMatch(/^เงินก้อนนี้มาถึงตอนเริ่มชีวิตหลังเกษียณพอดีค่ะ ระหว่างทางรับเงินคืน 1% ของทุนทุกปี ครบ 15 ปี ตอนอายุ 65 รับอีก/);
    expect(s[3].voice).toMatch(/^ออมจบก่อนเกษียณ ไม่ต้องส่งต่อในวันที่รายได้ลดลงค่ะ ออมแค่วันละ/);
    expect(s[3].voice).toMatch(/แล้วยังนำไปลดหย่อนภาษีได้ด้วยค่ะ$/);
    expect(s[4].voice).toMatch(/^มีส่วนที่แน่นอนไว้อุ่นใจก่อน โบนัสถือเป็นส่วนเพิ่มค่ะ มีโบนัสตามดัชนีโลก/);
  });

  it("at a return of 0% and below the reason runs into what is kept", () => {
    const s = spoken(gs(35, "M", { rate: -1 }), { hook: "question", story: "ggoal" });
    expect(s.find((x) => x.key === "index")!.voice).not.toContain("ที่ชอบที่สุดคือ");
  });

  it("the table walks down at ครบ 15 ปี, not at a ครบสัญญา said before it", () => {
    const voice = `ครบสัญญาแล้ว จะเอาไปทำอะไรต่อก็วางแผนได้ค่ะ ${quoteVideoScript(man, "").find((s) => s.key === "cover")!.voice}`;
    const { plan } = gsTablePlan(man, voice, 14, { ...TABLE, h: 300 });
    expect(plan.moves[0].at).toBeCloseTo(wordTimes(voice, 14).find((w) => w.word === "ครบ")!.from, 5);
  });

  it("is kept through the server's check of a script the agent looked at", () => {
    const b: VideoBrief = { hook: "question", story: "gretire" };
    const lines = { ...fallbackLines(woman, b), order: ["index", "price", "cover"] };
    const c = checked({ product: "GSAVING", age: 50, sex: "F", premium: 50_000, rate: 3, length: "full", brief: b, lines } as unknown as VideoInput);
    expect(typeof c).not.toBe("string");
    expect((c as { lines?: { order?: string[]; why?: object } }).lines).toMatchObject({ order: ["price", "cover", "index"], why: lines.why });
  });
});

describe("the writing team", () => {
  const good = {
    hook: "วันที่ไม่ต้องตื่นไปทำงานแล้ว อยากมีเงินก้อนรออยู่ไหมคะ", headline: ["วันที่ไม่ต้องไปทำงาน"], close: "ยินดีช่วยวางแผนออมให้ค่ะ",
    why: { cover: "เงินก้อนนี้มาตอนเริ่มเกษียณพอดีค่ะ", price: "ออมจบก่อนเกษียณ สบายใจกว่าค่ะ", index: "ส่วนนี้เป็นโอกาสเพิ่มค่ะ" },
  };
  it("writes a reason for the bonus scene too, told last wherever it was planned", async () => {
    replies.plan.push(JSON.stringify({ reason: "gretire", hook: "question", order: ["index", "cover", "price"] }));
    replies.write.push(JSON.stringify(good));
    replies.review.push(JSON.stringify({ bad: [] }));
    const w = await writeStory(woman, { hook: "auto", story: "auto" }, "full", 0);
    expect(w.written).toBe(true);
    expect(w.lines).toMatchObject({ hook: good.hook, why: good.why, order: ["cover", "price", "index"], reason: "gretire" });
    expect(calls[0].prompt).toContain("เงินก้อนตอนครบสัญญา");
    expect(calls[1].prompt).toContain("เงินก้อนครบสัญญาได้ตอนอายุ 65");
    expect(calls[2].prompt).toMatch(/พูดผิดจากแบบออมทรัพย์นี้/);
  });

  it("sends back a line with a figure, but for a ตัวเลขช็อก opening", async () => {
    replies.plan.push(JSON.stringify({ reason: "gretire", hook: "question", order: ["cover", "price", "index"] }));
    replies.write.push(JSON.stringify({ ...good, close: "ออมแค่ 8 ปี ยินดีช่วยวางแผนค่ะ" }), JSON.stringify(good));
    replies.review.push(JSON.stringify({ bad: [] }));
    const w = await writeStory(woman, { hook: "auto", story: "auto" }, "full", 0);
    expect(calls.filter((c) => c.role === "write")).toHaveLength(2);
    expect(calls.filter((c) => c.role === "write")[1].prompt).toMatch(/มีตัวเลข/);
    expect(w.lines.close).toBe(good.close);
  });

  it("keeps a line the reviewer was not sure of, and sends back one it was", async () => {
    replies.plan.push(JSON.stringify({ reason: "gretire", hook: "question", order: ["cover", "price", "index"] }));
    replies.write.push(JSON.stringify(good), JSON.stringify({ why: { cover: "เงินก้อนนี้รู้จำนวนไว้ล่วงหน้าค่ะ" } }));
    replies.review.push(JSON.stringify({ bad: [{ id: "why:price", why: "อาจทำให้เข้าใจผิด" }, { id: "why:cover", why: "ขัดกับข้อมูลของแผน" }] }), JSON.stringify({ bad: [] }));
    const w = await writeStory(woman, { hook: "auto", story: "auto" }, "full", 0);
    expect(w.lines.why).toMatchObject({ price: good.why.price, cover: "เงินก้อนนี้รู้จำนวนไว้ล่วงหน้าค่ะ" });
  });

  it("sends back the bonus told in the certain money's scene, and an age in words", async () => {
    replies.plan.push(JSON.stringify({ reason: "gretire", hook: "question", order: ["cover", "price", "index"] }));
    replies.write.push(JSON.stringify({ ...good, close: "ได้เงินก้อนตอนอายุหกสิบค่ะ", why: { ...good.why, cover: "โบนัสเป็นโอกาสเพิ่มค่ะ" } }));
    replies.review.push(JSON.stringify({ bad: [] }), JSON.stringify({ bad: [] }));
    const w = await writeStory(woman, { hook: "auto", story: "auto" }, "full", 0);
    expect(w.lines.why?.cover).not.toMatch(/โบนัส/);
    expect(w.lines.close).not.toMatch(/หกสิบ/);
  });

  it("is told of the family only when the agent said there is one", async () => {
    for (const audience of [undefined, "parents" as const]) await writeStory(man, { hook: "auto", story: "auto", ...(audience ? { audience } : {}) }, "full", 0);
    const plans = calls.filter((c) => c.role === "plan").map((c) => c.prompt);
    expect(plans[0]).toContain("ห้ามเดาสถานะครอบครัว");
    expect(plans[1]).toContain("ตัวแทนบอกแล้วว่าลูกค้ามีลูก");
    expect(plans[1]).not.toContain("ห้ามเดาสถานะครอบครัว");
    expect(plans.join()).not.toContain("รายได้หลักของบ้าน");
  });

  it("with every model down the clip is still its stage's", async () => {
    const w = await writeStory(baby, { hook: "auto", story: "auto" }, "long", 3);
    expect(w.written).toBe(false);
    expect(writtenProblems(w.lines, baby, { loop: false, story: true, why: ["price", "cover", "index"] })).toEqual({});
  });
});
