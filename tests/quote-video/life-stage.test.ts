import { describe, expect, it } from "vitest";
import { cleanBrief, fallbackLines, storiesFor, whyProblem, WRITTEN_HOOKS, writtenProblems, type VideoBrief } from "@/lib/quote-video/brief";
import { checked } from "@/lib/quote-video/check-input";
import { childSaid, cleanOrder, LIFE_PROTECT_STAGES, reasonsFor, rulePlan, stageAudiences, stageNote, stageOf, stageProblem } from "@/lib/quote-video/life-stage";
import { beatCues, penBeats } from "@/lib/quote-video/pen";
import { quoteVideoFacts, quoteVideoScript, type QuoteVideoFacts, type VideoInput } from "@/lib/quote-video/script";
import { extraOf, extraVoice } from "@/lib/quote-video/told";

/**
 * วิดีโอนำเสนอ told by the insured's life stage (owner, 2026-12-20, choice ข, "ใช้ ลูก", "ตารางโอเค"; mockup
 * https://claude.ai/artifact/14t7eJq3e117tUQU5X1Lcd). Life Protect only.
 */

const lp = (age: number, sex: "M" | "F", variant = "WLF19H"): QuoteVideoFacts => {
  const f = quoteVideoFacts({ product: "LIFEPROTECT", variant, age, sex, sumAssured: 1_000_000 } as VideoInput);
  if (!f) throw new Error(`no facts for ${variant} ${age}`);
  return f;
};
const boy = lp(10, "M");
const woman = lp(35, "F");
const man60 = lp(60, "M", "WLF09H");
/** every stage once, with a plan that is sold at that age */
const SAMPLES: [string, QuoteVideoFacts][] = [
  ["child", boy], ["child", lp(0, "F")], ["child", lp(16, "M")], ["starter", lp(25, "F")], ["family", woman],
  ["settled", lp(50, "M", "WLF09H")], ["preretire", man60], ["senior", lp(68, "F", "WLF09H")],
];
/** what a child's clip must never say: the breadwinner's story, a loss, tax, the adult form of address */
const NOT_A_CHILDS = /คุณไม่อยู่|เสาหลัก|รายได้หลัก|ภาระ|ภาษี|ลดหย่อน|ถ้าเป็นอะไรไป|คุณผู้ชาย|คุณผู้หญิง|ครอบครัวได้/;

