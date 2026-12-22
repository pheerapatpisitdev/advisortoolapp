import { createHmac } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudioFigures } from "@/components/stats/StudioFigures";
import { buildStudio, readStudioPeriod, studioRanges, topOf } from "@/lib/stats/studio";
import type { StatsInput } from "@/lib/stats/usage";
import { openedBy } from "@/lib/telegram/client";

const owner = vi.hoisted(() => ({ ownerTelegramChat: vi.fn() }));
vi.mock("@/lib/line/owner-alert", () => owner);
const read = vi.hoisted(() => ({ readStudio: vi.fn(async () => ({ ok: "figures" })) }));
vi.mock("@/lib/stats/studio-read", () => read);
const { POST } = await import("@/app/api/telegram/studio/route");

const TOKEN = "123:abc";
const signed = (user: unknown, at = new Date(), token = TOKEN) => {
  const f: Record<string, string> = { auth_date: String(Math.floor(at.getTime() / 1000)), query_id: "q", signature: "s", user: JSON.stringify(user) };
  const check = Object.entries(f).map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const hash = createHmac("sha256", createHmac("sha256", "WebAppData").update(token).digest()).update(check).digest("hex");
  return new URLSearchParams({ ...f, hash }).toString();
};

beforeEach(() => { vi.clearAllMocks(); process.env.TELEGRAM_BOT_TOKEN = TOKEN; owner.ownerTelegramChat.mockResolvedValue("111"); });
afterEach(() => { delete process.env.TELEGRAM_BOT_TOKEN; });

describe("who opened the page", () => {
  it("reads the user Telegram signed for, and nobody else's word", () => {
    expect(openedBy(signed({ id: 111, first_name: "ก & ข" }))).toBe("111");
    expect(openedBy(signed({ id: 111 }, new Date(), "456:def"))).toBeNull();
    expect(openedBy(signed({ id: 999 }).replace("999", "111"))).toBeNull();
    expect(openedBy(signed({ id: 111 }, new Date(Date.now() - 13 * 3600_000)))).toBeNull();
    for (const bad of [undefined, "", "hash=zz", signed(null), signed({ id: "111" })]) expect(openedBy(bad)).toBeNull();
    const good = signed({ id: 111 });
    delete process.env.TELEGRAM_BOT_TOKEN;
    expect(openedBy(good)).toBeNull();
  });

  const ask = (body: unknown) => POST(new Request("https://x.test", { method: "POST", body: JSON.stringify(body) }) as never);
  it("gives the figures to the owner's account alone", async () => {
    const ok = await ask({ initData: signed({ id: 111 }), period: "30d" });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(read.readStudio).toHaveBeenCalledWith("30d");
    read.readStudio.mockClear();
    expect((await ask({ initData: signed({ id: 999 }) })).status).toBe(401);
    expect((await ask({})).status).toBe(401);
    owner.ownerTelegramChat.mockResolvedValue(null);
    expect((await ask({ initData: signed({ id: 111 }) })).status).toBe(401);
    expect(read.readStudio).not.toHaveBeenCalled();
  });
  it("says so when the figures cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    read.readStudio.mockRejectedValueOnce(new Error("db down"));
    expect((await ask({ initData: signed({ id: 111 }) })).status).toBe(500);
  });
});

const now = new Date("2026-12-22T06:00:00Z");
const input = (o: Partial<StatsInput> = {}): StatsInput => {
  const { from, to } = studioRanges("7d", now);
  return { from, to, now, ledger: [], rounds: [], posts: [], videos: [], customers: [], sends: [], opens: [], wallet: [], ...o };
};
const at = "2026-12-21T05:00:00Z";

describe("what is counted", () => {
  it("compares with yesterday, the days before, or last month", () => {
    const iso = (p: Parameters<typeof studioRanges>[0]) => { const r = studioRanges(p, now); return [r.before, r.from, r.to].map((d) => d.toISOString().slice(0, 13)); };
    expect(iso("today")).toEqual(["2026-12-20T17", "2026-12-21T17", "2026-12-22T17"]);
    expect(iso("7d")).toEqual(["2026-12-08T17", "2026-12-15T17", "2026-12-22T17"]);
    expect(iso("month")).toEqual(["2026-10-31T17", "2026-11-30T17", "2026-12-31T17"]);
    expect(readStudioPeriod("all")).toBe("7d");
  });

  const s = buildStudio({
    period: "7d", before: input(),
    now: input({
      ledger: [
        { task: "content-write", agentId: "a", askId: "1", thb: 1, at },
        { task: "route", agentId: "a", askId: "1", thb: 0.5, at }, // the same round: its whole cost
        { task: "copilot", agentId: "b", askId: "2", thb: 9, at }, // ถาม AI is not Studio
        { task: "quote-video-render", agentId: "c", askId: "3", thb: 2, at },
      ],
      videos: [{ agentId: "c", at, product: "ISHIELD", fhc: false }],
      opens: [{ agentId: "d", name: "iShield", at }], customers: [{ agentId: "e", at }],
    }),
    charges: [{ round: "quote-video", satang: -500, creditSatang: 200 }, { round: null, satang: -900, creditSatang: 0 }],
    chargesBefore: [], clips: [{ status: "done", look: "ปกติ" }, { status: "failed", look: "" }, { status: "rendering", look: "ปกติ" }],
  });

  it("keeps Studio's work alone: no calculator, ถาม AI or FHC", () => {
    expect(s.now).toEqual({ uses: 2, people: 2, thb: 3.5, paidSatang: 500, creditSatang: 200 });
    expect(s.tools).toEqual([{ name: "วิดีโอ", n: 1 }, { name: "เขียนโพสต์", n: 1 }]);
    expect(s.people.map((p) => p.id).sort()).toEqual(["a", "c"]);
    expect(s.plans).toEqual([{ name: "iShield", n: 1 }]);
    expect(s.looks).toEqual([{ name: "ปกติ", n: 2 }, { name: "อื่น ๆ", n: 1 }]);
    expect(s.clips).toEqual({ done: 1, failed: 1, making: 1 });
    expect(s.daily).toHaveLength(7);
    expect(Object.is(s.before.paidSatang, 0)).toBe(true);
  });

  it("puts what is past the top together, last", () => {
    expect(topOf([{ name: "อื่น ๆ", n: 9 }, { name: "a", n: 3 }, { name: "b", n: 2 }, { name: "c", n: 1 }], 2))
      .toEqual([{ name: "a", n: 3 }, { name: "b", n: 2 }, { name: "อื่น ๆ", n: 10 }]);
  });

  it("is drawn with the credit's part said, and an empty period said plainly", () => {
    const html = renderToStaticMarkup(<StudioFigures s={{ ...s, people: [{ name: "สมชาย", uses: 1 }] }} />);
    for (const w of ["2 ครั้ง", "฿3.50", "฿5.00", "ใช้เครดิตแถมอีก ฿2.00", "สมชาย", "กำลังทำ 1"]) expect(html).toContain(w);
    const wide = renderToStaticMarkup(<StudioFigures wide s={{ ...s, people: [{ name: "สมชาย", uses: 1 }] }} />);
    const words = (h: string) => h.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|");
    expect(words(wide)).toBe(words(html)); // the back office says exactly what Telegram says
    const none = renderToStaticMarkup(<StudioFigures s={{ ...s, people: [], now: { uses: 0, people: 0, thb: 0, paidSatang: 0, creditSatang: 0 } }} />);
    expect(none).toContain("ยังไม่มีการใช้งานสตูดิโอในช่วงนี้");
  });
});
