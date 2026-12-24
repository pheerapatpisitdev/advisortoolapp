import { describe, expect, it } from "vitest";
import { comparesAll, healthPlans, quoteNeed, readQuote, startsQuote, type QuoteDraft } from "@/lib/line/premium-read";
import { thaiNumbers } from "@/lib/line/thai-numbers";

/** คิดเบี้ยในแชท LINE (owner, 2026-12-24): what the rules make of the way agents type. No AI in here. */

const NAME = { IHEALTHY: "IH", LIFEPROTECT: "LP", ISHIELD: "IS", LEGACY: "LG" } as const;
/** "IH F42 b3000m": the plan, the person, the budget (b), sum (s), plan (p) or tier (t), the term, what is still asked; "-" = not a quote */
function read(text: string): string {
  if (!startsQuote(text)) return "-";
  const { draft: d } = readQuote({ at: "" }, text, null);
  const n = quoteNeed(d);
  return [
    d.product ? NAME[d.product] : "?", `${d.sex ?? ""}${d.age ?? ""}`, d.budget && `b${d.budget.baht}${d.budget.per[0]}`, d.plan && `p${d.plan}`,
    d.product !== "LEGACY" && d.sum && `s${d.sum}`, d.product === "LEGACY" && d.tier && `t${d.tier}`, d.variant, n && `need:${n}`,
  ].filter(Boolean).join(" ");
}

const CASES: [string, string][] = [
  ["หญิง 42 สุขภาพ งบเดือนละสามพัน","IH F42 b3000m"], ["หญิง 35 สุขภาพ งบ 3,000","IH F35 b3000m"], ["ขอเบี้ยประกันสุขภาพ","IH need:plan"], ["ขอเบี้ยสุขภาพ ชาย 35","IH M35 need:plan"],
  ["เบี้ย iHealthy หญิง 30 แผน 3","IH F30 pSILVER"], ["ihealthy gold ชาย 40 เบี้ยเท่าไหร่","IH M40 pGOLD"], ["LP ชาย 35 ทุน 1 ล้าน","LP M35 s1000000"], ["ไลฟ์โพรเทค ญ 40 5 แสน","LP F40 s500000"],
  ["Life Protect ชาย 42 งบเดือนละ 2000","LP M42 b2000m"], ["ประกันชีวิตให้พ่ออายุ 60 ทุนห้าแสน","LP M60 s500000"], ["โรคร้ายแรง หญิง 38 1 ล้าน","IS F38 s1000000"], ["ishield 15 ชาย 30 ทุน 2 ล้าน","IS M30 s2000000 WLCI15"],
  ["มรดก ชาย 42 3 ล้าน","LG M42 t3"], ["มรดกให้แม่ 55 งบเดือนละ 3000","LG F55 b3000m"], ["ลูกค้าผู้หญิงอายุสามสิบห้า อยากได้ประกันสุขภาพ งบเดือนละสามพันบาท","IH F35 b3000m"],
  ["ชาย 35 เบี้ยเท่าไหร่","? M35 need:product"], ["คิดเบี้ย","? need:product"], ["คิดเบี้ยประกันสุขภาพหน่อย","IH need:plan"], ["ประกันสุขภาพมีแผนไหนบ้าง","IH need:plan"],
  ["สุขภาพ ลูกสาว 8 ขวบ","IH F8 need:plan"], ["ช 28 สุขภาพเหมาจ่าย งบปีละ 25000","IH M28 b25000y"], ["คิดเบี้ยให้หน่อย หญิง 29 ปี สุขภาพ ปีละไม่เกิน 3 หมื่น","IH F29 b30000y"],
  ["lp ช 50 ทุนหนึ่งล้านห้า","LP M50 s1500000"], ["LP ชาย 35 1 ล้าน รายเดือนเท่าไหร่","LP M35 s1000000"], ["LP หญิง 33 ทุน 2 ล้าน จ่าย 9 ปี","LP F33 s2000000 WLF09H"],
  ["คุณสมชาย ชาย 45 LP ทุน 3 ล้าน","LP M45 s3000000"], ["ญ 42 สุขภาพ งบ 1500","IH F42 b1500m"], ["สุขภาพแผนถูกสุด หญิง 30","IH F30 pSMART"], ["สามีอายุ 40 ประกันชีวิต งบพันห้า","LP M40 b1500m"],
  ["เบี้ยมรดก หญิง 50 5 ล้าน","LG F50 t5"], ["ไอชิลด์ ชาย 33 5 แสน","IS M33 s500000"], ["อายุ 40 ผู้ชาย อยากได้สุขภาพ แผน 2","IH M40 pBRONZE"], ["หญิง 25 งบ 2000","? F25 b2000m need:product"],
  ["ชาย 60 สุขภาพ งบเดือนละ 5,000","IH M60 b5000m"], ["เบี้ย LP ผู้หญิง 45 ทุนสองล้านครึ่ง","LP F45 s2500000"], ["ลูกชาย 5 ขวบ สุขภาพ","IH M5 need:plan"], ["พี่สาวอายุ 38 โรคร้ายแรง งบเดือนละสองพัน","IS F38 b2000m"],
  // not a premium this chat prices: left to who answers it today
  ["คลิป LP ชาย 35 ทุน 1 ล้าน","-"], ["iHealthy คุ้มครองอะไรบ้าง","-"], ["โรคร้ายแรงมีกี่โรค","-"], ["ระยะเวลารอคอยสุขภาพกี่วัน","-"], ["สวัสดีครับ","-"], ["ขอบคุณครับ","-"], ["บำนาญ ชาย 40 เดือนละ 3000","-"], ["ประกันมะเร็ง หญิง 40","-"],
  ["ประกันกลุ่ม 20 คน","-"], ["PA ชาย 30","-"], ["เป็นเบาหวานทำประกันได้ไหม","-"], ["สมัครตัวแทนยังไง","-"], ["ชาย 50 เป็นความดัน ทำสุขภาพได้ไหม","-"], ["LP ต่างจาก iShield ยังไง","-"], ["ขอคลิป","-"], ["ทำวิดีโอสุขภาพ หญิง 35","-"], ["เติมเงินยังไง","-"], ["ล็อกอินไม่ได้ครับ","-"],
  ["12PL ชาย 35","-"], ["ลดหย่อนภาษีประกันสุขภาพได้เท่าไหร่","-"], ["ประกันรถชาย 30","-"], ["Life Protect เวนคืนได้เท่าไหร่","-"],
];

