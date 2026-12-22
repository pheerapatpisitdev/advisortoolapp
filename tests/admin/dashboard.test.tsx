import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OverviewDashboard } from "@/app/admin/OverviewDashboard";
import { filterAdminMenu } from "@/components/shell/AdminMenu";
import type { Attention, Week } from "@/lib/admin/overview-read";
import { ADMIN_SECTIONS } from "@/lib/shell/menu";

describe("admin menu search", () => {
  const find = (query: string) => filterAdminMenu(ADMIN_SECTIONS, query).flatMap((g) => g.links.map((l) => l.href));

  it("finds tasks inside closed groups, including their old names", () => {
    expect(find("  Api  ")).toEqual(["/admin/ai"]);
    expect(find("เติมเงิน")).toEqual(["/admin/wallet"]);
    expect(find("แจ้งเตือน")).toEqual(["/admin/telegram"]);
    expect(find("ค่า ai")).toContain("/admin/stats");
    expect(find("ไม่มีชื่อนี้")).toEqual([]);
  });

  it("prefers the page over its heading and still accepts a group name", () => {
    expect(find("line")).toEqual(["/admin/line"]);
    expect(find("ตั้งค่าระบบ")).toEqual(["/admin/switches", "/admin/connections", "/admin/ai", "/admin/telegram"]);
  });
});

describe("admin overview", () => {
  const now = new Date("2026-12-16T18:00:00Z");
  const week: Week = {
    counts: { arrived: 7, priced: 3, interested: 1 },
    byDay: Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-${11 + i}`, arrived: 1, priced: i < 3 ? 1 : 0, interested: i === 0 ? 1 : 0 })),
    unanswered: 0, aiCostThisMonth: 50, budgetThb: 100, budgetReadFailed: false,
  };
  const draw = (changes: Partial<Week>, attention: Attention[] = []) =>
    renderToStaticMarkup(<OverviewDashboard attention={attention} now={now} week={{ ...week, ...changes }} />);

  it("shows seven Bangkok days, separate monthly spending and links to the same data", () => {
    const html = draw({});
    expect(html.match(/<time /g)).toHaveLength(7);
    expect(html).toContain("17 ธันวาคม 2569");
    expect(html).toContain("50%");
    expect(html).toContain("ไม่มีงานค้าง");
    expect(html).toContain('href="/admin/crm?range=7d"');
    expect(html).toContain('href="/admin/stats?tab=provider"');
    expect(html).toContain('href="/admin/ai#budget"');
  });

  it("puts urgent tasks first and keeps each action address", () => {
    const html = draw({ unanswered: 2 }, [
      { id: "unanswered", title: "คำถาม 2 ข้อ", detail: "รอ", urgency: "wait", href: "/admin/teach?tab=unanswered", action: "สอน" },
      { id: "rates", title: "หมดอายุ", detail: "ด่วน", urgency: "soon", href: "/admin/ai#rates", action: "ดู" },
    ]);
    expect(html).toMatch(/หมดอายุ[\s\S]*คำถาม 2 ข้อ/);
    expect(html).toContain('href="/admin/ai#rates"');
    expect(html).toContain('href="/admin/teach?tab=unanswered"');
  });

  it("never presents an unread figure as zero or an unread budget as unset", () => {
    const html = draw({ counts: null, byDay: null, aiCostThisMonth: null, budgetThb: null, budgetReadFailed: true, unanswered: null },
      [{ id: "read-failed", urgency: "wait", title: "อ่านไม่สำเร็จ", detail: "ลองอีกครั้ง", href: "/admin", action: "เปิดใหม่" }]);
    expect(html).toContain("อ่านข้อมูลลูกค้าไม่สำเร็จ");
    expect(html).toContain("อ่านค่า AI ไม่สำเร็จ");
    expect(html).toContain("อ่านงบไม่สำเร็จ");
    expect(html).not.toContain("ยังไม่ได้ตั้งงบ");
    expect(html).not.toContain("คำถามค้างตอบ 0 ข้อ");
    expect(html).not.toContain("<figure");
  });

  it("distinguishes no limit from a zero limit and keeps the actual amount over budget", () => {
    expect(draw({ budgetThb: null })).toContain("ยังไม่ได้ตั้งงบ");
    const zero = draw({ budgetThb: 0 });
    expect(zero).toContain("งบเดือนนี้ 0 บาท");
    expect(zero).not.toMatch(/NaN|Infinity/);
    expect(draw({ aiCostThisMonth: 120 })).toContain("เกินงบ 20.00 บาท");
  });
});
