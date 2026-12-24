/**
 * ค่าชดเชยรายวัน ใส่ไว้ก่อน ตัดออกเมื่อบอก (owner, 2026-12-24): most agents offer iHealthy Ultra with the daily cash on
 * it, so every quote carries it, and it comes off only when the customer says they do not want it — "ไม่เอาค่าชดเชย",
 * "ตัดชดเชยออก". Asking for iHealthy Ultra "อย่างเดียว" does not say that. Pure words; the calculators do the pricing.
 */

const CASH = String.raw`(?:(?:ตัว|ส่วน|ค่า|เงิน|สัญญา)\s*)*(?:ชดเชย(?!\s*ราย(?:สัปดาห์|เดือน))(?:\s*(?:รายวัน|รายได้))?|(?<![a-z])meb(?![a-z]))`;
const NOT_WANTED = String.raw`ไม่\s*(?:เอา|ต้องการ|อยากได้|ใส่|รวม|บวก|ต้องมี|ต้องใส่|ต้องรวม)|(?:แบบ|แผน|เบี้ย)\s*(?:ที่)?\s*ไม่มี`;
const OFF = new RegExp(`(?:${NOT_WANTED}|ตัด|ถอด|ลบ|เอาออก)\\s*${CASH}|${CASH}\\s*(?:นี้|นั้น)?\\s*(?:ไม่\\s*(?:เอา|ต้องการ|ต้องใส่|ต้องมี)|(?:เอา|ตัด|ถอด)?\\s*ออก)`, "i");
const ON = new RegExp(`(?:เอา|ใส่|เพิ่ม|บวก)\\s*${CASH}(?!.{0,14}\\d)|${CASH}\\s*(?:กลับ|คืน)(?:มา|เข้า)?`, "i");
/** asking whether it is in there, or why it is not, decides nothing */
const ONLY_ASKS = /ทำไม|เพราะ|ใช่\s*(?:ไหม|มั้ย|ป่าว|เปล่า|รึ|หรือ)|เหรอ|หรอ|หรือ(?:ยัง|เปล่า)|รึ(?:ยัง|เปล่า)|คืออะไร/;

const OFF_EN = /\b(?:no|without|remove|drop|exclude|excluding|skip|take (?:off|out)|(?:don['’]?t|do not) (?:want|need|include|add))\b[^.?!\n]{0,20}\b(?:daily (?:cash|hospital cash|allowance|compensation|benefit)|hospital cash|cash benefit)\b|\b(?:daily cash|hospital cash|cash benefit)\b[^.?!\n]{0,12}\b(?:off|out|removed)\b/i;
const ON_EN = /\b(?:add|include|put|with|keep)\b[^.?!\n]{0,16}\b(?:daily (?:cash|hospital cash)|hospital cash|cash benefit)\b(?![^.?!\n]{0,14}\d)/i;
const ONLY_ASKS_EN = /\bwhy\b|\bwhat(?:['’]s| is)\b|\bdoes (?:it|this|that)\b|\bis (?:it|there|the)\b/i;

/** `false`: the customer does not want the daily cash; `true`: wants it (back); undefined: the message does not say */
export function dailyCashSaid(text: string): boolean | undefined {
  if (OFF.test(text)) return ONLY_ASKS.test(text) ? undefined : false;
  if (ON.test(text)) return ONLY_ASKS.test(text) ? undefined : true;
  if (OFF_EN.test(text)) return ONLY_ASKS_EN.test(text) ? undefined : false;
  if (ON_EN.test(text)) return ONLY_ASKS_EN.test(text) ? undefined : true;
  return undefined;
}

/** the page's own way of writing a fold with nothing in it (ihealthy-link.ts): the quote without the daily cash */
export const NO_DAILY_CASH_SETUP = "r=";
/** said on every quote it was taken off, so that the figure is never read as the usual one */
export const NO_DAILY_CASH = "ไม่รวมค่าชดเชยรายวัน";
export const NO_DAILY_CASH_EN = "without the daily cash benefit";
