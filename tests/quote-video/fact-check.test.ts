import { beforeEach, describe, expect, it, vi } from "vitest";

// the model's replies, in turn; an Error or nothing left = the model is down
const replies: (string | Error)[] = [];
const prompts: string[] = [];
vi.mock("@/lib/ai/client", () => ({
  chat: vi.fn(async (o: { messages: { content: string }[] }) => {
    prompts.push(o.messages[0].content);
    const r = replies.shift();
    if (r instanceof Error || r === undefined) throw r ?? new Error("no reply");
    return { text: r, model: "small-test" };
  }),
}));

import { fallbackLines, type WrittenLines } from "@/lib/quote-video/brief";
import { checked } from "@/lib/quote-video/check-input";
import { checkWritten, unsupported } from "@/lib/quote-video/fact-check";
import { quoteVideoFacts, quoteVideoScript, type QuoteVideoFacts } from "@/lib/quote-video/script";

const TODAY = new Date("2026-12-17T12:00:00+07:00");
/** the 14 plans of the form, as the samples make them */
const PLANS: Record<string, Record<string, unknown>> = {
  lp: { product: "LIFEPROTECT", variant: "WLF19H", age: 35, sex: "M", sumAssured: 1_000_000 },
  ishield: { product: "ISHIELD", variant: "WLCI10", age: 35, sex: "M", sumAssured: 1_000_000 },
  ihealthy: { product: "IHEALTHY", age: 35, sex: "M", plan: "GOLD", compare: [] },
  pension: { product: "PENSION", age: 35, sex: "M", annuityAge: 60, pay: "untilAnnuity", sumAssured: 0, monthly: 10_000 },
  legacy: { product: "LEGACY", age: 30, sex: "F", tier: 1 },
  plb: { product: "PLB", age: 35, sex: "M", variant: "PLB12", sumAssured: 1_000_000 },
  gsaving: { product: "GSAVING", age: 35, sex: "M", premium: 50_000, rate: 3 },
  twelvepl: { product: "TWELVEPL", age: 35, sex: "F", sumAssured: 1_000_000, dividend: 2 },
  easyprotect: { product: "EASYPROTECT", age: 35, sex: "M", sumAssured: 1_000_000 },
  lifetreasure: { product: "LIFETREASURE", variant: "H99F12A", age: 45, sex: "M", sumAssured: 10_000_000 },
  ci123: { product: "CI123", age: 35, sex: "M", sumAssured: 1_000_000 },
  cancer: { product: "CANCER", age: 40, sex: "M", sumAssured: 500_000 },
  pa: { product: "PA", plan: "PAP02", cls: 1 },
  group: { product: "GROUP", kind: "health", groups: [{ biz: "biz1", plan: 3, rider: 3, count: 20 }] },
};
function factsOf(name: string): QuoteVideoFacts {
  const input = checked({ ...PLANS[name], style: "classic", size: "portrait", length: "max", narrator: "F", brief: { hook: "auto" } } as never);
  if (typeof input === "string") throw new Error(`${name}: ${input}`);
  const f = quoteVideoFacts(input, TODAY);
  if (!f) throw new Error(`${name}: no facts`);
  return f;
}
/** plans that pay no medical bill and name no illness: a line about illness is not theirs */
const NO_ILLNESS = ["lp", "pension", "plb", "gsaving", "twelvepl", "easyprotect", "lifetreasure"];
const ILLNESS = ["ishield", "ihealthy", "legacy", "ci123", "cancer", "group"];
const SICK = "ถ้าวันหนึ่งป่วยหนักต้องนอนโรงพยาบาล แผนนี้ช่วยจ่ายค่ารักษาให้ค่ะ";

beforeEach(() => { replies.length = 0; prompts.length = 0; });

