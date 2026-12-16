import type { CardCell, CardColumn } from "@/lib/ihealthy-card";
import type { FullTableRow } from "@/lib/ihealthy-full-card";
import type { Lang } from "@/lib/ihealthy-lang";

/**
 * Sending one plan instead of all of them (owner, 2026-12-16, mockup
 * https://claude.ai/artifact/KZtj5McU5cKZPMAj1tWDC3): the agent picks a plan over the send
 * buttons of either iHealthy page, and the pictures, the copied text, the PDF and the printed
 * sheet are about that plan alone. Nothing picked is every plan, as it always was.
 *
 * Its own file, and the cards are cut after they are made: the modules that make them
 * (ihealthy-card.ts, ihealthy-full-card.ts, ihealthy-compare-card.ts) are part of the drawing
 * code the clips' Remotion image is built from, and no clip sends one plan this way.
 */

/** The address key a picture or PDF reads: `only=SILVER`. */
export const ONLY_KEY = "only";

const CODES = ["SMART", "BRONZE", "SILVER", "GOLD", "DIAMOND", "PLATINUM"];

/** The plan an address asks for alone, or nothing — a name no plan has says nothing. */
export function onlyFrom(value: string | string[] | null | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v && CODES.includes(v) ? v : undefined;
}

/** What the addresses end with for this plan; nothing for every plan, so the old links stay as they were. */
export const onlyPart = (code: string | undefined): string => (code ? `&${ONLY_KEY}=${code}` : "");

/** What a table prints where a plan does not pay. */
const NO_COVER = "-";

interface Cuttable {
  columns: CardColumn[];
  rows: FullTableRow[];
  premiumRows: { label: string; cells: CardCell[] }[];
}

/**
 * A card's table cut to one of its columns: the rows the plan pays, and no heading left over
 * nothing. "ทุกแผนเท่ากัน" goes as well, there being no other plan on the picture to equal.
 */
export function cutToColumn<T extends Cuttable>(card: T, column: number, samePlans: string): T {
  const alone = (text: string) => text.replace(` · ${samePlans}`, "");
  const paid = card.rows.flatMap((r): FullTableRow[] => {
    if (r.kind === "group" || r.kind === "heading") return [{ ...r, label: alone(r.label) }];
    if (r.span !== undefined) return r.span === NO_COVER ? [] : [{ ...r, span: alone(r.span) }];
    const cell = r.cells[column];
    return cell.text === NO_COVER ? [] : [{ ...r, cells: [cell] }];
  });
  // A category's heading stands over its sub-rows, a group's over anything but another group. The
  // one daily-cash row closing the table is nobody's: Smart has none of the last group's benefits,
  // and the group's name must not be left over that row. A rider's own group is over such rows.
  const categories = paid.filter((r, i) => r.kind !== "heading" || paid[i + 1]?.kind === "sub");
  const rows = categories.filter((r, i) => {
    if (r.kind !== "group") return true;
    const next = categories[i + 1];
    return next !== undefined && next.kind !== "group" && (r.rider === true || next.span === undefined);
  });
  return {
    ...card,
    columns: [card.columns[column]],
    rows,
    premiumRows: card.premiumRows.map((r) => ({ ...r, cells: [r.cells[column]] })),
  };
}

/** A picture's query with the plan sent alone as the plan it prices, so the two cannot differ. */
export function pricedAlone(query: URLSearchParams): URLSearchParams {
  const only = onlyFrom(query.get(ONLY_KEY));
  if (!only) return query;
  const priced = new URLSearchParams(query);
  priced.set("plan", only);
  return priced;
}

export interface OnlyWords {
  /** over the buttons */
  title: string;
  /** the button that keeps every plan */
  all: (plans: number) => string;
  /** under the buttons, one plan picked */
  one: (plan: string) => string;
  /** under the buttons, every plan */
  every: (plans: number) => string;
  /** the same on the calculator, whose quote card is about the plan being priced */
  everyLit: (plans: number, plan: string) => string;
  /** what the send panel calls the table's picture */
  table: (plan: string) => string;
  /** the compare text's life line where it lists one plan */
  life: (sum: string) => string;
}

