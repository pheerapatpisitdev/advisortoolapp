import type { Metadata } from "next";
import { PageHead } from "../ui";
import { gatePage } from "@/lib/auth/viewer";
import { ownerLine, type OwnerLine } from "@/lib/line/owner-alert";
import { readHealth } from "@/lib/ai/health";
import type { Health } from "@/lib/ai/health-rules";
import { TelegramView } from "./TelegramView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Telegram | AdvisorTool" };

/**
 * แจ้งเตือนหลังบ้าน › Telegram (owner, 2026-12-15: a heading of its own, apart from LINE OA): the owner's
 * own Telegram bot linked once, and which back-office alerts it brings. Customers and agents stay on LINE OA.
 */
export default async function TelegramPage() {
  await gatePage("/admin/telegram", "backoffice");
  const [owner, health] = await Promise.all([
    ownerLine().catch((e): OwnerLine | null => { console.error("[telegram] owner link not read:", e); return null; }),
    readHealth().catch((e): Health[] | null => { console.error("[ai-health] standing not read:", e); return null; }),
  ]);
  return (
    <>
      <PageHead title="Telegram" hint="แจ้งเตือนหลังบ้านถึงคุณ · ลูกค้าและตัวแทนยังได้ข้อความทาง LINE OA เหมือนเดิม" />
      <TelegramView owner={owner} health={health} />
    </>
  );
}
