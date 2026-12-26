import type { Metadata } from "next";
import { gatePage } from "@/lib/auth/viewer";
import { HOSPITALS } from "@/lib/assistant/hospitals";
import { botSwitchesOrThrow } from "@/lib/bots/store";
import { readsSource, SOURCES, statusLine, type SourceKey } from "@/lib/bots/switches";
import { pageConnections } from "@/lib/facebook/connection";
import { lifeProtectQa } from "@/lib/lifeprotect-knowledge";
import { lineBotEnabled } from "@/lib/line/settings";
import { quickQuote } from "@/lib/quickquote-knowledge";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PageHead } from "../ui";
import { BotBoard } from "./BotBoard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "คลังข้อมูลและบอท | AdvisorTool" };

/** how many taught answers and notes are in use, and how many are switched off one by one */
async function noteCounts(): Promise<string> {
  const count = async (enabled: boolean) => {
    const { count: n, error } = await supabaseAdmin().from("ins_faq").select("id", { count: "exact", head: true }).eq("enabled", enabled);
    if (error) throw new Error(error.message);
    return n ?? 0;
  };
  try {
    const [on, off] = await Promise.all([count(true), count(false)]);
    return `ใช้อยู่ ${on} ข้อ${off ? ` ปิดรายข้อไว้ ${off} ข้อ` : ""}`;
  } catch (e) {
    console.error("taught answers not counted:", e instanceof Error ? e.message : e);
    return "นับจำนวนไม่ได้ตอนนี้";
  }
}

/**
 * คลังข้อมูลและบอท (owner, 2026-12-25; mockup https://claude.ai/artifact/Ew2mZgGng86z7s8hCFFucR):
 * the Facebook and LINE bots' switches, and what each may answer from.
 */
export default async function AdminBotsPage() {
  await gatePage("/admin/bots", "backoffice");
  const head = <PageHead title="คลังข้อมูลและบอท" hint="เปิดปิดบอท และเลือกว่าบอทแต่ละช่องทางใช้ข้อมูลอะไรตอบได้" />;
  const [switches, connected, lineOn, notes] = await Promise.all([
    botSwitchesOrThrow().catch((e) => { console.error("bot switches not read:", e); return null; }),
    pageConnections().catch((e) => { console.error("pages not read:", e); return null; }),
    lineBotEnabled(),
    noteCounts(),
  ]);
  if (!switches) {
    return (
      <>
        {head}
        <p role="alert" className="rounded-md bg-[var(--bot-red-soft)] px-3 py-2 text-sm text-[var(--bot-red-ink)]">อ่านสถานะสวิตช์ไม่ได้ ลองเปิดหน้านี้ใหม่</p>
      </>
    );
  }
  const pages = (connected ?? []).map((p) => ({ id: p.pageId, name: p.pageName, on: !switches.pagesOff[p.pageId] }));
  const note: Record<SourceKey, string> = {
    notes,
    standard: "คำถามที่ลูกค้าถามบ่อยของแต่ละแบบ",
    "lifeprotect-qa": `${lifeProtectQa().items.length} ข้อ`,
    health: "iHealthy Ultra",
    diseases: "DCI, iShield, CI 123, โรคร้ายโซชิลด์",
    hospitals: `${HOSPITALS.length} แห่ง บอท LINE ไม่มีข้อมูลชุดนี้`,
    handbook: `${quickQuote().topics.length} หัวข้อ เอกสารใช้ภายใน จึงไม่เปิดให้ลูกค้า`,
  };
  return (
    <>
      {head}
      <BotBoard
        status={statusLine(switches, lineOn, pages.map((p) => p.id))}
        facebookOn={!switches.facebookOff}
        pages={pages}
        pagesFailed={!connected}
        lineOn={lineOn}
        sources={SOURCES.map((s) => ({
          key: s.key,
          label: s.label,
          note: note[s.key],
          facebook: readsSource("facebook", s.key) ? !switches.sourcesOff.facebook[s.key] : null,
          line: readsSource("line", s.key) ? !switches.sourcesOff.line[s.key] : null,
        }))}
      />
    </>
  );
}
