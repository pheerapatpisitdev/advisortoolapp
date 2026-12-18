import { CalendarNav } from "./CalendarNav";
import { monthGridDays, parseMonth, todayKey } from "@/lib/content/calendar";
import { forClient, isReelPiece } from "@/lib/content/clip";
import { planPicture, planTitle } from "@/lib/content/day-plan";
import { modeName } from "@/lib/content/modes";
import { contentProduct } from "@/lib/content/products";
import { listPlanned, listUnplanned, type ContentItem } from "@/lib/content/store";
import { PlanBoard, type PlanCard } from "./PlanBoard";
import { ToolLogo } from "@/components/shell/ToolLogo";

/**
 * The calendar of an agent with no Page (owner, 2026-09-30): the month's planned pieces and a
 * rail of the ones with no day. Nothing here reaches Facebook — the agent posts, then says so.
 */

const card = (i: ContentItem): PlanCard => ({
  id: i.id, title: planTitle(i), format: i.format, day: i.plan?.day ?? null, doneAt: i.plan?.doneAt ?? null,
  imageUrl: planPicture(i, modeName(i.planHref) ?? contentProduct(i.planHref)?.name ?? ""),
  reel: isReelPiece(i),
});

export async function PlanCalendar({ params }: { params: { y?: string; m?: string; view?: string } }) {
  const today = todayKey();
  const [ty, tm] = today.split("-").map(Number);
  const { year, month } = parseMonth(params.y, params.m, { year: ty, month: tm });
  const listView = params.view === "list";
  const cells = monthGridDays(year, month);
  const [planned, unplanned] = await Promise.all([
    // through forClient, as every piece the browser is handed: a clip's job keeps its round on the row
    listPlanned(cells[0].day, cells[cells.length - 1].day).then((l) => l.map(forClient)).catch(() => []),
    listUnplanned().then((l) => l.map(forClient)).catch(() => []),
  ]);

  const query = (over: Record<string, string | undefined> = {}) => {
    const q = new URLSearchParams({ y: String(year), m: String(month) });
    if (listView) q.set("view", "list");
    for (const [k, v] of Object.entries(over)) {
      if (v === undefined) q.delete(k);
      else q.set(k, v);
    }
    return `/studio/calendar?${q.toString()}`;
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2.5 text-xl font-semibold"><ToolLogo id="ca" size="lg" />ปฏิทินโพสต์</h1>
        <p className="mt-1 text-sm text-[var(--ct-mute)]">วางแผนว่าจะโพสต์ชิ้นไหนวันไหน — ระบบไม่โพสต์เอง ถึงวันคัดลอกไปโพสต์แล้วกด “โพสต์แล้ว”</p>
      </div>
      <CalendarNav year={year} month={month} today={today} query={query} listView={listView} />
      {/* a fresh board for each month and view: search params alone keep a client component's state */}
      <PlanBoard key={`${year}-${month}-${listView ? "list" : "month"}`} cells={cells} planned={planned.map(card)} unplanned={unplanned.map(card)} today={today} listView={listView} />
    </div>
  );
}
