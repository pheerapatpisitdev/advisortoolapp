import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { CreditLotView } from "@/lib/members/credit";

vi.mock("@/app/studio/wallet/actions", () => ({ startTopUp: vi.fn(), topUpStatus: vi.fn() }));
const { WalletClient, historyLines } = await import("@/app/studio/wallet/WalletClient");
const { DEFAULT_PRICES } = await import("@/lib/wallet/prices");

const promo = (leftSatang: number) => ({ label: "คริสต์มาสนี้ เติมเท่าไร รับ x2", endsAt: "2026-12-25T17:00:00Z", capSatang: 50000, leftSatang });
const lot = (over: Partial<CreditLotView> = {}): CreditLotView => ({
  id: 1, passId: null, kind: "bonus", amountSatang: 10000, leftSatang: 10000, startsAt: "2026-12-25T05:00:00Z", expiresAt: "9999-12-31T00:00:00Z", voided: false, voidedAt: null, ...over,
});
const draw = (over: object = {}) => renderToStaticMarkup(createElement(WalletClient, {
  enabled: true, multiplier: 3, balanceSatang: 0, entries: [], rounds: { used: 0, limit: 0 }, paid: null, videos: null, prices: DEFAULT_PRICES, ...over,
}));

describe("a top-up promotion on the wallet page (owner, 2026-12-25)", () => {
  it("says the end, the cap and what each button is worth", () => {
    const html = draw({ promo: promo(50000) });
    expect(html).toContain("คริสต์มาสนี้ เติมเท่าไร รับ x2");
    expect(html).toContain("25 ธ.ค. 23:59 น.");
    expect(html).toContain("โบนัสสูงสุด ฿500 ต่อคน");
    for (const v of ["฿100", "฿200", "฿300", "฿400", "฿1,000"]) expect(html).toContain(`ใช้ได้ ${v}<`);
  });

  it("promises only what is left of the cap", () => {
    const html = draw({ promo: promo(10000) });
    expect(html).toContain("รับเพิ่มได้อีก ฿100");
    expect(html).toContain("ใช้ได้ ฿600<");
    expect(html).not.toContain("ใช้ได้ ฿1,000");
  });

  it("promises nothing once the cap is used, or with no promotion", () => {
    expect(draw({ promo: promo(0) })).toContain("รับโบนัสครบ ฿500 แล้ว");
    expect(draw({ promo: promo(0) })).not.toContain("ใช้ได้ ฿");
    expect(draw()).not.toContain("x2");
  });

  it("shows the bonus left on a line of its own", () => {
    expect(draw({ bonus: { satang: 10000, lots: [lot()] } })).toContain("โบนัสเติมเงิน (ใช้ก่อนเงินที่เติม");
  });

  it("writes the bonus in the history, and its end after a refund", () => {
    const lines = historyLines([], [lot({ voided: true, voidedAt: "2026-12-26T03:00:00Z" })], new Date("2026-12-27T00:00:00Z"));
    expect(lines.map((l) => [l.label, l.satang])).toEqual([["โบนัสเติมเงิน x2 ถูกยกเลิก (คืนเงินยอดเติม)", -10000], ["โบนัสเติมเงิน x2", 10000]]);
  });
});
