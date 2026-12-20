import { beforeEach, describe, expect, it, vi } from "vitest";

// each role's replies, in turn; an Error or nothing left = that model call fails
const replies: Record<string, (string | Error)[]> = { plan: [], write: [], review: [] };
const calls: { role: string; prompt: string }[] = [];
const ROLE: Record<string, string> = { "quote-video-plan": "plan", "quote-video-brief": "write", "quote-video-review": "review" };
vi.mock("@/lib/ai/client", () => ({
  chat: vi.fn(async (o: { task: string; tier: string; messages: { content: string }[] }) => {
    const role = ROLE[o.task] ?? o.task;
    calls.push({ role, prompt: o.messages[0].content });
    if (o.tier !== "small") throw new Error(`asked the ${o.tier} tier`);
    const r = replies[role]?.shift();
    if (r instanceof Error || r === undefined) throw r ?? new Error("no reply");
    return { text: r, model: `fake-${role}` };
  }),
}));

import { cleanBrief, fallbackLines, lineProblem, storiesFor, whyProblem, WRITTEN_HOOKS, writtenProblems, type VideoBrief } from "@/lib/quote-video/brief";
import { childSaid, ISHIELD_STAGES, reasonsFor, stageAudiences, stageNote, stageOf, stageProblem, sumProblem } from "@/lib/quote-video/life-stage";
import { quoteVideoFacts, quoteVideoScript, type QuoteVideoFacts, type VideoInput } from "@/lib/quote-video/script";
import { writeStory } from "@/lib/quote-video/team";
import { extraOf } from "@/lib/quote-video/told";

/**
 * วิดีโอนำเสนอ iShield told by the insured's life stage (owner, 2026-12-20: "แบบ ก ตามที่แนะนำ ตารางโอเค"; mockup
 * https://claude.ai/artifact/W12ZCCy3L9k93EYQanuHPz). The team and its rules are Life Protect's (life-stage.test.ts,
 * team.test.ts); here is what is iShield's own: the table, the child's soft wording, the plan's rules at every age.
 */

const ci = (age: number, sex: "M" | "F", variant = "WLCI10"): QuoteVideoFacts => {
  const f = quoteVideoFacts({ product: "ISHIELD", variant, age, sex, sumAssured: 1_000_000 } as VideoInput);
  if (!f) throw new Error(`no facts for ${variant} ${age}`);
  return f;
};
const boy = ci(10, "M");
const woman = ci(35, "F");
const man = ci(50, "M");
const SAMPLES: [string, QuoteVideoFacts][] = [
  ["child", boy], ["child", ci(1, "F")], ["child", ci(16, "M", "WLCI20")], ["starter", ci(25, "F")], ["family", woman],
  ["family", ci(40, "M", "WLCI20")], ["settled", man], ["settled", ci(55, "F", "WLCI15")],
];
/** what a child's clip must never say: the insured's lost income, a loss, tax, the adult form of address, the listener as the patient */
const NOT_A_CHILDS = /รายได้|เสาหลัก|ภาระ|ภาษี|ลดหย่อน|เป็นอะไรไป|คุณผู้ชาย|คุณผู้หญิง|คุณมีเงินก้อน|ให้คุณรักษาตัว/;
const fixed = (f: QuoteVideoFacts, b: VideoBrief, seed = 0) => quoteVideoScript(f, "", "F", "full", { brief: b, lines: fallbackLines(f, b, seed) });

beforeEach(() => { for (const k of Object.keys(replies)) replies[k].length = 0; calls.length = 0; });

