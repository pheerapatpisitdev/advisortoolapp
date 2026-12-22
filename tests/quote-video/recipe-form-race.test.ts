import { describe, expect, it, vi } from "vitest";
import { DEFAULT_PRICES, videoPriceKey } from "@/lib/wallet/prices";

// the form's preview, asked with no sign-in and no database: the owner's default prices stand in for the stored ones
vi.mock("@/lib/auth/viewer", () => ({
  requireMember: vi.fn(async () => ({ kind: "agent", agentId: "a1", role: "agent", code: "000001", name: "ทดสอบ" })),
  requireStaff: vi.fn(),
}));
vi.mock("@/lib/wallet/store", async (original) => ({
  ...(await original<typeof import("@/lib/wallet/store")>()),
  walletPrices: vi.fn(async () => DEFAULT_PRICES),
}));

/**
 * Motion Graphic came off วิดีโอนำเสนอ (owner, 2026-12-17: "ลบออกให้หน่อย"). A tab left open from before can still send
 * a Motion clip with a recipe, its theme, น้องโล่ and carried figures: it is asked about, priced and made แบบปกติ, so its
 * brief's written lines are checked as a แบบปกติ clip's are.
 */
describe("a Motion request with a recipe, from a form left open from before", () => {
  const standing = {
    product: "LIFEPROTECT", variant: "WLF19H", age: 35, sex: "M", sumAssured: 1_000_000, narrator: "F", style: "motion",
    theme: "kinetic", mascot: true, carry: true, length: "long", size: "portrait",
    // lines the checks refuse: no headline
    brief: { hook: "question" }, lines: { kind: "question", hook: "ถามจริง", headline: [] },
  } as const;

  it("is made แบบปกติ: the lines it would speak are checked, as a แบบปกติ clip's are", async () => {
    const { previewQuote } = await import("@/app/studio/quote-video/actions");
    const got = await previewQuote({ ...standing, recipe: "life" } as never);
    expect("error" in got && got.error).toMatch(/พาดหัว/);
  });

  it("is priced as the แบบปกติ clip of its length", async () => {
    const { previewQuote } = await import("@/app/studio/quote-video/actions");
    const got = await previewQuote({ ...standing, brief: undefined, lines: undefined, recipe: "life" } as never);
    expect("error" in got).toBe(false);
    if ("error" in got) return;
    expect(got.clipSatang).toBe(DEFAULT_PRICES[videoPriceKey("classic", "long")]);
    expect(got.clipSatang).not.toBe(DEFAULT_PRICES[videoPriceKey("motion", "long")]);
  });
});
