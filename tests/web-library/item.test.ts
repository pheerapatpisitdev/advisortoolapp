import { describe, expect, it } from "vitest";
import { checkDraft, checkPoints, openChanges, POINTS_MAX, saysIncome, siteOf, takeChanges, usedIn } from "@/lib/web-library/item";

describe("a figure on what an agent earns is never kept", () => {
  it.each([
    "ตัวแทนใหม่มีรายได้ 50,000 บาทต่อเดือน", "รายได้หลักแสน", "ค่าคอมมิชชัน 40%", "โบนัส ๓ เดือน", "ได้ 100,000 บาท/เดือน", "Earn 80,000 THB per month", "รับ 1 ล้านต่อปี",
  ])("%s", (t) => expect(saysIncome(t)).toBe(true));
  it.each([
    "อบรมให้ครบตามหลักสูตรก่อนสมัครสอบ", "รายได้มาจากค่าคอม จึงขึ้นกับผลงาน", "ค่าอบรม 500 บาทต่อเดือน", "เบี้ย 1,000 บาทต่อเดือน", "อบรม 3 วัน", "สอบเดือนละ 2 ครั้ง",
  ])("keeps %s", (t) => expect(saysIncome(t)).toBe(false));
  it("in a typed item, an edited point or a title", () => {
    expect(checkPoints(["มีพี่เลี้ยง", "รายได้ 5 หมื่น"])).toMatchObject({ ok: false, error: expect.stringContaining("ข้อ 2") });
    expect(checkDraft({ title: "รายได้ 50,000", points: ["มีพี่เลี้ยง"] }).ok).toBe(false);
  });
});

describe("what may be kept", () => {
  it("is tidied, each point once, and closed to everything not switched on", () => {
    expect(checkDraft({ title: "  ทีม  เรา ", category: 9, points: ["ก  ข", "", "ก ข", "ค"] }))
      .toEqual({ ok: true, value: { title: "ทีม เรา", category: 2, points: ["ก ข", "ค"], recruit: false, ai: false } });
  });
  it("is refused empty, too long or too many, never cut without a word", () => {
    expect(checkPoints([" "]).ok).toBe(false);
    expect(checkPoints(["ก".repeat(201)]).ok).toBe(false);
    expect(checkPoints(Array.from({ length: POINTS_MAX + 1 }, (_, i) => `ข้อ${i}`)).ok).toBe(false);
    expect(checkPoints("not a list").ok).toBe(false);
  });
});

describe("a website that changed", () => {
  const points = ["ก", "ข", "ค"];
  it("raises only points still kept as they were", () => {
    expect(openChanges(points, [{ was: "ข", now: "ข2" }, { was: "แก้ไปแล้ว", now: "x" }, { was: "ค", now: null }, { was: "ก", now: "ก" }, null])).toEqual([{ was: "ข", now: "ข2" }, { was: "ค", now: null }]);
    expect(openChanges(points, null)).toEqual([]);
  });
  it("is taken point by point, the rest left alone", () => {
    expect(takeChanges(points, [{ was: "ข", now: "ข2" }, { was: "ค", now: null }])).toEqual(["ก", "ข2"]);
  });
});

it("names the site and where an item is used", () => {
  expect(siteOf("https://www.oic.or.th/a")).toBe("oic.or.th");
  expect(siteOf(null)).toBe("");
  expect(usedIn({ recruit: true, ai: true })).toBe("ใช้ใน Advisor Recruit, ถาม AI และแชตบอต");
  expect(usedIn({ recruit: false, ai: false })).toBe("ยังไม่เปิดให้ใช้");
});
