import { describe, expect, it } from "vitest";
import { quoteGlobalSaving } from "@/calc/global-saving/engine";
import { quoteGlobalSaving255 } from "@/calc/global-saving/engine-25-5";
import { fallbackLines, lineProblem, storiesFor, writtenProblems, WRITTEN_HOOKS } from "@/lib/quote-video/brief";
import { GS_YEARLY_ONLY, resolveBudget } from "@/lib/quote-video/budget";
import { checkedGsaving, gsavingVideoFacts, GS_RATES, type GsVideoInput } from "@/lib/quote-video/gsaving";
import { videoStartFrom, videoStartHref } from "@/lib/quote-video/link";
import { gsTableImage, gsTablePlan, GS_VIDEO_COLUMNS } from "@/lib/quote-video/gsaving-table";
import { TABLE } from "@/lib/quote-video/table-geo";
import { productQas } from "@/lib/quote-video/qa";
import { pageCaption, quoteVideoFacts, quoteVideoScript, sceneMotion } from "@/lib/quote-video/script";
import { extraOf, extraVoice } from "@/lib/quote-video/told";

/** the storyboard's example (owner, 2026-10-20): a man of 35 saving 50,000 a year, the index at +3% */
const PAGE: GsVideoInput = { product: "GSAVING", age: 35, sex: "M", premium: 50_000, rate: 3 };
/** the voice's words the other plans never say either */
const NEVER = /เบี้ย|เสียชีวิต|เวนคืน|ทันที/;
const LENGTHS = ["short", "full", "long", "max"] as const;

