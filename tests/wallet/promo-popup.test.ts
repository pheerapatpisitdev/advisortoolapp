import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Viewer } from "@/lib/auth/access";

const m = vi.hoisted(() => ({
  promo: null as Record<string, unknown> | null, lots: [] as { amount_satang: number }[],
  walletSettings: vi.fn(), walletFrozen: vi.fn(), memberAccess: vi.fn(), open: true,
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/home" }));
vi.mock("@/lib/wallet/store", () => ({ walletSettings: m.walletSettings, walletFrozen: m.walletFrozen }));
vi.mock("@/lib/members/access", () => ({ memberAccess: m.memberAccess, passOpen: () => m.open }));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({
    from: (table: string) => {
      const q: Record<string, unknown> = {};
      for (const k of ["select", "lte", "gt", "order", "limit", "eq"]) q[k] = () => q;
      q.maybeSingle = async () => ({ data: m.promo, error: null });
      if (table === "ins_member_credits") q.then = (done: (v: unknown) => unknown) => Promise.resolve({ data: m.lots, error: null }).then(done);
      return q;
    },
  }),
}));
const { promoFor } = await import("@/lib/wallet/promo");
const { PromoDialog, shouldOpen } = await import("@/components/promo/PromoDialog");

const agent = (over: object = {}) => ({ kind: "agent", agentId: "a1", staff: null, freeUse: false, ...over }) as unknown as Viewer;
const END = "2026-12-25T17:00:00Z";

beforeEach(() => {
  m.promo = { id: "xmas-2026", label: "คริสต์มาสนี้ เติมเท่าไร รับ x2", ends_at: END, cap_satang: 50000 };
  m.lots = [];
  m.open = true;
  m.walletSettings.mockReset().mockResolvedValue({ enabled: true, multiplier: 3 });
  m.walletFrozen.mockReset().mockResolvedValue(false);
  m.memberAccess.mockReset().mockResolvedValue({});
});

describe("who the promotion popup is for (owner, 2026-12-25)", () => {
  it("an agent who can top up, with what is left of the cap", async () => {
    m.lots = [{ amount_satang: 20000 }];
    expect(await promoFor(agent())).toMatchObject({ id: "xmas-2026", capSatang: 50000, leftSatang: 30000 });
  });

  it("nobody who pays nothing, nor the demo", async () => {
    expect(await promoFor(agent({ freeUse: true }))).toBeNull();
    expect(await promoFor(agent({ kind: "demo" }))).toBeNull();
    expect(await promoFor(agent({ kind: "super" }))).toBeNull();
  });

  it("nobody who has had the whole bonus, is frozen, has no pass, or while top-ups are off", async () => {
    m.lots = [{ amount_satang: 50000 }];
    expect(await promoFor(agent())).toBeNull();
    m.lots = [];
    m.walletFrozen.mockResolvedValueOnce(true);
    expect(await promoFor(agent())).toBeNull();
    m.walletSettings.mockResolvedValueOnce({ enabled: false, multiplier: 3 });
    expect(await promoFor(agent())).toBeNull();
    m.open = false;
    expect(await promoFor(agent())).toBeNull();
  });

  it("asks nothing more on a day without a promotion, and never throws", async () => {
    m.promo = null;
    expect(await promoFor(agent())).toBeNull();
    expect(m.walletSettings).not.toHaveBeenCalled();
    m.promo = { id: "x", label: "x", ends_at: END, cap_satang: 100 };
    m.memberAccess.mockRejectedValueOnce(new Error("down"));
    expect(await promoFor(agent())).toBeNull();
  });
});

describe("the popup", () => {
  it("opens until it is closed once, until the end, and not over the wallet page", () => {
    const before = Date.parse("2026-12-25T16:59:00Z");
    expect(shouldOpen({ endsAt: END }, "/home", false, before)).toBe(true);
    expect(shouldOpen({ endsAt: END }, "/home", true, before)).toBe(false);
    expect(shouldOpen({ endsAt: END }, "/home", false, Date.parse(END))).toBe(false);
    expect(shouldOpen({ endsAt: END }, "/studio/wallet", false, before)).toBe(false);
  });

  it("says the offer, the end and the cap, and leads to the wallet", () => {
    const html = renderToStaticMarkup(createElement(PromoDialog, {
      agentId: "a1", promo: { id: "xmas-2026", label: "คริสต์มาสนี้ เติมเท่าไร รับ x2", endsAt: END, capSatang: 50000, leftSatang: 50000 },
    }));
    for (const t of ["เติมเท่าไร รับ x2", "25 ธ.ค. 23:59 น.", "โบนัสสูงสุด ฿500 ต่อคน", 'href="/studio/wallet"', "ไว้ทีหลัง"]) expect(html).toContain(t);
    expect(html).not.toMatch(/<dialog[^>]* open/);
  });
});
