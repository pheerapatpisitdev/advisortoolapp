import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHead } from "../ui";
import { facebookStatuses } from "@/lib/facebook/status";
import { pageConnections } from "@/lib/facebook/connection";
import { lastCustomerMessageAt } from "@/lib/facebook/inbound";
import { oauthIsConfigured } from "@/lib/facebook/oauth";
import { checkPosting, POST_SCOPE } from "@/lib/content/posting-health";
import { gatePage } from "@/lib/auth/viewer";
import { listStaff } from "../team/actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "ภาพรวม Facebook | AdvisorTool" };

/*
 * ภาพรวม Facebook (owner, 2026-12-22, แบบ ก): one screen that says what is connected to Facebook —
 * the app, the webhook, the pixel, every Page and which accounts post to it — because the owner
 * could not tell from the old menu, where it was spread over เพจและช่องทาง, ลูกค้าจากแชท,
 * สอนบอท and ทีมงานและสิทธิ์. It reads only; every change is still made on the page it links to.
 */

type Tone = "ok" | "warn" | "bad" | "off";

const TONE: Record<Tone, string> = {
  ok: "bg-[var(--bot-ok-soft)] text-[var(--bot-ok)]",
  warn: "bg-[var(--bot-sand-soft)] text-[var(--bot-sand-ink)]",
  bad: "bg-[var(--bot-red-soft)] text-[var(--bot-red-ink)]",
  off: "bg-[var(--bot-band)] text-[var(--bot-ink-mute)]",
};

const MARK: Record<Tone, string> = { ok: "✓", warn: "!", bad: "✕", off: "–" };