describe("อ่านลูกค้า: the life stage", () => {
  it("is the approved table's, by the insured's age", () => {
    expect(LIFE_PROTECT_STAGES.map((s) => [s.name, s.from, s.to])).toEqual([
      ["เด็ก", 0, 19], ["เริ่มทำงาน", 20, 30], ["สร้างครอบครัว", 31, 45], ["มั่นคง", 46, 55], ["ใกล้เกษียณ", 56, 65], ["สูงวัย", 66, 200],
    ]);
    for (const [key, f] of SAMPLES) expect(stageOf(f)?.key, `${f.age}`).toBe(key);
    expect([19, 20, 30, 31, 45, 46, 55, 56, 65, 66].map((age) => stageOf({ ...woman, age })?.key))
      .toEqual(["child", "starter", "starter", "family", "family", "settled", "settled", "preretire", "preretire", "senior"]);
  });

  it("is a plan's only once the owner has seen its table: every other plan is told as it was", () => {
    // iShield's table is its own (life-stage-ishield.test.ts)
    const plb = quoteVideoFacts({ product: "PLB", variant: "PLB12", age: 35, sex: "M", sumAssured: 1_000_000 } as VideoInput)!;
    expect(stageOf(plb)).toBeUndefined();
    expect(fallbackLines(plb, { hook: "question" }).why).toBeUndefined();
  });

  it("a child's clip speaks to the parents and calls the insured ลูก", () => {
    expect(stageOf(boy)!.speaksTo).toBe("parents");
    expect(stageNote(boy, stageOf(boy)!)).toBe("ช่วงวัย: เด็ก · คลิปนี้พูดกับพ่อแม่ เรียกผู้เอาประกันว่า ลูก");
    expect(childSaid(boy)).toBe("ลูกชายอายุ 10 ขวบ");
    expect(childSaid(lp(0, "F"))).toBe("ลูกสาววัยแรกเกิด");
    expect(childSaid(lp(16, "M"))).toBe("ลูกชายอายุ 16 ปี");
    expect(stageNote(woman, stageOf(woman)!)).toBe("ช่วงวัย: สร้างครอบครัว · คลิปนี้พูดกับตัวลูกค้า เรียก คุณผู้หญิง");
  });

  it("offers only the stage's stories, ให้ระบบเลือก first, and only those the quote backs", () => {
    expect(storiesFor(boy).map((s) => s.name)).toEqual(["ให้ระบบเลือก", "ของขวัญให้ลูก", "ออมครบก่อนลูกสร้างตัว", "ทุนตั้งต้นของลูก", "ออมสั้น คุ้มครองยาว"]);
    // a 16-year-old's 19 years end at 34: not "before the child starts out"
    expect(storiesFor(lp(16, "M")).map((s) => s.key)).not.toContain("paidup");
    expect(storiesFor(man60).map((s) => s.name)).toEqual(["ให้ระบบเลือก", "ส่งต่อให้ลูกหลานแบบรู้จำนวน", "ออมสั้นไม่กี่ปีจบ", "เงินที่ออมยังมีมูลค่า"]);
    expect(storiesFor(lp(68, "F", "WLF09H")).map((s) => s.name)).toEqual(["ให้ระบบเลือก", "มรดกที่รู้จำนวน", "ไม่ทิ้งภาระให้ลูกหลาน"]);
  });

  it("offers a child no adult customer, and each adult stage only the customers that fit it", () => {
    expect(stageAudiences(stageOf(boy)!)).toEqual({ keys: [], locked: "พ่อแม่ซื้อให้ลูก" });
    expect(cleanBrief({ hook: "question", audience: "owner" }, boy)?.audience).toBeUndefined();
    expect(cleanBrief({ hook: "question", audience: "parents" }, woman)?.audience).toBe("parents");
    expect(cleanBrief({ hook: "question", audience: "parents" }, man60)?.audience).toBeUndefined();
    expect(cleanBrief({ hook: "question", audience: "retiring" }, man60)?.audience).toBe("retiring");
    // a story kept from another age is not this one's: the first, ให้ระบบเลือก, is taken
    expect(cleanBrief({ hook: "question", story: "burden" }, boy)?.story).toBe("auto");
  });

  it("refuses the wording a stage must not tell", () => {
    const child = stageOf(boy)!;
    expect(stageProblem("ถ้าวันหนึ่งคุณไม่อยู่ ใครจะดูแลครอบครัวต่อคะ", child)).toMatch(/ผู้เอาประกันเป็นเด็ก/);
    expect(stageProblem("ลูกคือเสาหลักของบ้านในวันหน้าค่ะ", child)).toMatch(/เสาหลัก/);
    expect(stageProblem("แถมลดหย่อนภาษีได้ด้วยค่ะ", child)).toMatch(/ภาษี/);
    expect(stageProblem("ของขวัญที่อยู่กับลูกไปทั้งชีวิต ไม่ต้องรอให้ลูกโตก่อนค่ะ", child)).toBeNull();
    const family = stageOf(woman)!;
    expect(stageProblem("บ้านยังผ่อน ลูกยังเล็ก ใครจะดูแลคะ", family)).toMatch(/เดาสถานะครอบครัว/);
    // what the agent chose may be said
    expect(stageProblem("บ้านยังผ่อน ลูกยังเล็ก ใครจะดูแลคะ", family, { audience: "parents" })).toBeNull();
    expect(stageProblem("บ้านยังผ่อน ใครจะดูแลคะ", family, { note: "ลูกค้าเพิ่งซื้อบ้าน ผ่อนอีก 20 ปี" })).toBeNull();
    expect(stageProblem("อีกหน่อยก็ขอคืนได้ทั้งก้อนค่ะ", stageOf(man60)!)).toMatch(/ขอเงินคืน/);
    expect(stageProblem("คุณคือรายได้หลักของบ้านค่ะ", stageOf(lp(68, "F", "WLF09H"))!)).toMatch(/รายได้หลัก/);
  });

  it("refuses a life cover told as what the saving grows to, and a claim that others chose the plan", () => {
    const need = { loop: false, story: false };
    const base = fallbackLines(woman, { hook: "shock", story: "saving" });
    const told = (hook: string) => writtenProblems({ ...base, hook }, woman, need).hook;
    expect(told("วันนี้จะเปลี่ยนเงินวันละ 68 บาท ให้กลายเป็น 2,000,000 บาทค่ะ")).toMatch(/เงินก้อนใหญ่/);
    expect(told("วันละ 68 บาท กลายเป็น 2 ล้านได้ค่ะ")).toMatch(/เงินก้อนใหญ่/);
    expect(told("วันละ 68 บาท แลกเป็นเงินก้อนให้ครอบครัวได้ถึง 2 ล้านบาท")).toBeUndefined();
    expect(told("ออมเดือนละ 2,205 บาท ก็มีความคุ้มครองติดตัวแล้วค่ะ")).toBeUndefined();
    expect(told("พออายุ 60 ขอคืนได้ 474,000 บาทค่ะ")).toBeUndefined();
    expect(stageProblem("คุณแม่หลายคนเลือกออมแบบนี้ให้ลูกตั้งแต่เล็กค่ะ", stageOf(boy)!)).toMatch(/คนอื่นเลือก/);
    expect(stageProblem("หลายคนคิดว่าประกันชีวิตเป็นเรื่องของผู้ใหญ่ค่ะ", stageOf(boy)!)).toBeNull();
    // the closing invites nobody a second time, and a 19-year term is not a short one, however it is put
    expect(writtenProblems({ ...base, close: "สอบถามข้อมูลเข้ามาได้เลยนะคะ" }, woman, need).close).toMatch(/ซ้ำกับคำชวน/);
    expect(whyProblem("วางแผนให้จบในระยะเวลาสั้นๆ ค่ะ", woman, "price")).toMatch(/ออมไม่กี่ปี/);
  });

  it("reads a scene order only when it is each scene once", () => {
    const has = ["price", "cover", "value"];
    expect(cleanOrder(["value", "price", "cover"], has)).toEqual(["value", "price", "cover"]);
    expect(cleanOrder(["price", "price", "cover"], has)).toBeUndefined();
    expect(cleanOrder(["price", "cover"], has)).toBeUndefined();
    expect(cleanOrder(["price", "cover", "lead"], has)).toBeUndefined();
    expect(cleanOrder("price,cover,value", has)).toBeUndefined();
  });
});

