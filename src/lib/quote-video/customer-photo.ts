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
/** the photo as the AI redrew it, when the agent asked for that */
export const CUSTOMER_PHOTO_AI = "customer-ai.jpg";
/** the board sends it at most this long on its long side */
export const CUSTOMER_PHOTO_SIDE = 900;
/** what the server takes: a 900px JPEG is far under it; the server action's own limit is one megabyte */
export const CUSTOMER_PHOTO_MAX = 600_000;

export const PHOTO_BAD = "รูปลูกค้าเปิดไม่ได้ ลองใช้รูป JPG หรือ PNG อีกรูปนะครับ";
export const PHOTO_BIG = "รูปลูกค้าใหญ่เกินไป ลองรูปอื่นนะครับ";
export const PHOTO_CONSENT = "ติ๊กยืนยันว่าลูกค้าอนุญาตให้ใช้รูปก่อนนะครับ";

/** the AI's task in the usage ledger (admin/ai task-labels.ts) */
export const PHOTO_TASK = "quote-video-photo";

/**
 * ให้ AI ตัดพื้นหลังและเกลี่ยหน้า (owner chose Gemini, then GPT Image first by the รูปที่มีคนจริง lane on ตั้งค่า AI, Gemini behind it — owner, 2026-12-21): the customer's photo redrawn on plain white with
 * a light, natural retouch, the same person still — so it sits in the opening as the age-group portraits do.
 * English, as the image models read it best.
 */
export const POLISH_PROMPT = "Edit this photo of a real person for a professional insurance presentation. "
  + "It must stay exactly the same person: keep the face shape, eyes, nose, mouth, skin tone, hairstyle, age and expression, clearly recognisable to their family. "
  + "Replace the whole background with plain pure white, with clean natural edges around the hair and shoulders. "
  + "Retouch lightly and naturally: even out the lighting, soften small blemishes and under-eye shadows a little, keep real skin texture. "
  + "Do not slim or reshape the face or body, do not change the clothes, add no makeup, jewellery, glasses, text, logos or watermark. "
  + "Square image, head and shoulders, the person centred with the face in the upper half and a little white space above the head.";

type Draw = (a: { task: string; prompt: string; aspect?: "1:1"; references?: { bytes: Buffer; mimeType: string }[] }) => Promise<{ bytes: Buffer; mimeType: string }>;

/**
 * The photo redrawn by the AI, or null when it could not be (no model, the month's budget, a refusal, a timeout):
 * the clip then shows the photo as the agent sent it. One try: the clip is waiting on it.
 */
export async function polishCustomerPhoto(photo: Buffer, draw: Draw): Promise<{ bytes: Buffer; mimeType: string } | null> {
  try {
    const out = await draw({ task: PHOTO_TASK, prompt: POLISH_PROMPT, aspect: "1:1", references: [{ bytes: photo, mimeType: "image/jpeg" }] });
    return out.bytes.length > 1000 ? out : null;
  } catch (e) {
    console.error(`${PHOTO_TASK} failed: ${e instanceof Error ? e.message.split("\n")[0] : "unknown error"}`);
    return null;
  }
}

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
