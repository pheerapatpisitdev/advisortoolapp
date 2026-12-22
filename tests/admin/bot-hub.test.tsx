import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HubPanels } from "@/app/admin/bot/HubPanels";
import { LeadCards } from "@/app/admin/bot/LeadCards";
import type { LeadView } from "@/app/admin/crm/actions";

/** แชตบอต Facebook (/admin/bot, owner 2026-12-23, แบบ ก): one page, icon tiles, cards for people. */

const lead = (over: Partial<LeadView>): LeadView => ({
  id: "l1", conversation_id: "c1", stage: "form_sent", product: "ihealthy",
  last_quote: { age: 35, sex: "F", annual: 12345 }, ad_id: null, page_id: "p1",
  created_at: "2026-12-22T10:00:00Z", updated_at: new Date(Date.now() - 3 * 3600_000).toISOString(),
  has_psid: true, name: "คุณเอ", reachable: true, chatUrl: "https://business.facebook.com/x", botStopped: false,
  ...over,
});

describe("lead cards", () => {
  it("says who, the quote, the stage and where they came from, one card each", () => {
    const html = renderToStaticMarkup(<LeadCards leads={{ rows: [lead({}), lead({ id: "l2", name: undefined, reachable: false, last_quote: null, ad_id: "ad9", adName: "โฆษณาธันวา" })], total: 5 }} empty="ว่าง" />);
    expect(html.match(/<li /g)).toHaveLength(2);
    expect(html).toContain("คุณเอ");
    expect(html).toContain("12,345 ฿/ปี");
    expect(html).toContain("ส่งฟอร์มแล้ว");
    expect(html).toContain("ทักตรง");
    expect(html).toContain("มาจากโฆษณา โฆษณาธันวา");
    expect(html).toContain("ยังไม่ได้เบี้ย");
    expect(html).toContain("ลูกค้าเก่า");
    expect(html).toContain("ติดต่อไม่ได้");
    expect(html).toContain("แสดง 2 จาก 5 คน");
    expect(html).toContain("3 ชม.ที่แล้ว");
  });

  it("says a failed read and an empty list differently", () => {
    expect(renderToStaticMarkup(<LeadCards leads={null} empty="ว่าง" />)).toContain("อ่านรายชื่อไม่สำเร็จ");
    expect(renderToStaticMarkup(<LeadCards leads={{ rows: [], total: 0 }} empty="ยังไม่มีใครต้องตามต่อ" />)).toContain("ยังไม่มีใครต้องตามต่อ");
  });
});

describe("hub tiles", () => {
  const draw = (first: string) => renderToStaticMarkup(
    <HubPanels
      first={first}
      todo={[
        { key: "unanswered", label: "บอทตอบไม่ได้", icon: "help", tone: "wait", count: 12 },
        { key: "follow", label: "ต้องตามต่อ", icon: "phone", tone: "follow", count: undefined },
      ]}
      tools={[{ key: "customers", label: "ลูกค้าล่าสุด", icon: "users", count: 1234 }]}
      panels={{
        customers: { title: "ลูกค้าล่าสุด", content: <p>รายชื่อ</p> },
        unanswered: { title: "คำถามที่บอทตอบไม่ได้", content: <p>คำถาม</p> },
      }}
    />,
  );

  it("opens the panel asked for and keeps the others drawn but hidden", () => {
    const html = draw("unanswered");
    expect(html).toContain('id="hub-unanswered" aria-label="คำถามที่บอทตอบไม่ได้"');
    expect(html).toMatch(/id="hub-customers" hidden=""/);
    expect(html).not.toMatch(/id="hub-unanswered" hidden/);
    expect(html).toContain("รายชื่อ");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });

  it("falls back to the first panel for an unknown key, and never prints a figure it could not read", () => {
    const html = draw("nonsense");
    expect(html).toMatch(/id="hub-unanswered" hidden=""/);
    expect(html).toContain("ลูกค้าล่าสุด · 1,234");
    expect(html).toContain(">12<");
    expect(html).not.toContain("undefined");
  });
});
