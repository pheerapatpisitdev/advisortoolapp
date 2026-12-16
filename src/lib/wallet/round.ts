import { AsyncLocalStorage } from "node:async_hooks";
import { asWho, nameRound, noteCharge } from "@/lib/ai/who";
import type { EditPass } from "@/lib/content/clip";
import { chargeSatang, holdSatangFor } from "./money";
import { releaseWallet, returnFreeRound, settleWallet } from "./store";

/**
 * Who pays for an AI round, and — when it is the agent's wallet — what the round really cost.
 *
 * The usage ledger says what each call cost but not whose round it was, and a round is many
 * calls (a planner, writers, a proofreader, a picture). So while a wallet round runs it carries
 * a meter in async context: the AI client adds every call's cost to it as it records the call
 * (src/lib/ai/client.ts), and when the round is over the meter is what is charged. Two rounds
 * running at once each have their own.
 */

/** `agentId`: whose round it is, written on its ledger lines (src/lib/ai/who.ts) */
export type WalletPass = { ok: true; paidBy: "wallet"; holdId: string; heldSatang: number; multiplier: number; agentId?: string };
/** `auditId`: the round's line in ins_audit, renamed when the round is handed back */
export type FreePass = { ok: true; paidBy: "free"; auditId: number; agentId?: string };
export type RoundPass = { ok: false; refusal: string } | { ok: true; paidBy: "staff"; agentId?: string } | FreePass | WalletPass;

/** `fixedSatang`: the round's fixed price, once the round knows it (chargeFixed); null charges the cost */
interface Meter { spentThb: number; fixedSatang: number | null }
const meters = new AsyncLocalStorage<Meter>();

/** a call's cost, added to the wallet round it belongs to; outside one it is only the owner's */
export function meterCost(thb: number): void {
  const meter = meters.getStore();
  if (meter && Number.isFinite(thb) && thb > 0) meter.spentThb += thb;
}

/**
 * Prices the wallet round this runs in at a fixed price instead of its cost (owner, 2026-10-12:
 * a picture, a read of a picture — src/lib/wallet/prices.ts). Called once the round knows what
 * it will make: a picture by the painter actually chosen. Outside a wallet round — the owner, a
 * free round — it does nothing. The charge still never passes the hold.
 */
export function chargeFixed(satang: number): void {
  const meter = meters.getStore();
  if (meter && Number.isSafeInteger(satang) && satang >= 0) meter.fixedSatang = satang;
}

/** what a delivered wallet round is charged: its fixed price, or its cost times the multiplier — never past the hold */
export function roundCharge(meter: Meter, pass: WalletPass): number {
  if (meter.fixedSatang !== null) return Math.min(meter.fixedSatang, pass.heldSatang);
  return chargeSatang(meter.spentThb, pass.multiplier, pass.heldSatang);
}

/** inside a round the agent pays for: the owner's content ceiling does not stand over it */
export const inWalletRound = (): boolean => meters.getStore() !== undefined;

/** `missing`: pieces asked for that were not written — the round is charged only its share of what came */
export interface Outcome { ok: boolean; items?: unknown[]; missing?: number }

/**
 * The share of a round the agent got: a round of 5 that wrote 3 pays 3/5 of its charge (owner
 * chose this, 2026-10-18 — "กดสร้างเพิ่ม" for the rest pays again, so the first round must not
 * have taken it already). A round that says nothing of missing pieces pays whole.
 */
export function deliveredShare(r: Outcome): number {
  const got = Array.isArray(r.items) ? r.items.length : 0;
  const missing = Number(r.missing);
  if (!Number.isFinite(missing) || missing <= 0 || got <= 0) return 1;
  return got / (got + missing);
}

/** a round gave the agent something: it went through, or it saved pieces before it stopped */
export const delivered = (r: Outcome): boolean => r.ok || (Array.isArray(r.items) && r.items.length > 0);

/** a free round's line renamed, so the count gives it back; a failure is logged and the round stays used */
async function giveBack(pass: FreePass): Promise<void> {
  try {
    if (!(await returnFreeRound(pass.auditId))) console.error(`free round ${pass.auditId} was not there to give back`);
  } catch (e) {
    console.error(`free round ${pass.auditId} not given back:`, e);
  }
}

