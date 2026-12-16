import { describe, expect, it } from "vitest";
import { billPartsOf } from "@/lib/ihealthy-bill";
import { bandColours, BROCHURE_WORDS, brochureRows, brochureSheet, type SheetRow } from "@/lib/ihealthy-brochure";
import { sheetNames } from "@/lib/ihealthy-brochure-names";
import { billLines, compareSheetRows, fullSheetRows, wholeBaht } from "@/lib/ihealthy-brochure-rows";
import { compareLines, iHealthyCompareCard } from "@/lib/ihealthy-compare-card";
import { compareDailyCash } from "@/lib/ihealthy-compare-premiums";
import { iHealthyFacts, planLabel } from "@/lib/ihealthy-facts";
import { iHealthyFullCard } from "@/lib/ihealthy-full-card";
import { LANGS } from "@/lib/ihealthy-lang";
import { initialFrom } from "@/lib/ihealthy-link";
import { iHealthyTable } from "@/lib/ihealthy-table";
import { translateFacts } from "@/lib/ihealthy-translate";
import { WORDS } from "@/lib/ihealthy-words";

/** Pinned, as the card's own tests are: a lapsed rate table has no price at all. */
const WHILE_CURRENT = new Date("2026-12-16");
const CODES = ["SMART", "BRONZE", "SILVER", "GOLD", "DIAMOND", "PLATINUM"];
const query = (extra = "", age = 35) =>
  new URLSearchParams(`age=${age}&sex=M&base=WLF99HX&sa=50000&plan=GOLD&area=&cover=&mode=annual${extra}`);

/** Every square of the table, so a merge that overlaps or leaves a hole shows. */
function covered(rows: SheetRow[], plans: number): number[][] {
  const grid = rows.map(() => Array<number>(plans).fill(0));
  rows.forEach((row, y) => row.cells.forEach((c) => {
    for (let i = y; i < y + c.rows; i++) for (let x = c.col; x < c.col + c.cols; x++) grid[i][x]++;
  }));
  return grid;
}
const texts = (rows: SheetRow[], label: string) => {
  const y = rows.findIndex((r) => r.label === label);
  return { y, row: rows[y] };
};

describe("the brochure's table", () => {
  const full = iHealthyFullCard(query(), WHILE_CURRENT);
  const rows = brochureRows(full.rows.slice(1), 6, "ไม่คุ้มครอง");

  it("puts one answer in every square, whatever is merged", () => {
    for (const lang of LANGS) {
      for (const age of [6, 8, 11, 35, 80]) {
        for (const card of [iHealthyFullCard(query(`&l=${lang}`, age), WHILE_CURRENT), iHealthyCompareCard(query(`&l=${lang}`, age), WHILE_CURRENT)]) {
          const sold = card.columns.flatMap((c, i) => (c.sold ? [i] : []));
          for (const keep of [sold, ...sold.map((i) => [i])]) {
            const sheet = brochureSheet(card, { keep, heading: "", notes: [] });
            covered(sheet.rows, keep.length).forEach((line, y) => {
              expect(line.every((n) => n === (sheet.rows[y].kind === "band" ? 0 : 1)), `${lang} ${age} ${sheet.rows[y].label}`).toBe(true);
            });
            // no band over nothing
            sheet.rows.forEach((r, y) => { if (r.kind === "band") expect(sheet.rows[y + 1]?.kind).toBe("row"); });
          }
        }
      }
    }
  });

  it("says of every plan what the sheet says of it", () => {
    const said = full.rows.slice(1).filter((r) => r.cells.length > 0 && !r.pair);
    for (const r of said) {
      const name = r.label.replace(/^\d+\.\s+/, "");
      const { y } = texts(rows, name);
      if (y < 0) { expect(r.cells.every((c) => c.text === "-")).toBe(true); continue; }
      r.cells.forEach((cell, x) => {
        let over: string | undefined;
        rows.slice(0, y + 1).forEach((row, i) => row.cells.forEach((c) => {
          if (i + c.rows > y && c.col <= x && c.col + c.cols > x) over = c.text;
        }));
        expect(over).toBe(cell.text === "-" ? "ไม่คุ้มครอง" : cell.text.replace(" – ", "–"));
      });
    }
  });

  it("numbers a category once over its own rows", () => {
    expect(rows.flatMap((r) => (r.number ? [Number(r.number.text)] : []))).toEqual(Array.from({ length: 28 }, (_, i) => i + 1));
    rows.forEach((r, y) => {
      if (r.number) for (let i = 1; i < r.number.rows; i++) expect(rows[y + i].sub).toBe(true);
    });
  });

  it("gives OPD and physiotherapy one limit, said once", () => {
    const { row } = texts(rows, "ค่าแพทย์และยา OPD");
    expect(row.cells.filter((c) => c.tone === "plan").map((c) => [c.text, c.rows])).toEqual([["6,000", 2], ["12,000", 2], ["60,000", 2]]);
    expect(row.cells.find((c) => c.tone === "plan")?.note).toBeTruthy();
  });

  it("is brown for the two plans the brochure prints brown", () => {
    expect(bandColours(["Diamond"])).toEqual(bandColours(["Platinum"]));
    expect(bandColours(["Gold"])).not.toEqual(bandColours(["Platinum"]));
    expect(bandColours(["Gold", "Platinum"])).toEqual(bandColours(["Gold"]));
  });

  it("has its own words in every language", () => {
    for (const lang of LANGS) for (const word of Object.values(BROCHURE_WORDS[lang])) expect(word.trim()).toBeTruthy();
  });
});

