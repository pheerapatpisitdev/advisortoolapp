import { afterEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { can } from "@/lib/auth/access";
import { mayRecruit } from "@/lib/recruit/gate";
import { recruitTest } from "@/lib/recruit/test-mode";
import { OWNER, SUPER } from "../helpers/signed-in";

const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const f = path.join(dir, n);
  return statSync(f).isDirectory() ? files(f) : [f];
});
const src = [...files("src/app/recruit"), ...files("src/lib/recruit"), ...files("src/app/admin/recruit-rates")];

describe("the company's rates stay out of this public repository", () => {
  it("has figures written down in the made-up sample and nowhere else", () => {
    const holding = src.filter((f) => /quarterTiers:\s*\[\s*\{/.test(readFileSync(f, "utf8")));
    expect(holding).toEqual(["src/lib/recruit/sample.ts"]);
    expect(readFileSync("src/lib/recruit/sample.ts", "utf8")).toContain("sample: true");
  });
  it("puts none in the migration", () => {
    expect(readFileSync("supabase/migrations/20270102_recruit.sql", "utf8")).not.toMatch(/insert\s+into/i);
  });
  it("lets no browser file read the figures or the store", () => {
    for (const f of src) {
      const text = readFileSync(f, "utf8");
      if (/^"use client"/.test(text)) expect(text, f).not.toMatch(/from "[^"]*recruit\/(store|rates-store|sample)"/);
    }
  });
});

describe("the shared database is only added to", () => {
  const sql = readFileSync("supabase/migrations/20270102_recruit.sql", "utf8").replace(/--.*$/gm, "");
  it("makes its own two tables and touches no other", () => {
    const named = [...sql.matchAll(/public\.(\w+)/g)].map((m) => m[1]);
    expect([...new Set(named)].sort()).toEqual(["ins_recruit_decks", "ins_recruit_figures"]);
    expect(sql).not.toMatch(/\b(drop|delete|update|truncate|insert)\b/i);
  });
  it("closes both to the browser's keys, which UnitOS's app reads the same database with", () => {
    for (const t of ["ins_recruit_figures", "ins_recruit_decks"]) {
      expect(sql).toContain(`alter table public.${t} enable row level security`);
      expect(sql).toContain(`revoke all on public.${t} from anon, authenticated`);
    }
  });
});

describe("who comes in", () => {
  const ME = { ...OWNER, code: "086678", staff: null };
  it("is the owner's agent account 086678 of 83G and nobody else (owner, 2026-12-25)", () => {
    expect(mayRecruit(ME)).toBe(true);
    expect(mayRecruit(OWNER)).toBe(false);
    expect(mayRecruit(SUPER)).toBe(false);
    expect(mayRecruit({ ...ME, tenantSlug: "other" })).toBe(false);
    expect(mayRecruit({ ...ME, kind: "member" })).toBe(false);
  });
  it("does not open the back office to that account", () => {
    expect(can(ME, "backoffice")).toBe(false);
  });
});

describe("the trial", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("is off unless asked for, and never on in a production build", () => {
    expect(recruitTest()).toBe(false);
    vi.stubEnv("RECRUIT_TEST", "1");
    expect(recruitTest()).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect(recruitTest()).toBe(false);
  });
});
