import { beforeEach, describe, expect, it, vi } from "vitest";
import { familyOf, isRetiredError, pickSuccessor, resolveName } from "@/lib/ai/retired";
import { openAiReasoning } from "@/lib/ai/providers";
import type { ModelRow } from "@/lib/ai/types";

// owner, 2026-12-15: a model its company retired is swapped for the newer one by itself

const DEPRECATED = 'api.openai.com 404: {"error":{"message":"The model `gpt-5-mini` has been deprecated","type":"invalid_request_error","code":"model_not_found"}}';

describe("isRetiredError", () => {
  it("knows a retired model", () => {
    expect(isRetiredError(DEPRECATED)).toBe(true);
    expect(isRetiredError("generativelanguage.googleapis.com 404: models/gemini-2.0-flash is not found for API version v1beta")).toBe(true);
    expect(isRetiredError("api.anthropic.com 404: {\"type\":\"not_found_error\",\"message\":\"model: claude-3-haiku does not exist\"}")).toBe(true);
  });
  it("never takes a key, a balance or a busy minute for one", () => {
    expect(isRetiredError("api.openai.com 401: Incorrect API key provided")).toBe(false);
    expect(isRetiredError("api.openai.com 429: You exceeded your current quota, please check your plan and billing")).toBe(false);
    expect(isRetiredError("api.anthropic.com 400: Your credit balance is too low")).toBe(false);
    expect(isRetiredError("api.openai.com 503: overloaded")).toBe(false);
    expect(isRetiredError("cut off at 700 tokens")).toBe(false);
  });
});

describe("the replacement", () => {
  it("takes OpenAI's published one first", () => {
    expect(resolveName("gpt-5-mini", {})).toBe("gpt-6.1-terra");
    expect(resolveName("gpt-5", {})).toBe("gpt-6.2-sol");
    expect(pickSuccessor("gpt-5-mini", [])).toBe("gpt-6.1-terra");
  });
  it("follows a swap that was itself swapped, and stops on a loop", () => {
    expect(resolveName("a-1", { "a-1": "a-2", "a-2": "a-3" })).toBe("a-3");
    expect(resolveName("a-1", { "a-1": "a-2", "a-2": "a-1" })).toBe("a-2");
    expect(resolveName("claude-sonnet-5", {})).toBe("claude-sonnet-5");
  });
  it("reads a family without its date", () => {
    expect(familyOf("claude-haiku-4-5-20251001")).toEqual({ maker: "claude", tier: "haiku", version: [4, 5] });
    expect(familyOf("gemini-3.1-flash-lite")).toEqual({ maker: "gemini", tier: "flash-lite", version: [3, 1] });
    expect(familyOf("google/gemini-3.1-flash-lite").tier).toBe("flash-lite");
  });
  it("picks the closest newer model of the same size, never a preview or another size", () => {
    const list = ["gemini-3.1-flash-lite", "gemini-3.2-flash-lite-preview", "gemini-3.5-flash-lite", "gemini-4-flash-lite", "gemini-3.7-flash", "gemini-3.5-pro"];
    expect(pickSuccessor("gemini-3.1-flash-lite-old", list)).toBe("gemini-3.5-flash-lite");
    expect(pickSuccessor("gemini-3.0-flash", list)).toBe("gemini-3.7-flash");
    expect(pickSuccessor("claude-haiku-4-5-20251001", ["claude-haiku-4-7-20261101", "claude-haiku-4-7", "claude-sonnet-5"])).toBe("claude-haiku-4-7");
    expect(pickSuccessor("glm-5.3-flash", ["glm-5.3", "glm-6"])).toBeNull();
  });
  it("keeps OpenRouter's maker prefix", () => {
    expect(pickSuccessor("google/gemini-3.1-flash-lite", ["google/gemini-3.5-flash-lite", "gemini-3.5-flash-lite"])).toBe("google/gemini-3.5-flash-lite");
  });
});

describe("how hard GPT-6 thinks", () => {
  it("least for each: Terra none, the others low, GPT-5 minimal as before", () => {
    expect(openAiReasoning("gpt-6.1-terra")).toEqual({ reasoning_effort: "none" });
    expect(openAiReasoning("gpt-6.2-sol")).toEqual({ reasoning_effort: "low" });
    expect(openAiReasoning("gpt-5-mini")).toEqual({ reasoning_effort: "minimal" });
    expect(openAiReasoning("gpt-6.2-sol", "high")).toEqual({ reasoning_effort: "high" });
  });
});
