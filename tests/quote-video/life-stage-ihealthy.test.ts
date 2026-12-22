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

import { cleanBrief, fallbackLines, formStories, lineProblem, storiesFor, WRITTEN_HOOKS, writtenProblems, type Audience, type VideoBrief } from "@/lib/quote-video/brief";
import { checkedQuote } from "@/lib/quote-video/check-input";
import { factsFor, IHEALTHY_FOR_PARENT, IHEALTHY_STAGES, ordersFor, reasonsFor, stageAudiences, stageNote, stageOf, stageProblem, sumProblem } from "@/lib/quote-video/life-stage";
import { quoteVideoFacts, quoteVideoScript, type QuoteVideoFacts, type VideoInput } from "@/lib/quote-video/script";
import { freshBrief } from "@/lib/quote-video/stick-director";
import { writeStory } from "@/lib/quote-video/team";
import { extraOf } from "@/lib/quote-video/told";

/**
 * วิดีโอนำเสนอ iHealthy Ultra told by the insured's life stage (owner, 2026-12-20: "เพิ่มปุ่ม ลูกทำให้พ่อแม่ ตามที่แนะนำ
 * ตารางโอเค"; mockup https://claude.ai/artifact/Sj1TZcfBuEXLrd9gmaTgSf). What is iHealthy's own: no value scene, a price
 * that rises with age, and the senior's clip told to the child who buys it.
 */

const TODAY = new Date("2026-12-20T05:00:00Z");
const ihu = (age: number, sex: "M" | "F", plan = "GOLD", more: Record<string, unknown> = {}): QuoteVideoFacts => {
  const f = quoteVideoFacts({ product: "IHEALTHY", age, sex, plan, compare: [], ...more } as VideoInput, TODAY);
  if (!f) throw new Error(`no facts for ${plan} ${age}`);
  return f;
};
const boy = ihu(10, "M", "SMART");
const woman = ihu(35, "F");
const old = ihu(70, "F");
const SAMPLES: [string, QuoteVideoFacts][] = [
  ["child", boy], ["child", ihu(6, "F", "SMART")], ["child", ihu(16, "M")], ["starter", ihu(25, "F")], ["starter", ihu(22, "M", "SMART")],
  ["family", woman], ["family", ihu(40, "M", "SMART")], ["settled", ihu(50, "M")], ["settled", ihu(48, "F", "SMART")],
  ["preretire", ihu(60, "M")], ["preretire", ihu(58, "F", "SMART")], ["senior", old], ["senior", ihu(75, "M", "SMART")],
];
const NOT_A_CHILDS = /รายได้|เสาหลัก|ภาระ|ภาษี|ลดหย่อน|เป็นอะไรไป|คุณผู้ชาย|คุณผู้หญิง|พึ่งพา/;
const spoken = (f: QuoteVideoFacts, b: VideoBrief, length: "short" | "full" | "long" | "max" = "full", name = "") => quoteVideoScript(f, name, "F", length, { brief: b, lines: fallbackLines(f, b) });

beforeEach(() => { for (const k of Object.keys(replies)) replies[k].length = 0; calls.length = 0; });

