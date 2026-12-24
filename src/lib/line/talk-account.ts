import type { Viewer } from "@/lib/auth/access";
import { viewerOfAgent } from "@/lib/auth/viewer";
import { contentProduct } from "@/lib/content/products";
import { say } from "@/lib/line/premium-cards";
import type { LineMessage } from "@/lib/line/client";
import type { AccountTopic } from "@/lib/line/talk-read";
import { daysLeft, passState } from "@/lib/members/pass";
import { passRows, passSettings } from "@/lib/members/pass-store";
import { VIDEO_PLAN } from "@/lib/stats/usage";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { entryLabel } from "@/lib/wallet/labels";
import { priceBaht, PRICE_ITEMS } from "@/lib/wallet/prices";
import { walletEntries, walletPrices, walletStatus } from "@/lib/wallet/store";

/**
 * An agent asking about their own account in the chat (owner, 2026-12-24). Every read is by the agent the LINE is linked
 * to, never by a name or a number in the message, so nobody can ask for another's; read only; and the words are written
 * here, so no figure of an account is ever shown to an AI. A customer's name is left out.
 */

const day = (iso: string) => new Date(iso).toLocaleDateString("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" });
const STATUS: Record<string, string> = { done: "เสร็จแล้ว", failed: "ทำไม่สำเร็จ", drawing: "กำลังทำ", rendering: "กำลังทำ" };

async function wallet(id: string): Promise<LineMessage> {
  const w = await walletStatus(id);
  if (w.frozen) return say("กระเป๋าเงินถูกพักการใช้งานอยู่ครับ ดูรายละเอียดได้ที่หน้ากระเป๋าเงินในเว็บ");
  const parts = w.own > 0 && w.credit > 0 ? `\nเป็นเงินที่เติม ${priceBaht(w.own)} บาท กับเครดิต ${priceBaht(w.credit)} บาท` : w.credit > 0 ? "\nเป็นเครดิตทั้งหมดครับ" : "";
  return say(`ในกระเป๋าเหลือ ${priceBaht(w.satang)} บาทครับ${parts}`, ["ดูรายการล่าสุด", "ราคาทำคลิป"]);
}

async function history(id: string): Promise<LineMessage> {
  const list = await walletEntries(id, 5);
  if (!list.length) return say("ยังไม่มีรายการเงินเข้าออกเลยครับ");
  return say(["รายการล่าสุดในกระเป๋าครับ", ...list.map((e) => {
    const n = e.amountSatang || e.creditSatang;
    return `• ${day(e.createdAt)} ${entryLabel(e)} ${n > 0 ? "+" : "-"}${priceBaht(Math.abs(n))} บาท`;
  })].join("\n"), ["ยอดเงินในกระเป๋า"]);
}

async function clips(id: string): Promise<LineMessage> {
  const { data, count, error } = await supabaseAdmin().from("ins_quote_videos")
    .select("created_at, status, product:input->>product", { count: "exact" }).eq("agent_id", id).is("deleted_at", null)
    .order("created_at", { ascending: false }).limit(5);
  if (error) throw new Error(`clips not read: ${error.message}`);
  const list = (data ?? []) as unknown as { created_at: string; status: string; product: string | null }[];
  if (!list.length) return say(`ยังไม่มีคลิปในบัญชีนี้ครับ อยากลองพิมพ์ "ทำคลิป" ได้เลย`);
  const total = count ?? list.length;
  return say([total > list.length ? `ทำไว้ ${total} คลิปครับ ${list.length} คลิปล่าสุดคือ` : `ทำไว้ ${total} คลิปครับ`,
    ...list.map((c) => `• ${day(c.created_at)} ${VIDEO_PLAN[c.product ?? ""] ?? "คลิป"} ${STATUS[c.status] ?? ""}`.trim())].join("\n"));
}

async function posts(id: string): Promise<LineMessage> {
  const { data, count, error } = await supabaseAdmin().from("ins_content")
    .select("created_at, plan_href", { count: "exact" }).eq("agent_id", id).neq("status", "trashed").order("created_at", { ascending: false }).limit(5);
  if (error) throw new Error(`posts not read: ${error.message}`);
  const list = (data ?? []) as { created_at: string; plan_href: string | null }[];
  if (!list.length) return say("ยังไม่มีโพสต์ในบัญชีนี้ครับ");
  const total = count ?? list.length;
  return say([total > list.length ? `เขียนไว้ ${total} ชิ้นครับ ${list.length} ชิ้นล่าสุดคือ` : `เขียนไว้ ${total} ชิ้นครับ`,
    ...list.map((p) => `• ${day(p.created_at)} ${contentProduct(p.plan_href ?? "")?.name ?? "โพสต์ทั่วไป"}`)].join("\n"));
}

async function prices(): Promise<LineMessage> {
  const now = await walletPrices();
  const keys = ["videoClassic", "videoMotion", "videoLongClassic", "drawStandard", "drawSharp"] as const;
  return say(["ราคาตอนนี้ครับ หักจากกระเป๋าเงิน",
    ...keys.map((k) => { const i = PRICE_ITEMS.find((x) => x.key === k)!; return `• ${i.label} ${i.unit}ละ ${priceBaht(now[k])} บาท`; }),
    `• ถามเรื่องแบบประกันใน LINE คำตอบละ ${priceBaht(now.lineAsk)} บาท`,
    "คิดเบี้ย เทียบแผน และขอรูปใบเสนอไม่เสียเงินครับ"].join("\n"));
}

async function pass(viewer: Viewer): Promise<LineMessage> {
  if (viewer.kind !== "member") return say("บัญชีนี้ใช้สิทธิ์ของทีม ไม่มีวันหมดอายุแบบสมาชิกรายเดือนครับ");
  const settings = await passSettings();
  if (!settings.enabled) return say("ตอนนี้ยังไม่มีการคิดค่าสมาชิกครับ");
  const now = new Date();
  const s = passState(await passRows(viewer.agentId), now);
  if (s.status === "live") return say(`สมาชิกใช้ได้ถึง ${day(s.end.toISOString())} เหลืออีก ${daysLeft(s.end, now)} วันครับ`);
  return say("สมาชิกหมดอายุแล้วครับ ต่ออายุได้ที่หน้าสมาชิกในเว็บ");
}

export async function answerAccount(agentId: string, topic: AccountTopic): Promise<LineMessage[]> {
  const viewer = await viewerOfAgent(agentId);
  if (!viewer || viewer.kind === "demo" || viewer.kind === "super") return [say("บัญชีนี้ยังใช้ส่วนนี้ไม่ได้ครับ ลองเข้าสู่ระบบที่ advisortool.app เพื่อตรวจสอบสิทธิ์")];
  try {
    switch (topic) {
      case "wallet": return [await wallet(agentId)];
      case "history": return [await history(agentId)];
      case "clips": return [await clips(agentId)];
      case "posts": return [await posts(agentId)];
      case "prices": return [await prices()];
      case "pass": return [await pass(viewer)];
    }
  } catch (e) {
    console.error("[line] account not read:", e);
    return [say("ตอนนี้เปิดข้อมูลบัญชีไม่ได้ครับ ลองถามอีกครั้งในอีกสักครู่")];
  }
}
