/**
 * What the page on the tablet looks like (owner, 2026-12-24, the first four picked from the sample stills, the life line from the stills he sent): the note book is
 * the look a clip has when none is asked for. Apart from the drawing (ipad-looks.ts) so the Studio's page reads only names.
 */
export const IPAD_LOOKS = [
  { id: "quote", name: "เขียนทับใบเสนอ", hint: "เปิดใบเสนอบนจอ แล้ววงตัวเลขกับเขียนอธิบายทีละจุด" },
  { id: "sides", name: "แบ่งสองฝั่ง", hint: "เทียบวันที่ไม่มีแผนกับวันที่มีแผน" },
  { id: "mind", name: "แผนผังความคิด", hint: "ชื่อแผนอยู่ตรงกลาง แตกเส้นไปแต่ละเรื่อง" },
  { id: "check", name: "เช็กลิสต์", hint: "ติ๊กถูกทีละข้อ เหมาะกับคลิปสั้น" },
  { id: "life", name: "เส้นเวลาชีวิต", hint: "ลากเส้นตามอายุ แล้วเขียนตัวเลขใต้อายุที่เกิดขึ้นจริง" },
] as const;
export type IpadLook = (typeof IPAD_LOOKS)[number]["id"];
export const isIpadLook = (v: unknown): v is IpadLook => IPAD_LOOKS.some((l) => l.id === v);
/** the quote is a sheet of white paper, so its look has no black page */
export const canBeDark = (l: IpadLook | undefined) => l !== "quote";
/** the looks a plan can be told in: a plan renewed year by year has no line of years to draw */
export const looksFor = (product: string) => IPAD_LOOKS.filter((l) => l.id !== "life" || (product !== "PA" && product !== "GROUP"));
/** a clip's look as its card and its alert name it */
export function ipadName(look: unknown, dark: boolean): string {
  const l = IPAD_LOOKS.find((x) => x.id === look);
  return ["เขียนบน iPad", l?.name, dark ? "พื้นดำ" : ""].filter(Boolean).join(" ");
}
