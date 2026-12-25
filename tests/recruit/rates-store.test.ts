import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { blankForm, toForm } from "@/lib/recruit/rates-form";
import { SAMPLE_FIGURES } from "@/lib/recruit/sample";

/** the one table, as far as these questions go */
const db = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], down: false }));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({
    from: (name: string) => {
      if (name !== "ins_recruit_figures") throw new Error(name);
      const want: [string, unknown][] = [];
      const error = () => (db.down ? { message: "down" } : null);
      const q = {
        select: () => q,
        eq: (k: string, v: unknown) => { want.push([k, v]); return q; },
        in: async (k: string, v: unknown[]) => ({ data: db.rows.filter((r) => v.includes(r[k])), error: error() }),
        maybeSingle: async () => ({ data: db.rows.find((r) => want.every(([k, v]) => r[k] === v)) ?? null, error: error() }),
        upsert: async (row: Record<string, unknown>) => {
          const was = db.rows.find((r) => r.year === row.year);
          if (was) Object.assign(was, row); else db.rows.push({ data: null, draft: null, source: "", confirmed: false, ...row });
          return { error: error() };
        },
      };
      return q;
    },
  }),
}));
const who = vi.hoisted(() => ({ requireStaff: vi.fn(), gatePage: vi.fn(), audit: vi.fn() }));
vi.mock("@/lib/auth/viewer", () => who);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const { dropDraft, figuresOf, keepDraft, openRates, readYears } = await import("@/lib/recruit/rates-store");
const { putInUse, saveDraft, throwDraft } = await import("@/app/admin/recruit-rates/actions");

const full = () => toForm(SAMPLE_FIGURES, "ประกาศตัวอย่าง");
beforeEach(() => { db.rows = []; db.down = false; vi.useFakeTimers({ now: new Date("2026-12-25T05:00:00Z"), toFake: ["Date"] }); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); Object.values(who).forEach((f) => f.mockReset()); });

it("shows agents nothing of a year until it is put in use", async () => {
  await keepDraft(2570, full());
  expect(await figuresOf(2570)).toBeNull();
  expect(await openRates(2570, full())).toBe(true);
  expect(await figuresOf(2570)).toEqual({ ...SAMPLE_FIGURES, year: 2570, sample: false, confirmed: true });
  expect(await figuresOf(2571)).toBeNull();
});
it("keeps agents on the rates in use while a change is a draft, and when it is thrown away", async () => {
  await openRates(2570, full());
  await keepDraft(2570, { ...full(), cap: "50" });
  expect((await figuresOf(2570))!.persistencyCapPct).toBe(SAMPLE_FIGURES.persistencyCapPct);
  expect((await readYears([2570]))[0]).toMatchObject({ live: { cap: "100" }, draft: { cap: "50" } });
  await dropDraft(2570);
  expect((await readYears([2570]))[0]).toMatchObject({ live: { cap: "100", source: "ประกาศตัวอย่าง" }, draft: null });
});
it("writes nothing when the form does not work out", async () => {
  expect(await openRates(2570, { ...full(), title: "" })).toBe(false);
  expect(db.rows).toEqual([]);
});
it("gives a year with no row as empty, and says when the table cannot be read", async () => {
  expect(await readYears([2569, 2570])).toEqual([{ year: 2569, live: null, draft: null }, { year: 2570, live: null, draft: null }]);
  db.down = true;
  await expect(readYears([2570])).rejects.toThrow("อ่านอัตราไม่ได้");
  expect(await figuresOf(2570)).toBeNull();
});

it("asks who it is first, in every action", async () => {
  who.requireStaff.mockRejectedValue(new Error("no"));
  await expect(saveDraft(2570, full())).rejects.toThrow("no");
  await expect(throwDraft(2570)).rejects.toThrow("no");
  await expect(putInUse(2570, full(), true)).rejects.toThrow("no");
  expect(db.rows).toEqual([]);
});
it("changes this year and the next alone, and only once it was said to match the paper", async () => {
  for (const year of [2568, 2571, "2570" as never]) expect(await putInUse(year, full(), true)).toMatchObject({ ok: false });
  expect(await putInUse(2570, full(), false)).toMatchObject({ ok: false });
  expect(await putInUse(2570, blankForm(), true)).toMatchObject({ ok: false });
  expect(db.rows).toEqual([]);
  expect(await putInUse(2570, full(), true)).toEqual({ ok: true });
});
it("puts no rate in the audit", async () => {
  await saveDraft(2570, full());
  await putInUse(2570, full(), true);
  await throwDraft(2570);
  expect(who.audit.mock.calls).toEqual([["recruit-rates-draft", "2570"], ["recruit-rates-open", "2570"], ["recruit-rates-undo", "2570"]]);
});
it("says so when the database refuses", async () => {
  db.down = true;
  expect(await saveDraft(2570, full())).toEqual({ ok: false, error: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง" });
});
