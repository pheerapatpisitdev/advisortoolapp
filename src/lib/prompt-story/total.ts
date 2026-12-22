import { FREE_USE } from "@/lib/wallet/note";
import { priceBaht, type Prices } from "@/lib/wallet/prices";
import { paints, promptFreePrice, promptPicturePrice, promptStoryPrice, type PromptScene, type PromptStoryInput } from "./types";

/**
 * The line above สร้างคลิป (owner's mockup, 2026-10-16): what pressing it takes, before anything is
 * held. Prices are the wallet list's; the sum is promptStoryPrice, never worked out again here.
 */
export function totalLine(v: {
  scenes: number;
  /** the scenes drawn by the painter (pictureScenes); a device scene is not charged. None given: every scene */
  pictures?: number;
  painter: PromptStoryInput["painter"];
  voice?: string;
  prices: Prices;
  /** how the next clip is paid for (CostView.kind) */
  kind: "staff" | "free" | "wallet" | "closed";
  /** a free clip while the wallet is off (CostView's walletOff): the pictures cannot be paid */
  walletOff?: boolean;
  /** the บัญชีสาธิต (CostView's demo, 2026-11-11) */
  demo?: boolean;
  /** an agent given ใช้ฟรี (CostView's freeUse, 2026-12-20) */
  freeUse?: boolean;
  /** ละครตัวเส้น: the system draws it, so the picture part reads "ค่ารูป ฿0 (ระบบวาด)" (owner's mockup) */
  design?: string;
}): { text: string; baht: string; blocked?: true } {
  // only the scenes (what `paints`: a part is never painted or charged), painter and voice are read by the price functions
  const plain: PromptScene = { voice: "", screen: "", picture: "" };
  const unpainted: PromptScene = { ...plain, asset: "-" };
  const given = Math.min(v.scenes, Math.max(0, v.pictures ?? v.scenes));
  const scenes = Array.from({ length: v.scenes }, (_, i) => (i < given ? plain : unpainted));
  const drawn = scenes.filter((s) => paints(s)).length;
  const shell = { scenes, painter: v.painter, ...(v.voice ? { voice: v.voice } : {}) } as unknown as PromptStoryInput;
  const each = priceBaht(promptPicturePrice(shell, v.prices));
  const pictures = v.design === "stage" ? "ค่ารูป ฿0 (ระบบวาด)" : `รูป ${drawn} × ฿${each}`;
  if (v.kind === "staff") return { text: v.demo ? "บัญชีทดลอง ใช้ฟรี" : v.freeUse ? FREE_USE : "เจ้าของใช้ฟรี", baht: "0" };
  // owner, 2026-10-16: the button is shut and says why, rather than refusing after the press
  if (v.kind === "free" && v.walletOff) return { text: "ค่าภาพประกอบจ่ายจากกระเป๋าเงิน แต่กระเป๋าเงินยังไม่เปิดใช้ จึงยังสร้างคลิปตามโจทย์ไม่ได้", baht: "0", blocked: true };
  if (v.kind === "free") {
    const sum = priceBaht(promptFreePrice(shell, v.prices));
    return { text: `ใช้สิทธิ์ฟรี 1 ครั้งกับค่าคลิป · ${pictures} = ฿${sum} หักจากกระเป๋า`, baht: sum };
  }
  const total = priceBaht(promptStoryPrice(shell, v.prices));
  const clip = priceBaht(v.prices.videoPrompt);
  const named = "ค่าคลิป";
  if (v.voice) return { text: `${named} ฿${clip} + ${pictures} + เสียง ElevenLabs ฿${priceBaht(v.prices.elevenExtra)} = ฿${total}`, baht: total };
  return { text: `${named} ฿${clip} + ${pictures} = ฿${total} · เสียง ElevenLabs +฿${priceBaht(v.prices.elevenExtra)} (ถ้าเลือก)`, baht: total };
}