describe("the rules' own plan", () => {
  it("keeps what the agent chose and varies the rest with the seed", () => {
    const stage = stageOf(boy)!;
    const auto: VideoBrief = { hook: "auto", story: "auto" };
    const plans = [0, 1, 2, 3, 4, 5].map((seed) => rulePlan(boy, stage, auto, seed));
    expect(new Set(plans.map((p) => p.reason.key)).size).toBeGreaterThan(2);
    expect(new Set(plans.map((p) => p.order.join())).size).toBe(6);
    // the first try is the stage's own order
    expect(plans[0].order).toEqual(["price", "cover", "value"]);
    expect(rulePlan(woman, stageOf(woman)!, auto, 0).order).toEqual(["cover", "price", "value"]);
    for (const seed of [0, 1, 2, 3]) {
      const p = rulePlan(boy, stage, { hook: "myth", story: "capital" }, seed);
      expect([p.reason.key, p.kind]).toEqual(["capital", "myth"]);
    }
    // the technique is one the reason suits
    for (const p of plans) expect(p.reason.hooks).toContain(p.kind);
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
        expect(w.kind).toBe(hook);
      }
    }
  });

  it("never tell a child's clip as a breadwinner's, the model down or not", () => {
    for (const f of [boy, lp(0, "F"), lp(16, "M")]) {
      for (const hook of [...WRITTEN_HOOKS, "auto" as const]) for (const length of ["short", "full", "long", "max"] as const) for (const loop of [false, true]) {
        const b: VideoBrief = { hook, story: "auto", loop };
        const said = quoteVideoScript(f, "สมชาย", "F", length, { brief: b }).map((s) => s.voice).join(" ");
        expect(said, `${f.age} ${hook} ${length}`).not.toMatch(NOT_A_CHILDS);
        expect(said).toContain(childSaid(f));
      }
      // ตรงไปตรงมา, no brief at all
      const plain = quoteVideoScript(f, "", "F", "full").map((s) => s.voice).join(" ");
      expect(plain).not.toMatch(NOT_A_CHILDS);
    }
  });

  it("say nothing the quote does not back", () => {
    // 19 years are not "ไม่กี่ปี"; a premium that rises is not "เท่าเดิม"
    expect(whyProblem("ออมไม่กี่ปีก็จบค่ะ", woman, "price")).toMatch(/ออมไม่กี่ปี/);
    expect(whyProblem("ออมไม่กี่ปีก็จบ ไม่ต้องส่งยาวค่ะ", man60, "price")).toBeNull();
    expect(whyProblem("ยอดออมเท่าเดิมทุกปีค่ะ", { ...woman, riders: { said: "สัญญาเพิ่มเติม", rises: "ส่วนสัญญาเพิ่มเติม" } } as QuoteVideoFacts, "price")).toMatch(/เท่าเดิม/);
    // a reason carries no figure, is one whole sentence, and does not ask for the chat
    expect(whyProblem("เริ่มวันนี้ ออมแค่วันละ 45 บาทเองค่ะ", boy, "price")).toMatch(/ตัวเลข/);
    expect(whyProblem("เริ่มตอนลูกยังเล็ก ยอดออมจะเบา", boy, "price")).toMatch(/ลงท้าย/);
    expect(whyProblem("สนใจ ทักมาคุยกันได้เลยค่ะ", boy, "price")).toMatch(/ทักแชท/);
  });
});

