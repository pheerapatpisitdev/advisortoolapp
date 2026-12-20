/**
 * รูปลูกค้า (owner chose 1, 2026-12-21: "แทนรูปในแบบปกติ: รูปลูกค้าขึ้นแทนรูปตามอายุในฉากเปิด หน้าตาคลิปเหมือนเดิม"):
 * the customer's own photo in place of the age-group portrait of a แบบปกติ clip.
 *
 * A customer's face is personal data (PDPA), so it is kept as little as it can be: the board shrinks it to a small
 * JPEG before it is sent and asks the agent to confirm the customer agreed; it is filed only as `<clip id>/customer.jpg`
 * in the private quote-video bucket, which clearInputs empties when the clip is done, fails or is cancelled; the row
 * keeps only that there was one (VideoInput.customerPhoto), never the picture. A redraw after that finds no photo and
 * draws the age-group portrait, as every clip before it.
 */

export const CUSTOMER_PHOTO = "customer.jpg";
/** the board sends it at most this long on its long side */
export const CUSTOMER_PHOTO_SIDE = 900;
/** what the server takes: a 900px JPEG is far under it; the server action's own limit is one megabyte */
export const CUSTOMER_PHOTO_MAX = 600_000;

export const PHOTO_BAD = "รูปลูกค้าเปิดไม่ได้ ลองใช้รูป JPG หรือ PNG อีกรูปนะครับ";
export const PHOTO_BIG = "รูปลูกค้าใหญ่เกินไป ลองรูปอื่นนะครับ";
export const PHOTO_CONSENT = "ติ๊กยืนยันว่าลูกค้าอนุญาตให้ใช้รูปก่อนนะครับ";

/** The photo as the board sent it — a JPEG data URL — read to its bytes, or why it was refused. */
export function readCustomerPhoto(dataUrl: unknown): Buffer | string {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/jpeg;base64,")) return PHOTO_BAD;
  const b64 = dataUrl.slice("data:image/jpeg;base64,".length);
  if (b64.length > Math.ceil((CUSTOMER_PHOTO_MAX * 4) / 3) + 4) return PHOTO_BIG;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return PHOTO_BAD;
  const bytes = Buffer.from(b64, "base64");
  if (bytes.length > CUSTOMER_PHOTO_MAX) return PHOTO_BIG;
  // a JPEG starts FF D8 FF and ends FF D9
  if (bytes.length < 200 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return PHOTO_BAD;
  return bytes;
}
