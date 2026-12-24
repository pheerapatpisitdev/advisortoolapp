import { describe, expect, it } from "vitest";
import { checkDraft, headingsOf, NO_FACT, realBasis, splitBasis, strangeFigures } from "@/lib/chat/lesson-check";

const DOCUMENTS = [
  "# คลังความรู้",
  "## Life Protect x 2 (รหัส LIFEPROTECT)",
  "- ทุนประกันขั้นต่ำ: 150,000 บาท",
  "### กฎการซื้อคู่",
  "- PB กับ WP เลือกได้อย่างเดียว",
  "## คู่มือ Quick Quote (เอกสารบริษัท ใช้ภายใน)",
  "### ชาวต่างชาติที่เข้ามาทำงาน",
  "- อยู่ในไทยไม่ถึง 2 ปี ตรวจสุขภาพ",
  "## ตารางผลประโยชน์ iHealthy Ultra ทุกแผน",
  "- ระยะรอคอย 30 วัน · Platinum 100,000,000",
].join("\n");

const draft = { question: "ทุนขั้นต่ำเท่าไหร่", evidence: "ลูกค้าถามทุน", answer: "Life Protect เริ่ม 150,000 บาทครับ" };

describe("realBasis", () => {
  const headings = headingsOf(DOCUMENTS);
  it("takes a heading as the documents write it, with or without its marks", () => {
    expect(realBasis(["## Life Protect x 2 (รหัส LIFEPROTECT)"], headings).map((h) => h.label)).toEqual(["Life Protect x 2 (รหัส LIFEPROTECT)"]);
    expect(realBasis("ตารางผลประโยชน์ iHealthy Ultra", headings)).toHaveLength(1);
  });
  it("says whose a shared sub-heading is", () => {
    expect(realBasis(["กฎการซื้อคู่"], headings)[0].label).toBe("Life Protect x 2 (รหัส LIFEPROTECT) › กฎการซื้อคู่");
  });
  it("leaves out a name the documents do not have, and anything that is no name", () => {
    expect(realBasis(["โบรชัวร์ปี 2569", "แผน", 7, null], headings)).toEqual([]);
    expect(realBasis(undefined, headings)).toEqual([]);
  });
});

describe("strangeFigures", () => {
  it("finds a figure the documents never state, however it is written", () => {
    expect(strangeFigures("เริ่ม 300,000 บาท", "", DOCUMENTS)).toEqual(["300,000 บาท"]);
    expect(strangeFigures("วงเงิน 100 ล้านบาท รอ 30 วัน", "", DOCUMENTS)).toEqual([]);
    expect(strangeFigures("รอ 90 วัน หรือ 5 แสนบาท", "", DOCUMENTS)).toEqual(["90 วัน", "5 แสนบาท"]);
  });
  it("lets through the customer's own figure and a number that measures nothing", () => {
    expect(strangeFigures("อายุ 47 ปีทำได้ครับ มี 3 ข้อ", "อายุ 47 ทำได้ไหม", DOCUMENTS)).toEqual([]);
  });
});

describe("checkDraft", () => {
  it("passes an answer the documents bear out, and says which one", () => {
    const got = checkDraft({ ...draft, basis: ["Life Protect x 2 (รหัส LIFEPROTECT)"] }, DOCUMENTS);
    expect(got.answer).toBe(draft.answer);
    expect(splitBasis(got.evidence)).toEqual({ chat: "ลูกค้าถามทุน", basis: "Life Protect x 2 (รหัส LIFEPROTECT)" });
  });
  it("marks an answer with no document behind it, a made-up document included", () => {
    expect(checkDraft(draft, DOCUMENTS).answer).toContain("[ตรวจ: ไม่พบเรื่องนี้ในเอกสารแผน");
    expect(checkDraft({ ...draft, basis: ["โบรชัวร์ปี 2569"] }, DOCUMENTS).answer).toContain("[ตรวจ:");
  });
  it("marks a figure the named document does not have", () => {
    const got = checkDraft({ ...draft, answer: "เริ่ม 300,000 บาทครับ", basis: ["Life Protect x 2"] }, DOCUMENTS);
    expect(got.answer).toContain("[ตรวจ: ไม่พบตัวเลข 300,000 บาท");
  });
  it("marks an answer that rests on the internal handbook alone", () => {
    expect(checkDraft({ ...draft, answer: "ต้องตรวจสุขภาพครับ", basis: ["ชาวต่างชาติที่เข้ามาทำงาน"] }, DOCUMENTS).answer).toContain("ใช้ภายใน]");
  });
  it("asks no document of an answer that states nothing, but still reads its figures", () => {
    expect(checkDraft({ ...draft, answer: "ขอทราบอายุและเพศครับ", basis: [NO_FACT] }, DOCUMENTS).answer).toBe("ขอทราบอายุและเพศครับ");
    expect(checkDraft({ ...draft, answer: "ลดให้ 77% ครับ", basis: [NO_FACT] }, DOCUMENTS).answer).toContain("[ตรวจ:");
  });
  it("keeps to what the table takes, marks and all", () => {
    const got = checkDraft({ question: "q", evidence: "e".repeat(400), answer: "ก".repeat(2000), basis: ["คู่มือ Quick Quote"] }, DOCUMENTS);
    expect(got.answer.length).toBeLessThanOrEqual(2000);
    expect(got.answer.endsWith("]")).toBe(true);
    expect(got.evidence.length).toBeLessThanOrEqual(400);
  });
});

describe("splitBasis", () => {
  it("reads a proposal from before the documents were shown", () => {
    expect(splitBasis("ตัวแทน: ได้ครับ")).toEqual({ chat: "ตัวแทน: ได้ครับ", basis: "" });
  });
});
