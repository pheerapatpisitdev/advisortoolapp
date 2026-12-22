import { describe, expect, it, vi } from "vitest";
import { isAdsKey, keyFor, pageIdInKey } from "@/lib/facebook/keys";

/**
 * Ad accounts and Pages share one table of encrypted tokens. The rows must not be mistaken
 * for one another: a Page listing that showed an ad account would offer to "refresh the
 * subscription" of something that has no inbox.
 */

describe("a row left from the ad connections (removed 2026-12-22)", () => {
  it("is told apart from a Page's, whichever login wrote it", () => {
    for (const key of ["facebook_ads:act_1", "facebook_ads_pending", "facebook_ads_manage:act_1", "facebook_ads_manage_pending"]) {
      expect(isAdsKey(key), key).toBe(true);
      expect(pageIdInKey(key), key).toBeUndefined();
    }
    for (const key of ["facebook", "facebook_pending", keyFor("123")]) expect(isAdsKey(key), key).toBe(false);
  });
});

describe("the Page listing", () => {
  it("does not list an ad account, or an ads_management one, as a Page", async () => {
    vi.doMock("@/lib/supabase/admin", () => ({
      supabaseAdmin: () => ({
        from: () => ({
          select: () => ({
            order: async () => ({
              data: [
                { key: "facebook:1", page_id: "1", page_name: "เพจ", scopes: [], fields: [], updated_at: "2026-09-22T00:00:00Z" },
                { key: "facebook_ads:act_9", page_id: "act_9", page_name: "บัญชีโฆษณา", scopes: ["ads_read"], fields: [], updated_at: "2026-09-22T00:00:00Z" },
                { key: "facebook_ads_manage:act_9", page_id: "act_9", page_name: "บัญชีโฆษณา", scopes: ["ads_management"], fields: [], updated_at: "2026-09-22T00:00:00Z" },
                { key: "facebook_ads_manage_pending", page_id: null, page_name: null, scopes: ["ads_management"], fields: [], updated_at: "2026-09-22T00:00:00Z" },
              ],
              error: null,
            }),
          }),
        }),
      }),
    }));
    const { pageConnections } = await import("@/lib/facebook/connection");
    const pages = await pageConnections();
    expect(pages.map((p) => p.pageId)).toEqual(["1"]);
  });
});
