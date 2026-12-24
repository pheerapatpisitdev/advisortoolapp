/**
 * Numbers a person says in words, written as the digits the readers know (src/lib/assistant/common.ts):
 * "งบเดือนละสามพัน" → "งบเดือนละ3,000", "อายุสามสิบห้า" → "อายุ35", "สองล้านครึ่ง" → "2.5 ล้าน", "๔๒" → "42".
 *
 * An agent talking to their phone's keyboard writes numbers as words. Only a run that holds a scale
 * word (สิบ … ล้าน) or stands after a word that asks for a number is read: Thai is written without
 * spaces, so หก in หกล้ม and สาม in สามี are not numbers.
 */

const UNIT: Record<string, number> = {
  หนึ่ง: 1, นึง: 1, เอ็ด: 1, สอง: 2, ยี่: 2, สาม: 3, สี่: 4, ห้า: 5, หก: 6, เจ็ด: 7, แปด: 8, เก้า: 9,
};
const SCALE: [string, number][] = [["แสน", 100_000], ["หมื่น", 10_000], ["พัน", 1_000], ["ร้อย", 100], ["สิบ", 10]];

const U = Object.keys(UNIT).join("|");
const S = SCALE.map(([w]) => w).join("|");
/** the run ends where a word would go on: ห้า before ม is ห้าม, พัน before ธ is พันธ์ */
const END = String.raw`(?![\u0E30-\u0E3A\u0E47-\u0E4E]|ม(?![\u0E30-\u0E4E])|ธ|ง(?!บ)|ล้ม)`;
const RUN = new RegExp(String.raw`(?:(?:${U}|${S})\s?)*(?:ล้าน)?(?:(?:${U}|${S}|ครึ่ง)\s?)*(?:${U}|${S}|ล้าน|ครึ่ง)${END}`, "g");
const HAS_SCALE = new RegExp(`${S}|ล้าน`);
const HAS_COUNT = new RegExp(`${U}|ครึ่ง|(?:สิบ|ร้อย)\\s?ล้าน`);
/** a digit already there with a scale said after it: "2 ล้านครึ่ง", "3 พันห้า" */
const MIXED = new RegExp(String.raw`(\d+(?:\.\d+)?)\s*(ล้าน|${S})\s?(ครึ่ง|${U})${END}(?!\s?(?:ล้าน|${S}))`, "g");
/** words a lone unit after them is a number: "แผนสอง", "อายุเก้า" */
const LONE = new RegExp(String.raw`(แผน(?:ที่)?|อายุ)\s*(${U})${END}(?!\s?(?:${S}|ล้าน))`, "g");

/** under a million, as said: "สามหมื่นห้าพัน" 35,000; a unit left over after a big scale is its tenth ("สองพันห้า" 2,500) */
function below(words: string): number | undefined {
  let rest = words.replace(/\s/g, "");
  let total = 0;
  let last = 0;
  while (rest) {
    if (rest === "ครึ่ง") return last >= 100 ? total + last / 2 : undefined;
    const u = Object.keys(UNIT).find((w) => rest.startsWith(w));
    if (u) rest = rest.slice(u.length);
    const s = SCALE.find(([w]) => rest.startsWith(w));
    if (s) {
      rest = rest.slice(s[0].length);
      // scales only go down: "ร้อยพัน" is not a number
      if (last && s[1] >= last) return undefined;
      total += (u ? UNIT[u] : 1) * s[1];
      last = s[1];
    } else if (u) {
      total += rest === "" && last >= 100 ? UNIT[u] * (last / 10) : UNIT[u];
      return rest === "" ? total : undefined;
    } else return undefined;
  }
  return total;
}

function written(n: number): string {
  // a sum is written with its scale, the way coverIn reads one; anything smaller in digits
  if (n >= 1_000_000 && n % 10_000 === 0) return `${n / 1_000_000} ล้าน`;
  if (n >= 100_000 && n % 1_000 === 0) return `${n / 100_000} แสน`;
  return n >= 1_000 ? n.toLocaleString("en-US") : String(n);
}

export function thaiNumbers(text: string): string {
  return text
    .replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50))
    .replace(MIXED, (_all, n: string, scale: string, more: string) => {
      const by = scale === "ล้าน" ? 1_000_000 : SCALE.find(([w]) => w === scale)![1];
      return ` ${written(Math.round(Number(n) * by + (more === "ครึ่ง" ? by / 2 : UNIT[more] * (by / 10))))} `;
    })
    .replace(LONE, (_all, before: string, u: string) => `${before} ${UNIT[u]}`)
    .replace(RUN, (run: string, at: number, all: string) => {
      const said = run.trim();
      if (!HAS_SCALE.test(said)) return run;
      // "เรียบร้อย", "กี่ล้าน": a scale alone, or one that ends a word, is not a count
      if (!HAS_COUNT.test(said) && !/^(?:สิบ|พัน|หมื่น|แสน|ล้าน)/.test(said)) return run;
      if (/\d\s*$/.test(all.slice(0, at))) return run;
      if (!HAS_COUNT.test(said) && !/(?:งบ|ละ|ประมาณ|ไม่เกิน|สัก|ราว|ทุน)\s*$/.test(all.slice(0, at))) return run;
      const i = said.indexOf("ล้าน");
      let n: number | undefined;
      if (i < 0) n = below(said);
      else {
        const front = said.slice(0, i).trim();
        const back = said.slice(i + 4).trim();
        const many = front === "ครึ่ง" ? 0.5 : front ? below(front) : 1;
        const more = !back || (!front && /^(?:นึง|หนึ่ง)$/.test(back)) ? 0
          : back === "ครึ่ง" ? 500_000 : UNIT[back] ? UNIT[back] * 100_000 : below(back);
        n = many === undefined || more === undefined ? undefined : many * 1_000_000 + more;
      }
      if (n === undefined) return run;
      return `${written(Math.round(n))}${/\s$/.test(run) ? " " : ""}`;
    });
}