describe("the clip as it is told", () => {
  const fixed = (f: QuoteVideoFacts, b: VideoBrief, seed = 0) => quoteVideoScript(f, "", "F", "full", { brief: b, lines: fallbackLines(f, b, seed) });

  it("a 10-year-old boy's: to the parents, about ลูก, every figure the quote's (mockup)", () => {
    const s = fixed(boy, { hook: "question", story: "capital" });
    expect(s.map((x) => x.key)).toEqual(["lead", "price", "cover", "value", "contact"]);
    expect(s[0].voice).toBe("อยากให้ลูกมีหลักประกันติดตัวไปทั้งชีวิต ตั้งแต่วันนี้ไหมคะ แผนนี้ ลูกชายอายุ 10 ขวบ ทำทุน 1 ล้าน คุ้มครองชีวิตสูงสุดถึง 2 ล้านบาทค่ะ");
    expect(s[1].voice).toBe("เริ่มตอนลูกยังเล็ก ยอดออมจะเบา และไม่ขยับขึ้นตามอายุค่ะ ออมแค่วันละ 45 บาท หรือเดือนละ 1,476 บาท ออมเพียง 19 ปีก็ครบ ยอดออมเท่าเดิมตลอดค่ะ");
    expect(s[2].voice).toBe("ความคุ้มครองนี้ติดตัวลูกไปจนโต ถึงวันที่ลูกมีครอบครัวของตัวเองค่ะ ก่อนอายุ 60 คุ้มครองชีวิต 2 ล้าน หลังจากนั้น 1 ล้าน และดูแลยาวไปถึงอายุ 99 เลยค่ะ");
    // the reason stands where "ที่ชอบที่สุดคือ เงินที่ออมไปไม่หายไปไหน" stood
    expect(s[3].voice).toBe("เงินที่พ่อแม่ออมให้ ก็กลายเป็นทุนตั้งต้นของลูกได้ค่ะ ออมครบตอนลูกอายุ 28 แล้วเงินก็ยังโตทุกปี พอลูกอายุ 39 ถ้าอยากได้เงินก้อนคืน ก็ขอคืนได้ 318,000 บาท มากกว่าที่ออมไปทั้งหมดแล้วค่ะ");
    expect(s[4].voice).toBe("สนใจ ทักมาคุยกันได้เลยนะคะ ยินดีช่วยวางแผนก้อนแรกให้ลูกค่ะ");
  });

  it("an adult's figures are said as they always were, under the stage's reasons and in its order", () => {
    const s = fixed(woman, { hook: "question", story: "depend" });
    expect(s.map((x) => x.key)).toEqual(["lead", "cover", "price", "value", "contact"]);
    expect(s[0].voice).toContain("แผนนี้ คุณผู้หญิงอายุ 35 ทำทุน 1 ล้าน ถ้าเป็นอะไรไป ครอบครัวได้เงินก้อนสูงสุดถึง 2 ล้านบาทค่ะ");
    expect(s[1].voice).toBe("ช่วงที่ภาระยังเยอะ แผนนี้ดูแลให้มากเป็นพิเศษค่ะ ถ้าเป็นอะไรไปก่อนอายุ 60 ครอบครัวได้ 2 ล้าน หลังจากนั้นได้ 1 ล้าน และดูแลยาวไปถึงอายุ 99 เลยค่ะ");
    expect(s[4].voice).toBe("สนใจ ทักมาคุยกันได้เลยนะคะ ยินดีช่วยดูแผนให้คนที่คุณดูแลอยู่ค่ะ");
    const old = fixed(man60, { hook: "question", story: "known" });
    expect(old[1].voice).toBe("เป็นเงินก้อนที่รู้จำนวนตั้งแต่วันนี้ ลูกหลานไม่ต้องลุ้นค่ะ ถ้าเป็นอะไรไป ครอบครัวได้ 1 ล้าน และดูแลยาวไปถึงอายุ 99 เลยค่ะ");
    expect(old[2].voice).toMatch(/^ออมไม่กี่ปีก็จบ ไม่ต้องส่งยาวค่ะ ออมแค่วันละ 259 บาท/);
    expect(old[4].voice).toBe("สนใจ ทักมาคุยกันได้เลยนะคะ ยินดีช่วยวางแผนส่งต่อให้ลูกหลานค่ะ");
  });

  it("follows the story's order, whichever of the six it is, and a man's endings", () => {
    const b: VideoBrief = { hook: "question", story: "capital" };
    const lines = { ...fallbackLines(boy, b), order: ["value", "price", "cover"] as ("price" | "cover" | "value")[] };
    const s = quoteVideoScript(boy, "", "M", "full", { brief: b, lines });
    expect(s.map((x) => x.key)).toEqual(["lead", "value", "price", "cover", "contact"]);
    expect(s[1].voice).toMatch(/^เงินที่พ่อแม่ออมให้ ก็กลายเป็นทุนตั้งต้นของลูกได้ครับ ออมครบตอนลูกอายุ 28/);
  });

  it("the 15-second clip keeps its three lines: no reason, no order", () => {
    const b: VideoBrief = { hook: "question", story: "capital" };
    const s = quoteVideoScript(boy, "", "F", "short", { brief: b, lines: fallbackLines(boy, b) });
    expect(s.map((x) => x.key)).toEqual(["lead", "price", "contact"]);
    expect(s[0].voice).toBe("อยากให้ลูกมีหลักประกันติดตัวไปทั้งชีวิต ตั้งแต่วันนี้ไหมคะ ลูกชายอายุ 10 ขวบ คุ้มครองชีวิตสูงสุดถึง 2 ล้านบาทค่ะ");
    expect(s[1].voice).toMatch(/^ออมแค่วันละ 45 บาท/);
  });

  it("lines written before the stages, with no reasons, are still told as they were", () => {
    const b: VideoBrief = { hook: "question" };
    const old = { ...fallbackLines(woman, b) };
    delete old.why;
    delete old.order;
    delete old.reason;
    const s = quoteVideoScript(woman, "", "F", "full", { brief: b, lines: old });
    expect(s.map((x) => x.key)).toEqual(["lead", "price", "cover", "value", "contact"]);
    expect(s[3].voice).toMatch(/^ที่ชอบที่สุดคือ เงินที่ออมไปไม่หายไปไหน ออมครบตอนอายุ 53/);
  });

  it("the two-minute clip's comparison and questions are a child's too", () => {
    const told = { brief: { hook: "question", story: "capital" } as VideoBrief };
    expect(extraOf(boy, told).versus.right.label).toBe("คุ้มครองชีวิตลูก");
    expect(extraVoice("versus", boy, told)).toMatch(/คุ้มครองชีวิตลูก 2 ล้าน ตั้งแต่ปีแรก แล้วพอลูกอายุ 39 ยังขอคืนได้ 318,000 บาทค่ะ$/);
    expect(extraOf(boy, told).qas.map((q) => q.key)).toEqual(["monthly", "waiting"]);
    expect(extraOf(woman, { brief: { hook: "question", story: "saving" } }).qas.map((q) => q.key)).toEqual(["tax", "monthly"]);
  });
});