describe("iShield's table", () => {
  it("is the approved one: four stages, a child's clip to the parents", () => {
    expect(ISHIELD_STAGES.map((s) => [s.name, s.from, s.speaksTo, s.order.join()])).toEqual([
      ["เด็ก", 0, "parents", "price,cover,value"], ["เริ่มทำงาน", 20, "self", "cover,price,value"],
      ["สร้างครอบครัว", 31, "self", "cover,price,value"], ["มั่นคง", 46, "self", "cover,price,value"],
    ]);
    for (const [key, f] of SAMPLES) expect(stageOf(f)?.key, `${f.age}`).toBe(key);
    expect([19, 20, 30, 31, 45, 46, 56].map((age) => stageOf({ ...woman, age })?.key)).toEqual(["child", "starter", "starter", "family", "family", "settled", "settled"]);
    expect(stageNote(boy, stageOf(boy)!)).toBe("ช่วงวัย: เด็ก · คลิปนี้พูดกับพ่อแม่ เรียกผู้เอาประกันว่า ลูก");
    expect(stageNote(man, stageOf(man)!)).toBe("ช่วงวัย: มั่นคง · คลิปนี้พูดกับตัวลูกค้า เรียก คุณผู้ชาย");
  });

  it("offers each age its own stories, and only those the quote backs", () => {
    const names = (f: QuoteVideoFacts) => storiesFor(f).map((s) => s.name);
    expect(names(boy)).toEqual(["ให้ระบบเลือก", "ล็อกยอดออมตั้งแต่ลูกยังเล็ก", "ออมครบก่อนลูกโต คุ้มครองยาวถึง 85", "พ่อแม่ได้อยู่ดูแลลูกเต็มที่", "ไม่ป่วยก็เป็นเงินก้อนของลูก"]);
    // a 16-year-old's 20 years end at 35: not "before the child grows up"
    expect(storiesFor(ci(16, "M", "WLCI20")).map((s) => s.key)).not.toContain("kidpaid");
    expect(names(ci(25, "F"))).toEqual(["ให้ระบบเลือก", "เริ่มตอนอายุน้อย ยอดออมต่ำและล็อกไว้", "เงินก้อนแทนรายได้ตอนรักษาตัว", "ป่วยแล้วไม่ต้องรบกวนเงินที่บ้าน", "ไม่ป่วยก็ได้คืน"]);
    expect(names(woman)).toEqual(["ให้ระบบเลือก", "ป่วยหนักรายได้หยุด แต่ค่าใช้จ่ายยังเดิน", "เจอเร็ว รับก่อน", "เงินเก็บไม่ต้องหมดไปกับการรักษา", "ออมครบก่อนเกษียณ", "ไม่ป่วยก็ได้คืน"]);
    // past 45 the money back is no story: a 50-year-old's value passes what was saved at 83
    expect(names(man)).toEqual(["ให้ระบบเลือก", "เงินเก็บเกษียณไม่ต้องหมดไปกับการรักษา", "เจอเร็ว รับก่อน", "ยอดออมล็อกไว้ ไม่ขึ้นตามอายุ", "ป่วยแล้วไม่เป็นภาระคนในบ้าน"]);
    // a story kept from before the table, or from another age, falls to ให้ระบบเลือก
    expect(cleanBrief({ hook: "question", story: "many" }, woman)?.story).toBe("auto");
    expect(cleanBrief({ hook: "question", story: "income" }, boy)?.story).toBe("auto");
    expect(cleanBrief({ hook: "question", story: "early" }, woman)?.story).toBe("early");
  });

  it("offers each age only the customers that fit it", () => {
    expect(stageAudiences(stageOf(boy)!)).toEqual({ keys: [], locked: "พ่อแม่ซื้อให้ลูก" });
    expect(stageAudiences(stageOf(ci(25, "F"))!).keys).toEqual(["owner", "employee", "single"]);
    expect(stageAudiences(stageOf(woman)!).keys).toEqual(["parents", "owner", "employee", "single"]);
    expect(stageAudiences(stageOf(man)!).keys).toEqual(["owner", "employee", "retiring"]);
    expect(cleanBrief({ hook: "question", audience: "owner" }, boy)?.audience).toBeUndefined();
    expect(cleanBrief({ hook: "question", audience: "parents" }, ci(25, "F"))?.audience).toBeUndefined();
  });
});

