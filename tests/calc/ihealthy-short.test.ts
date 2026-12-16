import { describe, expect, it } from "vitest";
import { billPartsOf } from "@/lib/ihealthy-bill";
import { brochureSheet, missingCategories } from "@/lib/ihealthy-brochure";
import { billLines } from "@/lib/ihealthy-brochure-rows";
import { iHealthyCard } from "@/lib/ihealthy-card";
import { iHealthyCompareCard } from "@/lib/ihealthy-compare-card";
import { compareCardPath } from "@/lib/ihealthy-compare-link";
import { iHealthyFacts } from "@/lib/ihealthy-facts";
import { iHealthyFullCard } from "@/lib/ihealthy-full-card";
import { IHEALTHY_OPENING } from "@/lib/ihealthy-choice";
import { LANGS, type Lang } from "@/lib/ihealthy-lang";
import { initialFrom } from "@/lib/ihealthy-link";
import { riderRows, shortAsked, shortSheet } from "@/lib/ihealthy-short";
import { chatCardPath, shortCardPath, shortComparePath } from "@/lib/ihealthy-short-link";
import { SHORT_WORDS } from "@/lib/ihealthy-short-words";
import { iHealthyTable } from "@/lib/ihealthy-table";
import { translateFacts } from "@/lib/ihealthy-translate";
import { WORDS } from "@/lib/ihealthy-words";

const WHILE_CURRENT = new Date("2026-12-16");
const table = iHealthyTable(WHILE_CURRENT);
const query = (extra = "", age = 35) =>
  new URLSearchParams(`age=${age}&sex=F&base=WLF99HX&sa=50000&plan=GOLD&area=&cover=&mode=annual${extra}`);

function short(q: URLSearchParams, pick?: string) {
  const card = iHealthyFullCard(q, WHILE_CURRENT);
  const w = WORDS[card.lang];
  const facts = translateFacts(iHealthyFacts(), card.lang);
  const v = initialFrom(table, Object.fromEntries(q));
  const keep = card.columns.flatMap((c, i) => ((pick ? c.name === pick : c.sold) ? [i] : []));
  const plans = keep.map((i) => facts.plans[i]);
  return shortSheet(card, {
    keep, w, table, heading: "H",
    split: billLines(table, v, plans.map((p) => p.code), "base", billPartsOf(q, w), card.lang),
    riders: iHealthyCard(q, WHILE_CURRENT).rows.filter((r) => r.rider),
    about: {
      base: v.base, coverage: v.coverage, plans, death: card.death,
      participationNote: facts.terms.participationNote, copayPercent: facts.copayPercent,
    },
  });
}
const number = (text: string) => Number(text.replace(/\D/g, ""));

