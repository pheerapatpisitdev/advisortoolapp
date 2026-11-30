import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatOptions } from "@/lib/ai/client";

/**
 * Real Expat Page chats from 23–29 Nov 2026 the English bot got wrong (review 2026-11-30,
 * docs/bot-review-2026-11-30.html, findings 1–3). Names, phone numbers and addresses are out.
 */

let routed: Record<string, unknown> = { intent: "other" };
let worded = "Happy to help!";
const chat = vi.fn(async ({ task }: ChatOptions) => ({
  text: task.startsWith("route") ? JSON.stringify(routed) : worded,
  model: "stub", provider: "stub", inputTokens: 0, outputTokens: 0, costThb: 0,
}));
vi.mock("@/lib/ai/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/ai/client")>("@/lib/ai/client");
  return { ...actual, chat };
});

const { answerHealthEn } = await import("@/lib/assistant/ihealthy-en/answer");
const { personInEn, ageFromBirthdateEn } = await import("@/lib/assistant/ihealthy-en/route");
const { mentionsCondition, saysNoCondition } = await import("@/lib/assistant/ihealthy-en/faq");
const { ASK_DETAILS_EN, HEALTH_THANKS_EN } = await import("@/lib/assistant/ihealthy-en/words");

type Turn = { role: "user" | "assistant"; content: string };
const said = (content: string): Turn[] => [{ role: "user", content }];
const textOf = (a: { messages: { text: string }[] }) => a.messages.map((m) => m.text).join("\n");
const KNOWN_72 = { product: "ihealthy" as const, intent: "other" as const, age: 72, sex: "M" as const, lang: "en" as const };

beforeEach(() => {
  chat.mockClear(); routed = { intent: "other" }; worded = "Happy to help!";
  vi.useFakeTimers({ toFake: ["Date"] });
  // the week of the chats, midday in Bangkok
  vi.setSystemTime(new Date("2026-11-26T05:00:00Z"));
});
afterEach(() => { vi.useRealTimers(); });

describe("1 · an age is worked out from a date of birth in code, with today's date", () => {
  it.each([
    ["hello! 1. 18.11.1974/female 2. DTV 3. ROMANIA. Chiangmai 5. i dont have.", 52],
    ["1.Date of birth/Gender. 25/09/1948 2.Type of VISA. Tourist / non o", 78],
    ["7 february 1980 tourist visa Danish no number only email now.", 46],
    ["Feb 16 1982. Non O work permit Canadian prachuap Khiri Khan", 44],
    ["14 June 1988, female Tourist/medical visa Canadian Bangkok", 38],
    ["22/9/1984 male non -o visa 1 year extension English", 42],
    ["24/06/1976 marriage visa/ English / PHETCHABURI", 50],
    ["born 02/16/1982", 44],
    ["DOB: 1982-02-16", 44],
    ["February 16th, 1982", 44],
    // the birthday still to come this year
    ["born 30 December 1980", 45],
  ])("%s → %i", (text, age) => {
    expect(ageFromBirthdateEn(text)).toBe(age);
    expect(personInEn(text).age).toBe(age);
  });

  it("reads the sex beside the date, not the day as an age", () => {
    expect(personInEn("18.11.1974/female")).toEqual({ age: 52, sex: "F" });
    expect(personInEn("22/9/1984 male")).toEqual({ age: 42, sex: "M" });
  });

  it("finds no date of birth where there is none", () => {
    expect(ageFromBirthdateEn("a 3 day stay on 10/11")).toBeUndefined();
    expect(ageFromBirthdateEn("I paid 25,000 in 2024")).toBeUndefined();
  });

  it("prices the age the date gives, not the model's arithmetic", async () => {
    routed = { intent: "other", age: 49, sex: "F" };
    const a = await answerHealthEn(said("hello! 1. 18.11.1974/female 2. DTV 3. ROMANIA. Chiangmai 5. i dont have."), null);
    expect(a.slots.age).toBe(52);
    expect(textOf(a)).toContain("Female, age 52");
    expect(textOf(a)).not.toContain("49");
  });
});