export const ONLY_WORDS: Record<Lang, OnlyWords> = {
  th: {
    title: "ส่งแผนไหนให้ลูกค้า",
    all: (n) => `ทุกแผน (เทียบ ${n} แผน)`,
    one: (p) => `รูป ข้อความ และ PDF จะมีเฉพาะแผน ${p}`,
    every: (n) => `รูป ข้อความ และ PDF มีครบ ${n} แผน`,
    everyLit: (n, p) => `ตารางและ PDF มีครบ ${n} แผน การ์ดเบี้ยเน้นแผน ${p} ที่คำนวณอยู่`,
    table: (p) => `ตาราง ${p}`,
    life: (sum) => `ทุนประกันชีวิต ${sum}`,
  },
  en: {
    title: "Which plan to send",
    all: (n) => `All plans (compare ${n})`,
    one: (p) => `Pictures, text and PDF will show ${p} only`,
    every: (n) => `Pictures, text and PDF show all ${n} plans`,
    everyLit: (n, p) => `The table and PDF show all ${n} plans; the quote card highlights ${p}`,
    table: (p) => `${p} table`,
    life: (sum) => `Life cover: ${sum}`,
  },
  zh: {
    title: "发送哪个方案",
    all: (n) => `全部方案（对比 ${n} 个）`,
    one: (p) => `图片、文字和PDF仅包含 ${p} 方案`,
    every: (n) => `图片、文字和PDF包含全部 ${n} 个方案`,
    everyLit: (n, p) => `保障表和PDF包含全部 ${n} 个方案，报价卡突出显示 ${p}`,
    table: (p) => `${p} 保障表`,
    life: (sum) => `寿险保额 ${sum}`,
  },
  ru: {
    title: "Какой план отправить",
    all: (n) => `Все планы (сравнение: ${n})`,
    one: (p) => `В картинках, тексте и PDF будет только план ${p}`,
    every: (n) => `В картинках, тексте и PDF все планы (${n})`,
    everyLit: (n, p) => `В таблице и PDF все планы (${n}), на карточке выделен ${p}`,
    table: (p) => `Таблица ${p}`,
    life: (sum) => `Страховая сумма: ${sum}`,
  },
  my: {
    title: "မည်သည့်အစီအစဉ်ကို ပို့မည်နည်း",
    all: (n) => `အစီအစဉ်အားလုံး (${n} ခု နှိုင်းယှဉ်)`,
    one: (p) => `ပုံ၊ စာနှင့် PDF တွင် ${p} အစီအစဉ်သာ ပါမည်`,
    every: (n) => `ပုံ၊ စာနှင့် PDF တွင် အစီအစဉ် ${n} ခုလုံး ပါသည်`,
    everyLit: (n, p) => `ဇယားနှင့် PDF တွင် အစီအစဉ် ${n} ခုလုံး ပါပြီး ပရီမီယံကတ်တွင် ${p} ကို ထင်ရှားစွာ ပြထားသည်`,
    table: (p) => `${p} ဇယား`,
    life: (sum) => `အသက်အာမခံ ${sum}`,
  },
  fr: {
    title: "Quelle formule envoyer",
    all: (n) => `Toutes les formules (comparer ${n})`,
    one: (p) => `Images, texte et PDF ne montreront que ${p}`,
    every: (n) => `Images, texte et PDF montrent les ${n} formules`,
    everyLit: (n, p) => `Le tableau et le PDF montrent les ${n} formules ; la carte met ${p} en évidence`,
    table: (p) => `Tableau ${p}`,
    life: (sum) => `Assurance vie : ${sum}`,
  },
  de: {
    title: "Welchen Tarif senden",
    all: (n) => `Alle Tarife (${n} im Vergleich)`,
    one: (p) => `Bilder, Text und PDF zeigen nur ${p}`,
    every: (n) => `Bilder, Text und PDF zeigen alle ${n} Tarife`,
    everyLit: (n, p) => `Tabelle und PDF zeigen alle ${n} Tarife, die Karte hebt ${p} hervor`,
    table: (p) => `Tabelle ${p}`,
    life: (sum) => `Lebensversicherung: ${sum}`,
  },
};