function Chip({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${TONE[tone]}`}>
      <span aria-hidden="true">{MARK[tone]}</span>
      {children}
    </span>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone: Tone }) {
  return (
    <div className="rounded-xl border border-[var(--admin-rule)] bg-[var(--bot-surface)] px-3 py-2.5">
      <p className="text-xs text-[var(--bot-ink-mute)]">{label}</p>
      <p className={`text-2xl font-semibold ${tone === "bad" ? "text-[var(--bot-red-ink)]" : tone === "warn" ? "text-[var(--bot-sand-ink)]" : ""}`}>{value}</p>
    </div>
  );
}

function SystemRow({ icon, title, note, tone, state }: { icon: string; title: string; note: string; tone: Tone; state: string }) {
  return (
    <div className="flex items-start gap-3 border-b border-[var(--bot-line)] py-2.5 last:border-0">
      <span aria-hidden="true" className="mt-0.5 text-lg">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs leading-relaxed text-[var(--bot-ink-mute)]">{note}</p>
      </div>
      <Chip tone={tone}>{state}</Chip>
    </div>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });

/** the Facebook pages of the back office, as tiles under the panel */
const PLACES = [
  { href: "/admin/pages", icon: "🔗", title: "เพจที่เชื่อมไว้", note: "เชื่อม ถอด และรายละเอียดของแต่ละเพจ" },
  { href: "/admin/crm", icon: "💬", title: "ลูกค้าจากแชท", note: "คนที่ทักเข้ามาทาง Messenger" },
  { href: "/admin/teach", icon: "🤖", title: "สอนบอท", note: "คำตอบ คำถามค้างตอบ ข้อความต้อนรับ" },
  { href: "/admin/team", icon: "👥", title: "ทีมงานและสิทธิ์", note: "ใครโพสต์เพจไหนได้" },
];

export default async function FacebookOverviewPage() {
  await gatePage("/admin/facebook", "backoffice");

  const [connections, lastInbound, staff] = await Promise.all([
    pageConnections(),
    /** undefined when the table could not be read: the line then says so, it does not guess */
    lastCustomerMessageAt().catch(() => undefined),
    listStaff().catch(() => null),
  ]);
  // asked per Page, as เพจและช่องทาง does: one Page going dark says nothing of the others
  const [statuses, checks] = await Promise.all([
    facebookStatuses(connections),
    Promise.all(connections.map((c) => checkPosting(c.pageId))),
  ]);

  const appReady = oauthIsConfigured();
  const webhookReady = Boolean(process.env.FB_VERIFY_TOKEN) && Boolean(process.env.FB_APP_SECRET);
  const pixel = /^[0-9]+$/.test(process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "");
  const capi = Boolean(process.env.META_CAPI_ACCESS_TOKEN);
  const adsRead = connections.some((c) => c.scopes.includes("ads_read"));

  const rows = connections.map((c, i) => {
    const s = statuses[i];
    const check = checks[i];
    const bot: Tone = s.revoked ? "bad" : s.messagingOk === undefined ? "warn" : s.messagingOk && s.subscribed ? "ok" : "bad";
    const post: Tone = !c.scopes.includes(POST_SCOPE) ? "off" : check.status === "ok" ? "ok" : check.status === "unknown" ? "warn" : "bad";
    // the owner and admins see every Page in Studio; posting staff the Pages tied to them
    const people = (staff ?? []).filter((m) => m.owner || m.admin || (m.publish && m.pages.includes(c.pageId)));
    return { c, bot, post, people };
  });
  const answering = rows.filter((r) => r.bot === "ok").length;
  const posting = rows.filter((r) => r.post === "ok").length;
  const trouble = rows.filter((r) => r.bot === "bad" || r.post === "bad").length;
  const inboundNote =
    lastInbound === undefined ? "อ่านเวลาแชทล่าสุดไม่ได้ในตอนนี้" : lastInbound ? `แชทล่าสุดเข้ามา ${when(lastInbound)}` : "ยังไม่มีแชทเข้ามา";

  return (
    <>
      <PageHead
        title="ภาพรวม Facebook"
        hint="ทุกอย่างที่ระบบต่อไว้กับ Facebook ในหน้าเดียว สถานะเพจอ่านสดจาก Meta ทุกครั้งที่เปิดหน้านี้ หน้านี้ดูอย่างเดียว การแก้ไขทำที่หน้าที่ลิงก์ไว้"
      />

      <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Tile label="เพจที่เชื่อมไว้" value={String(connections.length)} tone="ok" />
        <Tile label="บอทตอบได้" value={`${answering}/${connections.length}`} tone={answering === connections.length ? "ok" : "warn"} />
        <Tile label="โพสต์ได้" value={`${posting}/${connections.length}`} tone={posting === connections.length ? "ok" : "warn"} />
        <Tile label="ต้องดูแล" value={String(trouble)} tone={trouble ? "bad" : "ok"} />
      </div>

      <Card title="ระบบกลาง" hint="ส่วนที่ใช้ร่วมกันทุกเพจ ตั้งไว้ที่ระบบ ไม่ใช่ที่เพจ">
        <SystemRow icon="🧩" title="แอป Facebook" note="ใช้ตอนกดเชื่อมต่อเพจ" tone={appReady ? "ok" : "bad"} state={appReady ? "ตั้งค่าแล้ว" : "ยังไม่ตั้ง"} />
        <SystemRow icon="📨" title="Webhook รับแชท" note={inboundNote} tone={webhookReady ? "ok" : "bad"} state={webhookReady ? "พร้อมรับ" : "ยังไม่ตั้ง"} />
        <SystemRow
          icon="📈"
          title="พิกเซล Meta"
          note="ติดอยู่ทุกหน้าของเว็บ รวมหน้าขายที่ตัวแทนทุกสำนักงานส่งให้ลูกค้า"
          tone={pixel ? "warn" : "off"}
          state={pixel ? "เปิดทุกหน้า" : "ไม่ได้ใช้"}
        />
        <SystemRow icon="📤" title="ส่งยอดให้ Meta (Conversions API)" note="แจ้ง Meta เมื่อมีลูกค้ากรอกข้อมูล" tone={capi ? "ok" : "off"} state={capi ? "เปิดอยู่" : "ไม่ได้ใช้"} />
        <SystemRow icon="📊" title="อ่านข้อมูลโฆษณา" note="ดูว่าลูกค้ามาจากโฆษณาตัวไหน" tone={adsRead ? "ok" : "off"} state={adsRead ? "มีสิทธิ์" : "ไม่มีสิทธิ์"} />
      </Card>

      <Card title="เพจที่เชื่อมไว้" hint="บอทตอบแชท โพสต์ได้ และบัญชีที่โพสต์เพจนั้นได้จาก Studio">
        {rows.length === 0 && <p className="text-sm text-[var(--bot-ink-mute)]">ยังไม่ได้เชื่อมเพจ</p>}
        <ul>
          {rows.map(({ c, bot, post, people }) => (
            <li key={c.pageId} className="flex flex-wrap items-center gap-2 border-b border-[var(--bot-line)] py-2.5 last:border-0">
              <Link href={`/admin/pages#page-${c.pageId}`} className="min-w-0 flex-1 text-sm font-medium">
                {c.pageName}
              </Link>
              <Chip tone={bot}>บอท</Chip>
              <Chip tone={post}>โพสต์</Chip>
              <span className="w-full text-xs text-[var(--bot-ink-mute)] sm:w-auto">
                {staff === null ? "อ่านรายชื่อทีมงานไม่ได้" : people.length ? `👤 ${people.map((m) => m.code).join(", ")}` : "👤 ยังไม่มีใครโพสต์"}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {PLACES.map((p) => (
          <Link key={p.href} href={p.href} className="flex items-start gap-3 rounded-xl border border-[var(--admin-rule)] bg-[var(--bot-surface)] px-4 py-3 no-underline">
            <span aria-hidden="true" className="text-xl">{p.icon}</span>
            <span>
              <span className="block text-sm font-medium">{p.title}</span>
              <span className="block text-xs text-[var(--bot-ink-mute)]">{p.note}</span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
