import type { Metadata } from "next";
import Link from "next/link";
import { gatePage } from "@/lib/auth/viewer";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pageConnections } from "@/lib/facebook/connection";
import { inboxIsQuiet, lastCustomerMessageAt } from "@/lib/facebook/inbound";
import { isExpatPage } from "@/lib/assistant/expat";
import { allWelcomes } from "@/lib/chat/page-welcome-store";
import { defaultWelcomeText } from "@/lib/assistant/page-welcome";
import type { Range } from "@/lib/crm/types";
import { Card, Empty, PageHead } from "../ui";
import { loadCrm } from "../crm/actions";
import { Kpis } from "../crm/Kpis";
import { ago } from "../crm/Leads";
import { listContentWords, listLessons, listNotes } from "../knowledge/actions";
import { Lessons } from "../knowledge/Lessons";
import { Notes } from "../knowledge/Notes";
import { Words } from "../knowledge/Words";
import { WelcomeEditor } from "../welcome/WelcomeEditor";
import { TestChat } from "../teach/TestChat";
import { TaughtList } from "../teach/TaughtList";
import { TestsList } from "../teach/TestsList";
import { Unanswered } from "../teach/Unanswered";
import { listBotTests, listTaught } from "../teach/actions";
import { IntroPictures } from "../teach/IntroPictures";
import { listIntro } from "../teach/intro-actions";
import { HubPanels } from "./HubPanels";
import { LeadCards } from "./LeadCards";
import { Icon } from "./icons";

export const dynamic = "force-dynamic";
/** the same as สอนบอท's: its test chat and สรุปแชทตอนนี้ run as this page's actions */
export const maxDuration = 300;
export const metadata: Metadata = { title: "แชตบอต Facebook | AdvisorTool" };

/*
 * แชตบอต Facebook (owner, 2026-12-23, แบบ ก): one page for the Pages' bot. What was ลูกค้าจากแชท
 * and สอนบอท's seven text tabs is here as a line of status, the three things waiting on the
 * owner, and icon tiles that each open their part below. Every part is the old pages' own
 * component, so nothing is written twice; /admin/crm and /admin/teach stay as they were, for
 * the charts and as the way back.
 */

const RANGES: { key: Range; label: string }[] = [
  { key: "today", label: "วันนี้" },
  { key: "7d", label: "7 วัน" },
  { key: "30d", label: "30 วัน" },
];

const isRange = (v: string | undefined): v is Range => v === "today" || v === "7d" || v === "30d";

/** Open lessons, counted by the database: the list itself stops at forty. */
async function openLessonCount(): Promise<number | undefined> {
  const { count, error } = await supabaseAdmin()
    .from("ins_chat_review_items").select("id", { count: "exact", head: true }).eq("status", "open");
  if (error) {
    console.error("นับบทเรียนจากแชทไม่สำเร็จ:", error.message);
    return undefined;
  }
  return count ?? 0;
}

