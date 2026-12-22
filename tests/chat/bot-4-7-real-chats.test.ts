import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatOptions } from "@/lib/ai/client";

/**
 * Real chats from 23–29 Nov 2026 (review 2026-11-30, docs/bot-review-2026-11-30.html,
 * findings 4–7), replayed through the whole dispatcher. Names and numbers are out.
 */

let routed: Record<string, unknown> = { intent: "other" };
const chat = vi.fn(async ({ task }: ChatOptions) => ({
  text: task.startsWith("route") ? JSON.stringify(routed) : "Happy to help!",
  model: "stub", provider: "stub", inputTokens: 0, outputTokens: 0, costThb: 0,
}));
vi.mock("@/lib/ai/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/ai/client")>("@/lib/ai/client");
  return { ...actual, chat };
});

const { answerAny } = await import("@/lib/assistant/dispatch");
const { productByTopic } = await import("@/lib/assistant/choose");
const { peopleInEn, personInEn } = await import("@/lib/assistant/ihealthy-en/route");
const { plansNamedIn } = await import("@/lib/assistant/ihealthy/route");
const { iHealthyTableCard } = await import("@/lib/ihealthy-card");
const { canonicalCardUrl, HEALTH_REPEATABLE, HEALTH_TABLE_KEYS } = await import("@/app/api/card/canonical");
import type { AnySlots } from "@/lib/assistant/slots";

const EXPAT = "112079600278201";
type Turn = { role: "user" | "assistant"; content: string };
const THAI = /[฀-๿]/;
const MENU = /ที่ผมดูแลมี \d แบบ/;
const textOf = (a: { messages: { text: string }[] }) => a.messages.map((m) => m.text).join("\n");

/** One customer's messages in order, each answered with what the last answer left behind. */
async function replay(turns: string[], channel: "line" | "facebook", page?: string) {
  const history: Turn[] = [];
  let slots: AnySlots | null = null;
  const answers = [];
  for (const t of turns) {
    history.push({ role: "user", content: t });
    const a = await answerAny(history, slots, channel, undefined, page);
    history.push({ role: "assistant", content: textOf(a) });
    slots = a.slots;
    answers.push(a);
  }
  return answers;
}

beforeEach(() => { chat.mockClear(); routed = { intent: "other" }; });

describe("4 · an English message is answered in English, with what it asked", () => {
  it("answers the five-part question in English and does not lead with a hospital list", async () => {
    const [a] = await replay([
      "Inpatient versus outpatient coverage: Does the ฿3 million cover hospital admissions only, or also outpatient consultations, medication, and diagnostic tests? Pre-existing conditions: Would existing medical conditions be excluded, and how broadly are those exclusions defined? Room and hospital limits: Can you use private hospitals such as Bumrungrad, Samitivej, or Bangkok Hospital without substantial additional payments? Premium increases: The first-year premium is ฿2,086 monthly, but what would it cost at ages 50, 55, 60, and 65? Deductibles and sublimits: Is the ฿3 million genuinely available for eligible medical bills, or are there individual limits for surgery, hospital rooms, and treatment?",
    ], "facebook", EXPAT);
    expect(textOf(a)).not.toMatch(THAI);
    expect(textOf(a)).toMatch(/outpatient/i);
    expect(a.messages[0].text).not.toMatch(/^Bumrungrad|network.*95/i);
  });
});

describe("5 · two people in one English message are priced one by one", () => {
  it("reads both", () => {
    expect(peopleInEn("33 old male, 23 old female")).toEqual([{ age: 33, sex: "M" }, { age: 23, sex: "F" }]);
    expect(peopleInEn("Hello, what options do you have? 33 year old male, 23 year old female.")).toEqual([
      { age: 33, sex: "M" }, { age: 23, sex: "F" },
    ]);
    expect(peopleInEn("male 44 and female 49")).toEqual([{ age: 44, sex: "M" }, { age: 49, sex: "F" }]);
    expect(peopleInEn("35 male")).toEqual([]);
    // the first person, not the second's age beside the first one's sex
    expect(personInEn("33 old male, 23 old female")).toEqual({ age: 33, sex: "M" });
  });

  it("prices the man of 33 and the woman of 23, each on their own menu", async () => {
    const [a] = await replay(["Hello, what options do you have? 33 year old male, 23 year old female. 1 year insurance, monthly payment"], "facebook", EXPAT);
    const text = textOf(a);
    expect(text).toContain("Male, age 33");
    expect(text).toContain("Female, age 23");
    expect(text).toMatch(/monthly/i);
    expect(text).not.toContain("Male, age 23");
  });

  it("prices only whoever was not priced yet when the two are said again", async () => {
    const [, , c] = await replay([
      "Hello, what options do you have? 33 year old male. monthly payment",
      "What plans do you have?",
      "33 old male, 23 old female",
    ], "facebook", EXPAT);
    expect(textOf(c)).toContain("Female, age 23");
    expect(textOf(c)).not.toContain("Male, age 23");
  });
});