describe("Global Savings 15/8 in วิดีโอนำเสนอ", () => {
  it("states the page's own figures for ชาย 35, 50,000 a year", () => {
    const f = gsavingVideoFacts(PAGE)!;
    const g = f.gsaving!;
    const page = quoteGlobalSaving({ basis: "premium", amount: 50_000, age: 35 });
    expect(f.product).toBe("GSAVING");
    expect(g).toMatchObject({ premium: 50_000, sa: 50_051, perDay: "137", rate: 3, payYears: 8, term: 15, paid: 400_000 });
    expect(Math.round(g.guaranteed)).toBe(407_916);
    expect(Math.round(g.maturity)).toBe(400_909);
    expect(Math.round(g.deathMax)).toBe(417_926);
    expect(Math.round(g.total)).toBe(Math.round(page.scenarios[2].total));
    expect(Math.round(g.total)).toBe(585_666);
    expect(g.bars.map((b) => [b.rate, Math.round(b.total), b.on])).toEqual([
      [-1, 407_916, false], [0, 407_916, false], [1, 459_779, false], [2, 518_726, false],
      [3, 585_666, true], [4, 661_620, false], [5, 747_726, false],
    ]);
    expect(f.lead).toMatchObject({ label: "รับเงินการันตีรวม", amount: "407,916" });
    expect(f.coverStyle).toBe("payback");
  });

  it("speaks the storyboard's lines", () => {
    const f = quoteVideoFacts(PAGE)!;
    const lines = quoteVideoScript(f, "");
    expect(lines.map((l) => l.key)).toEqual(["lead", "price", "cover", "index", "contact"]);
    expect(lines[0].voice).toBe("สวัสดีค่ะ ขอเล่าแผนออมนี้ให้ฟังสั้นๆ นะคะ คุณผู้ชายอายุ 35 ปี ออมเพียง 8 ปี รับเงินการันตีรวม 407,916 บาท แถมมีโบนัสตามดัชนีโลกด้วยค่ะ");
    expect(lines[1].voice).toBe("ออมแค่วันละ 137 บาท หรือปีละ 50,000 บาท ออมเพียง 8 ปีก็ครบ ยอดออมเท่าเดิมทุกปี แล้วยังนำไปลดหย่อนภาษีได้ด้วยค่ะ");
    expect(lines[2].voice).toBe("ระหว่างทางรับเงินคืน 1% ของทุนทุกปี ครบ 15 ปี ตอนอายุ 50 รับอีก 400,909 บาท รวมเงินการันตี 407,916 บาท ได้แน่นอนค่ะ ระหว่างนี้ยังคุ้มครองชีวิตสูงสุด 417,926 บาทด้วยค่ะ");
    expect(lines[3].voice).toBe("ที่ชอบที่สุดคือ มีโบนัสตามดัชนีโลก ถ้าดัชนีโตเฉลี่ยปีละ 3% รับโบนัสสิ้นปีที่ 10 ประมาณ 37,143 บาท และตอนครบสัญญาอีกประมาณ 140,608 บาท รวมรับทั้งหมดประมาณ 585,666 บาท ส่วนโบนัสนี้ไม่การันตีนะคะ");
    expect(lines[4].voice).toBe("สนใจ ทักมาคุยกันได้เลยนะคะ ยินดีช่วยดูแผนให้ค่ะ");
    expect(quoteVideoScript(f, "", "M")[3].voice).toContain("นะครับ");
    expect(sceneMotion(f, "index")).toEqual({ sweeps: 2, spread: true });
    expect(pageCaption(f)).toContain("Global Savings 15/8");
    expect(pageCaption(f)).toContain("ไม่การันตี");
  });

  it("follows the picked index: an example above 0%, the full guarantee at 0% and below", () => {
    for (const rate of GS_RATES) {
      const f = quoteVideoFacts({ ...PAGE, rate })!;
      const index = quoteVideoScript(f, "").find((l) => l.key === "index")!.voice;
      if (rate > 0) {
        expect(index).toContain(`ถ้าดัชนีโตเฉลี่ยปีละ ${rate}%`);
        expect(index).toContain("ประมาณ");
        expect(index).toContain("ไม่การันตี");
      } else {
        expect(index).toContain("ก็ยังได้เงินการันตี 407,916 บาทเต็มจำนวน");
        expect(index).toContain(rate < 0 ? "ติดลบ" : "ไม่โตเลย");
        expect(f.gsaving!.bonus10 + f.gsaving!.bonus15).toBe(0);
      }
      // the bonus is never said as certain, at any length
      for (const length of LENGTHS) {
        for (const l of quoteVideoScript(f, "สมชาย", "F", length)) {
          expect(l.voice).not.toMatch(NEVER);
          expect(l.voice).not.toMatch(/โบนัส\S*?(?<!ไม่)(ได้)?แน่นอน/);
        }
      }
    }
  });

  it("makes a 15-second clip of three scenes", () => {
    const short = quoteVideoScript(quoteVideoFacts(PAGE)!, "สมชาย", "F", "short");
    expect(short.map((l) => l.key)).toEqual(["lead", "price", "contact"]);
    expect(short[0].voice).toBe("ออมเพียง 8 ปี รับเงินการันตีรวม 407,916 บาท แถมมีโบนัสตามดัชนีโลกด้วยค่ะ");
    expect(short[1].voice).toBe("ออมแค่วันละ 137 บาท เพียง 8 ปี แถมลดหย่อนภาษีได้ค่ะ");
  });

  it("refuses an age, a premium or a return the page does not allow", () => {
    expect(checkedGsaving({ ...PAGE, age: 76 })).toMatch(/0–75/);
    expect(checkedGsaving({ ...PAGE, premium: 19_999 })).toMatch(/20,000/);
    expect(checkedGsaving({ ...PAGE, rate: 6 })).toMatch(/ดัชนี/);
    expect(checkedGsaving({ ...PAGE, rate: 2.5 })).toMatch(/ดัชนี/);
    // from 71 the sum must reach 200,000
    expect(checkedGsaving({ ...PAGE, age: 72, premium: 100_000 })).toMatch(/200,000/);
    expect(checkedGsaving(PAGE)).toEqual(PAGE);
  });

  it("takes a yearly budget as the premium, and no monthly one", () => {
    const yearly = resolveBudget(PAGE, { baht: 60_000, per: "year" });
    expect(typeof yearly !== "string" && yearly.product === "GSAVING" && yearly.premium).toBe(60_000);
    expect(typeof yearly !== "string" && yearly.product === "GSAVING" && yearly.rate).toBe(3);
    expect(resolveBudget(PAGE, { baht: 10_000, per: "year" })).toMatch(/ยังไม่พอ/);
    // paid once a year only (owner, 2026-12-20): refused from a tab left open from before, on both plans
    expect(resolveBudget(PAGE, { baht: 5_000, per: "month" })).toBe(GS_YEARLY_ONLY);
    expect(resolveBudget(PAGE25, { baht: 5_000, per: "month" })).toBe(GS_YEARLY_ONLY);
  });

  it("opens the Studio form from the /global-saving shortcut", () => {
    const href = videoStartHref({ product: "GSAVING", age: 35, premium: 50_000 });
    const q = Object.fromEntries(new URL(href, "https://x").searchParams);
    expect(videoStartFrom(q)).toEqual({ product: "GSAVING", age: 35, premium: 50_000 });
    // a premium is read only for this plan
    expect(videoStartFrom({ product: "PLB", premium: "50000" })).toEqual({ product: "PLB" });
  });

  it("sets −1%, +3% and +5% side by side in the classic clip's table, whatever index was picked (ก ก)", () => {
    for (const rate of [-1, 3, 5]) {
      const g = gsavingVideoFacts({ ...PAGE, rate })!.gsaving!;
      expect(g.rows).toHaveLength(15);
      expect(g.totals.map(Math.round)).toEqual([407_916, 585_666, 747_726]);
      // the bonus only in the years it is paid, one figure a return
      expect(g.rows.filter((r) => r.bonus).map((r) => [r.year, r.bonus!.map(Math.round)])).toEqual([[10, [0, 37_143, 67_921]], [15, [0, 140_608, 271_890]]]);
      expect(g.rows[7].premium).toBe(50_000);
      expect(g.rows[8].premium).toBe(0);
      expect(Math.round(g.rows[14].payback)).toBe(400_909);
    }
    expect(GS_VIDEO_COLUMNS.reduce((w, c) => w + c.width, 0)).toBe(TABLE.w);
  });

  it("walks the table down to everything received when the voice says ครบ", () => {
    const f = quoteVideoFacts(PAGE)!;
    const cover = quoteVideoScript(f, "").find((l) => l.key === "cover")!;
    const { height } = gsTableImage(f);
    const { plan, notes } = gsTablePlan(f, cover.voice, 12, TABLE);
    expect(notes).toEqual([]);
    expect(plan.moves).toHaveLength(1);
    expect(plan.moves[0].to).toBe(height - TABLE.h);
    expect(plan.moves[0].at).toBeGreaterThan(1);
    expect(plan.moves[0].at).toBeLessThan(12);
  });

  it("tells the longer clips with Global Savings' facts only", () => {
    const f = quoteVideoFacts(PAGE)!;
    const max = quoteVideoScript(f, "", "F", "max");
    expect(max.map((l) => l.key)).toEqual(["lead", "story", "price", "cover", "index", "versus", "steps", "contact"]);
    expect(extraVoice("versus", f, {})).toBe("ออม 8 ปี รวม 400,000 บาท แผนนี้รับคืนการันตี 407,916 บาท ระหว่างนั้นยังคุ้มครองชีวิต และมีโอกาสได้โบนัสตามดัชนีโลกอีกค่ะ");
    expect(extraOf(f, {}).versus.note).toContain("ไม่การันตี");
    for (const q of productQas("GSAVING")) expect(`${q.q} ${q.a}`).not.toMatch(NEVER);
    // every fixed line for a brief passes the same checks a written one must
    for (const g of [f, quoteVideoFacts({ ...PAGE, rate: -1, age: 60, sex: "F" })!, quoteVideoFacts({ ...PAGE, premium: 1_000_000 })!]) {
      for (const s of storiesFor(g)) {
        for (const hook of WRITTEN_HOOKS) {
          const w = fallbackLines(g, { hook, story: s.key });
          expect(writtenProblems(w, g, { loop: false, story: true })).toEqual({});
          expect(writtenProblems(w, g, { loop: true, story: true })).toEqual({});
        }
      }
    }
    // a written line may not promise the bonus, nor say a figure the quote does not
    expect(lineProblem("โบนัสได้แน่นอน", f, 150)).toMatch(/โบนัส/);
    expect(lineProblem("มีโบนัสตามดัชนีโลก แต่โบนัสไม่แน่นอน", f, 150)).toBeNull();
    expect(lineProblem("รับคืนรวม 500,000 บาท", f, 150)).toMatch(/500,000/);
    expect(lineProblem("ออมวันละ 137 บาท แค่ 8 ปี รับคืนรวม 407,916 บาท", f, 150)).toBeNull();
  });
});