describe("iHealthy Ultra's table", () => {
  it("is the approved one: six stages, two middle scenes", () => {
    expect(IHEALTHY_STAGES.map((s) => [s.name, s.from, s.speaksTo, s.order.join()])).toEqual([
      ["เด็ก", 0, "parents", "cover,price"], ["เริ่มทำงาน", 20, "self", "price,cover"], ["สร้างครอบครัว", 31, "self", "cover,price"],
      ["มั่นคง", 46, "self", "cover,price"], ["ใกล้เกษียณ", 56, "self", "cover,price"], ["สูงวัย", 66, "self", "cover,price"],
    ]);
    for (const [key, f] of SAMPLES) expect(stageOf(f)?.key, `${f.age}`).toBe(key);
    expect(ordersFor(stageOf(woman)!)).toEqual([["cover", "price"], ["price", "cover"]]);
    // the 4-plan clip and another language keep their own lines
    expect(stageOf(ihu(35, "F", "GOLD", { allPlans: "monthly" }))).toBeUndefined();
    expect(stageOf(ihu(35, "F", "GOLD", { lang: "en" }))).toBeUndefined();
  });

  it("offers each age its own stories, and only those the quote backs", () => {
    const names = (f: QuoteVideoFacts, a?: Audience) => storiesFor(f, a).map((s) => s.name);
    expect(names(boy)).toEqual(["ให้ระบบเลือก", "ไม่ต้องห่วงบิลตอนลูกป่วย", "วัยซน อุบัติเหตุจ่ายตามจริง", "เงินเก็บของลูกไม่หมดไปกับค่ารักษา", "ทำไว้ตอนลูกยังแข็งแรง"]);
    expect(names(woman)).toEqual(["ให้ระบบเลือก", "ค่ารักษาไม่แย่งเงินใช้จ่ายประจำเดือน", "เหมาจ่ายตามจริงในวงเงิน", "นอนโรงพยาบาลมีเงินรายวันรับเพิ่ม"]);
    expect(names(old)).toEqual(["ให้ระบบเลือก", "ไม่ต้องห่วงเงินของลูกหลาน", "เงินเก็บยังเป็นของคุณ", "หาหมอแบบไม่นอนก็มีวงเงิน"]);
    // Smart has no ผู้ป่วยนอก, and 3 ล้าน is no high limit
    expect(names(ihu(75, "M", "SMART"))).not.toContain("หาหมอแบบไม่นอนก็มีวงเงิน");
    expect(names(ihu(50, "M"))).toContain("วงเงินสูง รองรับการรักษาใหญ่");
    expect(names(ihu(50, "M", "SMART"))).not.toContain("วงเงินสูง รองรับการรักษาใหญ่");
    // "เทียบให้เห็น" stays at every age, where plans are compared
    for (const age of [10, 25, 35, 50, 60, 70]) expect(names(ihu(age, "F", "SMART", { compare: ["BRONZE"] })), `${age}`).toContain("เทียบให้เห็น");
  });

  it("the workplace story waits for พนักงานประจำ", () => {
    expect(storiesFor(woman).map((s) => s.key)).not.toContain("hwork");
    expect(storiesFor(woman, "employee").map((s) => s.key)).toContain("hwork");
    expect(formStories(woman).find((s) => s.key === "hwork")?.needs).toBe("employee");
    expect(cleanBrief({ hook: "question", story: "hwork" }, woman)?.story).toBe("auto");
    expect(cleanBrief({ hook: "question", story: "hwork", audience: "employee" }, woman)).toMatchObject({ story: "hwork", audience: "employee" });
    for (let seed = 0; seed < 12; seed++) expect(fallbackLines(woman, { hook: "auto", story: "auto" }, seed).reason).not.toBe("hwork");
  });

  it("offers each age only the customers that fit it", () => {
    const keys = (f: QuoteVideoFacts) => stageAudiences(stageOf(f)!).keys;
    expect(stageAudiences(stageOf(boy)!)).toEqual({ keys: [], locked: "พ่อแม่ซื้อให้ลูก" });
    expect(keys(ihu(25, "F"))).toEqual(["owner", "employee", "single"]);
    expect(keys(woman)).toEqual(["parents", "owner", "employee", "single"]);
    expect(keys(ihu(50, "M"))).toEqual(["owner", "employee", "retiring"]);
    expect(keys(ihu(60, "M"))).toEqual(["owner", "employee", "retiring"]);
    expect(keys(old)).toEqual(["forparent"]);
    expect(cleanBrief({ hook: "question", audience: "owner" }, old)?.audience).toBeUndefined();
  });
});