describe("what a stage must not tell", () => {
  const child = stageOf(boy)!;
  const starter = stageOf(ci(25, "F"))!;
  const family = stageOf(woman)!;
  const settled = stageOf(man)!;

  it("a child's clip: softly, through the parents (choice ก)", () => {
    expect(stageProblem("ถ้าวันหนึ่งลูกต้องรักษาตัวยาว เงินก้อนนี้ให้พ่อแม่ได้อยู่ข้างลูกเต็มที่ค่ะ", child)).toBeNull();
    expect(stageProblem("ถ้าป่วยหนัก ทำงานไม่ได้ รายได้หายไป ใครจะดูแลคะ", child)).toMatch(/ผู้เอาประกันเป็นเด็ก/);
    expect(stageProblem("ถ้าวันหนึ่งหมอบอกว่าเป็นโรคร้ายแรง คุณมีเงินก้อนพร้อมรักษาหรือยังคะ", child)).toMatch(/พูดกับพ่อแม่/);
    expect(stageProblem("มะเร็งในเด็กพบได้มากขึ้นทุกปีค่ะ", child)).toMatch(/คำน่ากลัว/);
    expect(stageProblem("โรคร้ายน่ากลัวกว่าที่คิดค่ะ", child)).toMatch(/คำน่ากลัว/);
    expect(stageProblem("ออมให้ลูก แถมลดหย่อนภาษีได้ด้วยค่ะ", child)).toMatch(/ภาษี/);
    expect(stageProblem("ถ้าลูกเป็นอะไรไป ครอบครัวยังมีเงินก้อนค่ะ", child)).toMatch(/สูญเสียลูก/);
  });

  it("an adult's: no family guessed, no workplace benefit guessed, no rush, no money back past 45", () => {
    expect(stageProblem("สวัสดิการที่ทำงานอาจไม่พอค่ะ", starter)).toMatch(/พนักงานประจำ/);
    expect(stageProblem("สวัสดิการที่ทำงานอาจไม่พอค่ะ", starter, { audience: "employee" })).toBeNull();
    expect(stageProblem("ลูกยังเล็ก บ้านยังผ่อน ถ้าต้องหยุดงานจะทำยังไงคะ", family)).toMatch(/ตัวแทนไม่ได้เลือก/);
    expect(stageProblem("ลูกยังเล็ก บ้านยังผ่อน ถ้าต้องหยุดงานจะทำยังไงคะ", family, { audience: "parents" })).toBeNull();
    expect(stageProblem("อายุเท่านี้ นี่คือโอกาสสุดท้ายแล้วค่ะ", settled)).toMatch(/โอกาสสุดท้าย/);
    expect(stageProblem("ไม่ป่วยก็ได้คืนทั้งก้อนค่ะ", settled)).toMatch(/ขอเงินคืน/);
    expect(stageProblem("ไม่ป่วยก็ได้คืนทั้งก้อนค่ะ", family)).toBeNull();
    expect(stageProblem("ลูกยังเล็กอยู่เลยค่ะ", settled)).toMatch(/ลูกยังเล็ก/);
  });

  it("at every age: iShield's own rules", () => {
    for (const s of ISHIELD_STAGES) {
      expect(stageProblem("คุ้มครองตั้งแต่วันแรกที่ทำค่ะ", s), s.key).toMatch(/90 วัน/);
      expect(stageProblem("เจอระยะเริ่มต้นแล้วเจอระยะรุนแรง ได้เงินซ้อนกันค่ะ", s), s.key).toMatch(/ซ้อนกัน/);
      expect(stageProblem("แผนนี้จ่ายค่ารักษาให้ทั้งหมดค่ะ", s), s.key).toMatch(/เงินก้อน/);
      expect(stageProblem("มีโรคประจำตัวอยู่แล้วก็ทำได้ค่ะ", s), s.key).toMatch(/ผ่านการพิจารณา/);
      expect(stageProblem("สถิติบอกว่าคนไทยป่วยมากขึ้นทุกปีค่ะ", s), s.key).toMatch(/สถิติ/);
      expect(stageProblem("จัดการเงินออมให้กลายเป็นเงินก้อนใหญ่ที่หยิบมาใช้ได้ค่ะ", s), s.key).toMatch(/การลงทุน/);
      expect(stageProblem("ตรวจเจอตอนเพิ่งเริ่ม รักษาได้ง่ายขึ้นค่ะ", s), s.key).toMatch(/ผลการรักษา/);
      // the premium is locked from the first day: that is the plan's own fact, not a cover from day one
      expect(stageProblem("ยอดออมล็อกไว้เท่าเดิมตั้งแต่วันแรกที่ทำค่ะ", s), s.key).toBeNull();
      // what the plan does say stays sayable
      expect(stageProblem("ตรวจเจอระยะเริ่มต้นก็ได้เงินก้อนแล้ว ไม่ต้องรอให้ถึงระยะรุนแรงค่ะ", s), s.key).toBeNull();
    }
    // fifteen or twenty years are never "ไม่กี่ปี"
    expect(lineProblem("ออมไม่กี่ปีก็ครบค่ะ", ci(40, "M", "WLCI20"), 150)).toMatch(/ออมไม่กี่ปี/);
    expect(lineProblem("ออมไม่กี่ปีก็ครบค่ะ", woman, 150)).toBeNull();
    // a reason carries no figure, in digits or in words
    expect(whyProblem("เริ่มตอนอายุยังน้อย และออมแค่สิบปีก็จบค่ะ", woman, "price")).toMatch(/ตัวเลข/);
    expect(whyProblem("ถ้าวันหนึ่งต้องหยุดงานรักษาตัว เงินก้อนนี้ใช้แทนรายได้ได้ค่ะ", woman, "cover")).toBeNull();
  });

  it("a large sum is said with what it is paid for", () => {
    expect(sumProblem("เปลี่ยนเงินวันละ 167 บาท ให้กลายเป็น 1 ล้านบาทค่ะ", family)).toMatch(/เงินก้อนใหญ่/);
    expect(sumProblem("วันละ 167 บาท แลกกับเงินก้อนสูงสุด 1 ล้านบาท ตอนป่วยหนัก", family)).toBeNull();
    expect(sumProblem("วันละ 120 บาท ให้ลูกมีความคุ้มครองโรคร้ายแรงถึง 1 ล้านบาท", child)).toBeNull();
  });
});

