import { beforeEach, describe, expect, it, vi } from "vitest";
import { allOn, botSwitchesOf, changed, pageOffSince, statusLine } from "@/lib/bots/switches";

const T1 = "2026-12-25T01:00:00.000Z";
const T2 = "2026-12-26T01:00:00.000Z";

let row: { feature_switches?: unknown } | null = null;
let readError: { message: string } | null = null;
const upserts: { feature_switches: Record<string, unknown> }[] = [];
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({ from: () => ({
    select: () => ({ maybeSingle: async () => ({ data: readError ? null : row, error: readError }) }),
    upsert: async (v: never) => { upserts.push(v); return { error: null }; },
  }) }),
}));
const { readBotSwitches, saveBotSwitch } = await import("@/lib/bots/store");

beforeEach(() => { row = null; readError = null; upserts.length = 0; vi.spyOn(console, "error").mockImplementation(() => {}); });

describe("the bots' switches", () => {
  it("is everything on for a row that has none, or a broken one", () => {
    for (const v of [null, undefined, {}, { bots: "x" }, { bots: { facebookOff: true, pagesOff: [], sourcesOff: { line: 3 } } }]) {
      expect(botSwitchesOf(v)).toEqual(allOn());
    }
  });

  it("never holds a switch a channel does not have", () => {
    const s = botSwitchesOf({ bots: { sourcesOff: { facebook: { handbook: T1, notes: T1, rules: T1 }, line: { hospitals: T1, handbook: T1 } } } });
    expect(s.sourcesOff).toEqual({ facebook: { notes: T1 }, line: { handbook: T1 } });
  });

  it("counts a Page's silence from the first switch, and ends it only when both are on", () => {
    let s = changed(allOn(), { what: "page", pageId: "1", on: false }, T1);
    s = changed(s, { what: "facebook", on: false }, T2);
    expect(pageOffSince(s, "1")).toBe(T1);
    expect(pageOffSince(s, "2")).toBe(T2);
    s = changed(s, { what: "facebook", on: true }, T2);
    expect(pageOffSince(s, "1")).toBe(T1);
    expect(pageOffSince(s, "2")).toBeNull();
    expect(pageOffSince(changed(s, { what: "page", pageId: "1", on: true }, T2), "1")).toBeNull();
  });

  it("keeps the first time when switched off twice", () => {
    const once = changed(allOn(), { what: "facebook", on: false }, T1);
    expect(changed(once, { what: "facebook", on: false }, T2).facebookOff).toBe(T1);
  });

  it("says what is off", () => {
    expect(statusLine(allOn(), true, ["1"])).toBe("บอทเปิดอยู่ทุกช่องทาง");
    let s = changed(allOn(), { what: "page", pageId: "1", on: false }, T1);
    s = changed(s, { what: "source", channel: "line", key: "handbook", on: false }, T1);
    expect(statusLine(s, false, ["1", "2"])).toBe("บอท Facebook ปิด 1 เพจ · บอท LINE ปิด · ปิดข้อมูลไว้ 1 จุด");
    expect(statusLine(s, true, ["2"])).toBe("ปิดข้อมูลไว้ 1 จุด");
    expect(statusLine(changed(s, { what: "facebook", on: false }, T1), true, ["1"])).toContain("บอท Facebook ปิดทุกเพจ");
  });

  it("saves one and leaves the other tools' switches alone", async () => {
    row = { feature_switches: { clipFx: { for: "all" }, bots: { pagesOff: { "1": T1 } } } };
    await saveBotSwitch({ what: "source", channel: "facebook", key: "notes", on: false });
    const saved = upserts[0].feature_switches;
    expect(saved.clipFx).toEqual({ for: "all" });
    expect(botSwitchesOf(saved).pagesOff).toEqual({ "1": T1 });
    expect(botSwitchesOf(saved).sourcesOff.facebook.notes).toBeTruthy();
  });

  it("answers when the setting cannot be read, and saves nothing over it", async () => {
    readError = { message: "down" };
    expect(await readBotSwitches()).toEqual(allOn());
    await expect(saveBotSwitch({ what: "facebook", on: false })).rejects.toThrow("down");
    expect(upserts).toHaveLength(0);
  });
});