describe("what no iHealthy clip says", () => {
  const all = [...IHEALTHY_STAGES, IHEALTHY_FOR_PARENT];
  it("the plan's own rules, at every age", () => {
    const BAD = [
      "ค่าใช้จ่ายเท่าเดิมทุกปีค่ะ", "ล็อกไว้ไม่ขึ้นตามอายุค่ะ", "เริ่มออมวันนี้ค่ะ", "คุ้มครองตั้งแต่วันแรกค่ะ", "ทำแล้วใช้ได้เลยค่ะ", "ไม่ต้องควักเองเลยค่ะ",
      "ค่ารักษาไม่จำกัดค่ะ", "ดูแลทุกโรคค่ะ", "ไม่ป่วยก็ได้เงินคืนค่ะ", "มีโรคประจำตัวอยู่แล้วก็ทำได้ค่ะ", "เข้าโรงพยาบาลไหนก็ได้ ไม่ต้องสำรองจ่ายค่ะ",
      "รักษาได้ทั่วโลกค่ะ", "รักษาหายแน่ค่ะ", "ค่ารักษาสูงขึ้นทุกปีค่ะ", "สถิติบอกว่าป่วยกันมากขึ้นค่ะ",
    ];
    for (const s of all) for (const t of BAD) expect(stageProblem(t, s), `${s.key} ${t}`).not.toBeNull();
    for (const s of all) for (const t of ["มีแผนนี้ดูแลค่ารักษา เงินเก็บก็ไม่ต้องหมดไปค่ะ", "ค่ารักษาจ่ายตามจริงในวงเงินค่ะ", "เงินออมก้อนนั้นก็ยังอยู่ค่ะ"]) expect(stageProblem(t, s), `${s.key} ${t}`).toBeNull();
  });

  it("each stage's own", () => {
    const [child, starter, family, settled, pre, senior] = IHEALTHY_STAGES;
    expect(stageProblem("ถ้าเป็นมะเร็งขึ้นมาจะทำยังไงคะ", child)).toMatch(/เอ่ยชื่อโรค/);
    expect(stageProblem("ถ้าทำงานไม่ได้ รายได้หายค่ะ", child)).not.toBeNull();
    expect(stageProblem("แถมลดหย่อนภาษีได้ค่ะ", child)).toMatch(/ภาษี/);
    expect(stageProblem("ยินดีช่วยดูแผนให้ลูกชายของคุณแม่ค่ะ", child)).toMatch(/ใครฟัง/);
    expect(stageProblem("ยินดีช่วยคุณพ่อคุณแม่ดูแผนให้ลูกค่ะ", child)).toBeNull();
    expect(stageProblem("ลูกยังเล็ก บ้านยังผ่อนค่ะ", starter)).not.toBeNull();
    expect(stageProblem("สวัสดิการที่ทำงานไม่พอค่ะ", starter)).toMatch(/สวัสดิการ/);
    expect(stageProblem("มีสวัสดิการอยู่แล้วค่ะ", family, { audience: "employee" })).toBeNull();
    expect(stageProblem("รีบทำก่อนสายค่ะ", settled)).toMatch(/โอกาสสุดท้าย/);
    expect(stageProblem("ยังมีคนพึ่งพารายได้ของคุณค่ะ", pre)).not.toBeNull();
    expect(stageProblem("ค่าใช้จ่ายเบาๆ ค่ะ", pre)).toMatch(/ราคาเบา/);
    expect(stageProblem("อายุมากขึ้น ร่างกายก็เสื่อมค่ะ", pre)).toMatch(/ขู่/);
    expect(stageProblem("ยังต้องทำงานอยู่ค่ะ", senior)).not.toBeNull();
    expect(stageProblem("ทำงานมาทั้งชีวิตแล้วค่ะ", senior)).toBeNull();
  });

  it("a cover this quote does not have", () => {
    expect(lineProblem("ไปหาหมอแบบไม่นอนโรงพยาบาลก็มีวงเงินค่ะ", ihu(75, "M", "SMART"), 150)).toMatch(/ผู้ป่วยนอก/);
    expect(lineProblem("ไปหาหมอแบบไม่นอนโรงพยาบาลก็มีวงเงินค่ะ", old, 150)).toBeNull();
    expect(lineProblem("นอนโรงพยาบาลมีเงินรายวันค่ะ", old, 150)).toMatch(/ชดเชย/);
    expect(lineProblem("นอนโรงพยาบาลมีเงินรายวันค่ะ", woman, 150)).toBeNull();
    expect(sumProblem("ได้เงินก้อน 25 ล้านบาทค่ะ", stageOf(woman))).toMatch(/วงเงิน/);
    expect(sumProblem("สุขภาพในวัยนี้มีมูลค่าถึง 25 ล้านบาทต่อปีค่ะ", stageOf(woman))).toMatch(/วงเงิน/);
    expect(sumProblem("วงเงินค่ารักษา 25 ล้านบาทต่อปีค่ะ", stageOf(woman))).toBeNull();
  });
});