/** a free round that throws, or gives the agent nothing, is handed back like a wallet round's money (review, 2026-10-01) */
async function runFree<R extends Outcome>(pass: FreePass, run: () => Promise<R>): Promise<R> {
  let result: R;
  try {
    result = await run();
  } catch (e) {
    await giveBack(pass);
    throw e;
  }
  if (!delivered(result)) await giveBack(pass);
  return result;
}

/**
 * Runs a round and settles who paid. A round that throws, or gives the agent nothing, gives
 * the whole hold back: the providers' cost of a failure is the owner's, not the agent's — and a
 * free round that does the same is handed back to the count.
 * A settle that fails is logged and the answer still goes out — the hold is swept back to the
 * agent in fifteen minutes (ins_wallet_sweep_holds), so the error is in the agent's favour.
 */
export async function payRound<R extends Outcome>(pass: Extract<RoundPass, { ok: true }>, run: () => Promise<R>, topic?: string | null): Promise<R> {
  // the round's calls go down in the ledger under whoever took it, the owner included; `topic`
  // says what it was about in the owner's Telegram (nameRound, src/lib/ai/who.ts)
  return asWho(pass.agentId, () => {
    nameRound(topic);
    return paid(pass, run);
  });
}

async function paid<R extends Outcome>(pass: Extract<RoundPass, { ok: true }>, run: () => Promise<R>): Promise<R> {
  // what the round took goes in the owner's Telegram, said once the round is over (who.ts)
  if (pass.paidBy === "free") {
    noteCharge(0, "free");
    return runFree(pass, run);
  }
  if (pass.paidBy !== "wallet") {
    noteCharge(0, "staff");
    return run();
  }
  const meter: Meter = { spentThb: 0, fixedSatang: null };
  let result: R;
  try {
    result = await meters.run(meter, run);
  } catch (e) {
    await releaseWallet(pass.holdId).catch((err) => console.error("wallet release failed:", err));
    throw e;
  }
  try {
    if (delivered(result)) {
      // the charge never passes the hold, so a round that cost more is undercharged; said once
      // in the log so the owner can raise ROUND_HOLD_THB (src/lib/wallet/money.ts) (owner, 2026-09-30)
      const wanted = meter.fixedSatang ?? holdSatangFor(meter.spentThb, pass.multiplier);
      if (wanted > pass.heldSatang) {
        console.warn(`wallet hold ${pass.holdId}: the round cost ${wanted} satang with the multiplier but held ${pass.heldSatang}; charged the hold`);
      }
      const took = await settleWallet(pass.holdId, Math.ceil(roundCharge(meter, pass) * deliveredShare(result)), meter.spentThb);
      noteCharge(took ?? 0);
    } else {
      await releaseWallet(pass.holdId);
      noteCharge(0);
    }
  } catch (e) {
    console.error("wallet settle failed:", e);
  }
  return result;
}

/**
 * Settles a round whose work finished after the answer went back — a clip's render, collected
 * by a poll or a webhook (src/lib/video/jobs.ts). Delivered: a wallet round is charged its cost
 * times the multiplier, never past its hold. Not delivered: a wallet round's hold comes back,
 * a free round goes back to the count. Staff, and a free round that delivered, owe nothing.
 * A settle that fails is logged, as payRound's is: the hold is swept back in fifteen minutes.
 * A delivered round whose hold was already gone is logged too (by the hold's id only): jobs.ts
 * keeps a job from being collected that late, so it should never be seen.
 */
export async function settleLater(pass: EditPass, delivered: boolean, costThb: number): Promise<void> {
  if (pass.paidBy === "free") {
    if (!delivered) await giveBack({ ok: true, ...pass });
    return;
  }
  if (pass.paidBy !== "wallet") return;
  try {
    if (!delivered) { await releaseWallet(pass.holdId); return; }
    if (holdSatangFor(costThb, pass.multiplier) > pass.heldSatang) {
      console.warn(`wallet hold ${pass.holdId}: the job cost more than it held; charged the hold`);
    }
    const charged = await settleWallet(pass.holdId, chargeSatang(costThb, pass.multiplier, pass.heldSatang), costThb);
    // the hold was gone (let go by the sweep) before the job was settled: the take went out unpaid
    if (charged === null) console.error(`wallet hold ${pass.holdId}: delivered, but the hold was gone — not charged`);
  } catch (e) {
    console.error(`wallet hold ${pass.holdId} not settled:`, e instanceof Error ? e.message : e);
  }
}