describe("each stage's fixed lines", () => {
  it("pass their own checks at every stage, technique and reason", () => {
    for (const [key, f] of SAMPLES) {
      const stage = stageOf(f)!;
      for (const hook of WRITTEN_HOOKS) for (const r of reasonsFor(f, stage)) for (const loop of [false, true]) {
        const w = fallbackLines(f, { hook, story: r.key, loop }, 2);
        expect(writtenProblems(w, f, { loop, story: true, why: ["price", "cover", "value"] }), `${key} ${f.age} ${hook} ${r.key}`).toEqual({});
        expect(w.reason).toBe(r.key);
      }
    }
  });

  it("never tell a child's clip as an adult's, the model down or not", () => {
    for (const f of [boy, ci(1, "F"), ci(16, "M", "WLCI20")]) {
      for (const hook of [...WRITTEN_HOOKS, "auto" as const]) for (const length of ["short", "full", "long", "max"] as const) for (const loop of [false, true]) {
        const said = quoteVideoScript(f, "สมชาย", "F", length, { brief: { hook, story: "auto", loop } }).map((s) => s.voice).join(" ");
        expect(said, `${f.age} ${hook} ${length}`).not.toMatch(NOT_A_CHILDS);
        expect(said).toContain(childSaid(f));
      }
      expect(quoteVideoScript(f, "", "F", "full").map((s) => s.voice).join(" ")).not.toMatch(NOT_A_CHILDS);
    }
  });
});