describe("each stage's fixed lines", () => {
  it("pass their own checks at every stage, customer, technique and reason, the monthly price hidden or not", () => {
    for (const [key, shown] of SAMPLES) {
      const hidden = quoteVideoFacts({ product: "IHEALTHY", age: shown.age, sex: shown.sex, plan: shown.lead.baht > 5_000_000 ? "GOLD" : "SMART", compare: [], hide: ["monthly"] } as unknown as VideoInput, TODAY)!;
      for (const f of [shown, hidden]) {
        const stage = stageOf(f)!;
        for (const audience of [undefined, ...stage.audiences]) for (const hook of WRITTEN_HOOKS) for (const r of reasonsFor(f, stage, audience)) for (const loop of [false, true]) {
          const w = fallbackLines(f, { hook, story: r.key, loop, ...(audience ? { audience } : {}) }, 2);
          expect(writtenProblems(w, f, { loop, story: true, why: ["price", "cover"], ...(audience ? { audience } : {}) }), `${key} ${f.age} ${audience} ${hook} ${r.key}`).toEqual({});
          expect(w.reason).toBe(r.key);
          expect(w.why?.value).toBeUndefined();
        }
      }
    }
  });

  it("never tell a child's clip as an adult's, and never ชีวิตที่มีคนพึ่งพาคุณอยู่", () => {
    for (const f of [boy, ihu(6, "F", "SMART"), ihu(16, "M")]) for (const hook of [...WRITTEN_HOOKS, "auto" as const]) for (const length of ["short", "full", "long", "max"] as const) {
      const said = spoken(f, { hook, story: "auto" }, length, "สมชาย").map((s) => s.voice).join(" ");
      expect(said, `${f.age} ${hook} ${length}`).not.toMatch(NOT_A_CHILDS);
      expect(said).toContain(`${f.sex === "M" ? "ลูกชาย" : "ลูกสาว"}อายุ ${f.age}`);
    }
    for (const [, f] of SAMPLES) expect(spoken(f, { hook: "question", story: "auto" }, "long").map((s) => s.voice).join(" ")).not.toContain("ชีวิตที่มีคนพึ่งพาคุณอยู่");
    expect(extraOf(boy, { brief: { hook: "question", story: "compare" } }).qas.map((q) => q.key)).not.toContain("tax");
  });
});

