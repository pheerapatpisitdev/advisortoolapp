import { beforeEach, describe, expect, it, vi } from "vitest";

/** รีวิวเคลม's writing step counts against the agent's monthly allowance, as its reading does. */

const quota = vi.hoisted(() => ({ takeRound: vi.fn() }));
const run = vi.hoisted(() => ({ readClaim: vi.fn(), writeClaim: vi.fn() }));
vi.mock("@/lib/auth/quota", () => quota);
vi.mock("@/lib/content/claim-run", () => run);
const staff = vi.hoisted(() => ({ owner: true }));
const seenAsOwner = vi.hoisted(() => ({ on: false }));
vi.mock("@/lib/auth/viewer", () => ({
  refuseUnless: vi.fn(async () => null),
  requireMember: vi.fn(async () => ({ agentId: "a1" })),
  // whose words the ceiling is said in (budget-words.ts): the owner's when staff.owner and seen
  getViewer: vi.fn(async () => (staff.owner && seenAsOwner.on ? { agentId: "owner", staff: { owner: true } } : { agentId: "a1", staff: null })),
  requireStaff: vi.fn(async () => {
    if (!staff.owner) throw new Error("ไม่มีสิทธิ์ใช้ส่วนนี้");
    return { agentId: "owner" };
  }),
}));
const pages = vi.hoisted(() => ({ projectPage: vi.fn() }));
vi.mock("@/lib/auth/pages", () => pages);
const ceiling = vi.hoisted(() => ({ ceilingBeforeRound: vi.fn(async (): Promise<number | null> => null) }));
vi.mock("@/lib/content/ceiling", () => ceiling);
const switches = vi.hoisted(() => ({ closedFor: vi.fn(async (): Promise<string | null> => null) }));
vi.mock("@/lib/switches/store", () => switches);

const { ADS_MOVED } = await import("@/lib/content/prompt");
const { POST, PUT } = await import("@/app/api/content-claim/route");

function readRequest(): Request {
  const form = new FormData();
  form.set("consent", "on");
  form.append("docs", new File([new Uint8Array([1, 2, 3])], "bill.jpg", { type: "image/jpeg" }));
  return new Request("http://localhost/api/content-claim", { method: "POST", body: form, headers: { "x-forwarded-for": `10.0.1.${Math.random()}` } });
}

function writeRequest(format?: string): Request {
  const form = new FormData();
  if (format) form.set("format", format);
  form.set("consent", "on");
  form.set("facts", JSON.stringify({ kind: "ipd" }));
  form.set("count", "1");
  return new Request("http://localhost/api/content-claim", { method: "PUT", body: form, headers: { "x-forwarded-for": `10.0.0.${Math.random()}` } });
}

beforeEach(() => {
  vi.clearAllMocks();
  staff.owner = true;
  run.writeClaim.mockResolvedValue({ ok: true, items: [] });
  pages.projectPage.mockResolvedValue({ ok: true, pageId: "p1" });
  ceiling.ceilingBeforeRound.mockResolvedValue(null);
  switches.closedFor.mockResolvedValue(null);
});

describe("the Organic Studio switch (owner, 2026-10-18)", () => {
  it("closes the reading and the writing, counting nothing", async () => {
    switches.closedFor.mockResolvedValue("ปิดชั่วคราว");
    for (const res of [await POST(readRequest() as never), await PUT(writeRequest() as never)]) {
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ ok: false, error: "ปิดชั่วคราว" });
    }
    expect(quota.takeRound).not.toHaveBeenCalled();
    expect(switches.closedFor).toHaveBeenCalledWith({ agentId: "a1" }, "write");
  });
});

