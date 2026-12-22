import { beforeAll, describe, expect, it } from "vitest";

/** The Facebook login's signed state. Only the Pages use it since the ad logins closed (2026-12-22). */

beforeAll(() => {
  process.env.ADMIN_SESSION_SECRET = "test-secret";
  process.env.FB_APP_ID = "1";
  process.env.FB_APP_SECRET = "s";
});

describe("the purpose in the state", () => {
  it("defaults to the Pages, as it always did", async () => {
    const { makeState, statePurpose, stateIsValid } = await import("@/lib/facebook/oauth");
    const s = makeState(undefined, "n1");
    expect(stateIsValid(s, "n1")).toBe(true);
    expect(statePurpose(s, "n1")).toBe("pages");
  });

  it("is refused with any other purpose, the closed ad logins' among them", async () => {
    const { makeState, statePurpose } = await import("@/lib/facebook/oauth");
    for (const old of ["ads", "ads-manage"]) {
      expect(statePurpose(makeState(old as never, "n1"), "n1")).toBeUndefined();
      expect(statePurpose(makeState("pages", "n1").replace(".pages.", `.${old}.`), "n1")).toBeUndefined();
    }
  });
});

/** The state is good only in the browser that began the login (review, 2026-10-01). */
describe("the state and the browser", () => {
  it("is refused without the nonce cookie, or with another browser's", async () => {
    const { makeState, newStateNonce, statePurpose } = await import("@/lib/facebook/oauth");
    const mine = newStateNonce();
    const s = makeState("pages", mine);
    expect(statePurpose(s, mine)).toBe("pages");
    expect(statePurpose(s, null)).toBeUndefined();
    expect(statePurpose(s, undefined)).toBeUndefined();
    expect(statePurpose(s, "")).toBeUndefined();
    expect(statePurpose(s, newStateNonce())).toBeUndefined();
  });

  it("cannot have its nonce swapped for the attacker's own", async () => {
    const { makeState, statePurpose } = await import("@/lib/facebook/oauth");
    const s = makeState("pages", "victim");
    const [expires, , purpose, mac] = s.split(".");
    expect(statePurpose(`${expires}.attacker.${purpose}.${mac}`, "attacker")).toBeUndefined();
  });

  it("is signed with a key of its own, not ADMIN_SESSION_SECRET itself", async () => {
    const { createHmac } = await import("node:crypto");
    const { makeState, statePurpose } = await import("@/lib/facebook/oauth");
    const [expires, nonce, purpose, mac] = makeState("pages", "n1").split(".");
    expect(mac).not.toBe(createHmac("sha256", "test-secret").update(`${expires}.${nonce}.${purpose}`).digest("hex"));
    const raw = createHmac("sha256", "test-secret").update(`${expires}.n1.pages`).digest("hex");
    expect(statePurpose(`${expires}.n1.pages.${raw}`, "n1")).toBeUndefined();
  });

  it("asks Meta for the Page permissions alone", async () => {
    delete process.env.FB_LOGIN_CONFIG_ID;
    const { authorizeUrl, makeState } = await import("@/lib/facebook/oauth");
    const url = new URL(authorizeUrl("https://x.test", makeState()));
    expect(url.searchParams.get("scope")).toBe("pages_show_list,pages_messaging,pages_manage_metadata,pages_manage_posts,pages_read_engagement");
    process.env.FB_LOGIN_CONFIG_ID = "page-config";
    expect(new URL(authorizeUrl("https://x.test", makeState())).searchParams.get("config_id")).toBe("page-config");
    delete process.env.FB_LOGIN_CONFIG_ID;
  });
});