describe("the clip as it is told (the mockup's three customers)", () => {
  it("a 10-year-old boy", () => {
    const s = spoken(boy, { hook: "question", story: "hkidbill" }, "long");
    expect(s.map((x) => x.key)).toEqual(["lead", "story", "cover", "price", "contact"]);
    expect(s.map((x) => x.voice)).toEqual([
      "เวลาลูกไม่สบาย พ่อแม่อยากอยู่ข้างลูก มากกว่านั่งคิดเรื่องบิลใช่ไหมคะ แผน Smart ลูกชายอายุ 10 ขวบ เหมาจ่ายค่ารักษาสูงสุดถึง 3 ล้านบาทต่อปีค่ะ",
      "ลองนึกภาพนะคะ คืนที่ลูกตัวร้อนต้องไปโรงพยาบาล พ่อแม่ได้กอดลูกไว้ เรื่องค่ารักษามีแผนนี้ช่วยดูแลค่ะ",
      "วัยนี้กำลังวิ่งเล่น มีแผนดูแลไว้ พ่อแม่ก็ปล่อยให้ลูกเล่นได้สบายใจขึ้นค่ะ ค่าห้องวันละ 1,500 บาท ผ่าตัดเล็ก อุบัติเหตุ และรักษามะเร็ง จ่ายตามจริง และนอนโรงพยาบาลรับเพิ่มวันละ 500 บาทค่ะ",
      "แบ่งไว้ทุกเดือน เงินที่เก็บไว้ให้ลูกก็ไม่ต้องหมดไปกับค่ารักษาค่ะ ปีแรกค่าใช้จ่ายเดือนละ 2,229 บาท รวมประกันชีวิตทุน 50,000 บาท กับค่าชดเชยรายวันไว้แล้วค่ะ",
      "สนใจ ทักมาคุยกันได้เลยนะคะ ยินดีช่วยดูแผนสุขภาพให้ลูกค่ะ",
    ]);
    expect(spoken(boy, { hook: "question", story: "hkidbill" }, "short")[0].voice).toContain("ลูกชายอายุ 10 ขวบ เหมาจ่ายค่ารักษาสูงสุดถึง 3 ล้านบาทต่อปีค่ะ");
  });

  it("a 35-year-old woman", () => {
    expect(spoken(woman, { hook: "question", story: "hmonth" }, "long").map((x) => x.voice)).toEqual([
      "เงินเดือนนี้วางแผนไว้หมดแล้ว ถ้ามีค่ารักษาเพิ่มเข้ามา จะดึงจากส่วนไหนดีคะ แผน Gold คุณผู้หญิงอายุ 35 เหมาจ่ายค่ารักษาสูงสุดถึง 25 ล้านบาทต่อปีค่ะ",
      "ลองนึกภาพนะคะ ถ้าต้องพักรักษาตัวสักสัปดาห์ งานหยุดได้ แต่ค่าใช้จ่ายไม่หยุด แผนนี้ดูแลค่ารักษาให้ คุณจะได้พักจริงๆ ค่ะ",
      "ค่ารักษามีแผนนี้ดูแล เงินใช้จ่ายประจำเดือนก็เดินต่อตามเดิมค่ะ ค่าห้องวันละ 9,000 บาท ผ่าตัดเล็ก อุบัติเหตุ และรักษามะเร็ง จ่ายตามจริง มีผู้ป่วยนอกปีละ 12,000 บาท และนอนโรงพยาบาลรับเพิ่มวันละ 1,000 บาทค่ะ",
      "กันเงินไว้เป็นรายเดือน ดีกว่าต้องหาเงินก้อนตอนป่วยค่ะ ปีแรกค่าใช้จ่ายเดือนละ 4,122 บาท รวมประกันชีวิตทุน 50,000 บาท กับค่าชดเชยรายวันไว้แล้วค่ะ",
      "สนใจ ทักมาคุยกันได้เลยนะคะ ยินดีช่วยดูแผนที่เข้ากับงบแต่ละเดือนของคุณค่ะ",
    ]);
  });

  it("a 70-year-old woman, spoken to herself", () => {
    expect(spoken(old, { hook: "question", story: "hmine" }, "long").map((x) => x.voice)).toEqual([
      "เงินที่เก็บมาทั้งชีวิต อยากเก็บไว้ใช้กับความสุขของตัวเองใช่ไหมคะ แผน Gold คุณผู้หญิงอายุ 70 เหมาจ่ายค่ารักษาสูงสุดถึง 25 ล้านบาทต่อปีค่ะ",
      "ลองนึกภาพนะคะ วันที่ต้องไปโรงพยาบาล ลูกหลานมาอยู่เป็นเพื่อน ไม่ต้องมาคุยกันเรื่องค่ารักษา เพราะมีแผนนี้ดูแลอยู่ค่ะ",
      "ไม่สบายเมื่อไหร่ก็ไปหาหมอได้ ไม่ต้องเกรงใจเงินของลูกหลานค่ะ ค่าห้องวันละ 9,000 บาท ผ่าตัดเล็ก อุบัติเหตุ และรักษามะเร็ง จ่ายตามจริง มีผู้ป่วยนอกปีละ 12,000 บาทค่ะ",
      "กันไว้เป็นรายเดือน ดีกว่าต้องถอนเงินก้อนตอนไม่สบายค่ะ ปีแรกค่าใช้จ่ายเดือนละ 15,264 บาท รวมประกันชีวิตทุน 50,000 บาทไว้แล้วค่ะ",
      "สนใจ ทักมาคุยกันได้เลยนะคะ ยินดีอธิบายให้ฟังทีละข้อค่ะ",
    ]);
  });
});