describe("the printed page", () => {
  const table = iHealthyTable(WHILE_CURRENT);

  it("has the same table as the pictures", () => {
    for (const lang of LANGS) {
      const w = WORDS[lang];
      const facts = translateFacts(iHealthyFacts(), lang);
      for (const age of [6, 8, 35, 80]) {
        for (const room of [true, false]) {
          const q = query(`&l=${lang}${room ? "" : "&room=0"}`, age);
          const dailyCash = table.standard.plan[age - table.ageMin];
          const full = iHealthyFullCard(q, WHILE_CURRENT);
          const compare = iHealthyCompareCard(q, WHILE_CURRENT);
          const pictured = (card: typeof full | typeof compare, plans: string[]) => {
            const keep = plans.map((p) => card.columns.findIndex((c) => c.name === planLabel(p)));
            const { limit, rows } = brochureSheet(card, { keep, heading: "", notes: [] });
            return { limit, rows };
          };
          const printed = ([limit, ...rows]: typeof full.rows, plans: number) => ({
            limit: { label: limit.label, cells: limit.cells.map((c) => c.text) },
            rows: brochureRows(rows, plans, BROCHURE_WORDS[lang].notCovered),
          });
          const sold = CODES.filter((c) => full.columns.some((x) => x.sold && x.name === planLabel(c)));
          const four = CODES.filter((c) => compare.columns.some((x) => x.name === planLabel(c)));
          const extras = { lang, w, room, dailyCash };
          for (const plans of [sold, ...sold.map((p) => [p])]) {
            expect(printed(fullSheetRows(facts, sheetNames(lang), plans, age, extras), plans.length), `${lang} ${age} ${plans}`)
              .toEqual(pictured(full, plans));
          }
          for (const plans of [four, ...four.map((p) => [p])]) {
            expect(printed(compareSheetRows(facts.plans, compareLines(lang), plans, age, { ...extras, dailyCash: compareDailyCash(dailyCash, age, table.juvenileBelowAge) }), plans.length), `compare ${lang} ${age} ${plans}`)
              .toEqual(pictured(compare, plans));
          }
        }
      }
    }
  });

  it("bills each contract, and the contracts come to the total to the baht", () => {
    const riders = ["MEB:1000", "MEX:::2200", "DCI::500000", "CI123::1000000", "AP::500000", "PB:::BEYOND:40:F"];
    const all = riders.map((r) => `&r=${encodeURIComponent(r)}`).join("");
    for (const [extra, parts] of [["", 1], ["&r=", 0], [`&r=${encodeURIComponent(riders[0])}`, 1], [all, 6]] as const) {
      for (const age of [22, 35, 45, 58]) {
        for (const cover of ["", "D"]) {
          const q = query(extra, age);
          q.set("cover", cover);
          // the fixed package's 50,000 baht is under what six riders need of their base plan
          if (parts === 6) { q.set("base", "WLF99H"); q.set("sa", "1000000"); }
          const card = iHealthyFullCard(q, WHILE_CURRENT);
          const v = initialFrom(table, Object.fromEntries(q));
          const lines = billLines(table, v, CODES, "ฐาน", billPartsOf(q, WORDS.th, WHILE_CURRENT), "th");
          expect(lines.length, `${extra} ${age}`).toBe(2 + parts);
          const baht = (t: string) => Number(t.replace(/,/g, ""));
          CODES.forEach((_, i) => {
            const sum = lines.reduce((total, l) => total + baht(l.cells[i]), 0);
            expect(sum, `${extra} ${age} ${cover} ${CODES[i]}`).toBe(baht(card.premiumRows[0].cells[i].text));
          });
        }
      }
    }
  });

  it("gives the baht the satang make to the lines with the most of them", () => {
    expect(wholeBaht([670_198, 433_150, 130_000])).toEqual([6702, 4331, 1300]);
    expect(wholeBaht([100, 200])).toEqual([1, 2]);
    expect(wholeBaht([])).toEqual([]);
  });
});