describe("a premium asked for in an agent's own words", () => {
  it.each(CASES)("%s", (text, want) => { expect(read(text)).toBe(want); });
});

describe("numbers said in words", () => {
  it.each([
    ["งบเดือนละสามพัน", "งบเดือนละ3,000"], ["อายุสามสิบห้า", "อายุ35"], ["สองล้านครึ่ง", "2.5 ล้าน"], ["๔๒", "42"], ["ทุนห้าแสน", "ทุน5 แสน"],
    ["ล้านนึง", "1 ล้าน"], ["ครึ่งล้าน", "5 แสน"], ["สองหมื่นห้า", "25,000"], ["งบพันห้า", "งบ1,500"], ["สามพันห้าร้อยบาท", "3,500บาท"], ["สิบล้าน", "10 ล้าน"],
    ["ทุนหนึ่งล้านสองแสน", "ทุน1.2 ล้าน"], ["แผนสอง", "แผน 2"], ["หญิงสามสิบแปดงบสองพันห้า", "หญิง38งบ2,500"],
    // words that only look like numbers
    ["ห้ามสูบ", "ห้ามสูบ"], ["หกล้ม", "หกล้ม"], ["เรียบร้อยครับ", "เรียบร้อยครับ"], ["กี่ล้าน", "กี่ล้าน"], ["ชาย 35 ทุน 1 ล้าน", "ชาย 35 ทุน 1 ล้าน"],
  ])("%s", (said, want) => { expect(thaiNumbers(said).trim()).toBe(want); });
});

describe("a quote changed a piece at a time", () => {
  const at = "2026-12-24T10:00:00Z";
  const base: QuoteDraft = { product: "IHEALTHY", sex: "F", age: 42, budget: { baht: 3000, per: "month" }, at };
  it("a plan takes the budget's place, and a budget the plan's", () => {
    const plan = readQuote(base, "แผน 3 Silver", null).draft;
    expect(plan.plan).toBe("SILVER");
    expect(plan.budget).toBeUndefined();
    expect(readQuote(plan, "งบ 5,000", null).draft).toMatchObject({ budget: { baht: 5000, per: "month" } });
  });
  it("another age, another person; a bare number answers what was asked", () => {
    expect(readQuote(base, "ถ้าอายุ 50 ล่ะ", null).draft.age).toBe(50);
    expect(readQuote(base, "ชาย 35", null).draft).toMatchObject({ sex: "M", age: 35, product: "IHEALTHY" });
    expect(readQuote({ product: "LIFEPROTECT", sex: "M", at }, "42", "age").draft.age).toBe(42);
    expect(readQuote({ product: "LIFEPROTECT", sex: "M", age: 42, at }, "2000", "sum").draft.budget).toEqual({ baht: 2000, per: "month" });
  });
  it("another plan keeps the person and the budget, never the last plan's figures", () => {
    const d = readQuote({ ...base, budget: undefined, plan: "GOLD" }, "Life Protect", null).draft;
    expect(d).toMatchObject({ product: "LIFEPROTECT", sex: "F", age: 42 });
    expect(d.plan).toBeUndefined();
    expect(readQuote(base, "โรคร้ายแรง iShield", null).draft).toMatchObject({ product: "ISHIELD", budget: { baht: 3000, per: "month" } });
  });
  it("two people in one line: the first is priced, the other offered", () => {
    const r = readQuote({ at }, "สุขภาพ ชาย 35 หญิง 30 แผน 2", null);
    expect(r.draft).toMatchObject({ sex: "M", age: 35 });
    expect(r.others).toEqual([{ sex: "F", age: 30 }]);
  });
  it("words that add nothing take nothing", () => { expect(readQuote(base, "ขอบคุณครับ", null).took).toBe(false); });
});

describe("every health plan", () => {
  it("six, and only what the age can buy once it is known", () => {
    expect(healthPlans().map((p) => p.code)).toEqual(["SMART", "BRONZE", "SILVER", "GOLD", "DIAMOND", "PLATINUM"]);
    expect(healthPlans(35)).toHaveLength(6);
  });
  it("เทียบทั้ง 6 แผน, however it is said", () => {
    for (const t of ["เทียบทั้ง 6 แผน", "เปรียบเทียบทั้งหกแผน", "ขอเทียบทุกแผน", "ช่วยเทียบทั้งหมด"]) expect(comparesAll(t)).toBe(true);
    expect(comparesAll("แผน 6 Platinum")).toBe(false);
  });
});
