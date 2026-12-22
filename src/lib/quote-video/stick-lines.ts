/**
 * Where the words written on a แอนิเมชันแบบใหม่ clip break into lines (owner, 2026-12-20: the opening question wrapped to
 * six lines, over the chapter label and the picture, and a long caption hung to the left). A line ends at a space of the
 * voice where it can, a number keeps its unit and the word before it ("ตอนอายุ 50", "585,666 บาท"), and no line is wider
 * than its box: the widths are the font's own, so nothing is left to the browser's wrapping.
 */

/** the advance of each letter of Prompt 600 in em, from the font file; 400 is no wider */
const WIDTHS: [number, string][] = [
  [0.18, "."], [0.23, "!"], [0.26, "lI"], [0.27, "ij"], [0.3, ","], [0.31, "เใ"], [0.34, "ะ"], [0.35, "โไ() "],
  [0.37, "f"], [0.38, "1"], [0.39, "tJ"], [0.41, "-r"], [0.42, "าำ"], [0.5, "/s"], [0.51, "z"], [0.52, "ร?"],
  [0.54, "7cL"], [0.55, "F"], [0.56, "ธE"], [0.57, "วฯS"], [0.58, "235a"], [0.59, "จแT"], [0.6, "e"],
  [0.61, "4ขชhknuvyZ"], [0.62, "689ฃฉซฐลอ"], [0.63, "หๆP"], [0.64, "ฆงฑทนมสฮoR"], [0.65, "กคฅถบปยฤx"],
  [0.66, "ผฝภษB"], [0.67, "ฎฏศฬbdgpq"], [0.69, "0ดตC"], [0.7, "DGKN"], [0.71, "HU"], [0.73, "Y"], [0.75, "X"],
  [0.77, "ฟAV"], [0.79, "พ"], [0.81, "OQ"], [0.83, "M"], [0.84, "w"], [0.87, "m"], [0.89, "%"], [0.99, "ฌณW"],
  [1.01, "ญ"], [1.05, "ฒ"],
];
const WIDE = new Map(WIDTHS.flatMap(([em, letters]) => [...letters].map((c) => [c, em] as const)));
const SPACE = WIDE.get(" ")!;
/** vowels and tone marks written above or below a letter take no width */
const MARK = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/;
export const emOf = (text: string): number => [...text].reduce((n, c) => n + (MARK.test(c) ? 0 : WIDE.get(c) ?? 0.63), 0);

const isNumber = (w: string) => /^[\d,.]+%?$/.test(w);
const UNIT = /^(บาท|ปี|%|ล้าน|โรค|วัน|เดือน|ครั้ง|เท่า|ข้อ|อย่าง|เรื่อง|สิ่ง|ต่อ)/;
/** two words of the voice that stay on one line: a number with its unit, "อายุ 50", "วันละ 137" */
export const holds = (a: string | undefined, b: string | undefined): boolean =>
  a !== undefined && b !== undefined && ((isNumber(a) && UNIT.test(b)) || (isNumber(b) && /(อายุ|ที่|ละ|แค่|เพียง)$/.test(a)));
/** inside a phrase: words that read badly at the start of a line, and words that read badly at the end of one */
const CLINGS = /^(ๆ|ค่ะ|คะ|นะ|ละ|ไหม|เอง|กัน|ได้|แล้ว|ไว้|ไป|มา|ขึ้น|อยู่|เลย|นี้|นั้น|หนึ่ง|ไหน|ต่อ)/;
const LEADS = /(การ|ตอบ|ความ|ที่|ให้|ใน|จาก|ของ|และ|หรือ|กับ|เป็น|ไม่|จะ|ได้|ถ้า|ว่า|วัน|คน|ผู้|เพื่อ|ต้อง|ถึง|แทน|ทุก|เงิน|ค่า|แค่|คุณ|เรา|พ่อ)$/;

/** part of a line: the letters of the voice's word k */
export interface Run { k: number; text: string }

const thai = new Intl.Segmenter("th", { granularity: "word" });

/**
 * The words on at most `most` lines of `width` px in letters of `size` px, as even as they can be, with what the breaks
 * cost (a space is free, inside a phrase is not); null when they do not fit. `first` is the first word's place in the voice.
 */