describe("the value table's pen notes", () => {
  it("wait for the figures, never a word of the reason before them", () => {
    const plain = quoteVideoScript(boy, "", "F", "full").find((s) => s.key === "value")!.voice;
    // a reason full of the notes' own cue words: ครบ, โต, ขอคืน
    const reason = "ออมครบแล้ว ลูกโตขึ้น ก็ยังขอคืนได้ค่ะ";
    const voice = `${reason} ${plain.replace("ที่ชอบที่สุดคือ เงินที่ออมไปไม่หายไปไหน ", "")}`;
    const sec = 14;
    const cues = Object.fromEntries(beatCues(penBeats(boy), voice, sec).map((c) => [c.beat, c.at]));
    const reasonEnds = (reason.length / voice.length) * sec * 0.8;
    for (const beat of ["stop", "growth", "breakEven", "gain"] as const) expect(cues[beat], beat).toBeGreaterThan(reasonEnds);
    expect(cues.stop).toBeLessThan(cues.growth);
    expect(cues.growth).toBeLessThan(cues.breakEven);
    expect(cues.breakEven).toBeLessThan(cues.gain);
    // "พอลูกอายุ 39" is the break-even's word, as "พออายุ 60" is an adult's
    const adult = quoteVideoScript(woman, "", "F", "full").find((s) => s.key === "value")!.voice;
    const a = Object.fromEntries(beatCues(penBeats(woman), adult, sec).map((c) => [c.beat, c.at]));
    const share = (v: string, word: string) => v.indexOf(word) / v.length;
    expect(Math.abs(cues.breakEven / sec - share(voice, "พอลูกอายุ"))).toBeLessThan(0.12);
    expect(Math.abs(a.breakEven / sec - share(adult, "พออายุ"))).toBeLessThan(0.12);
  });
});

