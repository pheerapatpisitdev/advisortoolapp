import { describe, expect, it } from "vitest";
import { bangkokYesterday, budgetReachedText, byProvider, dailyCostText, providerOf } from "@/lib/ai/cost-alerts";
import { topUpText } from "@/lib/wallet/topup-alert";

describe("yesterday in Thailand", () => {
  it("is the Thai calendar day before, from 00:00 to 24:00 Bangkok time", () => {
    // 08:00 on 15 Dec in Bangkok
    const d = bangkokYesterday(new Date("2026-12-15T01:00:00Z"));
    expect(d.from.toISOString()).toBe("2026-12-13T17:00:00.000Z");
    expect(d.to.toISOString()).toBe("2026-12-14T17:00:00.000Z");
    expect(d.label).toContain("14");
  });

  it("is still the Thai day just after midnight UTC", () => {
    // 06:59 on 15 Dec in Bangkok, 23:59 on the 14th in UTC
    const d = bangkokYesterday(new Date("2026-12-14T23:59:00Z"));
    expect(d.from.toISOString()).toBe("2026-12-13T17:00:00.000Z");
  });
});

describe("which provider was paid", () => {
  const known = new Map([["claude-sonnet-5", "anthropic"], ["gemini-2.5-flash-tts", "google"]]);
  it("takes the model table's word first, then the name", () => {
    expect(providerOf("claude-sonnet-5", known)).toBe("anthropic");
    expect(providerOf("gemini-2.5-flash-tts", known)).toBe("google");
    expect(providerOf("gpt-image-2", known)).toBe("openai");
    expect(providerOf("gpt-6.1-terra", known)).toBe("openai");
    expect(providerOf("gemini-3.1-flash-image", known)).toBe("google");
    expect(providerOf("cloudrun", known)).toBe("cloudrun");
    expect(providerOf("meta-llama/llama-4:free", known)).toBe("openrouter");
  });

  it("adds each provider's lines, dearest first, and leaves reservations out", () => {
    const lines = byProvider([
      { model: "claude-sonnet-5", cost_thb: 10 },
      { model: "claude-haiku-5", cost_thb: "2.5" },
      { model: "gpt-image-2", cost_thb: 20 },
      { model: "reservation", cost_thb: 100 },
      { model: "cloudrun", cost_thb: 1 },
    ], known);
    expect(lines).toEqual([
      { provider: "openai", baht: 20, calls: 1 },
      { provider: "anthropic", baht: 12.5, calls: 2 },
      { provider: "cloudrun", baht: 1, calls: 1 },
    ]);
  });
});

describe("the morning message", () => {
  it("gives the day's total, a line per provider, the month so far and the budget", () => {
    const text = dailyCostText({
      label: "อา. 14 ธ.ค.",
      lines: [{ provider: "openai", baht: 20, calls: 3 }, { provider: "anthropic", baht: 12.5, calls: 40 }],
      monthTotal: 491.66,
      budget: { spent: 400, limit: 1000 },
    }).split("\n");
    expect(text[0]).toBe("📊 ค่า AI เมื่อวาน (อา. 14 ธ.ค.)");
    expect(text[1]).toBe("รวม ฿32.50 · 43 ครั้ง");
    expect(text).toContain("• OpenAI (GPT): ฿20.00 (3 ครั้ง)");
    expect(text).toContain("• Anthropic (Claude): ฿12.50 (40 ครั้ง)");
    expect(text).toContain("เดือนนี้ถึงตอนนี้ ฿491.66");
    expect(text).toContain("นับเข้างบ ฿400.00 จากงบ ฿1,000.00 (40%)");
    expect(text.at(-1)).toMatch(/\/admin\/ai$/);
  });

  it("says a quiet day plainly and leaves the budget out when none is set", () => {
    const text = dailyCostText({ label: "x", lines: [], monthTotal: 0, budget: null });
    expect(text).toContain("ไม่มีการใช้ AI");
    expect(text).not.toContain("งบ");
  });
});

describe("the budget alert", () => {
  it("says what was spent against the budget and that the owner's AI work has stopped", () => {
    const text = budgetReachedText(1000.4, 1000);
    expect(text).toContain("ใช้ไป ฿1,000.40 จากงบ ฿1,000.00");
    expect(text).toContain("หยุดแล้ว");
  });
});

describe("the top-up alert", () => {
  it("names the agent, the amount, the balance and the time in Thailand", () => {
    const text = topUpText({
      who: { name: "สมชาย ใจดี", code: "015872", unit: "15495", office: null },
      satang: 50000, balanceSatang: 62050, at: new Date("2026-12-14T13:05:00Z"),
    }).split("\n");
    expect(text[0]).toBe("💰 มีคนเติมเงินเข้าระบบ");
    expect(text[1]).toBe("สมชาย ใจดี (ตัวแทน 015872 · หน่วย 15495)");
    expect(text).toContain("ยอดเติม ฿500");
    expect(text).toContain("ยอดในกระเป๋าตอนนี้ ฿620.5");
    expect(text.some((l) => l.includes("20:05"))).toBe(true);
  });
});
