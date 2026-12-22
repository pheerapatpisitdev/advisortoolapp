import { BotResume } from "../crm/BotResume";
import { STAGE_TAG, ago, planTag, quoteOf } from "../crm/Leads";
import type { LeadView, Listed } from "../crm/actions";

/**
 * The people who wrote to a Page, one card each (owner, 2026-12-23, แบบ ก).
 *
 * ลูกค้าจากแชท draws them as an eight-column table that scrolls sideways on a phone; here each
 * person is one card that reads top to bottom: who, what they were quoted, where they are, and
 * the two things to do about them. The facts and their words are the table's own, from the
 * helpers in ../crm/Leads, so the two pages can never describe one person differently.
 */
export function LeadCards({ leads, empty }: { leads: Listed<LeadView> | null; empty: string }) {
  if (!leads) {
    return <p className="rounded-xl border border-dashed border-[var(--bot-line)] px-4 py-8 text-center text-sm text-[var(--bot-ink-mute)]">อ่านรายชื่อไม่สำเร็จ ลองเปิดหน้านี้ใหม่อีกครั้ง</p>;
  }
  if (leads.rows.length === 0) {
    return <p className="rounded-xl border border-dashed border-[var(--bot-line)] px-4 py-8 text-center text-sm text-[var(--bot-ink-mute)]">{empty}</p>;
  }
  return (
    <div className="space-y-2.5">
      {leads.rows.length < leads.total && (
        <p className="text-xs text-[var(--bot-ink-mute)]">
          แสดง {leads.rows.length} จาก {leads.total.toLocaleString("en-US")} คน (เคลื่อนไหวล่าสุดก่อน)
        </p>
      )}
      <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {leads.rows.map((lead) => {
          const plan = planTag(lead.product);
          const stage = STAGE_TAG[lead.stage] ?? { label: lead.stage, className: "bg-[var(--bot-panel)] text-[var(--bot-ink-foot)]" };
          const { who, money } = quoteOf(lead.last_quote);
          return (
            <li key={lead.id} className="min-w-0 rounded-xl border border-[var(--bot-line)] bg-white p-3.5">
              <div className="flex items-start gap-3">
                {lead.picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={lead.picture} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                ) : (
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--bot-panel)] text-sm text-[var(--bot-ink-mute)]">
                    {lead.name?.[0] ?? "?"}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <span className="truncate font-medium text-[var(--bot-ink)]">
                      {lead.name ?? (lead.reachable ? "ไม่ทราบชื่อ" : "ลูกค้าเก่า")}
                    </span>
                    <span className="text-xs text-[var(--bot-ink-faint)]">{ago(lead.updated_at)}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${plan.className}`}>{plan.label}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${stage.className}`}>{stage.label}</span>
                    {lead.botStopped && <span className="text-xs text-[var(--bot-ink-faint)]">บอทหยุดตอบแล้ว</span>}
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--bot-ink-mute)]">
                    {who !== "—" && <>{who} · </>}
                    <span className="tabular-nums text-[var(--bot-ink-foot)]">{money === "—" ? "ยังไม่ได้เบี้ย" : money}</span>
                    {" · "}
                    <span title={lead.ad_id ? `รหัสโฆษณา ${lead.ad_id}` : undefined}>
                      {lead.ad_id ? `มาจากโฆษณา ${lead.adName ?? lead.ad_id}` : "ทักตรง"}
                    </span>
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {lead.reachable ? (
                  <a
                    href={lead.chatUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-[var(--bot-line)] px-3 py-1.5 text-xs text-[var(--bot-ink-foot)] no-underline hover:bg-[var(--bot-band)]"
                  >
                    เปิดแชท ↗
                  </a>
                ) : (
                  <span className="text-xs text-[var(--bot-ink-faint)]">ติดต่อไม่ได้</span>
                )}
                {lead.botStopped && <BotResume leadId={lead.id} />}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
