import { describe, expect, it, vi } from "vitest";

const NOTE = "ผ่อนได้กี่งวดคำตอบของเจ้าของ";
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({ from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: [{ question: "q", answer: NOTE }], error: null }) }) }) }) }),
}));
const { assembleKnowledge } = await import("@/lib/copilot/knowledge");
const { CHECK_FIRST, CHECK_FIRST_EN, fromSource, sourceOn, withSources } = await import("@/lib/bots/sources");
const { talkKnowledge } = await import("@/lib/line/talk-knowledge");
const { topicAnswer } = await import("@/lib/assistant/ihealthy-en/topics");
const { healthFactsFor } = await import("@/lib/assistant/ihealthy/prompts");

const Q = "DCI คุ้มครองโรคอะไรบ้าง ไข้หวัดนอนโรงพยาบาล life protect ลดหย่อนภาษี";
const closedLine = "ตอนนี้ระบบไม่มีข้อมูลเรื่องเหล่านี้";

describe("the library with a set closed", () => {
  const cases = [
    ["notes", NOTE], ["lifeprotect-qa", "(เอกสารของบริษัท)"],
    ["health", "## เงื่อนไขและการเคลมประกันสุขภาพ"], ["diseases", "## รายชื่อโรค"],
  ] as const;
  for (const [key, mark] of cases) {
    it(`leaves ${key} out, and says so`, async () => {
      const open = await assembleKnowledge(Q, { agent: true });
      expect(open).toContain(mark);
      expect(open).not.toContain(closedLine);
      const shut = await withSources([key], () => assembleKnowledge(Q, { agent: true }));
      expect(shut).not.toContain(mark);
      expect(shut).toContain(closedLine);
      // the rules are never closed
      expect(shut).toContain("(รหัส LIFEPROTECT)");
    });
  }

  it("leaves the standard answers and the handbook out", async () => {
    const q = "ลดหย่อนภาษีได้ไหม เด็กทำทุนได้เท่าไหร่ ตรวจสุขภาพเมื่อไหร่ พระภิกษุ";
    const open = await assembleKnowledge(q, { agent: true });
    for (const key of ["standard", "handbook"] as const) {
      const shut = await withSources([key], () => assembleKnowledge(q, { agent: true }));
      expect(shut.length).toBeLessThan(open.length);
    }
  });

  it("reaches the LINE assistant's own additions", async () => {
    const text = async () => (await talkKnowledge("ค่าห้องเท่าไหร่", ["IHEALTHY"])).map((l) => l.under).join("\n");
    expect(await text()).toContain("ตารางผลประโยชน์ iHealthy Ultra");
    expect(await withSources(["health"], text)).not.toContain("ตารางผลประโยชน์ iHealthy Ultra");
  });
});

describe("a written answer whose set is closed", () => {
  it("becomes a promise to check, and only where there was an answer", async () => {
    expect(fromSource("standard", "q", "a")).toBe("a");
    await withSources(["standard"], async () => {
      expect(fromSource("standard", "q", "a")).toBe(CHECK_FIRST);
      expect(fromSource("standard", "q", "a", "en")).toBe(CHECK_FIRST_EN);
      expect(fromSource("standard", "q", undefined)).toBeUndefined();
      expect(fromSource("hospitals", "q", "a")).toBe("a");
    });
    expect(sourceOn("standard")).toBe(true);
  });

  it("does not mix two turns answered at once", async () => {
    const slow = withSources(["notes"], async () => { await new Promise((r) => setTimeout(r, 5)); return sourceOn("notes"); });
    const other = withSources([], async () => sourceOn("notes"));
    expect(await Promise.all([slow, other])).toEqual([false, true]);
  });

  it("holds the Expat bot's hospitals back and does not ask for a province", async () => {
    const topic = { key: "hospitals", segment: "Which hospitals can I use?" };
    expect(topicAnswer(topic, false)?.asksProvince).toBe(true);
    await withSources(["hospitals"], async () => {
      expect(topicAnswer(topic, false)).toEqual({ label: "Hospitals", text: CHECK_FIRST_EN });
    });
  });

  it("gives the health bot no benefits to read out", async () => {
    const open = healthFactsFor({} as never);
    const shut = await withSources(["health"], async () => healthFactsFor({} as never));
    expect(shut.length).toBeLessThan(open.length);
    expect(shut).toContain("ห้ามเดา");
  });
});