/** the 25/5 page's own example (owner, 2026-11-16): a man of 40 saving 99,500 a year, the printed illustration's quote */
const PAGE25: GsVideoInput = { product: "GSAVING", plan: "25/5", age: 40, sex: "M", premium: 99_500, rate: 3 };

describe("Global Savings 25/5 in the same clip", () => {
  it("states the 25/5 page's own figures, the printed illustration's", () => {
    const f = gsavingVideoFacts(PAGE25)!;
    const g = f.gsaving!;
    const page = quoteGlobalSaving255({ basis: "premium", amount: 99_500, age: 40 });
    expect(f.planLine).toBe("Global Savings 25/5");
    expect(g).toMatchObject({ plan: "25/5", premium: 99_500, sa: 100_000, perDay: "273", payYears: 5, term: 25, paid: 497_500, maturityPct: 501, bonusYears: [10, 15, 20, 25] });
    expect([g.payback, g.maturity, g.guaranteed, g.deathMax]).toEqual([1_000, 501_000, 525_000, 535_000]);
    expect([g.bonus10, g.bonus15, g.bonusAll, g.total]).toEqual([7_699.42, 342_817.37, 429_640.19, 954_640.19]);
    expect(g.total).toBe(page.scenarios[2].total);
    expect(g.bars.map((b) => [b.rate, b.on])).toEqual([[-1, false], [0, false], [1, false], [2, false], [3, true], [4, false], [5, false]]);
    expect(g.bars[0].total).toBe(525_000);
    expect(f.cover.map((r) => r.label)).toEqual(["เงินคืน 1% ของทุน ทุกปี (ปีที่ 1–24)", "ครบสัญญา ปีที่ 25 รับ 501% ของทุน", "รวมเงินการันตี"]);
    expect(f.pills[0]).toBe("เท่าเดิมทุกปี จ่ายแค่ 5 ปี");
    expect([f.coverToAge, f.payYears, f.lastPayAge]).toEqual([65, 5, 44]);
  });

  it("speaks 15/8's lines with this plan's years, and all four bonuses", () => {
    const f = quoteVideoFacts(PAGE25)!;
    const lines = quoteVideoScript(f, "");
    expect(lines.map((l) => l.key)).toEqual(["lead", "price", "cover", "index", "contact"]);
    expect(lines[0].voice).toBe("สวัสดีค่ะ ขอเล่าแผนออมนี้ให้ฟังสั้นๆ นะคะ คุณผู้ชายอายุ 40 ปี ออมเพียง 5 ปี รับเงินการันตีรวม 525,000 บาท แถมมีโบนัสตามดัชนีโลกด้วยค่ะ");
    expect(lines[1].voice).toBe("ออมแค่วันละ 273 บาท หรือปีละ 99,500 บาท ออมเพียง 5 ปีก็ครบ ยอดออมเท่าเดิมทุกปี แล้วยังนำไปลดหย่อนภาษีได้ด้วยค่ะ");
    expect(lines[2].voice).toBe("ระหว่างทางรับเงินคืน 1% ของทุนทุกปี ครบ 25 ปี ตอนอายุ 65 รับอีก 501,000 บาท รวมเงินการันตี 525,000 บาท ได้แน่นอนค่ะ ระหว่างนี้ยังคุ้มครองชีวิตสูงสุด 535,000 บาทด้วยค่ะ");
    expect(lines[3].voice).toBe("ที่ชอบที่สุดคือ มีโบนัสตามดัชนีโลก ถ้าดัชนีโตเฉลี่ยปีละ 3% รับโบนัสสิ้นปีที่ 10 15 และ 20 รวมประมาณ 86,823 บาท และตอนครบสัญญาอีกประมาณ 342,817 บาท รวมรับทั้งหมดประมาณ 954,640 บาท ส่วนโบนัสนี้ไม่การันตีนะคะ");
    expect(pageCaption(f)).toContain("Global Savings 25/5 ออม 5 ปี รับเงินการันตีรวม 525,000 บาท");
    const short = quoteVideoScript(f, "", "F", "short");
    expect(short[1].voice).toBe("ออมแค่วันละ 273 บาท เพียง 5 ปี แถมลดหย่อนภาษีได้ค่ะ");
  });

  it("never says the bonus as certain, at any index or length", () => {
    for (const rate of GS_RATES) {
      const f = quoteVideoFacts({ ...PAGE25, rate })!;
      const index = quoteVideoScript(f, "").find((l) => l.key === "index")!.voice;
      if (rate > 0) expect(index).toContain("ไม่การันตี");
      else {
        expect(index).toContain("ก็ยังได้เงินการันตี 525,000 บาทเต็มจำนวน");
        expect(f.gsaving!.bonusAll).toBe(0);
      }
      for (const length of LENGTHS) {
        for (const l of quoteVideoScript(f, "สมชาย", "F", length)) {
          expect(l.voice).not.toMatch(NEVER);
          expect(l.voice).not.toMatch(/โบนัส\S*?(?<!ไม่)(ได้)?แน่นอน/);
          // nothing of 15/8's is left in a 25/5 clip
          expect(l.voice).not.toMatch(/8 ปี|15 ปี|801/);
        }
      }
    }
  });

  it("checks the 25/5 page's own limits and keeps the plan on the input", () => {
    expect(checkedGsaving(PAGE25)).toEqual(PAGE25);
    expect(checkedGsaving({ ...PAGE25, age: 76 })).toMatch(/0–75/);
    expect(checkedGsaving({ ...PAGE25, premium: 19_999 })).toMatch(/20,000/);
    // from 71 the sum must reach 200,000
    expect(checkedGsaving({ ...PAGE25, age: 72, premium: 100_000 })).toMatch(/200,000/);
    const budget = resolveBudget(PAGE25, { baht: 120_000, per: "year" });
    if (typeof budget === "string") throw new Error(budget);
    expect(budget).toMatchObject({ product: "GSAVING", plan: "25/5", premium: 120_000 });
    // 15/8's input never carries a plan, so a clip made before 25/5 reads as it did
    expect(checkedGsaving(PAGE)).not.toHaveProperty("plan");
  });

  it("opens the Studio form on 25/5 from its page's shortcut", () => {
    const href = videoStartHref({ product: "GSAVING", gsPlan: "25/5", age: 40, premium: 99_500 });
    expect(href).toContain("gs=25-5");
    const q = Object.fromEntries(new URL(href, "https://x").searchParams);
    expect(videoStartFrom(q)).toEqual({ product: "GSAVING", gsPlan: "25/5", age: 40, premium: 99_500 });
    // only this product reads it, and only this value
    expect(videoStartFrom({ product: "PLB", gs: "25-5" })).toEqual({ product: "PLB" });
    expect(videoStartFrom({ product: "GSAVING", gs: "x" })).toEqual({ product: "GSAVING" });
  });

  it("sets its 25 years and four bonus years in the classic clip's table, and walks down to the end", () => {
    const f = quoteVideoFacts(PAGE25)!;
    const g = f.gsaving!;
    expect(g.rows).toHaveLength(25);
    expect(g.totals.map((t) => t.toFixed(2))).toEqual(["525000.00", "954640.19", "1446371.34"]);
    expect(g.rows.filter((r) => r.bonus).map((r) => [r.year, r.bonus])).toEqual([
      [10, [0, 7_699.42, 14_079.39]], [15, [0, 24_982.97, 48_309]], [20, [0, 54_140.43, 111_039.63]], [25, [0, 342_817.37, 747_943.32]],
    ]);
    expect([g.rows[4].premium, g.rows[5].premium, g.rows[24].payback]).toEqual([99_500, 0, 501_000]);
    const cover = quoteVideoScript(f, "").find((l) => l.key === "cover")!;
    const { height } = gsTableImage(f);
    const { plan } = gsTablePlan(f, cover.voice, 12, TABLE);
    expect(plan.moves).toHaveLength(1);
    expect(plan.moves[0].to).toBe(height - TABLE.h);
  });

  it("tells the longer clips, the fixed lines and the answers with 25/5's own facts", () => {
    const f = quoteVideoFacts(PAGE25)!;
    expect(extraVoice("versus", f, {})).toContain("ออม 5 ปี รวม 497,500 บาท แผนนี้รับคืนการันตี 525,000 บาท");
    const answers = productQas("GSAVING", undefined, f.gsaving).map((q) => q.a).join("\n");
    expect(answers).toContain("เงินครบสัญญา 501% ของทุน");
    expect(answers).toContain("จ่าย 4 ครั้งค่ะ สิ้นปีที่ 10 15 20 กับตอนครบสัญญาปีที่ 25");
    expect(answers).toContain("ออม 5 ปีค่ะ ครบสัญญาปีที่ 25");
    // 15/8's answers are what they were
    expect(productQas("GSAVING").map((q) => q.a).join("\n")).toContain("จ่าย 2 ครั้งค่ะ สิ้นปีที่ 10 กับตอนครบสัญญาปีที่ 15");
    for (const g of [f, quoteVideoFacts({ ...PAGE25, rate: -1, age: 60, sex: "F" })!, quoteVideoFacts({ ...PAGE25, premium: 1_000_000 })!]) {
      for (const s of storiesFor(g)) {
        for (const hook of WRITTEN_HOOKS) {
          const w = fallbackLines(g, { hook, story: s.key });
          expect(`${w.hook} ${w.headline.join(" ")} ${(w.points ?? []).join(" ")}`).not.toMatch(/8 ปี|15 ปี/);
          expect(writtenProblems(w, g, { loop: false, story: true })).toEqual({});
          expect(writtenProblems(w, g, { loop: true, story: true })).toEqual({});
        }
      }
    }
    expect(lineProblem("ออมวันละ 273 บาท แค่ 5 ปี รับคืนรวม 525,000 บาท", f, 150)).toBeNull();
  });
});