function Pill({ tone, children }: { tone: "ok" | "warn" | "plain"; children: React.ReactNode }) {
  const cls = tone === "ok"
    ? "bg-[var(--bot-ok-soft)] text-[var(--bot-ok)]"
    : tone === "warn"
      ? "bg-[var(--bot-sand-soft)] text-[var(--bot-sand-ink)]"
      : "bg-[var(--bot-band)] text-[var(--bot-ink-foot)]";
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ${cls}`}>{children}</span>;
}

export default async function BotHubPage(
  { searchParams }: { searchParams: Promise<{ range?: string; open?: string; q?: string }> },
) {
  await gatePage("/admin/bot", "backoffice");
  const params = await searchParams;
  const range = isRange(params.range) ? params.range : "7d";
  const rangeLabel = RANGES.find((r) => r.key === range)!.label;

  const [pages, crm, lastAt, lessonCount, taught, tests, intro, notes, words, lessons, welcomes] = await Promise.all([
    pageConnections().catch((e) => {
      console.error("pages unreadable:", e);
      return null;
    }),
    loadCrm(range, "recent", true),
    lastCustomerMessageAt().catch(() => undefined),
    openLessonCount().catch(() => undefined),
    listTaught(),
    listBotTests(),
    listIntro(),
    listNotes(),
    listContentWords().catch((e) => {
      console.error("content words unreadable:", e);
      return null;
    }),
    listLessons(),
    allWelcomes().catch((e) => {
      console.error("page welcomes unreadable:", e);
      return null;
    }),
  ]);

  const head = <PageHead title="แชตบอต Facebook" hint="บอทที่ตอบลูกค้าในเพจ งานที่รอคุณ ลูกค้าล่าสุด และที่สอนบอท ครบในหน้าเดียว" />;
  if (!pages) return <>{head}<Card title="อ่านรายชื่อเพจไม่สำเร็จ"><Empty>ลองรีเฟรชหน้านี้อีกครั้ง</Empty></Card></>;
  if (!pages.length) return <>{head}<Card title="ยังไม่มีเพจ"><Empty>เชื่อมเพจที่หน้า เพจที่เชื่อมไว้ ก่อน</Empty></Card></>;

  const choices = pages.map((p) => ({ id: p.pageId, name: p.pageName, expat: isExpatPage(p.pageId) }));
  const greeted = pages.filter((p) => !isExpatPage(p.pageId));
  const { summary, leads, following, unanswered, aiCost, failed } = crm;
  const quiet = lastAt !== undefined && inboxIsQuiet(lastAt);

  // a question brought from ตอบไม่ได้ opens the test chat with it, as on สอนบอท
  const brought = typeof params.q === "string" ? params.q.slice(0, 200) : undefined;
  const first = brought ? "chat" : params.open ?? "customers";

  const rangeChips = (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      {RANGES.map((r) => (
        <Link
          key={r.key}
          href={`/admin/bot?range=${r.key}&open=customers`}
          className={`rounded-lg border px-3.5 py-1.5 text-sm no-underline ${r.key === range
            ? "border-[var(--bot-navy)] bg-[var(--bot-navy)] text-white"
            : "border-[var(--bot-line)] bg-white text-[var(--bot-ink-foot)] hover:bg-[var(--bot-band)]"}`}
        >
          {r.label}
        </Link>
      ))}
      <Link href={`/admin/crm?range=${range}`} className="ml-auto inline-flex items-center gap-1 text-sm text-[var(--bot-navy)]">
        <Icon name="chart" className="h-4 w-4" /> กราฟและตัวเลขเต็ม
      </Link>
    </div>
  );

  return (
    <div className="space-y-5">
      {head}

      <div className="flex flex-wrap items-center gap-2" aria-label="สถานะบอท">
        <Pill tone="ok"><Icon name="plug" className="h-4 w-4" /> เชื่อมไว้ {pages.length} เพจ</Pill>
        {lastAt === undefined ? (
          <Pill tone="plain"><Icon name="clock" className="h-4 w-4" /> อ่านเวลาข้อความล่าสุดไม่สำเร็จ</Pill>
        ) : (
          <Pill tone={quiet ? "warn" : "ok"}>
            <Icon name="clock" className="h-4 w-4" />
            {lastAt ? `ลูกค้าทักล่าสุด ${ago(lastAt)}` : "ยังไม่มีลูกค้าทักเข้ามา"}
            {quiet && " · ลองส่งข้อความทดสอบที่เพจ"}
          </Pill>
        )}
        <Pill tone="plain">
          ค่า AI {rangeLabel} {aiCost === null ? "อ่านไม่ได้" : `฿${aiCost.toLocaleString("en-US", { maximumFractionDigits: 0 })}`}
        </Pill>
        <Link href="/admin/facebook" className="text-xs text-[var(--bot-navy)]">ดูการเชื่อมต่อทั้งหมด</Link>
      </div>

      {failed.length > 0 && (
        <p className="rounded-xl border border-[var(--bot-sand-line)] bg-[var(--bot-sand-soft)] px-4 py-3 text-sm text-[var(--bot-sand-ink)]">
          อ่านข้อมูลไม่สำเร็จ: {failed.join(" · ")} ส่วนนี้ยังไม่แสดงตัวเลข ลองเปิดหน้านี้ใหม่อีกครั้ง
        </p>
      )}

      <HubPanels
        key={`${first}|${brought ?? ""}`}
        first={first}
        todo={[
          { key: "unanswered", label: "บอทตอบไม่ได้", icon: "help", tone: "wait", count: unanswered?.total },
          { key: "follow", label: "ต้องตามต่อ", icon: "phone", tone: "follow", count: following?.total },
          { key: "lessons", label: "บทเรียนรอดู", icon: "bulb", tone: "plain", count: lessonCount },
        ]}
        tools={[
          { key: "customers", label: "ลูกค้าล่าสุด", icon: "users", count: leads?.total },
          { key: "chat", label: "ทดลองแชท", icon: "bot" },
          { key: "taught", label: "คำตอบที่สอน", icon: "book", count: taught.ok ? taught.rows.length : undefined },
          { key: "welcome", label: "ต้อนรับและรูป", icon: "hand" },
          { key: "notes", label: "โน้ตและคำ", icon: "notes", count: notes.length },
          { key: "tests", label: "ชุดเทส", icon: "flask", count: tests.ok ? tests.tests.length : undefined },
        ]}
        panels={{
          customers: {
            title: `ลูกค้าล่าสุด · ${rangeLabel}`,
            content: (
              <>
                {rangeChips}
                {summary && <div className="mb-3"><Kpis counts={summary.counts} aiCost={aiCost} rangeLabel={rangeLabel} /></div>}
                <LeadCards leads={leads} empty="ยังไม่มีลูกค้าในช่วงเวลานี้" />
              </>
            ),
          },
          follow: {
            title: "ต้องตามต่อ",
            content: (
              <>
                <p className="mb-3 text-sm text-[var(--bot-ink-mute)]">คนที่ทักใน {rangeLabel} และยังไม่ได้กรอกฟอร์ม เปิดแชทเพื่อตามต่อได้จากการ์ด</p>
                <LeadCards leads={following} empty="ยังไม่มีใครต้องตามต่อ" />
              </>
            ),
          },
          unanswered: { title: "คำถามที่บอทตอบไม่ได้", content: <Unanswered open={unanswered} /> },
          lessons: { title: "บทเรียนจากแชท", content: <Lessons review={lessons.review} initial={lessons.lessons} /> },
          chat: { title: "ทดลองแชท", content: <TestChat pages={choices} question={brought} /> },
          taught: {
            title: "คำตอบที่สอนไว้",
            content: taught.ok
              ? <TaughtList initial={taught.rows} pages={choices} />
              : <Card title="อ่านรายการไม่สำเร็จ"><Empty>{taught.error}</Empty></Card>,
          },
          welcome: {
            title: "ต้อนรับและรูป",
            content: (
              <>
                <p className="mb-3 text-sm text-[var(--bot-ink-mute)]">
                  สิ่งที่บอทส่งให้ลูกค้าที่ทักเพจมาครั้งแรกโดยยังไม่บอกว่าสนใจอะไร บันทึกแล้วมีผลกับข้อความถัดไปทันที
                  เพจ Expat ใช้บอทภาษาอังกฤษ จึงไม่อยู่ในส่วนนี้
                </p>
                {!welcomes ? (
                  <Card title="อ่านข้อความต้อนรับไม่สำเร็จ"><Empty>ลองรีเฟรชหน้านี้อีกครั้ง</Empty></Card>
                ) : (
                  greeted.map((p) => {
                    const row = welcomes.get(p.pageId);
                    return (
                      <WelcomeEditor
                        key={p.pageId}
                        pageId={p.pageId}
                        pageName={p.pageName}
                        saved={row ?? null}
                        initial={row ?? { mode: "menu", text: defaultWelcomeText("menu"), pictures: [] }}
                      />
                    );
                  })
                )}
                {intro.ok
                  ? <IntroPictures rows={intro.rows} builtIn={intro.builtIn} pages={choices} />
                  : <Card title="อ่านรูปไม่สำเร็จ"><Empty>{intro.error}</Empty></Card>}
              </>
            ),
          },
          notes: {
            title: "โน้ตและคำ",
            content: (
              <>
                <Notes key={notes.map((n) => n.id).join(",")} initial={notes} />
                {words ? <Words initial={words} /> : <Card title="อ่านรายการคำไม่สำเร็จ"><Empty>ลองรีเฟรชหน้านี้อีกครั้ง</Empty></Card>}
              </>
            ),
          },
          tests: {
            title: "ชุดเทส",
            content: tests.ok
              ? <TestsList initial={tests.tests} pages={choices} />
              : <Card title="อ่านชุดเทสไม่สำเร็จ"><Empty>{tests.error}</Empty></Card>,
          },
        }}
      />
    </div>
  );
}