describe("the clip as it is told", () => {
  it("a 10-year-old boy's: to the parents, about ลูก, every figure the quote's (mockup)", () => {
    const s = fixed(boy, { hook: "question", story: "kidlock" });
    expect(s.map((x) => x.key)).toEqual(["lead", "price", "cover", "value", "contact"]);
    expect(s[0].voice).toBe("ถ้าวันหนึ่งลูกต้องรักษาตัวยาว พ่อแม่มีเงินก้อนพร้อมอยู่ข้างลูกหรือยังคะ แผนนี้ ลูกชายอายุ 10 ขวบ ทำทุน 1 ล้าน คุ้มครองโรคร้ายแรง 70 โรค จ่ายเป็นเงินก้อนตั้งแต่ระยะเริ่มต้นเลยค่ะ");
    expect(s[1].voice).toBe("เริ่มตอนลูกยังเล็ก ยอดออมจะล็อกไว้เท่านี้ ไม่ขยับขึ้นตามอายุค่ะ ออมแค่วันละ 120 บาท หรือเดือนละ 3,911 บาท เบี้ยเท่าเดิมทุกปี ออมเพียง 10 ปีก็ครบ แต่ดูแลยาวถึงอายุ 85 เลยค่ะ");
    expect(s[2].voice).toBe("ถ้าวันหนึ่งลูกต้องรักษาตัวยาว เงินก้อนนี้ให้พ่อแม่ได้อยู่ข้างลูกเต็มที่ค่ะ เจอระยะเริ่มต้น 20 โรค รับก่อนเลยโรคละ 250,000 เป็นคนละโรคก็เคลมได้อีก ถ้าถึงระยะรุนแรง 50 โรค รับรวมสูงสุด 1 ล้าน ถ้าไม่ได้เคลมเลย คุ้มครองชีวิต 1 ล้าน อยู่ครบอายุ 85 ก็รับคืน 1 ล้านค่ะ");
    expect(s[3].voice).toBe("ถ้าลูกแข็งแรงดีตลอด เงินที่พ่อแม่ออมไว้ก็ยังเป็นของลูกค่ะ ออมครบตอนลูกอายุ 19 แล้วเงินก็ยังโตทุกปี พอลูกอายุ 39 ถ้าอยากได้เงินก้อนคืน ก็ขอคืนได้ 440,000 บาท มากกว่าที่ออมไปทั้งหมดแล้วค่ะ");
    expect(s[4].voice).toBe("สนใจ ทักมาคุยกันได้เลยนะคะ ยินดีช่วยดูแผนให้ลูกค่ะ");
  });

  it("an adult's figures are said as they always were, the cover first, under the stage's reasons", () => {
    const s = fixed(woman, { hook: "question", story: "bills" });
    expect(s.map((x) => x.key)).toEqual(["lead", "cover", "price", "value", "contact"]);
    expect(s[0].voice).toBe("ถ้าวันหนึ่งหมอบอกว่าเป็นโรคร้ายแรง คุณมีเงินก้อนพร้อมรักษาหรือยังคะ แผนนี้ คุณผู้หญิงอายุ 35 ทำทุน 1 ล้าน คุ้มครองโรคร้ายแรง 70 โรค จ่ายเป็นเงินก้อนตั้งแต่ระยะเริ่มต้นเลยค่ะ");
    expect(s[1].voice).toBe("ตรวจเจอเร็วก็ได้เงินก้อนมาใช้ก่อน รายได้หยุดแต่ชีวิตเดินต่อได้ค่ะ เจอระยะเริ่มต้น 20 โรค รับก่อนเลยโรคละ 250,000 เป็นคนละโรคก็เคลมได้อีก ถ้าถึงระยะรุนแรง 50 โรค รับรวมสูงสุด 1 ล้าน ถ้าไม่ได้เคลมเลย เป็นอะไรไปครอบครัวได้ 1 ล้าน อยู่ครบอายุ 85 ก็รับคืน 1 ล้านค่ะ");
    expect(s[2].voice).toBe("ออมจบตั้งแต่ยังทำงานไหว ไม่ต้องส่งต่อตอนเกษียณค่ะ ออมแค่วันละ 167 บาท หรือเดือนละ 5,454 บาท เบี้ยเท่าเดิมทุกปี ออมเพียง 10 ปีก็ครบ แต่ดูแลยาวถึงอายุ 85 เลยค่ะ");
    expect(s[3].voice).toMatch(/^ถ้าไม่ป่วยเลย เงินก้อนนี้ก็ยังกลับมาเป็นของคุณค่ะ ออมครบตอนอายุ 44 แล้วเงินก็ยังโตทุกปี พออายุ 59 /);
    expect(s[4].voice).toBe("สนใจ ทักมาคุยกันได้เลยนะคะ ยินดีช่วยดูแผนให้คุณมีเงินก้อนพร้อมไว้ค่ะ");
  });

  it("a 50-year-old's value scene no longer opens with ที่ชอบที่สุดคือ: the figures stay, the reason is plain", () => {
    const s = fixed(man, { hook: "question", story: "retirefund" });
    expect(s[2].voice).toBe("ยอดออมล็อกตั้งแต่วันนี้ และจบก่อนถึงวัยเกษียณค่ะ ออมแค่วันละ 264 บาท หรือเดือนละ 8,640 บาท เบี้ยเท่าเดิมทุกปี ออมเพียง 10 ปีก็ครบ แต่ดูแลยาวถึงอายุ 85 เลยค่ะ");
    expect(s[3].voice).toBe("ระหว่างทาง เงินที่ออมก็ยังมีมูลค่าอยู่ในกรมธรรม์ค่ะ ออมครบตอนอายุ 59 แล้วเงินก็ยังโตทุกปี พออายุ 83 ถ้าอยากได้เงินก้อนคืน ก็ขอคืนได้ 971,000 บาท มากกว่าที่ออมไปทั้งหมดแล้วค่ะ");
    expect(s[4].voice).toBe("สนใจ ทักมาคุยกันได้เลยนะคะ ยินดีช่วยวางแผนไม่ให้กระทบเงินเกษียณของคุณค่ะ");
    // 15 years from 55 end at 69: no "จบก่อนถึงวัยเกษียณ"
    expect(fixed(ci(55, "F", "WLCI15"), { hook: "question", story: "locked" })[2].voice).toMatch(/^ยอดออมล็อกไว้ตั้งแต่วันนี้ ไม่ขยับขึ้นตามอายุค่ะ /);
  });

  it("the 15-second clip names the child, and the long clips ask iShield's own questions", () => {
    const b: VideoBrief = { hook: "question", story: "kidlock" };
    const s = quoteVideoScript(boy, "", "F", "short", { brief: b, lines: fallbackLines(boy, b) });
    expect(s.map((x) => x.key)).toEqual(["lead", "price", "contact"]);
    expect(s[0].voice).toMatch(/ลูกชายอายุ 10 ขวบ คุ้มครองโรคร้ายแรง 70 โรค รับเงินก้อนสูงสุด 1 ล้านบาท ตั้งแต่ระยะเริ่มต้นค่ะ$/);
    expect(extraOf(boy, { brief: b }).qas.map((q) => q.key)).toEqual(["level", "waiting"]);
    expect(extraOf(woman, { brief: { hook: "question", story: "bills" } }).qas.map((q) => q.key)).toEqual(["lump", "waiting"]);
  });
});