export function linesFor(words: string[], first: number, width: number, size: number, most: number): { lines: Run[][]; cost: number } | null {
  const atoms = words.flatMap((w, i) => [...thai.segment(w)].map((s, j) => ({ i, text: s.segment, em: emOf(s.segment), head: j === 0 })));
  const n = atoms.length;
  const room = width / size;
  const breakCost = (a: number) => {
    const x = atoms[a];
    const before = atoms[a - 1];
    if (x.head) return holds(words[x.i - 1], words[x.i]) ? 300 : 0;
    return 60 + (CLINGS.test(x.text) ? 200 : 0) + (LEADS.test(before.text) ? 90 : 0) + (/^[\d,.]/.test(x.text) || /[\d,.]$/.test(before.text) ? 200 : 0);
  };
  // best[row][b]: the cheapest way to put the first b atoms on `row` lines, and where its last line starts
  const best: ({ cost: number; from: number } | null)[][] = [Array(n + 1).fill(null)];
  best[0][0] = { cost: 0, from: 0 };
  let win: { cost: number; row: number } | null = null;
  for (let row = 1; row <= most; row++) {
    best[row] = Array(n + 1).fill(null);
    for (let a = 0; a < n; a++) {
      const prev = best[row - 1][a];
      if (!prev) continue;
      let em = 0;
      for (let b = a + 1; b <= n; b++) {
        em += atoms[b - 1].em + (atoms[b - 1].head && b - 1 > a ? SPACE : 0);
        if (em > room) break;
        const cost = prev.cost + ((room - em) / room) ** 2 * 40 + (b < n ? breakCost(b) : 0);
        const had = best[row][b];
        if (!had || cost < had.cost) best[row][b] = { cost, from: a };
      }
    }
    const end = best[row][n];
    if (end && (!win || end.cost + row * 6 < win.cost)) win = { cost: end.cost + row * 6, row };
  }
  if (!win) return null;
  const lines: Run[][] = [];
  for (let row = win.row, b = n; row > 0; row--) {
    const a = best[row][b]!.from;
    const runs: Run[] = [];
    for (const x of atoms.slice(a, b)) {
      const last = runs[runs.length - 1];
      if (last?.k === first + x.i) last.text += x.text;
      else {
        if (last) last.text += " ";
        runs.push({ k: first + x.i, text: x.text });
      }
    }
    lines.unshift(runs);
    b = a;
  }
  return { lines, cost: win.cost };
}

/** words no line breaking fits: one line, left to the browser to wrap (`loose`) */
const asOne = (words: string[], first: number): Run[][] => [words.map((w, i) => ({ k: first + i, text: i < words.length - 1 ? `${w} ` : w }))];

/** line height of the opening question, in its letters' size */
export const HOOK_LINE = 1.35;
/** the opening question in the largest letters that break well inside a box this wide and high; under 50 px only when it must */
export function hookLines(words: string[], width: number, height: number): { size: number; lines: Run[][]; loose?: true } {
  let got: { size: number; lines: Run[][]; score: number } | null = null;
  for (const size of [76, 68, 60, 56, 52, 50, 46, 42, 38, 34]) {
    if (size < 50 && got) break;
    const l = linesFor(words, 0, width, size, Math.floor(height / (size * HOOK_LINE)));
    if (!l) continue;
    const score = l.cost + (76 - size) * 5;
    if (!got || score < got.score) got = { size, lines: l.lines, score };
  }
  return got ? { size: got.size, lines: got.lines } : { size: 34, lines: asOne(words, 0), loose: true };
}

/** what is written at once under the stage: the voice's words it covers and its lines */
export interface CaptionPage { ks: number[]; lines: Run[][]; loose?: true }
/** the voice from word `from` on as captions of two lines; a phrase longer than a line takes a page of its own */
export function captionPages(words: string[], from: number, width: number, size: number): CaptionPage[] {
  const groups: number[][] = [];
  let len = 0;
  for (let k = from; k < words.length; k++) {
    let ahead = words[k].length;
    for (let j = k; holds(words[j], words[j + 1]); j++) ahead += 1 + words[j + 1].length;
    const held = k > from && holds(words[k - 1], words[k]);
    if (!groups.length || (!held && len + ahead > 30)) { groups.push([]); len = 0; }
    groups[groups.length - 1].push(k);
    len += words[k].length + 1;
  }
  const pages: CaptionPage[] = [];
  for (const ks of groups) {
    const said = ks.map((k) => words[k]);
    const broken = linesFor(said, ks[0], width, size, 1) ?? linesFor(said, ks[0], width, size, 3);
    const lines = broken?.lines ?? asOne(said, ks[0]);
    const page = pages[pages.length - 1];
    if (broken && page && !page.loose && page.lines.length + lines.length <= 2) {
      page.ks.push(...ks);
      page.lines.push(...lines);
    } else pages.push({ ks, lines, ...(broken ? {} : { loose: true as const }) });
  }
  return pages;
}
