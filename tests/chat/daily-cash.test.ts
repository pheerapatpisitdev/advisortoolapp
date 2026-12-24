import { beforeEach, describe, expect, it, vi } from "vitest";

/** ค่าชดเชยรายวัน stays on every iHealthy Ultra quote until the customer says they do not want it (owner, 2026-12-24) */
const chat = vi.fn(async () => ({ text: "{}", model: "test" }) as unknown);
vi.mock("@/lib/ai/client", async () => ({ parseJsonReply: (await import("@/lib/ai/json-reply")).parseJsonReply, chat, BudgetExceeded: class extends Error {}, TurnTimeout: class extends Error {} }));
vi.mock("@/lib/assistant/shadow", () => ({ askShadow: () => undefined, recordShadow: async () => {} }));

const { dailyCashSaid } = await import("@/lib/daily-cash-said");
const { answerHealth } = await import("@/lib/assistant/ihealthy/answer");
const { answerHealthEn } = await import("@/lib/assistant/ihealthy-en/answer");
const { iHealthyCard } = await import("@/lib/ihealthy-card");
type Slots = Parameters<typeof answerHealth>[1];

const known = (more: object = {}): Slots => ({ product: "ihealthy", intent: "quote", age: 35, sex: "F", plan: "BRONZE", ...more });
const says = (content: string) => [{ role: "user" as const, content }];
const textOf = (a: { messages: { text: string }[] }) => a.messages.map((m) => m.text).join("\n");
beforeEach(() => chat.mockClear());

describe("what the customer said about the daily cash", () => {
  it.each(["ไม่เอาค่าชดเชย", "ไม่เอาชดเชยรายวันครับ", "ตัดค่าชดเชยออก", "ตัดชดเชยได้ไหม", "ไม่ต้องการค่าชดเชยรายวัน", "เอาค่าชดเชยออกให้หน่อย", "ค่าชดเชยไม่เอา",
    "ขอเบี้ยแบบไม่มีค่าชดเชย", "ไม่รวมค่าชดเชยเท่าไหร่", "ไม่ใส่ MEB", "without the daily cash", "I don't want the hospital cash"])("takes it off: %s", (t) => expect(dailyCashSaid(t)).toBe(false));
  it.each(["ใส่ค่าชดเชยด้วย", "เอาค่าชดเชยกลับมา", "เพิ่มค่าชดเชยรายวัน", "add the daily cash back"])("puts it back: %s", (t) => expect(dailyCashSaid(t)).toBe(true));
  // the owner's rule: "อย่างเดียว" is not a no to the daily cash
  it.each(["ขอเบี้ย iHealthy Ultra อย่างเดียว", "ค่าชดเชยรายวันคืออะไร", "ทำไมไม่รวมค่าชดเชย", "ไม่รวมค่าชดเชยใช่ไหม", "มีค่าชดเชยไหม", "ชดเชยวันละเท่าไหร่", "ไม่เอาแผนนี้",
    "เพิ่มค่าชดเชยเป็นวันละ 2,000", "ตัดชดเชยรายสัปดาห์", "what is the daily cash?", "ไม่เอาครับ"])("says nothing of it: %s", (t) => expect(dailyCashSaid(t)).toBeUndefined());
});

describe("the customers' bot", () => {
  it("keeps it on when only iHealthy Ultra is asked for", async () => {
    const a = await answerHealth(says("ขอเบี้ย iHealthy Ultra อย่างเดียว แผน Bronze"), known({ plan: undefined }));
    expect(textOf(a)).toContain("23,910");
    expect(textOf(a)).toContain("ค่าชดเชยรายวัน 1,000 บาท");
  });
  it("prices the plan on the table again without it, and remembers", async () => {
    const a = await answerHealth(says("ไม่เอาค่าชดเชยครับ"), known());
    expect(chat).not.toHaveBeenCalled();
    expect(textOf(a)).toContain("ไม่รวมค่าชดเชยรายวัน");
    expect(textOf(a)).toContain("22,610");
    expect(textOf(a)).not.toContain("23,910");
    expect(a.slots.noDailyCash).toBe(true);
    const next = await answerHealth(says("แผน Silver"), a.slots);
    expect(textOf(next)).toContain("34,510");
  });
  it("sends the picture and the PDF of the same quote", async () => {
    const m = (await answerHealth(says("ตัดค่าชดเชยออก"), known())).messages[0];
    const card = iHealthyCard(new URL(m.card!, "https://x").searchParams);
    expect(card.premiumRows.find((r) => r.label === "รายปี")!.cells.map((c) => c.text)).toContain("22,610");
    expect(new URL(m.pdfPath!, "https://x").searchParams.get("r")).toBe("");
  });
  it("lists the plans without it when none is chosen, in one message with who it is for", async () => {
    const a = await answerHealth(says("หญิง 35 ไม่เอาชดเชย"), null);
    expect(textOf(a)).toContain("Bronze 22,610");
    expect(textOf(a)).toContain("Silver 34,510");
    expect(textOf(a)).toContain("แล้ว ไม่รวมค่าชดเชยรายวัน");
  });
  it("asks who it is for, and does not forget", async () => {
    const a = await answerHealth(says("ไม่เอาค่าชดเชย"), null);
    expect(textOf(a)).toMatch(/อายุ/);
    expect(a.slots.noDailyCash).toBe(true);
  });
  it("puts it back when asked", async () => {
    const a = await answerHealth(says("ใส่ค่าชดเชยกลับมา"), known({ noDailyCash: true }));
    expect(textOf(a)).toContain("23,910");
    expect(a.slots.noDailyCash).toBeUndefined();
  });
  it("answers a question asked beside it, and still remembers", async () => {
    const a = await answerHealth(says("ไม่เอาค่าชดเชย รอคอยกี่วัน"), known());
    expect(textOf(a)).toContain("120 วัน");
    expect(a.slots.noDailyCash).toBe(true);
  });
  it("does the same in English", async () => {
    const a = await answerHealthEn(says("I don't want the daily cash"), known({ lang: "en" }));
    expect(textOf(a)).toContain("22,610");
    expect(textOf(a)).toContain("without the daily cash");
  });
});