describe("the written lines are checked against the plan before a clip is made (owner, 2026-12-18)", () => {
  it.each(NO_ILLNESS)("%s: a line about illness is caught by the rules alone", (name) => {
    expect(unsupported(SICK, factsOf(name))).toMatch(/เจ็บป่วย|ค่ารักษา/);
  });

  it.each(ILLNESS)("%s: illness is the plan's own, so the rules let it through", (name) => {
    expect(unsupported(SICK, factsOf(name))).toBeNull();
  });

  it("PA: an accident line is its own, an illness line is not", () => {
    const f = factsOf("pa");
    expect(unsupported("อุบัติเหตุเกิดได้ทุกที่ค่ะ", f)).toBeNull();
    expect(unsupported(SICK, f)).not.toBeNull();
  });

  it.each(Object.keys(PLANS))("%s: the plan's own fixed lines pass the rules", (name) => {
    const f = factsOf(name);
    const w = fallbackLines(f, { hook: "question" });
    for (const t of [w.hook, ...w.headline, w.close ?? "", w.story ?? "", ...(w.points ?? [])]) expect(unsupported(t, f), t).toBeNull();
  });

  it("Life Protect told it covers illness: the model down, the rules put the fixed lines back", async () => {
    const f = factsOf("lp");
    const fixed = fallbackLines(f, { hook: "question" });
    const w: WrittenLines = { ...fixed, kind: "question", hook: SICK, headline: ["ป่วยเมื่อไหร่", "แผนนี้จ่ายให้"], story: "เรื่องของคุณสมชาย ที่ป่วยแล้วได้ค่ารักษาจากแผนนี้ค่ะ" };
    replies.push(new Error("down"));
    const c = await checkWritten(f, w, quoteVideoScript(f, "", "F", "max", {}), { hook: "question" });
    expect(c.ran).toBe(false);
    expect(c.caught.map((x) => x.id)).toEqual(expect.arrayContaining(["hook", "headline0", "story"]));
    expect(c.lines.hook).toBe(fixed.hook);
    expect(c.lines.headline).toEqual(fixed.headline);
    expect(c.lines.story).toBe(fixed.story);
  });

  it("what the model catches is put back too, and a plan scene it flags is only reported", async () => {
    const f = factsOf("lp");
    const fixed = fallbackLines(f, { hook: "question" });
    const w: WrittenLines = { ...fixed, kind: "question", close: "แผนนี้คืนเงินให้ทุกปีด้วยนะคะ" };
    replies.push(JSON.stringify({ bad: [{ id: "close", why: "แผนนี้ไม่มีเงินคืนรายปี" }, { id: "scene:price", why: "ตัวอย่าง" }, { id: "nope", why: "x" }] }));
    const c = await checkWritten(f, w, quoteVideoScript(f, "", "F", "max", {}), { hook: "question" });
    expect(c.ran).toBe(true);
    expect(c.lines.close).toBe(fixed.close);
    expect(c.caught.find((x) => x.id === "scene:price")?.fixed).toBe(false);
    expect(c.caught.some((x) => x.id === "nope")).toBe(false);
    // the model is given the plan's own facts and every line of the clip
    expect(prompts[0]).toContain("ข้อมูลของแผนนี้");
    expect(prompts[0]).toContain("close: แผนนี้คืนเงินให้ทุกปีด้วยนะคะ");
  });

  it("lines that pass are kept as written", async () => {
    const f = factsOf("ishield");
    const w: WrittenLines = { ...fallbackLines(f, { hook: "question" }), kind: "question", hook: "ถ้าวันหนึ่งหมอบอกว่าเป็นโรคร้ายแรง จะเอาเงินที่ไหนรักษาคะ" };
    replies.push(JSON.stringify({ bad: [] }));
    const c = await checkWritten(f, w, quoteVideoScript(f, "", "F", "max", {}), { hook: "question" });
    expect(c.caught).toEqual([]);
    expect(c.lines).toBe(w);
  });

  it("no clip has the customer-question scene any more", () => {
    for (const name of Object.keys(PLANS)) {
      const f = factsOf(name);
      for (const length of ["long", "max"] as const) expect(quoteVideoScript(f, "", "F", length, {}).map((s) => s.key), name).not.toContain("qa");
    }
  });
});
