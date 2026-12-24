/**
 * What the daily review's proposals are held to before the owner sees them (owner, 2026-12-24).
 *
 * The review used to write answers from the chats alone, so a note could disagree with the plans' own
 * documents. It is now shown those documents (./review), and names the heading each answer rests on. This is the half that does not take its word for it: the heading
 * has to be one the documents have, and every figure has to be written in them. What fails is not
 * dropped — it carries a [ตรวจ: …], which is what already keeps ใช้ from being pressed until the
 * owner has settled it.
 *
 * It is a net, not a proof: a figure that is in the documents under another plan passes here. Reading
 * the two against each other is the model's half, and the owner's press is still the last word.
 *
 * Browser-safe: the page reads `splitBasis`, so nothing here touches a file or the database.
 */

/** what the model writes when an answer states no fact, only asks or hands over */
export const NO_FACT = "ไม่ต้องใช้เอกสาร";

/** what the two columns take (20260926_chat_transcripts.sql) */
const MAX_ANSWER = 2000;
const MAX_EVIDENCE = 400;

const BASIS = "\nเทียบกับเอกสาร: ";

const flat = (s: string) => s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();

export interface Heading {
  /** as the page shows it: a sub-heading with its document's name before it, since most plans have the same ones */
  label: string;
  /** as a proposal calls it: its own words, without the marks */
  name: string;
  /** under a document the company marks for internal use */
  internal: boolean;
}

/** Every heading of the documents. */
export function headingsOf(documents: string): Heading[] {
  let parent = "";
  return documents.split("\n").flatMap((line) => {
    const m = /^(#{2,4})\s+(.+)$/.exec(line);
    if (!m) return [];
    const own = m[2].trim();
    if (m[1] === "##") parent = own;
    const label = own === parent || !parent ? own : `${parent} › ${own}`;
    return [{ label, name: flat(own), internal: /ใช้ภายใน/.test(parent) }];
  });
}

/** The headings a proposal names that the documents really have; a name nobody wrote is left out. */
export function realBasis(raw: unknown, headings: Heading[]): Heading[] {
  const named = [raw].flat()
    .filter((x): x is string => typeof x === "string")
    .map((x) => flat(x.replace(/^#+\s*/, "")))
    // a word or two would be inside some heading whatever it was
    .filter((x) => x.length >= 6);
  const hits = headings.filter((h) => named.some((n) => h.name.startsWith(n) || n === flat(h.label)));
  return hits.filter((h, i) => hits.findIndex((x) => x.label === h.label) === i);
}

const SCALE: Record<string, number> = { ล้าน: 1_000_000, แสน: 100_000, หมื่น: 10_000, พัน: 1_000, million: 1_000_000 };
const NUMBER = /(\d[\d,]*(?:\.\d+)?)(?:\s*(ล้าน|แสน|หมื่น|พัน|million))?/gi;
const UNIT = /^\s*(?:บาท|ปี|วัน|เดือน|เท่า|โรค|ครั้ง|%|เปอร์เซ็นต์|thb|baht|years?|days?|months?|times)/i;

const valueOf = (digits: string, scale?: string) =>
  Number(digits.replace(/,/g, "")) * (scale ? SCALE[scale.toLowerCase()] : 1);

const numbersIn = (text: string) => new Set([...text.matchAll(NUMBER)].map((m) => valueOf(m[1], m[2])));

/** The figures an answer states, with their units, that neither the documents nor the question holds. */
export function strangeFigures(answer: string, question: string, documents: string): string[] {
  const known = numbersIn(`${documents}\n${question}`);
  const out: string[] = [];
  for (const m of answer.matchAll(NUMBER)) {
    const unit = UNIT.exec(answer.slice(m.index + m[0].length))?.[0];
    if (!unit || known.has(valueOf(m[1], m[2]))) continue;
    out.push(`${m[0].trim()}${unit}`.trim());
  }
  return [...new Set(out)];
}

export interface Draft {
  question: string;
  evidence: string;
  answer: string;
  /** as the model sent it */
  basis?: unknown;
}

/**
 * One proposal, checked. The company's handbook marked for internal use may show an answer to be
 * wrong, but whether its words reach a customer is the owner's say, so resting on it alone is a doubt.
 */
export function checkDraft(draft: Draft, documents: string): { evidence: string; answer: string } {
  const basis = realBasis(draft.basis, headingsOf(documents));
  const strange = strangeFigures(draft.answer, draft.question, documents);
  const noFact = [draft.basis].flat().some((b) => b === NO_FACT);

  const doubts: string[] = [];
  if (strange.length) doubts.push(`ไม่พบตัวเลข ${strange.join(", ")} ในเอกสารแผน`);
  if (!basis.length && !noFact) doubts.push("ไม่พบเรื่องนี้ในเอกสารแผน ยืนยันก่อนใช้");
  if (basis.length && basis.every((b) => b.internal)) doubts.push("มาจากคู่มือที่บริษัทระบุว่าใช้ภายใน");

  const marks = doubts.map((d) => ` [ตรวจ: ${d}]`).join("");
  const source = basis.length ? `${BASIS}${basis.slice(0, 2).map((b) => b.label).join(" · ").slice(0, 150)}` : "";
  return {
    answer: draft.answer.slice(0, MAX_ANSWER - marks.length) + marks,
    evidence: draft.evidence.slice(0, MAX_EVIDENCE - source.length) + source,
  };
}

/** What the page shows apart: the words from the chat, and the document the answer was held to. */
export function splitBasis(evidence: string): { chat: string; basis: string } {
  const at = evidence.lastIndexOf(BASIS);
  return at < 0 ? { chat: evidence, basis: "" } : { chat: evidence.slice(0, at), basis: evidence.slice(at + BASIS.length) };
}