describe("2 · saying there is no condition is not telling of one", () => {
  it.each([
    "Feb 16 1982. Non O work permit Canadian no preexisting conditions family of 4",
    "22/9/1984 male non -o visa suratthani province non health conditions",
    "24/06/1976 marriage visa/ English / PHETCHABURI and no pre-existing",
    "No I don't have any condition Im healthy I work out gym",
    "None of us have a health condition",
    "no known medical conditions",
    "without any pre-existing condition",
  ])("%s", (text) => {
    expect(mentionsCondition(text)).toBe(false);
    expect(saysNoCondition(text)).toBe(true);
  });

  it.each([
    "High blood pressure controled with medication. Had an operation for an enlarged prostate",
    "Preexisting condition is arthritic psoriasis",
    "no surgery, but I have diabetes",
  ])("still hears a condition: %s", (text) => {
    expect(mentionsCondition(text)).toBe(true);
  });

  it("quotes a healthy customer who gave a date of birth and a sex, instead of asking about a condition", async () => {
    const a = await answerHealthEn(said("22/9/1984 male non -o visa 1 year extension English, suratthani province non health conditions"), null);
    expect(textOf(a)).not.toMatch(/apply with a health condition/);
    expect(textOf(a)).toContain("Male, age 42");
    expect(a.replies).toEqual(["Bronze", "Silver", "Gold"]);
  });

  it("asks only for the gender when the date of birth is there", async () => {
    const a = await answerHealthEn(said("24/06/1976 marriage visa/ English / PHETCHABURI and no pre-existing"), null);
    expect(textOf(a)).not.toMatch(/apply with a health condition/);
    expect(textOf(a)).toMatch(/gender/);
    expect(a.slots.age).toBe(50);
  });

  it("does not promise a pre-check when the reply to the health question is that there is none", async () => {
    const a = await answerHealthEn(said("I've got no health problems"), { ...KNOWN_72, healthAsked: true });
    expect(textOf(a)).not.toBe(HEALTH_THANKS_EN);
    expect(textOf(a)).toContain("Male, age 72");
  });
});

describe("3 · a person once given is priced, and no line is sent twice in a row", () => {
  it("keeps the age and sex given with a visa question, and prices them", async () => {
    const a = await answerHealthEn(said("Male 72 years old living in Thailand on retirement visa"), null);
    expect(a.slots).toMatchObject({ age: 72, sex: "M" });
    expect(textOf(a)).toContain("Male, age 72");
  });

  it("prices a known person who asks for a plan, instead of asking who they are", async () => {
    const history: Turn[] = [
      { role: "user", content: "Male 72 years old living in Thailand on retirement visa" },
      { role: "assistant", content: "Many expats use this policy as proof of health insurance for their stay in Thailand." },
      { role: "user", content: "Do you have a suitable plan for me?" },
    ];
    const a = await answerHealthEn(history, KNOWN_72);
    expect(textOf(a)).not.toBe(ASK_DETAILS_EN);
    expect(textOf(a)).toContain("Male, age 72");
  });

  it("answers the question and prices the person a question came with", async () => {
    routed = { intent: "plan_info", age: 40, sex: "M" };
    worded = "Yes, iHealthy Ultra is a rider attached to a life insurance policy.";
    const a = await answerHealthEn(said("40 years Male So it's combined with life insurance? Before it was separate just health insurance I remember"), null);
    expect(a.messages[0].text).toContain("rider");
    expect(textOf(a)).toContain("Male, age 40");
  });

  it("answers a health condition and then the premium", async () => {
    const a = await answerHealthEn(said("Male 72. High blood pressure controled with medication."), null);
    expect(a.messages[0].text).toMatch(/apply with a health condition/);
    expect(textOf(a)).toContain("Male, age 72");
    expect(a.slots.healthAsked).toBe(true);
  });

  it("does not send the menu again to a person already priced in this chat", async () => {
    const history: Turn[] = [
      { role: "user", content: "72 male" },
      { role: "assistant", content: "Male, age 72 — yearly premium 🏥\nBronze 149,370 THB" },
      { role: "user", content: "Can I pay monthly?" },
    ];
    const a = await answerHealthEn(history, KNOWN_72);
    expect(textOf(a)).not.toContain("yearly premium");
  });

  it("never repeats its last line word for word", async () => {
    const history: Turn[] = [
      { role: "user", content: "Do you have a suitable plan for me?" },
      { role: "assistant", content: ASK_DETAILS_EN },
      { role: "user", content: "I've already sent you my details and preferences" },
    ];
    const a = await answerHealthEn(history, null);
    expect(textOf(a)).not.toBe(ASK_DETAILS_EN);
  });
});
