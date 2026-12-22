import { APPLICATION_FORM, APPLY_STEPS, FORM_NEXT } from "@/lib/assistant/common";
import { APPLY_AGAIN_EN, APPLY_STEPS_EN, FORM_NEXT_EN } from "@/lib/assistant/ihealthy-en/words";

/**
 * ไม่มีฟอร์มใน LINE OA (owner chose "ลบทั้ง 2 จุด" + "แอดมินจะติดต่อกลับ", 2026-12-08,
 * mockup https://claude.ai/artifact/NWEXBeyabRGur8DRy4pWfd).
 *
 * The brains are shared with Messenger and the website, which still hand over the agency's
 * form. In LINE the form's bubbles (the steps, the link, "กรอกเสร็จแล้วแจ้ง…") become one line
 * saying an admin will get in touch here; a link a model wrote on its own is cut out. What a
 * bubble added after FORM_NEXT (the "tell me your age first" line) is kept.
 */

export const ADMIN_WILL_CALL = "ขอบคุณที่สนใจครับ 🙏 เดี๋ยวแอดมินติดต่อกลับในแชทนี้ เพื่อดูแลขั้นตอนสมัครให้ครับ";
export const ADMIN_WILL_CALL_EN = "Thank you for your interest 🙏 Our admin will get back to you in this chat to help you apply.";

const FORM_LINK = new RegExp(`[ \\t]*${APPLICATION_FORM.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "g");

/** Whether these bubbles hand over the form in any of its forms. */
function handsOverForm(texts: string[]): boolean {
  return texts.some((t) => t.includes(APPLICATION_FORM) || t === APPLY_STEPS || t === APPLY_STEPS_EN || t === APPLY_AGAIN_EN);
}

export function withoutForm<T extends { text: string; card?: string; file?: string }>(messages: T[]): T[] {
  if (!handsOverForm(messages.map((m) => m.text))) return messages;
  const english = messages.some((m) => [APPLY_STEPS_EN, APPLY_AGAIN_EN].includes(m.text) || m.text.startsWith(FORM_NEXT_EN));
  const admin = english ? ADMIN_WILL_CALL_EN : ADMIN_WILL_CALL;
  let told = false;
  const out: T[] = [];
  for (const m of messages) {
    let text = m.text;
    if (text === APPLY_STEPS || text === APPLY_STEPS_EN) text = "";
    else if (text === APPLY_AGAIN_EN) text = admin;
    else if (text.startsWith(FORM_NEXT)) text = `${admin} ${text.slice(FORM_NEXT.length).trim()}`.trim();
    else if (text.startsWith(FORM_NEXT_EN)) text = `${admin} ${text.slice(FORM_NEXT_EN.length).trim()}`.trim();
    else text = text.replace(FORM_LINK, "").replace(/\n{3,}/g, "\n\n").trim();
    if (text.startsWith(admin)) {
      if (told) continue;
      told = true;
    }
    if (!text && !m.card && !m.file) continue;
    out.push({ ...m, text });
  }
  if (!told) out.push({ text: admin } as T);
  return out;
}
