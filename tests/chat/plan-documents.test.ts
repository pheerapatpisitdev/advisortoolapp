import { beforeEach, describe, expect, it, vi } from "vitest";

/** the documents are files of this repository: the back office's notes are not among them, so no table is read */
const from = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({ from }) }));

const { planDocuments } = await import("@/lib/chat/plan-documents");

beforeEach(() => { from.mockReset(); });

describe("planDocuments", () => {
  it("says which iHealthy Ultra plans have a thing, which is what the old notes got wrong", async () => {
    const text = await planDocuments("สวัสดี");
    expect(text).toMatch(/ค่าตรวจสุขภาพประจำปี.*Diamond: - \| Platinum: 30000/);
    expect(text).toMatch(/deductible.*Smart 30,000 .*Silver 50,000 .*Platinum 100,000/);
    expect(text).toContain("อายุต่ำกว่า 11 ปี ซื้อได้เฉพาะ Smart, Bronze");
    expect(text).toMatch(/ระยะรอคอย 30 วัน · โรคเหล่านี้รอ 120 วัน/);
  });

  it("holds nothing typed in the back office", async () => {
    expect(await planDocuments("ลดหย่อนภาษีได้ไหม")).not.toContain("บันทึกของตัวแทนเอง");
    expect(from).not.toHaveBeenCalled();
  });

  it("opens the topics the day's chats were about, the handbook's under its own warning", async () => {
    const quiet = await planDocuments("สวัสดี");
    const busy = await planDocuments("ลูกค้า: ชาวต่างชาติถือ work permit ใช้เอกสารอะไรบ้าง\nลูกค้า: ข้อยกเว้นมีอะไรบ้าง");
    expect(quiet).not.toContain("ใช้ภายใน)");
    expect(busy).toMatch(/^## .*ใช้ภายใน\)$/m);
    expect(busy.length).toBeGreaterThan(quiet.length);
  });

  it("stays small enough to send, even on a day that opens everything", async () => {
    const all = "iHealthy Life Protect บำนาญ มะเร็ง PA CI 123 DCI iShield ลดหย่อนภาษี วีซ่า พระ เด็ก แม่บ้าน ทหาร ต่างประเทศ เอกสาร รายเดือน ตรวจสุขภาพ BMI ข้อยกเว้น ต่ออายุ แอดมิด สำรองจ่าย ผู้รับประโยชน์ กรอก ค่าธรรมเนียม วันเกิด รายได้";
    // the premium tables run to 2.7 megabytes: a leak of one would show here first
    expect((await planDocuments(all)).length).toBeLessThan(110_000);
  });
});