describe("writing a รีวิวเคลม", () => {
  it("takes one of the agent's rounds", async () => {
    quota.takeRound.mockResolvedValue({ ok: true, paidBy: "staff" });
    const res = await PUT(writeRequest() as never);
    expect(res.status).toBe(200);
    expect(quota.takeRound).toHaveBeenCalledWith({ agentId: "a1" }, "ai-claim");
    expect(run.writeClaim).toHaveBeenCalledTimes(1);
    expect(run.writeClaim).toHaveBeenCalledWith(expect.anything(), "p1");
  });

  it("passes the กันซ้ำ toggle on: off turns it off, unsaid keeps it on (owner, 2026-10-18)", async () => {
    quota.takeRound.mockResolvedValue({ ok: true, paidBy: "staff" });
    const off = writeRequest();
    const form = await off.formData();
    form.set("avoid", "off");
    await PUT(new Request("http://localhost/api/content-claim", { method: "PUT", body: form, headers: { "x-forwarded-for": `10.0.3.${Math.random()}` } }) as never);
    expect(run.writeClaim.mock.calls[0][0]).toMatchObject({ avoid: false });
    await PUT(writeRequest() as never);
    expect(run.writeClaim.mock.calls[1][0]).toMatchObject({ avoid: true });
  });

  it("refuses an ad before anything is counted or written — the app no longer writes ads (2026-12-22)", async () => {
    const res = await PUT(writeRequest("ad") as never);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: ADS_MOVED });
    expect(quota.takeRound).not.toHaveBeenCalled();
    expect(run.writeClaim).not.toHaveBeenCalled();
  });

  it("gives an ad request the same answer even without the consent tick", async () => {
    const form = new FormData();
    form.set("format", "ad");
    const res = await PUT(new Request("http://localhost/api/content-claim", { method: "PUT", body: form }) as never);
    expect(await res.json()).toEqual({ ok: false, error: ADS_MOVED });
  });

  it("writes nothing, and counts no round, for a Page the caller does not look after", async () => {
    pages.projectPage.mockResolvedValue({ ok: false, error: "เพจนี้ไม่ได้อยู่ในเพจที่คุณดูแล" });
    const res = await PUT(writeRequest() as never);
    expect(res.status).toBe(403);
    expect(quota.takeRound).not.toHaveBeenCalled();
    expect(run.writeClaim).not.toHaveBeenCalled();
  });

  it("writes nothing once the month's rounds are used", async () => {
    quota.takeRound.mockResolvedValue({ ok: false, refusal: "ใช้ครบแล้วเดือนนี้" });
    const res = await PUT(writeRequest() as never);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ ok: false, error: "ใช้ครบแล้วเดือนนี้" });
    expect(run.writeClaim).not.toHaveBeenCalled();
  });

  it("is refused before a round is counted once the owner's ceiling is reached — reading and writing both", async () => {
    // the round's own check came after takeRound, so a refused round still cost a free round (review, 2026-10-01)
    ceiling.ceilingBeforeRound.mockResolvedValue(30);
    for (const res of [await PUT(writeRequest() as never), await POST(readRequest() as never)]) {
      // an agent cannot open /admin/ai: told to tell the admin (owner, 2026-10-18)
      expect(await res.json()).toEqual({ ok: false, error: "งบ AI ของระบบเดือนนี้เต็มแล้ว แจ้งแอดมิน" });
    }
    expect(ceiling.ceilingBeforeRound).toHaveBeenCalledWith({ agentId: "a1" });
    expect(quota.takeRound).not.toHaveBeenCalled();
    expect(run.writeClaim).not.toHaveBeenCalled();
    expect(run.readClaim).not.toHaveBeenCalled();
  });
});

describe("a page left open from before Ads Studio was removed", () => {
  it("is refused when it sends a campaign, and nothing is counted or written", async () => {
    const form = new FormData();
    form.set("campaign", "c1");
    form.set("consent", "on");
    const res = await PUT(new Request("http://localhost/api/content-claim", { method: "PUT", body: form }) as never);
    expect(await res.json()).toEqual({ ok: false, error: ADS_MOVED });
    expect(quota.takeRound).not.toHaveBeenCalled();
    expect(run.writeClaim).not.toHaveBeenCalled();
  });
});
