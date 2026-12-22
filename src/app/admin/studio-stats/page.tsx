import type { Metadata } from "next";
import Link from "next/link";
import { STUDIO_CHIPS, StudioFigures, studioDays } from "@/components/stats/StudioFigures";
import { gatePage } from "@/lib/auth/viewer";
import { readStudioPeriod } from "@/lib/stats/studio";
import { readStudio, type StudioPage } from "@/lib/stats/studio-read";
import { PageHead } from "../ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "สถิติสตูดิโอ | AdvisorTool" };

/**
 * สถิติสตูดิโอ in the back office, a menu of its own (owner chose ข, 2026-12-22, mockup
 * https://claude.ai/artifact/KTsdRihiRydmyiXFq2dKSk): the same figures as the page in Telegram,
 * for a wide screen. The Super Admin's alone, and read only.
 */
export default async function StudioStatsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await gatePage("/admin/studio-stats", "backoffice");
  const period = readStudioPeriod((await searchParams).p);
  let s: StudioPage | null = null;
  try {
    s = await readStudio(period);
  } catch (e) {
    console.error("studio stats: not read:", e);
  }
  return (
    <div>
      <PageHead title="สถิติสตูดิโอ" hint="งานที่ตัวแทนทำในสตูดิโอ ใครทำ และหักเงินไปเท่าไหร่">
        <nav aria-label="ช่วงเวลา" className="flex flex-wrap gap-1.5">
          {STUDIO_CHIPS.map((c) => (
            <Link
              key={c.key}
              href={c.key === "7d" ? "/admin/studio-stats" : `/admin/studio-stats?p=${c.key}`}
              aria-current={period === c.key ? "page" : undefined}
              className={`rounded-full border px-3 py-1 text-[13px] no-underline ${period === c.key
                ? "border-[var(--bot-navy)] bg-[var(--bot-navy)] text-white"
                : "border-[var(--bot-line)] bg-[var(--bot-surface)] text-[var(--bot-ink)] hover:bg-[var(--bot-band)]"}`}
            >
              {c.label}
            </Link>
          ))}
        </nav>
      </PageHead>
      {s ? (
        <>
          <p className="mb-2 text-[13px] text-[var(--bot-ink-mute)]">{studioDays(s)}</p>
          <StudioFigures s={s} wide />
        </>
      ) : (
        <p className="rounded-lg border border-[var(--bot-red)] bg-[var(--bot-red-soft)] px-3 py-2.5 text-sm text-[var(--bot-red-ink)]">อ่านสถิติไม่ได้ตอนนี้ ลองโหลดหน้าใหม่อีกครั้ง</p>
      )}
    </div>
  );
}
