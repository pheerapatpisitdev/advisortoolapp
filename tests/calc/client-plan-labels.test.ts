import { describe, expect, it } from "vitest";
import { getPlan } from "@/calc/plans/registry";
import { easyProtectTable } from "@/lib/easyprotect-table";
import { iShieldTable } from "@/lib/ishield-table";
import { lifeProtectTable } from "@/lib/lifeprotect-table";
import { lifeTreasureTable } from "@/lib/lifetreasure-table";

describe("cash value table titles sent by the server", () => {
  it.each([
    ["EASYPROTECT", easyProtectTable],
    ["ISHIELD", iShieldTable],
    ["LIFEPROTECT", lifeProtectTable],
    ["LIFETREASURE", lifeTreasureTable],
  ] as const)("preserves the registry label for %s", (code, makeTable) => {
    const table = makeTable(new Date("2026-11-01T00:00:00Z"));
    expect(table.planCode).toBe(code);
    expect(table.planLabel).toBeTruthy();
    expect(table.planLabel).toBe(getPlan(code)?.planLabel);
  });
});
