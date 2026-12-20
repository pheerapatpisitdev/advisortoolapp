"use client";
import { useRef, useState } from "react";
import { CUSTOMER_PHOTO_SIDE, PHOTO_BAD } from "@/lib/quote-video/customer-photo";

/**
 * รูปลูกค้า (owner chose 1, 2026-12-21): the customer's photo in place of the age-group portrait in a แบบธรรมดา clip's
 * opening. Shrunk here to a small JPEG, so only that goes up; the agent confirms the customer agreed before it is sent.
 * The server files it with the clip and deletes it when the clip is done (src/lib/quote-video/customer-photo.ts).
 */
export interface CustomerPhotoPick { jpeg: string; consent: boolean; ai?: boolean }

/** the picked file drawn again at CUSTOMER_PHOTO_SIDE on its long side, as a JPEG data URL; null when it will not open */
async function shrink(file: File): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const k = Math.min(1, CUSTOMER_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * k);
    canvas.height = Math.round(bitmap.height * k);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL("image/jpeg", 0.85);
  } catch {
    return null;
  }
}

/** `aiPay`: what the AI's redraw costs this agent, said beside its tick (owner, 2026-12-21: หักจากตัวแทน); none for who pays nothing */
export function CustomerPhoto({ value, onChange, label, aiPay }: { value: CustomerPhotoPick | null; onChange: (v: CustomerPhotoPick | null) => void; label: string; aiPay?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    const jpeg = await shrink(file);
    setBusy(false);
    if (input.current) input.current.value = "";
    if (!jpeg) { setError(PHOTO_BAD); return; }
    // a new photo asks for the customer's word again
    onChange({ jpeg, consent: false, ai: value?.ai ?? false });
  }
  return (
    <div>
      <span className={label}>รูปลูกค้า <span className="font-normal text-[var(--ct-mute)]">· ไม่ใส่ก็ได้</span></span>
      <div className="flex items-center gap-3">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- a data URL from this browser, not an optimised asset
          <img src={value.jpeg} alt="รูปลูกค้า" className="h-20 w-16 shrink-0 rounded-md border border-[var(--ct-line)] object-cover" />
        ) : (
          <span aria-hidden className="flex h-20 w-16 shrink-0 items-center justify-center rounded-md border border-dashed border-[var(--ct-line)] text-2xl text-[var(--ct-mute)]">👤</span>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="rounded-full border border-[var(--ct-line)] bg-[var(--ct-panel)] px-3 py-1.5 text-sm">
            {busy ? "กำลังย่อรูป…" : value ? "เปลี่ยนรูป" : "📷 ใส่รูปลูกค้า"}
          </button>
          {value && <button type="button" onClick={() => onChange(null)} className="rounded-full px-3 py-1.5 text-sm text-[var(--ct-mute)] underline">เอาออก</button>}
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      {value && (
        <label className="mt-2 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={value.consent} onChange={(e) => onChange({ ...value, consent: e.target.checked })} />
          <span>ลูกค้าอนุญาตให้ใช้รูปนี้ในวิดีโอแล้ว</span>
        </label>
      )}
      {value && (
        <label className="mt-1 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={value.ai === true} onChange={(e) => onChange({ ...value, ai: e.target.checked })} />
          <span>✨ ให้ AI ตัดพื้นหลังเป็นสีขาวและเกลี่ยหน้าเบาๆ{aiPay && <span className="font-semibold"> · {aiPay}</span>} <span className="text-[var(--ct-mute)]">· หน้ายังเป็นคนเดิม รูปจะถูกส่งไปให้ AI ภายนอก (OpenAI หรือ Google) ปรับ{aiPay && " · ถ้า AI ปรับไม่สำเร็จ ใช้รูปเดิมและไม่หักเงิน"}</span></span>
        </label>
      )}
      <p className="mt-1 text-xs text-[var(--ct-mute)]">
        {value ? "รูปขึ้นในฉากเปิดแทนรูปตามอายุ ระบบย่อรูปก่อนส่ง และลบรูปทันทีที่ทำคลิปเสร็จ" : "ใส่รูปลูกค้าแทนรูปตามอายุในฉากเปิด รูปจะถูกลบทันทีที่ทำคลิปเสร็จ"}
      </p>
      {error && <p className="mt-1 text-xs text-[var(--ct-warn-ink)]">{error}</p>}
    </div>
  );
}