describe("the team writes iShield's clip too", () => {
  /** the mockup's lines for the 10-year-old boy */
  const good = {
    hook: "ช่วงที่ลูกยังเล็ก คือช่วงที่วางหลักประกันให้ลูกได้เบาที่สุดค่ะ",
    headline: ["ช่วงที่ลูกยังเล็ก", "วางหลักประกันได้เบาที่สุด"],
    close: "ยินดีช่วยดูแผนให้ลูกค่ะ",
    why: {
      price: "เริ่มตอนลูกยังเล็ก ยอดออมจะล็อกไว้เท่านี้ ไม่ขยับขึ้นตามอายุค่ะ",
      cover: "ถ้าวันหนึ่งลูกต้องรักษาตัวยาว เงินก้อนนี้ให้พ่อแม่ได้อยู่ข้างลูกเต็มที่ค่ะ",
      value: "ถ้าลูกแข็งแรงดีตลอด เงินที่พ่อแม่ออมไว้ก็ยังเป็นของลูกค่ะ",
    },
  };
  const pass = JSON.stringify({ bad: [] });
  const planned = JSON.stringify({ reason: "kidlock", hook: "myth", order: ["price", "cover", "value"], angle: "เริ่มตอนลูกยังเล็ก" });

  it("plans, writes and reviews; the writer and the reviewer are told iShield's rules", async () => {
    replies.plan.push(planned);
    replies.write.push(JSON.stringify(good));
    replies.review.push(pass);
    const w = await writeStory(boy, { hook: "auto", story: "auto" }, "full", 0);
    expect(calls.map((c) => c.role)).toEqual(["plan", "write", "review"]);
    expect(w.lines.hook).toBe(good.hook);
    expect(w.lines.why).toEqual(good.why);
    expect(w.lines.reason).toBe("kidlock");
    const write = calls[1].prompt;
    expect(write).toMatch(/พูดถึงการเจ็บป่วยของลูกแบบเบาๆ ผ่านมุมของพ่อแม่/);
    expect(write).toMatch(/โรคร้ายแรงเริ่มคุ้มครองหลัง 90 วัน/);
    expect(calls[2].prompt).toMatch(/3\. พูดผิดจากแบบโรคร้ายแรงนี้/);
  });

  it("an adult's line on a child's clip is sent back, then the stage's own line is used", async () => {
    const adult = { ...good, hook: "ถ้าวันหนึ่งหมอบอกว่าเป็นโรคร้ายแรง คุณมีเงินก้อนพร้อมรักษาหรือยังคะ", why: { ...good.why, cover: "ถ้าป่วยหนักทำงานไม่ได้ เงินก้อนนี้ใช้แทนรายได้ค่ะ" } };
    replies.plan.push(planned);
    replies.write.push(JSON.stringify(adult), JSON.stringify(adult));
    replies.review.push(pass, pass);
    const w = await writeStory(boy, { hook: "auto", story: "auto" }, "full", 0);
    expect(calls.filter((c) => c.role === "write")[1].prompt).toMatch(/- why\.cover: เล่าเรื่องรายได้หายหรือเสาหลักของบ้าน/);
    expect(w.lines.hook).toBe(fallbackLines(boy, { hook: "myth", story: "kidlock" }).hook);
    expect(w.lines.why?.cover).toBe("ถ้าวันหนึ่งลูกต้องรักษาตัวยาว เงินก้อนนี้ให้พ่อแม่ได้อยู่ข้างลูกเต็มที่ค่ะ");
    expect(w.lines.why?.price).toBe(good.why.price);
  });

  it("with every model down the clip is still the child's", async () => {
    const w = await writeStory(boy, { hook: "auto", story: "auto" }, "full", 3);
    expect(w.written).toBe(false);
    expect(writtenProblems(w.lines, boy, { loop: false, story: false, why: ["price", "cover", "value"] })).toEqual({});
    expect(quoteVideoScript(boy, "", "F", "full", { brief: { hook: "auto", story: "auto" }, lines: w.lines }).map((s) => s.voice).join(" ")).not.toMatch(NOT_A_CHILDS);
  });
});
