import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatOptions } from "@/lib/ai/client";

/**
 * The library's answers carry no premium of the model's own (2026-12-24): asked "แพงไป มีถูกกว่านี้ไหม"
 * it told of a health plan at 24,960 a year that the tables price at 20,510.
 */
let word: (o: ChatOptions) => string = () => "ยินดีครับ";
const chat = vi.fn(async (o: ChatOptions) => ({ text: word(o), model: "stub-model", provider: "stub", inputTokens: 0, outputTokens: 0, costThb: 0 }));
vi.mock("@/lib/ai/client", async () => ({ ...(await vi.importActual<typeof import("@/lib/ai/client")>("@/lib/ai/client")), chat }));
vi.mock("@/lib/copilot/knowledge", () => ({ assembleKnowledge: async () => "## iHealthy Ultra\n- แผน Bronze วงเงิน 10,000,000 บาทต่อปี\n- ความรับผิดส่วนแรก 30,000 บาทต่อปี" }));

const { ASK_TO_PRICE, answerFromLibrary, withoutOwnFigures } = await import("@/lib/copilot/library");
const { answerAny } = await import("@/lib/assistant/dispatch");

const WRONG = "ถ้าเน้นเบี้ยประหยัด แนะนำแผน Smart ครับ หญิงอายุ 35 ปี เบี้ยอยู่ที่ประมาณ 24,960 บาทต่อปีครับ\n\nหรือเลือกแบบมีความรับผิดส่วนแรก 30,000 บาทต่อปีได้ครับ\n\nสนใจให้แอดมินคำนวณให้ดูไหมครับ";

beforeEach(() => { chat.mockClear(); word = () => "ยินดีครับ"; });

describe("a premium in a library answer", () => {
  it.each(["line", "facebook", "web"] as const)("is asked for, not made up (%s)", async (channel) => {
    word = () => WRONG;
    const text = await answerFromLibrary([], "แพงไปอะ มีถูกกว่านี้ไหม", channel);
    expect(text).toBe(ASK_TO_PRICE);
  });

  it("loses its line alone when the rest stands without it", () => {
    const text = "แผน Bronze วงเงิน 10,000,000 บาทต่อปีครับ\nเบี้ยประมาณ 22,000 บาทต่อปี";
    expect(withoutOwnFigures(text, "วงเงิน 10,000,000")).toBe(`แผน Bronze วงเงิน 10,000,000 บาทต่อปีครับ\n\n${ASK_TO_PRICE}`);
  });

  it("copied from the library, or already said in the chat, is left as it was written", async () => {
    word = () => "แผน Bronze วงเงิน 10,000,000 บาทต่อปีครับ";
    expect(await answerFromLibrary([], "Bronze วงเงินเท่าไหร่", "line")).toBe("แผน Bronze วงเงิน 10,000,000 บาทต่อปีครับ");
    word = () => "เบี้ย 35,810 บาทต่อปีที่คุยกันเป็นของแผน Silver ครับ";
    expect(await answerFromLibrary([{ role: "assistant", content: "iHealthy Ultra Silver หญิง 35 ปีละ 35,810 บาท" }], "อันนี้แผนอะไร", "line")).toContain("35,810");
  });

  it("an answer about rules is untouched", () => {
    const text = "รอ 30 วันสำหรับเจ็บป่วยทั่วไป และ 120 วันสำหรับ 8 กลุ่มโรคครับ\nรับถึงอายุ 75 ปี";
    expect(withoutOwnFigures(text, "")).toBe(text);
  });
});

describe("the question it asks instead", () => {
  it("is answered from the calculators", async () => {
    word = () => WRONG;
    const first = await answerAny([{ role: "user", content: "แพงไปอะ มีถูกกว่านี้ไหม" }], null, "line");
    expect(first.messages.map((m) => m.text).join("\n")).not.toContain("24,960");
    word = (o) => (o.task === "route_health" ? '{"intent":"quote","age":35,"sex":"F"}' : WRONG);
    const next = await answerAny([{ role: "user", content: "แพงไปอะ มีถูกกว่านี้ไหม" }, { role: "assistant", content: first.messages[0].text }, { role: "user", content: "ประกันสุขภาพ หญิง 35" }], first.slots, "line");
    const said = JSON.stringify(next.messages);
    expect(said).toContain("Bronze 23,910 บาท");
    expect(said).not.toContain("24,960");
  });
});
