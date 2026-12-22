import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, has } from "../helpers/fake-db";

vi.mock("@/lib/supabase/admin", async () => {
  const { db } = await import("../helpers/fake-db");
  return { supabaseAdmin: () => db.client };
});
vi.mock("@/lib/auth/viewer", async (original) => ({
  ...await original<typeof import("@/lib/auth/viewer")>(),
  refuseUnless: async () => null,
}));

import { GET as downloadHistory } from "@/app/admin/history/[id]/csv/route";
import { PeopleTable } from "@/app/admin/history/PeopleTable";
import { readPeople, readPersonHead } from "@/lib/admin/people-history-read";

const NEW_AGENT = "11111111-1111-4111-8111-111111111111";
const MOVED_AGENT = "22222222-2222-4222-8222-222222222222";
const ROOM = "33333333-3333-4333-8333-333333333333";
const MEMBER = "44444444-4444-4444-8444-444444444444";
const LOGIN = "2026-11-20T09:00:00.000Z";
const NOW = new Date("2026-12-01T01:00:00.000Z");
const kingclub = [
  { id: NEW_AGENT, name: " KingClub ใหม่ ", agent_code: "111111", unit: " ทีมใหม่ ", tenant_name: "Krungthai-AXA Life KingClub" },
  { id: MOVED_AGENT, name: "", agent_code: "222222", unit: null, tenant_name: "KingClub" },
];

beforeEach(() => {
  db.reset();
  db.on("ins_kingclub_agents", (steps) => {
    const ids = steps.find((step) => step.method === "in")?.args[1] as string[] | undefined;
    return { data: ids ? kingclub.filter((agent) => ids.includes(agent.id)) : kingclub.map(({ id }) => ({ id })) };
  });
  db.on("agents", (steps) => ({
    data: has(steps, "eq", "id", NEW_AGENT) ? [] : [
      { id: MOVED_AGENT, name: "ชื่อเก่า", agent_code: "000222", unit: "หน่วยเก่า", tenant_id: ROOM, tenant: { name: "สังกัดเดิม" } },
    ],
  }));
  db.on("tenants", { data: [{ id: ROOM, name: "สังกัดเดิม" }] });
  db.on("ins_members", (steps) => ({ data: has(steps, "eq", "id") ? [] : [{ id: MEMBER, name: "สมาชิก", email: "member@example.test" }] }));
  db.on("ins_logins", (steps) => ({
    data: has(steps, "eq", "agent_id", MOVED_AGENT) ? [] : [{ id: 1, agent_id: NEW_AGENT, at: LOGIN, how: "sso" }],
  }));
});

describe("KingClub in user history", () => {
  it("lists KingClub profiles, including an imported profile with no login, under the KingClub filter", async () => {
    const people = await readPeople(NOW);
    expect(people).toHaveLength(3);
    expect(people.find((p) => p.id === NEW_AGENT)).toMatchObject({
      name: "KingClub ใหม่", code: "111111", room: "KingClub", unit: "ทีมใหม่", lastLogin: LOGIN, member: false,
    });
    expect(people.find((p) => p.id === MOVED_AGENT)).toMatchObject({
      name: "222222", code: "222222", room: "KingClub", unit: null, lastLogin: null, member: false,
    });
    expect(people.find((p) => p.id === MEMBER)).toMatchObject({ name: "สมาชิก", code: null, room: null, member: true });
    const html = renderToStaticMarkup(<PeopleTable people={people} nowIso={NOW.toISOString()} />);
    expect(html).toContain('<option value="KingClub">KingClub</option>');
    expect(html).toContain(`href="/admin/history/${NEW_AGENT}"`);
    expect(html).not.toContain("สังกัดเดิม");
  });

  it("opens a KingClub-only profile and exports its recorded activity", async () => {
    await expect(readPersonHead(NEW_AGENT)).resolves.toMatchObject({
      name: "KingClub ใหม่", code: "111111", room: "KingClub", unit: "ทีมใหม่", kind: "agent",
    });
    await expect(readPersonHead(MOVED_AGENT)).resolves.toMatchObject({
      name: "222222", code: "222222", room: "KingClub", unit: null, kind: "agent",
    });
    const csv = await downloadHistory(new Request("https://example.test/admin/history/export?m=2026-11"), {
      params: Promise.resolve({ id: NEW_AGENT }),
    });
    expect(csv.status).toBe(200);
    expect(csv.headers.get("content-disposition")).toContain("history-111111-2026-11.csv");
    expect(await csv.text()).toContain('"2026-11-20 16:00","KingClub ใหม่","เข้าระบบ"');
  });
});