describe("6 · the plans a customer names are the plans shown", () => {
  it("reads every plan named, in the sheet's order", () => {
    expect(plansNamedIn("ขอเสนอ 3 แผน \nSilver\nGold\nPlatinum")).toEqual(["SILVER", "GOLD", "PLATINUM"]);
    expect(plansNamedIn("ตัดแผนอื่นออกให้เหลือเฉพาะแผน Silver Gold Diamond")).toEqual(["SILVER", "GOLD", "DIAMOND"]);
    expect(plansNamedIn("แผน Gold")).toEqual(["GOLD"]);
  });

  it("prices Silver, Gold and Platinum for the man of 45 on LINE", async () => {
    const [a] = await replay(["เพศชาย อายุ45 เสนอแผนประกันสุขภาพ แผน Silver\nขอเสนอ 3 แผน \nSilver\nGold\nPlatinum"], "line");
    const text = textOf(a);
    expect(text).toMatch(/Silver [\d,]+ บาท/);
    expect(text).toMatch(/Gold [\d,]+ บาท/);
    expect(text).toMatch(/Platinum [\d,]+ บาท/);
    expect(text).not.toMatch(/Bronze/);
    expect(a.replies).toEqual(["Silver", "Gold", "Platinum"]);
    expect(a.messages[0].card).toContain("plans=SILVER%2CGOLD%2CPLATINUM");
  });

  it("keeps to the plans asked for when the others are to be cut", async () => {
    const [, b] = await replay(["เพศ ชาย อายุ 43 ปี อาชีพทนายความ \n\nสนใจประกันสุขภาพ แผน Gold", "ตัดแผนอื่นออกให้เหลือเฉพาะแผน Silver Gold Diamond"], "line");
    expect(textOf(b)).not.toMatch(/Smart|Platinum/);
    expect(b.replies).toEqual(["Silver", "Gold", "Diamond"]);
  });

  it("draws the comparison card with those columns only", () => {
    const q = new URLSearchParams("age=45&sex=M&base=WLF99HX&sa=50000&plan=SILVER&fit=phone&plans=SILVER,GOLD,PLATINUM");
    expect(iHealthyTableCard(q).columns.map((c) => c.name)).toEqual(["Silver", "Gold", "Platinum"]);
  });

  // the table's route sends an address with a key it does not know to one without it, and the
  // picture was then the adverts' three under a text of the plans asked for
  it.each([
    ["Thai, on LINE", "line", undefined, "ชาย 45 ขอประกันสุขภาพ แผน Silver Gold Diamond"],
    ["English", "facebook", EXPAT, "45 year old male, Silver Gold and Diamond please"],
  ] as const)("keeps the named plans all the way to the picture: %s", async (_, channel, page, text) => {
    const [a] = await replay([text], channel, page);
    const link = new URL(a.messages[0].card!, "https://www.advisortool.app");
    expect(link.pathname).toBe("/api/ihealthy-card/table");
    expect(canonicalCardUrl(link, HEALTH_TABLE_KEYS, HEALTH_REPEATABLE)).toBeNull();
    expect(iHealthyTableCard(link.searchParams).columns.map((c) => c.name)).toEqual(["Silver", "Gold", "Diamond"]);
  });
});

describe("7 · LINE: the menu waits for a customer who has said nothing", () => {
  it.each([
    "ผญ 28ปี ค่ารักษา10ล้าน",
    "สอบถามเบี้ยสุขภาพ ผู้หญิง อายุ30",
    "ขอแผนสุขภาพ ชาย 40",
  ])("hears health in %s", (text) => {
    expect(productByTopic(text)).toBe("ihealthy");
  });

  it.each([
    "ทุน 1 ล้าน", "ต้องตรวจสุขภาพไหม", "ประกันชีวิต 10 ล้าน ค่ารักษาด้วยไหม",
  ])("still does not call %s health on a sum alone", (text) => {
    expect(productByTopic(text)).not.toBe("ihealthy");
  });

  it("quotes iHealthy for the woman of 28 who asked for 10 million a year", async () => {
    const [a] = await replay(["ผญ 28ปี ค่ารักษา10ล้าน"], "line");
    expect(textOf(a)).not.toMatch(MENU);
    expect(textOf(a)).toMatch(/หญิง (?:อายุ )?28 ปี/);
  });

  it("quotes iHealthy for a health premium asked in plain words", async () => {
    // the router reads "สอบถามเบี้ย" as asking for the premium
    routed = { intent: "quote", age: 30, sex: "F" };
    const [a] = await replay(["สอบถามเบี้ยสุขภาพ ผู้หญิง อายุ30"], "line");
    expect(textOf(a)).not.toMatch(MENU);
    expect(textOf(a)).toMatch(/หญิง 30 ปี/);
  });

  it("stays on the pension plan when the customer answers its question", async () => {
    const [a, b] = await replay(["ขอเบี้ยประกันบำนาญชายอายุ 41 ปี", "เดือนละ 10,000 บาทจ่ายจนถึงอายุ 60 ปี"], "line");
    expect(textOf(a)).toMatch(/บำนาญ/);
    expect(textOf(b)).not.toMatch(MENU);
    expect(textOf(b)).toMatch(/บำนาญ/);
  });

  it("prices the pension once every answer is in, however each one is worded", async () => {
    const answers = await replay([
      "ขอเบี้ยประกันบำนาญชายอายุ 41 ปี", "เดือนละ 10,000 บาทจ่ายจนถึงอายุ 60 ปี", "รับบำนาญ 60", "จ่าย 6 ปี",
    ], "line");
    const last = answers[answers.length - 1];
    expect(last.priced).toBe(true);
    expect(textOf(last)).toMatch(/ชาย อายุ 41 ปี/);
    expect(textOf(last)).toMatch(/เดือนละ 10,000/);
    expect(last.slots).not.toHaveProperty("asking");
  });

  it("lets a customer leave the pension plan by naming another one", async () => {
    const [, b] = await replay(["ขอเบี้ยประกันบำนาญชายอายุ 41 ปี", "💰 Life Protect"], "line");
    expect(b.slots?.product).toBe("lifeprotect");
  });
});
