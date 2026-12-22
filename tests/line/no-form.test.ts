import { describe, expect, it } from "vitest";
import { APPLICATION_FORM, APPLY_STEPS, FORM_NEXT, handOverForm } from "@/lib/assistant/common";
import { APPLY_AGAIN_EN, APPLY_STEPS_EN, FORM_NEXT_EN, PREMIUM_FIRST_EN } from "@/lib/assistant/ihealthy-en/words";
import { ADMIN_WILL_CALL, ADMIN_WILL_CALL_EN, withoutForm } from "@/lib/line/no-form";

/** ไม่มีฟอร์มใน LINE OA (owner chose "ลบทั้ง 2 จุด" + "แอดมินจะติดต่อกลับ", 2026-12-08) */
describe("an answer written for LINE, where there is no form", () => {
  it("turns the form's three bubbles into one: the admin will get in touch here", () => {
    expect(withoutForm(handOverForm(true).messages)).toEqual([{ text: ADMIN_WILL_CALL }]);
  });

  it("keeps the offer to price it first, after the admin line", () => {
    expect(withoutForm(handOverForm(false).messages)).toEqual([
      { text: `${ADMIN_WILL_CALL} ถ้าอยากทราบเบี้ยก่อน บอกเพศกับอายุมาได้เลยครับ เดี๋ยวคิดให้` },
    ]);
  });

  it("does the same in English", () => {
    const steps = [{ text: APPLY_STEPS_EN }, { text: APPLICATION_FORM }, { text: `${FORM_NEXT_EN} ${PREMIUM_FIRST_EN}` }];
    expect(withoutForm(steps)).toEqual([{ text: `${ADMIN_WILL_CALL_EN} ${PREMIUM_FIRST_EN}` }]);
    expect(withoutForm([{ text: APPLY_AGAIN_EN }])).toEqual([{ text: ADMIN_WILL_CALL_EN }]);
  });

  it("cuts a link a model wrote itself, and says who comes next", () => {
    const said = [{ text: `สมัครได้ที่นี่ครับ ${APPLICATION_FORM}\\nมีอะไรถามได้เลย`.replace("\\n", "\n"), card: "/api/card?x=1" }];
    expect(withoutForm(said)).toEqual([
      { text: "สมัครได้ที่นี่ครับ\nมีอะไรถามได้เลย", card: "/api/card?x=1" },
      { text: ADMIN_WILL_CALL },
    ]);
  });

  it("leaves an answer with no form as it was", () => {
    const said = [{ text: "เบี้ยประมาณ 1,234 บาท", card: "/api/card?x=1" }, { text: FORM_NEXT.slice(0, 10) }];
    expect(withoutForm(said)).toBe(said);
  });

  it("never sends the steps on their own", () => {
    expect(withoutForm([{ text: APPLY_STEPS }])).toEqual([{ text: ADMIN_WILL_CALL }]);
  });
});
