import { describe, expect, it } from "vitest";
import { captionPages, emOf, holds, HOOK_LINE, hookLines, linesFor, type Run } from "@/lib/quote-video/stick-lines";

/** the words written on a แอนิเมชันแบบใหม่ clip (owner, 2026-12-20: "แก้แล้ว push", from the before/after page) */
const text = (lines: Run[][]) => lines.map((l) => l.map((r) => r.text).join(""));
const words = (s: string) => s.split(" ").filter(Boolean);
const LONG = "คุณสมชาย หลายคนคิดว่าการออมเงินต้องรอให้พร้อมก่อน แต่จริงๆ แล้วเราเริ่มต้นสร้างเงินก้อนให้ตัวเองได้ตั้งแต่วันนี้ค่ะ";
const FIGURES = "คุณสมชาย รู้ไหมคะว่าการออมเงินเดือนละ 200,000 บาท สามารถเปลี่ยนให้คุณมีรายได้หลังเกษียณสูงถึงเดือนละ 157,931 บาท ได้ตั้งแต่อายุ 60 ถึงอายุ 95 เลยค่ะ";

describe("the opening question", () => {
  it.each([LONG, FIGURES, "คุณสมชาย เกษียณแล้ว อยากมีเงินเข้าบัญชีทุกเดือนไหมคะ"])("stays inside its box, every word in order: %s", (said) => {
    const got = hookLines(words(said), 960, 304);
    expect(got.loose).toBeUndefined();
    expect(got.size).toBeGreaterThanOrEqual(50);
    expect(got.lines.length * got.size * HOOK_LINE).toBeLessThanOrEqual(304);
    for (const l of text(got.lines)) expect(emOf(l) * got.size).toBeLessThanOrEqual(960);
    expect(text(got.lines).join("").replace(/ /g, "")).toBe(said.replace(/ /g, ""));
    expect(got.lines.flat().map((r) => r.k)).toEqual(got.lines.flat().map((r) => r.k).sort((a, b) => a - b));
  });
  it("keeps a number with its unit and the word before it", () => {
    const lines = text(hookLines(words(FIGURES), 960, 304).lines).join("\n");
    for (const t of ["200,000 บาท", "เดือนละ 157,931 บาท", "อายุ 60", "อายุ 95"]) expect(lines).toContain(t);
  });
  it("lets the browser wrap what no breaking fits, and never throws", () => {
    expect(hookLines(["x".repeat(400)], 960, 304)).toMatchObject({ loose: true });
    expect(hookLines([], 960, 304).lines.flat()).toEqual([]);
  });
});

describe("the caption under the stage", () => {
  it("covers every word once, at most two lines a page unless one phrase needs three", () => {
    const said = words(`${LONG} ตอนอายุ 50 รับอีก 400,909 บาท รวมเงินการันตี 407,916 บาท ได้แน่นอนค่ะ`);
    const pages = captionPages(said, 1, 960, 44);
    expect(pages.flatMap((p) => p.ks)).toEqual(said.map((_, k) => k).slice(1));
    for (const p of pages) {
      expect(p.lines.length).toBeLessThanOrEqual(2);
      expect([...new Set(p.lines.flat().map((r) => r.k))]).toEqual(p.ks);
    }
  });
  it("does not start a line with the number or the unit of the line before", () => {
    const lines = captionPages(words("ครบ 15 ปี ตอนอายุ 50 รับอีก 400,909 บาท รวมรับทั้งหมดประมาณ 585,666 บาท ส่วนโบนัสนี้ไม่การันตีนะคะ"), 0, 960, 44).flatMap((p) => text(p.lines));
    expect(lines.some((l) => l.includes("ตอนอายุ 50"))).toBe(true);
    for (const l of lines) expect(l).not.toMatch(/^(50|บาท)/);
  });
  it("takes a word no line holds without throwing", () => {
    const pages = captionPages(["ดูที่", "x".repeat(200), "นะคะ"], 0, 960, 44);
    expect(pages.flatMap((p) => p.ks)).toEqual([0, 1, 2]);
    expect(pages.some((p) => p.loose)).toBe(true);
  });
});

it("breaks at a space of the voice before the middle of a phrase", () => {
  const got = linesFor(["ถ้าวันหนึ่งคุณไม่อยู่", "ใครจะดูแลครอบครัวคะ"], 0, 960, 60, 3)!;
  expect(text(got.lines)).toEqual(["ถ้าวันหนึ่งคุณไม่อยู่", "ใครจะดูแลครอบครัวคะ"]);
  expect(holds("585,666", "บาท")).toBe(true);
  expect(holds("บาท", "ส่วนโบนัส")).toBe(false);
});
