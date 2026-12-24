import { assembleKnowledge } from "@/lib/copilot/knowledge";
import { iHealthyFacts, isHeading, planLabel, type BenefitRow } from "@/lib/ihealthy-facts";
import { iHealthyTable } from "@/lib/ihealthy-table";
import { plansFor } from "@/lib/ihealthy-quote";

/**
 * The plans' own documents, as the daily chat review reads them (./review).
 *
 * The library the chat answers from, opened by the day's whole conversation instead of one
 * question, and without the back office's typed notes: a note is what is being checked, not what
 * it is checked against. The company's handbook is open here although it is kept from customers —
 * the owner is the only one who reads a proposal — and its own heading says ใช้ภายใน.
 */
export async function planDocuments(conversation: string): Promise<string> {
  const library = await assembleKnowledge(conversation, { lifeProtect: true, agent: true, notes: false });
  return `${library}\n\n${benefitSheet()}`;
}

/**
 * iHealthy Ultra's benefit sheet for all six plans. The library leaves it to the health brain,
 * which sends one plan's column; a proposal says which plans have a thing, so it needs them all.
 * Plans that read the same are said together.
 */
export function benefitSheet(): string {
  const { plans, rows, terms, juvenileBelowAge } = iHealthyFacts();
  const table = iHealthyTable();
  const child = plansFor(table, table.ageMin).map((p) => planLabel(p.code)).join(", ");
  const money = (n: number) => n.toLocaleString("en-US");
  const bySame = (cells: Record<string, string>) => {
    const said = new Map<string, string[]>();
    for (const p of plans) if (cells[p.code]) said.set(cells[p.code], [...(said.get(cells[p.code]) ?? []), planLabel(p.code)]);
    return [...said].map(([value, who]) => `${who.join(", ")}: ${value}`).join(" | ");
  };
  return [
    "## ตารางผลประโยชน์ iHealthy Ultra ทุกแผน",
    `- รับอายุ ${table.ageMin}–${table.ageMax} ปี ต่ออายุได้ถึงอายุ ${terms.renewalToAge} ปี · อายุต่ำกว่า ${juvenileBelowAge} ปี ซื้อได้เฉพาะ ${child}`,
    `- ระยะรอคอย ${terms.waitingDays} วัน · โรคเหล่านี้รอ ${terms.specialWaitingDays} วัน: ${terms.specialWaitingDiseases.join(", ")} · อุบัติเหตุไม่มีระยะรอคอย`,
    `- วงเงินต่อปี: ${plans.map((p) => `${planLabel(p.code)} ${money(p.annualMax)}`).join(" · ")}`,
    `- แบบมีความรับผิดส่วนแรก (deductible) กำหนดตามแผน ต่อปี เลือกจำนวนเองไม่ได้: ${plans.map((p) => `${planLabel(p.code)} ${money(p.deductible)}`).join(" · ")} · มีแบบไม่มี deductible ด้วย`,
    ...rows.filter((r): r is BenefitRow => !isHeading(r))
      .map((r) => `- ${r.title}${r.limit ? ` (${r.limit})` : ""} — ${bySame(r.adult)}`),
  ].join("\n");
}