describe("the form's lines, sent back", () => {
  const input = (age: number, sex: "M" | "F", lines: unknown, brief: VideoBrief = { hook: "question", story: "capital" }) =>
    checked({ product: "LIFEPROTECT", variant: "WLF19H", age, sex, sumAssured: 1_000_000, style: "classic", size: "portrait", length: "full", narrator: "F", brief, lines } as never);

  it("keep the story: its reasons, order and reason", () => {
    const lines = { ...fallbackLines(boy, { hook: "question", story: "capital" }), order: ["cover", "value", "price"] };
    const c = input(10, "M", lines);
    if (typeof c === "string") throw new Error(c);
    expect(c.lines?.why?.price).toBe(lines.why!.price);
    expect(c.lines?.order).toEqual(["cover", "value", "price"]);
    expect(c.lines?.reason).toBe("capital");
  });

  it("are refused when an edited reason breaks the stage's rules or names a figure", () => {
    const base = fallbackLines(boy, { hook: "question", story: "capital" });
    expect(input(10, "M", { ...base, why: { ...base.why, cover: "ถ้าวันหนึ่งคุณไม่อยู่ ใครจะดูแลครอบครัวต่อคะ" } })).toMatch(/^เหตุผลของฉากความคุ้มครอง: /);
    expect(input(10, "M", { ...base, why: { ...base.why, price: "เริ่มวันนี้ ออมแค่วันละ 40 บาทเองค่ะ" } })).toMatch(/^เหตุผลของฉากราคา: /);
    // an adult's lines on a child's quote: the form had another age when they were written
    expect(input(10, "M", fallbackLines(woman, { hook: "question" }))).toMatch(/^ประโยคเปิด: /);
  });

  it("drop a story another plan cannot have", () => {
    const lines = { ...fallbackLines(boy, { hook: "question" }), order: ["cover", "value", "price"], reason: "capital" };
    const c = checked({ product: "PLB", variant: "PLB12", age: 35, sex: "M", sumAssured: 1_000_000, style: "classic", size: "portrait", length: "full", narrator: "F", brief: { hook: "question" }, lines: { ...fallbackLines(quoteVideoFacts({ product: "PLB", variant: "PLB12", age: 35, sex: "M", sumAssured: 1_000_000 } as VideoInput)!, { hook: "question" }), why: lines.why, order: lines.order, reason: lines.reason } } as never);
    if (typeof c === "string") throw new Error(c);
    expect(c.lines?.why).toBeUndefined();
    expect(c.lines?.order).toBeUndefined();
    expect(c.lines?.reason).toBeUndefined();
  });
});
