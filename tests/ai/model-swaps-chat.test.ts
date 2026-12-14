import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ModelRow } from "@/lib/ai/types";

// owner, 2026-12-15: the bot keeps OpenAI by calling a retired model's replacement, by itself

const row = (model_name: string, provider: string, inUsd: number): ModelRow => ({
  id: model_name, provider, kind: "text", model_name, enabled: true, price: { inputPerMTokUsd: inUsd, outputPerMTokUsd: inUsd * 4 },
});
const MODELS = [row("gemini-3.1-flash-lite", "google", 0.25), row("gpt-5-mini", "openai", 0.25), row("gpt-5.4-mini", "openai", 0.4)];

const saved: { old_model: string; new_model: string }[] = [];
let swapTable: "missing" | "empty" = "empty";
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({
    rpc: async () => ({ data: [{ provider: "google", api_key: "g" }, { provider: "openai", api_key: "o" }], error: null }),
    from: (table: string) => ({
      select: (cols: string) => {
        if (table === "ins_model_swaps") return { order: async () => (swapTable === "missing" ? { data: null, error: { message: "no table" } } : { data: [], error: null }) };
        if (table === "model_configs") return Promise.resolve({ data: MODELS });
        if (table === "ins_model_prefs" || table === "ins_api_keys") return Promise.resolve({ data: [] });
        if (cols === "lanes") return { maybeSingle: async () => ({ data: { lanes: {} }, error: null }) };
        return { maybeSingle: async () => ({ data: { monthly_budget_thb: null } }) };
      },
      upsert: (r: { old_model: string; new_model: string }) => ({
        select: async () => {
          if (saved.some((s) => s.old_model === r.old_model)) return { data: [], error: null };
          saved.push(r);
          return { data: [{ old_model: r.old_model }], error: null };
        },
      }),
      insert: async () => ({ error: null }),
    }),
  }),
}));
vi.mock("@/lib/wallet/round", () => ({ meterCost: () => {}, inWalletRound: () => false }));
vi.mock("@/lib/wallet/store", () => ({ walletChargedThb: async () => 0 }));
vi.mock("@/lib/ai/ledger", () => ({ recordUsage: async () => {}, monthSpend: async () => ({ baht: 0 }), spendSince: async () => "" }));
const alerts: string[] = [];
vi.mock("@/lib/line/owner-alert", () => ({ alertAiDown: async (t: string) => { alerts.push(t); return true; } }));

const asked: string[] = [];
const gone = new Set(["gpt-5-mini", "gpt-5.4-mini"]);
let googleDown = false;
const answer = async ({ model }: { model: string }) => {
  asked.push(model);
  if (gone.has(model)) throw new Error(`api.openai.com 404: The model \`${model}\` has been deprecated`);
  if (googleDown && model.startsWith("gemini")) throw new Error("generativelanguage.googleapis.com 503: overloaded");
  return { text: "ok", inputTokens: 1000, outputTokens: 1000 };
};
vi.mock("@/lib/ai/providers", async (orig) => ({
  ...(await orig<typeof import("@/lib/ai/providers")>()),
  CALLERS: { google: answer, openai: answer },
  LISTERS: { openai: async () => ["gpt-6.1-terra", "gpt-5.6-mini", "gpt-6.2-sol"] },
}));

process.env.ADMIN_SESSION_SECRET ??= "test";
const { chat, clearAiConfigCache, testProviders } = await import("@/lib/ai/client");

beforeEach(() => {
  asked.length = 0; alerts.length = 0; saved.length = 0; googleDown = false; swapTable = "empty";
  clearAiConfigCache();
});

describe("a retired model in a lane", () => {
  it("is never asked: its published replacement is, at the new price, and the owner hears once", async () => {
    googleDown = true;
    const r = await chat({ tier: "small", task: "route", messages: [{ role: "user", content: "hi" }] });
    expect(r.model).toBe("gpt-6.1-terra");
    expect(asked).not.toContain("gpt-5-mini");
    // gpt-6.1-terra: $1 in, $5 out → 1,000 tokens each = $0.006 = ฿0.216
    expect(r.costThb).toBeCloseTo(0.216, 3);
    expect(saved.map((s) => `${s.old_model}→${s.new_model}`)).toContain("gpt-5-mini→gpt-6.1-terra");
    expect(alerts.filter((a) => a.includes("gpt-5-mini → gpt-6.1-terra"))).toHaveLength(1);
    clearAiConfigCache();
    await chat({ tier: "small", task: "route", messages: [{ role: "user", content: "hi" }] });
    expect(alerts.filter((a) => a.includes("gpt-5-mini → gpt-6.1-terra"))).toHaveLength(1);
  });

  it("before the swap table exists, still calls the replacement and tells nobody", async () => {
    swapTable = "missing";
    googleDown = true;
    const r = await chat({ tier: "small", task: "route", messages: [{ role: "user", content: "hi" }] });
    expect(r.model).toBe("gpt-6.1-terra");
    expect(alerts).toHaveLength(0);
  });

  it("one retired with no notice is replaced from the company's own list in the same call", async () => {
    const r = await chat({ tier: "small", task: "content-x", messages: [{ role: "user", content: "hi" }], prefer: "gpt-5.4-mini", within: [] });
    expect(asked).toEqual(["gpt-5.4-mini", "gpt-5.6-mini"]);
    expect(r.model).toBe("gpt-5.6-mini");
    expect(saved.some((s) => s.old_model === "gpt-5.4-mini" && s.new_model === "gpt-5.6-mini")).toBe(true);
    // the next call goes straight to it
    asked.length = 0;
    await chat({ tier: "small", task: "content-x", messages: [{ role: "user", content: "hi" }], prefer: "gpt-5.4-mini", within: [] });
    expect(asked).toEqual(["gpt-5.6-mini"]);
  });

  it("a busy company is not a retirement: nothing is swapped", async () => {
    googleDown = true;
    gone.clear();
    await chat({ tier: "small", task: "content-x", messages: [{ role: "user", content: "hi" }], prefer: "gemini-3.1-flash-lite", within: ["gpt-6.2-sol"] }).catch(() => null);
    expect(saved.some((s) => s.old_model.startsWith("gemini"))).toBe(false);
    gone.add("gpt-5-mini"); gone.add("gpt-5.4-mini");
  });
});

describe("the AI-down check", () => {
  it("asks the replacement, not the retired model, and calls OpenAI well", async () => {
    const [openai] = await testProviders(["openai"]);
    expect(openai.state).toBe("ok");
    expect(openai.model).not.toBe("gpt-5-mini");
  });
});