describe("the short quote", () => {
  it("has the rows the owner approved and no category number", () => {
    const sheet = short(query());
    expect(sheet.rows.map((r) => r.label)).toEqual([
      "ค่าห้อง ค่าอาหาร ค่าบริการ รพ.", "ค่าห้องที่เข้าพักได้จริง ต่อวัน", "ผ่าตัดใหญ่ไม่ต้องนอน รพ. (Day Surgery)",
      "อุบัติเหตุ OPD ภายใน 24 ชม.", "มะเร็ง รังสีรักษา", "ผู้ป่วยนอก OPD รวมกายภาพบำบัด",
      "ค่าชดเชยนอน รพ. (MEB)", "นอน รพ. ทุกสาเหตุ", "นอนห้อง ICU (×2)", "นอน รพ. เพราะผ่าตัด (×2.5)",
    ]);
    expect(sheet.rows.every((r) => r.number === undefined)).toBe(true);
    expect(short(query("&room=0")).rows.map((r) => r.label)).not.toContain("ค่าห้องที่เข้าพักได้จริง ต่อวัน");
  });

  it("keeps every kept category in every language and at every age, with no number left on a name", () => {
    for (const lang of LANGS) {
      for (const age of [6, 8, 11, 35, 80]) {
        const sheet = short(query(`&l=${lang}`, age));
        const benefits = sheet.rows.slice(0, 6);
        expect(benefits.every((r) => r.kind === "row" && !/^\d+(\.\d+)?\.?\s/.test(r.label)), `${lang} ${age}`).toBe(true);
        expect(benefits.map((r) => r.tone)).toEqual(["head", 1, "head", 0, 1, 0]);
      }
    }
  });

  it("says the same of each plan as the whole table", () => {
    const card = iHealthyFullCard(query(), WHILE_CURRENT);
    const whole = brochureSheet(card, { keep: [0, 1, 2, 3, 4, 5], heading: "", notes: [] });
    const sheet = short(query());
    expect(sheet.limit).toEqual(whole.limit);
    const room = whole.rows.find((r) => r.number?.text === "1")!;
    expect(sheet.rows[0].cells.map((c) => c.text)).toEqual(room.cells.map((c) => c.text));
    const opd = sheet.rows[5].cells;
    expect(opd.map((c) => [c.text, c.cols])).toEqual([["ไม่คุ้มครอง", 2], ["6,000", 1], ["12,000", 1], ["60,000", 1], ["ตามที่จ่ายจริง", 1]]);
    expect(opd.filter((c) => c.note).map((c) => c.note)).toEqual(Array(3).fill("วงเงินรวม/ปี"));
  });

  it("adds up, on every plan and alone", () => {
    const { lines } = short(query()).premium!;
    const at = lines.findIndex((l) => l.total);
    lines[at].cells.forEach((total, i) => {
      expect(lines.slice(0, at).reduce((sum, l) => sum + number(l.cells[i]), 0)).toBe(number(total));
    });
    const one = short(query(), "Gold");
    const hero = one.short!.hero!;
    expect("amount" in hero.premium && hero.premium.amount).toBe(one.premium!.lines.at(-1)!.cells[0]);
    expect("others" in hero.premium && hero.premium.others).toHaveLength(2);
    // its other instalments are over the table, not under it as well
    expect(one.premium!.lines.filter((l) => l.total)).toHaveLength(1);
    expect(one.rows[0].cells[0].text).toBe("9,000 บาทต่อวัน");
  });

  it("leaves out an instalment the agent hides, and every price of a lapsed table", () => {
    const hidden = short(query("&hide=monthly"), "Gold").short!.hero!.premium;
    expect("others" in hidden && hidden.others.map((o) => o.label)).toEqual([WORDS.th.mode.semi]);
    const card = { ...iHealthyFullCard(query(), WHILE_CURRENT), premiumRows: [] };
    const facts = iHealthyFacts();
    const lapsed = shortSheet(card, {
      keep: [3], heading: "H", riders: [], w: WORDS.th, table,
      about: { base: "WLF99HX", coverage: "Full Coverage", plans: [facts.plans[3]], death: [], participationNote: "*", copayPercent: facts.copayPercent },
    });
    expect(lapsed.premium).toBeUndefined();
    expect(lapsed.short!.hero!.premium).toEqual({ ask: WORDS.th.share.askPrice });
    expect(lapsed.notes).toContain(WORDS.th.expiredCard);
  });

  it("names the daily cash and DCI in the browser as the card does on the server", () => {
    for (const lang of LANGS) {
      for (const extra of ["&r=MEB:2000", "&r=MEB:1000&r=DCI::500000", "&r="]) {
        const q = query(`${extra}&l=${lang}`);
        const riders = initialFrom(table, { ...Object.fromEntries(q), r: q.getAll("r") }).riders ?? [];
        // the card says "ทุกแผนเท่ากัน" in the heading, which the short quote takes off again
        const drawn = iHealthyCard(q, WHILE_CURRENT).rows.filter((r) => r.rider)
          .map(({ label, span }) => ({ label: label.replace(` · ${WORDS[lang].samePlans}`, ""), span }));
        const here = riderRows(
          WORDS[lang], lang, riders.find((r) => r.code === "MEB")?.plan, riders.find((r) => r.code === "DCI")?.sumAssured,
        ).map(({ label, span }) => ({ label, span }));
        expect(here).toEqual(drawn);
        expect(drawn.length).toBe(extra.includes("DCI") ? 6 : extra === "&r=" ? 0 : 4);
      }
    }
  });

  it("prices the compare page's plans at that page's own premiums", () => {
    const card = iHealthyCompareCard(query(), WHILE_CURRENT);
    const sheet = shortSheet(card, {
      keep: [0, 1, 2, 3], heading: "H", riders: [], w: WORDS.th, table,
      about: { base: "WLF99HX", coverage: "Full Coverage", plans: [], death: [], participationNote: "*", copayPercent: 20 },
    });
    expect(sheet.plans).toEqual(["Smart", "Bronze", "Silver", "Gold"]);
    expect(sheet.premium!.lines[0].cells).toEqual(card.premiumRows[0].cells.map((c) => c.text));
  });

  it("has its words in every language", () => {
    for (const lang of Object.keys(SHORT_WORDS) as Lang[]) {
      const { waiting, onlyOn, ...plain } = SHORT_WORDS[lang];
      for (const said of [...Object.values(plain), waiting(30, 120), onlyOn("20–28", ["Diamond"])]) expect(said.trim()).toBeTruthy();
    }
  });

  it("is asked for by short=1 and nothing else", () => {
    expect(["1", ["1", "0"]].map(shortAsked)).toEqual([true, true]);
    expect(["0", "", "true", null, undefined].map(shortAsked)).toEqual([false, false, false, false, false]);
  });

  it("is linked on its own route and revision", () => {
    expect(shortCardPath(table, IHEALTHY_OPENING, "zh")).toMatch(/^\/api\/ihealthy-card\/short\?.*&cv=[\w-]+-s\d+&l=zh$/);
    expect(shortComparePath(table, IHEALTHY_OPENING)).toMatch(/^\/api\/ihealthy-card\/compare\/short\?.*&cv=[\w-]+-s\d+$/);
    expect(compareCardPath(table, IHEALTHY_OPENING)).not.toContain("-s1");
    expect(chatCardPath(table, IHEALTHY_OPENING)).toMatch(/^\/api\/ihealthy-card\?.*-b\d+$/);
  });
});

describe("what a phone's table leaves out", () => {
  const card = iHealthyFullCard(query(), WHILE_CURRENT);
  const of = (keep: number[]) => brochureSheet(card, { keep, heading: "", notes: [] });
  it("names the categories and the plans that have them", () => {
    expect(missingCategories(of([0, 1, 2, 3, 4, 5]), of([1, 2, 3]))).toEqual({ categories: "20–28", plans: ["Diamond", "Platinum"] });
    expect(missingCategories(of([0, 1, 2, 3, 4, 5]), of([1, 2, 3, 4]))).toEqual({ categories: "24–28", plans: ["Platinum"] });
    expect(missingCategories(of([0, 1, 2, 3]), of([1, 2, 3]))).toBeUndefined();
  });
});
