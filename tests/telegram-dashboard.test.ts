import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({}) }));
vi.mock("@/lib/admin/overview-read", () => ({ readOverview: vi.fn() }));
vi.mock("@/lib/auth/viewer", () => ({ displayNames: vi.fn(async () => ({})) }));
vi.mock("@/lib/crm/load", () => ({ conversationsSince: vi.fn() }));
vi.mock("@/lib/ai/health", () => ({ readHealth: vi.fn() }));
vi.mock("@/lib/line/owner-alert", () => ({ alertMoney: vi.fn(), claimBudgetAlert: vi.fn(), moneySwitches: vi.fn() }));
vi.mock("@/lib/wallet/store", () => ({ walletChargedThb: vi.fn() }));

const d = await import("@/lib/telegram/dashboard");
const now = new Date("2026-12-15T05:40:00Z"); // 12:40 in Thailand

describe("Thai days", () => {
  it("start at midnight in Thailand", () => {
    expect(d.bangkokToday(now).toISOString()).toBe("2026-12-14T17:00:00.000Z");
    expect(d.bangkokToday(new Date("2026-12-14T17:30:00Z")).toISOString()).toBe("2026-12-14T17:00:00.000Z");
    expect(d.bangkokMonthStart(now).toISOString()).toBe("2026-11-30T17:00:00.000Z");
  });
});

describe("who used AI today", () => {
  const line = (id: number, agent: string | null, task: string, ask: string | null) => ({ id, agent_id: agent, task, ask_id: ask });
  it("counts a round once, a clip once when rendered, and leaves out the system and the bots", () => {
    const people = d.usesByPerson([
      line(1, "a", "content", "r1"), line(2, "a", "content-image", "r1"), // a post with its picture: two tools in one round
      line(3, "a", "content", "r2"),
      line(4, "b", "quote-video-script", "v1"), line(5, "b", "quote-video-voice", "v1"), line(6, "b", "quote-video-render", null),
      line(7, null, "route", null), line(8, "c", "route", "x"),
    ]);
    expect(people.map((p) => p.id)).toEqual(["a", "b"]);
    const a = people[0];
    expect(a.uses).toBe(3);
    expect(a.tools.find((t) => t.did === "เขียนโพสต์ด้วย AI")?.times).toBe(2);
    expect(people[1]).toMatchObject({ uses: 1, tools: [{ icon: "🎬", times: 1 }] });
  });
});

describe("the menus' words", () => {
  it("show a dash, never a zero, for what could not be read", () => {
    const t = d.todayText({ now, attention: null, counts: null, aiCost: null, activePeople: null, topUps: null, newMembers: null });
    expect(t).toContain("อ่านไม่สำเร็จ");
    expect(t).not.toMatch(/฿0\.00/);
  });

  it("today: figures and what is waiting", () => {
    const t = d.todayText({
      now, attention: [{ id: "x", title: "มีคำถามที่ผู้ช่วยตอบเองไม่ได้ 3 ข้อ", detail: "", href: "/", action: "", urgency: "wait" }],
      counts: { arrived: 12, priced: 4, interested: 1 }, aiCost: 20.36, activePeople: 5,
      topUps: { count: 2, people: 2, satang: 50000, latest: [] }, newMembers: 1,
    });
    expect(t).toContain("คนทักเข้ามา 12 · ได้เบี้ย 4 · สนใจสมัคร 1");
    expect(t).toContain("฿20.36");
    expect(t).toContain("฿500.00 (2 ครั้ง)");
    expect(t).toContain("• มีคำถามที่ผู้ช่วยตอบเองไม่ได้ 3 ข้อ");
    expect(d.todayText({ now, attention: [], counts: null, aiCost: 0, activePeople: 0, topUps: null, newMembers: 0 })).toContain("ไม่มีเรื่องค้าง");
  });

  it("AI cost: by provider and against the budget", () => {
    const t = d.aiText({ now, today: [{ provider: "anthropic", baht: 12.5, calls: 30 }], monthAll: 491.66, budget: { spent: 850, limit: 1000 } });
    expect(t).toContain("วันนี้ ฿12.50 · 30 ครั้ง");
    expect(t).toContain("Anthropic (Claude): ฿12.50");
    expect(t).toContain("จากงบ ฿1,000.00 (85%) ⚠️");
  });

  it("top-ups, members, status and the week", () => {
    expect(d.topUpText({ now, today: { count: 1, people: 1, satang: 10000, latest: [{ name: "สมชาย", satang: 10000, at: now }] }, month: null }))
      .toMatch(/สมชาย ฿100\.00/);
    expect(d.membersText({ now, today: 0, week: { count: 2, latest: [{ name: "ก", office: "ภูเก็ต", at: now }] } })).toContain("ก · ภูเก็ต");
    const s = d.statusText({ now, health: [
      { provider: "openai", ok: false, fails: 3, downSince: "2026-12-15T01:00:00Z", lastChecked: "2026-12-15T05:30:00Z", lastError: "x", alerted: true },
      { provider: "anthropic", ok: true, fails: 0, downSince: null, lastChecked: "2026-12-15T05:30:00Z", lastError: null, alerted: false },
    ] });
    expect(s).toContain("❌ ใช้ไม่ได้ 1 เจ้า");
    expect(s.indexOf("❌ OpenAI")).toBeLessThan(s.indexOf("✅ Anthropic"));
    expect(d.weekText({ now, counts: { arrived: 107, priced: 32, interested: 5 }, unanswered: 2, aiCost: 140, topUps: null, newMembers: 9, activePeople: 14 }))
      .toContain("คนทักเข้ามา 107");
  });

  it("who: names and their tools, busiest first", () => {
    const t = d.whoText({ now, people: [{ id: "a", uses: 3, tools: [{ icon: "✍️", did: "x", times: 2 }, { icon: "🎨", did: "y", times: 1 }] }], names: { a: "บอย" } });
    expect(t).toContain("1 คน · ใช้ 3 ครั้ง");
    expect(t).toContain("• บอย: ✍️2 🎨1");
    expect(d.whoText({ now, people: [], names: {} })).toContain("ยังไม่มีใครใช้ AI");
  });
});
