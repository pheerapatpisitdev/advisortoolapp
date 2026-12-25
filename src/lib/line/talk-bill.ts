import { paysNothing } from "@/lib/auth/access";
import { viewerOfAgent } from "@/lib/auth/viewer";
import { UNCOUNTED, WALLET_FROZEN } from "@/lib/auth/quota";
import { memberAccess, PASS_EXPIRED, passOpen } from "@/lib/members/access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { notePrep, type PrepUse } from "@/lib/line/prep-store";
import { priceBaht } from "@/lib/wallet/prices";
import { holdWallet, releaseWallet, settleWallet, walletFrozen, walletPrices, walletSettings } from "@/lib/wallet/store";

/**
 * What an agent pays for an answer the AI writes in LINE (owner, 2026-12-24: "หักจากกระเป๋าตัวแทน"): one fixed price
 * from the owner's list (lineAsk), whatever the answer cost. Premiums, comparing, the account's own figures and small
 * talk stay free. The price is set aside before the AI is called and taken only once LINE has the answer; an answer
 * that says the system has nothing, one that failed, and one that never reached the chat give it back.
 *
 * Nobody is charged before they have been told: an agent's first answer is on the house, with the price of the next
 * under it. A message LINE sends twice is answered once (claimEvent), and a hold is settled once — settling deletes it.
 */

export const LINE_ASK_ROUND = "line-ask";
/** the line in ins_audit that says this agent has been told the price */
export const TOLD = "line-ask-told";

export type Bill =
  | { kind: "free" }
  | { kind: "first"; agentId: string; satang: number }
  | { kind: "wallet"; holdId: string; satang: number };

/** where an answer's bill waits until the answer has gone out, or has not */
export interface Till { bill?: Bill; costThb?: number; /** a reply of เตรียมนัด, free and counted (prep-store.ts) */ prep?: PrepUse }

async function told(agentId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin().from("ins_audit").select("id").eq("agent_id", agentId).eq("action", TOLD).limit(1);
  if (error) throw new Error(`told not read: ${error.message}`);
  return (data ?? []).length > 0;
}

const FREE_STILL = "คิดเบี้ย เทียบแผน และดูยอดเงินยังใช้ฟรีเหมือนเดิม";

export const priceNotice = (satang: number): string =>
  `คำตอบแรกนี้ฟรีครับ ครั้งต่อไปถ้าถามเรื่องแบบประกัน หักจากกระเป๋าคำตอบละ ${priceBaht(satang)} บาท ส่วน${FREE_STILL}`;

export const askShort = (satang: number): string =>
  `เงินในกระเป๋าไม่พอสำหรับคำตอบนี้ครับ คำตอบละ ${priceBaht(satang)} บาท เติมได้ที่เมนูกระเป๋าเงินในเว็บ\n${FREE_STILL}`;

/** asks for one answer and says who pays; an account or a wallet that cannot be read is refused, never answered unpaid */
export async function openBill(agentId: string): Promise<{ ok: true; bill: Bill } | { ok: false; refusal: string }> {
  try {
    const viewer = await viewerOfAgent(agentId);
    if (!viewer || viewer.kind === "demo" || viewer.kind === "super") return { ok: false, refusal: "บัญชีนี้ยังใช้ส่วนนี้ไม่ได้ครับ" };
    if (paysNothing(viewer)) return { ok: true, bill: { kind: "free" } };
    if (!passOpen(await memberAccess(viewer))) return { ok: false, refusal: PASS_EXPIRED };
    const [settings, prices, knows] = await Promise.all([walletSettings(), walletPrices(), told(agentId)]);
    if (!settings.enabled) return { ok: false, refusal: `ตอนนี้ระบบกระเป๋าเงินปิดอยู่ครับ ${FREE_STILL}` };
    const satang = prices.lineAsk;
    if (!knows) return { ok: true, bill: { kind: "first", agentId, satang } };
    const holdId = await holdWallet(agentId, satang, LINE_ASK_ROUND);
    if (holdId) return { ok: true, bill: { kind: "wallet", holdId, satang } };
    return { ok: false, refusal: (await walletFrozen(agentId)) ? WALLET_FROZEN : askShort(satang) };
  } catch (e) {
    console.error("[line] answer not billed, refused:", e instanceof Error ? e.message : e);
    return { ok: false, refusal: UNCOUNTED.replace("นับรอบฟรี", "เช็กยอดเงิน") };
  }
}

/**
 * Closes the bill in the till: taken when the answer went out, given back when it did not. Once only, and it never
 * throws: a settle that fails leaves the hold to be swept back to the agent in fifteen minutes.
 */
export async function closeTill(till: Till, sent: boolean): Promise<void> {
  const { bill, costThb = 0, prep } = till;
  delete till.bill;
  delete till.prep;
  if (prep && sent) await notePrep(prep).catch((e) => console.error("[line] prep not counted:", e instanceof Error ? e.message : e));
  if (!bill || bill.kind === "free") return;
  try {
    if (bill.kind === "wallet") {
      if (!sent) return await releaseWallet(bill.holdId);
      if (await settleWallet(bill.holdId, bill.satang, costThb) === null) console.error("[line] answer sent, but its hold was gone: not charged");
      return;
    }
    if (!sent) return;
    const { error } = await supabaseAdmin().from("ins_audit").insert({ agent_id: bill.agentId, action: TOLD, target: null, detail: { satang: bill.satang } });
    // not written down: the next answer is a first one again, in the agent's favour
    if (error) console.error("[line] price told, not written down:", error.message);
  } catch (e) {
    console.error("[line] answer's bill not closed:", e instanceof Error ? e.message : e);
  }
}