describe("ลูกทำให้พ่อแม่ (owner's choice ข)", () => {
  const b: VideoBrief = { hook: "story", story: "hkin", audience: "forparent" };

  it("speaks to the son or daughter, the insured คุณแม่ or คุณพ่อ by sex", () => {
    const s = spoken(old, b, "long");
    expect(s[0].voice).toBe("ตอนเด็กๆ แม่พาเราไปหาหมอ วันนี้ถึงตาเราดูแลแม่บ้างค่ะ แผน Gold คุณแม่อายุ 70 เหมาจ่ายค่ารักษาสูงสุดถึง 25 ล้านบาทต่อปีค่ะ");
    expect(s[2].voice).toMatch(/^คุณแม่ไม่สบายเมื่อไหร่ ก็พาไปหาหมอได้โดยไม่ต้องลังเลค่ะ ค่าห้องวันละ 9,000 บาท/);
    expect(s[4].voice).toBe("สนใจ ทักมาคุยกันได้เลยนะคะ ยินดีช่วยดูแผนให้คุณแม่ค่ะ");
    // the customer's name is the listener's: the insured is still said
    expect(spoken(old, b, "full", "สมชาย")[0].voice).toMatch(/^คุณสมชาย .*คุณแม่อายุ 70/);
    expect(spoken(old, b, "short")[0].voice).toContain("คุณแม่อายุ 70 เหมาจ่าย");
    const dad = spoken(ihu(75, "M", "SMART"), b, "max").map((x) => x.voice).join(" ");
    expect(dad).toContain("คุณพ่ออายุ 75");
    expect(dad).not.toMatch(/แม่|คุณผู้ชาย/);
    expect(extraOf(old, { brief: { ...b, story: "compare" } }).qas.map((q) => q.key)).not.toContain("tax");
  });

  it("only where the stage offers it, and only when the agent picks it", () => {
    expect(cleanBrief(b, old)?.audience).toBe("forparent");
    for (const f of [boy, woman, ihu(60, "F")]) {
      expect(cleanBrief(b, f)?.audience).toBeUndefined();
      expect(factsFor(f, "forparent")).toBe(f);
    }
    const lp = quoteVideoFacts({ product: "LIFEPROTECT", variant: "WLNP20", age: 68, sex: "F", sumAssured: 1_000_000 } as VideoInput, TODAY);
    if (lp) expect(cleanBrief(b, lp)?.audience).toBeUndefined();
    for (let seed = 0; seed < 30; seed++) expect(freshBrief({ hook: "auto" }, old, seed).audience).toBeUndefined();
    expect(spoken(old, { hook: "auto", story: "auto" }).map((s) => s.voice).join(" ")).toContain("คุณผู้หญิงอายุ 70");
    expect(stageNote(old, stageOf(old)!)).toBe("ช่วงวัย: สูงวัย · คลิปนี้พูดกับตัวลูกค้า เรียก คุณผู้หญิง");
    const p = factsFor(old, "forparent");
    expect(stageNote(p, stageOf(p)!)).toBe("ช่วงวัย: สูงวัย · คลิปนี้พูดกับลูก เรียกผู้เอาประกันว่า คุณแม่");
  });

  it("refuses a line to the wrong listener, the wrong parent, or one that shames the child", () => {
    const need = { loop: false, story: false, audience: "forparent" as const };
    const bad = (hook: string, f = old) => writtenProblems({ ...fallbackLines(f, b), hook }, f, need).hook;
    expect(bad("คุณผู้หญิงไม่สบายเมื่อไหร่ก็ไปหาหมอได้ค่ะ")).toMatch(/ผู้ฟังคือลูก/);
    expect(bad("วันนี้ถึงตาเราดูแลคุณพ่อบ้างค่ะ")).toMatch(/คุณแม่/);
    expect(bad("วันนี้ถึงตาเราดูแลแม่บ้างค่ะ", ihu(75, "M"))).toMatch(/คุณพ่อ/);
    expect(bad("พ่อแม่เลี้ยงเรามา วันนี้ถึงตาเราดูแลท่านค่ะ")).toBeUndefined();
    expect(bad("อย่าให้คุณแม่เป็นภาระของใครค่ะ")).toMatch(/รู้สึกผิด/);
  });

  it("is kept through the server's check of a script the agent looked at", () => {
    const v = { product: "IHEALTHY", age: 70, sex: "F", plan: "GOLD", compare: [], brief: b, lines: fallbackLines(old, b) } as unknown as VideoInput;
    const c = checkedQuote(v);
    expect(typeof c).not.toBe("string");
    expect((c as { brief?: VideoBrief }).brief?.audience ?? "forparent").toBe("forparent");
  });

  it("the team is told who listens", async () => {
    const good = { hook: "วันนี้ถึงตาเราดูแลคุณแม่บ้างแล้วค่ะ", headline: ["ถึงตาเราดูแลคุณแม่"], close: "ยินดีช่วยดูแผนให้คุณแม่ค่ะ", why: { cover: "พาคุณแม่ไปหาหมอได้โดยไม่ต้องลังเลค่ะ", price: "กันไว้ก่อน ดีกว่าหาเงินก้อนตอนคุณแม่ไม่สบายค่ะ" } };
    replies.plan.push(JSON.stringify({ reason: "hkin", hook: "story", order: ["cover", "price"] }));
    replies.write.push(JSON.stringify(good));
    replies.review.push(JSON.stringify({ bad: [] }));
    const w = await writeStory(old, { hook: "auto", story: "auto", audience: "forparent" }, "full", 0);
    expect(w.lines).toMatchObject({ hook: good.hook, why: good.why, order: ["cover", "price"], reason: "hkin" });
    for (const c of calls) expect(c.prompt, c.role).toMatch(/คนซื้อและคนฟังคลิปคือลูกที่โตแล้ว/);
    expect(calls[0].prompt).toContain('"order": ["price", "cover"]');
    expect(calls[0].prompt).not.toContain("มูลค่าของเงินที่ออม");
    expect(calls[2].prompt).toMatch(/3\. พูดผิดจากแบบประกันสุขภาพนี้/);
  });
});

it("with every model down an iHealthy clip is still its stage's, in two scenes", async () => {
  const w = await writeStory(boy, { hook: "auto", story: "auto" }, "full", 3);
  expect(w.written).toBe(false);
  expect(writtenProblems(w.lines, boy, { loop: false, story: false, why: ["price", "cover"] })).toEqual({});
});
