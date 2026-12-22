import { beforeEach, describe, expect, it, vi } from "vitest";

// Paxa Labs reads first (owner, 2026-12-20: "ให้ Paxa เป็นตัวหลัก"), and the voice order is followed as it is set
const keys: Record<string, string | null> = {};
let lane: string[] = [];
const ledger: unknown[][] = [];
vi.mock("@/lib/ai/client", () => ({ providerKey: async (p: string) => keys[p] ?? null, voiceLane: async () => lane }));
vi.mock("@/lib/ai/ledger", () => ({ recordUsage: async (...a: unknown[]) => { ledger.push(a); } }));

import { forgetApiFull } from "@/lib/ai/tts";
import { paxaOffer, speakClip } from "@/lib/quote-video/speak";
import { voiceRefusal } from "@/lib/quote-video/voice-check";
import { PAXA_DEFAULT, PAXA_VOICES, paxaVoice } from "@/lib/voice/paxa";
import { PAXA_BUSY_TRIES, paxaCredits, paxaText, speakPaxa } from "@/lib/voice/paxa-speak";
import { pickedVoice } from "@/lib/voice/picked";

const pcm = Buffer.alloc(48_000, 1);
const ok = () => new Response(pcm, { headers: { "x-credits-charged": "1.5" } });
const problem = (status: number, title: string, headers: Record<string, string> = {}) => () => new Response(JSON.stringify({ title }), { status, headers });
const geminiOk = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { data: pcm.toString("base64") } }] } }], usageMetadata: {} }));
const geminiFull = () => new Response(JSON.stringify({ error: { message: "quota", details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel" }] }] } }), { status: 429 });

/** a fetch that answers by host, and remembers who was asked and what Paxa was sent */
function net(o: { paxa?: (n: number) => Response; gemini?: () => Response; left?: number } = {}) {
  const asked: string[] = [];
  const sent: Record<string, unknown>[] = [];
  let n = 0;
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith("paxalabs.com/v1/me")) return new Response(JSON.stringify({ balance: { total: o.left ?? 8100 }, plan: { key: "starter" } }));
    if (url.endsWith("paxalabs.com/v1/tts")) {
      asked.push("paxa");
      sent.push(JSON.parse(String(init?.body)));
      return (o.paxa ?? ok)(++n);
    }
    if (url.includes("generativelanguage")) { asked.push("gemini"); return (o.gemini ?? geminiOk)(); }
    if (url.includes("/user/subscription")) return new Response(JSON.stringify({ tier: "starter", character_limit: 40_000, character_count: 0 }));
    asked.push("eleven");
    return new Response(pcm, { headers: { "character-cost": "40" } });
  });
  vi.stubGlobal("fetch", f);
  return { f: f as unknown as typeof fetch, asked, sent };
}
const pool = async <T, R>(items: T[], _n: number, fn: (t: T, i: number) => Promise<R>) => Promise.all(items.map(fn));
const base = { task: "t", pool, narrator: "F" as const, lang: "th" as const };
const two = ["หนึ่ง", "สอง"];

beforeEach(() => {
  forgetApiFull();
  ledger.length = 0;
  Object.assign(keys, { paxa: "pxa_test", google: "g_test", elevenlabs: "sk_test", gcp: null });
  lane = ["paxa", "gemini-cloud", "gemini-api", "elevenlabs"];
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("the voices", () => {
  it("are six women and six men, the two narrators among them", () => {
    expect(PAXA_VOICES.filter((v) => v.sex === "F")).toHaveLength(6);
    expect(PAXA_VOICES.filter((v) => v.sex === "M")).toHaveLength(6);
    expect(new Set(PAXA_VOICES.map((v) => v.id)).size).toBe(12);
    expect(paxaVoice(PAXA_DEFAULT.F)?.sex).toBe("F");
    expect(paxaVoice(PAXA_DEFAULT.M)?.sex).toBe("M");
  });
});

describe("speakPaxa", () => {
  it("asks for samples in the clip's own shape, and costs what Paxa says it charged", async () => {
    const { f, sent } = net();
    const r = await speakPaxa("pxa_test", "สวัสดี", "nomyen", { fetch: f });
    expect(sent[0]).toEqual({ text: "สวัสดี", voice: "nomyen", model: "paxa-tts-flash-v2", format: "pcm", sample_rate: 24000, language: "th" });
    expect(r.pcm.equals(pcm)).toBe(true);
    expect(r.credits).toBe(1.5);
    expect(r.costThb).toBeCloseTo(0.04935, 5);
  });

  it("a script's own brackets never reach it as directions", () => {
    expect(paxaText("แผน [Gold] คุ้ม <มาก>")).toBe("แผน Gold คุ้ม มาก");
  });

  it("waits while other lines are being read, and through a full minute", async () => {
    vi.useFakeTimers();
    const { f, asked } = net({ paxa: (n) => (n === 1 ? problem(429, "concurrency_limited")() : n === 2 ? problem(429, "rate_limited", { "retry-after": "20" })() : ok()) });
    const said = speakPaxa("k", "หนึ่ง", "saku", { fetch: f });
    await vi.advanceTimersByTimeAsync(1_500);
    expect(asked).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(asked).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(500);
    await said;
    vi.useRealTimers();
    expect(asked).toHaveLength(3);
  });

  it("gives up in the end, and never asks twice for a refusal that will not change", async () => {
    vi.useFakeTimers();
    const busy = net({ paxa: problem(429, "concurrency_limited") });
    const said = speakPaxa("k", "หนึ่ง", "saku", { fetch: busy.f }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(120_000);
    expect((await said).message).toContain("429");
    expect(busy.asked).toHaveLength(1 + PAXA_BUSY_TRIES);
    vi.useRealTimers();
    const poor = net({ paxa: problem(402, "insufficient_credits") });
    await expect(speakPaxa("k", "หนึ่ง", "saku", { fetch: poor.f })).rejects.toThrow("402");
    expect(poor.asked).toHaveLength(1);
  });
});

describe("speakClip with Paxa first", () => {
  it("a clip that named no voice is read by ฝอยทอง or กะเพรา, and the ledger says Paxa", async () => {
    const { f, asked, sent } = net();
    const out = await speakClip(two, { ...base, fetch: f });
    expect(out).toMatchObject({ by: "paxa", instead: null, fellBackTo: null });
    expect(asked).toEqual(["paxa", "paxa"]);
    expect(sent.every((s) => s.voice === "foithong")).toBe(true);
    expect(ledger[0].slice(0, 4)).toEqual(["paxa-tts-flash-v2", "t", 5, 0]);
    const man = net();
    await speakClip(["หนึ่ง"], { ...base, narrator: "M", fetch: man.f });
    expect(man.sent[0].voice).toBe("kaprao");
  });

  it("a Gemini or ElevenLabs voice the member picked is not overruled", async () => {
    const g = net();
    expect((await speakClip(two, { ...base, gemini: "Kore", fetch: g.f })).by).toBe("gemini");
    expect(g.asked).toEqual(["gemini", "gemini"]);
    const e = net();
    expect((await speakClip(two, { ...base, voice: "abc", fetch: e.f })).by).toBe("elevenlabs");
    expect(e.asked).toEqual(["eleven", "eleven"]);
  });

  it("failing on one line hands the whole clip to the next, so it never has two voices", async () => {
    const onSwitch = vi.fn();
    const { f, asked } = net({ paxa: (n) => (n === 1 ? ok() : problem(400, "unspeakable_text")()) });
    const out = await speakClip(two, { ...base, fetch: f, onSwitch });
    expect(out).toMatchObject({ by: "gemini", instead: null });
    expect(asked).toEqual(["paxa", "paxa", "gemini", "gemini"]);
    expect(onSwitch).toHaveBeenCalledOnce();
  });

  it("a Paxa voice that was picked and cannot speak is named on the card", async () => {
    const { f } = net({ paxa: problem(400, "unknown_voice") });
    expect((await speakClip(two, { ...base, paxa: "nomyen", fetch: f })).instead).toBe("Google (Kore)");
  });

  it("without credits for the whole clip, or a key, it is not asked at all", async () => {
    const low = net({ left: 3 });
    expect((await speakClip(two, { ...base, fetch: low.f })).by).toBe("gemini");
    expect(low.asked).not.toContain("paxa");
    keys.paxa = null;
    const none = net();
    expect((await speakClip(two, { ...base, fetch: none.f })).by).toBe("gemini");
    expect(none.asked).not.toContain("paxa");
  });

  it("reads English and Chinese; Russian stays with Google even when a Paxa voice was picked", async () => {
    const en = net();
    expect((await speakClip(["hello"], { ...base, lang: "en", fetch: en.f })).by).toBe("paxa");
    expect(en.sent[0].language).toBe("en");
    const ru = net();
    expect((await speakClip(["привет"], { ...base, lang: "ru", paxa: "nomyen", fetch: ru.f })).by).toBe("gemini");
    expect(ru.asked).toEqual(["gemini"]);
  });

  it("everyone failing keeps the day's-cap reason the card needs", async () => {
    keys.elevenlabs = null;
    const { f } = net({ paxa: problem(400, "unspeakable_text"), gemini: geminiFull });
    await expect(speakClip(two, { ...base, fetch: f })).rejects.toThrow("ใช้ครบแล้ว");
  });
});

describe("the order as it is set", () => {
  it("ElevenLabs between the two Gemini ways is tried there, not after both", async () => {
    lane = ["gemini-cloud", "elevenlabs", "gemini-api"];
    const { f, asked } = net();
    const out = await speakClip(two, { ...base, fetch: f });
    expect(out.by).toBe("elevenlabs");
    expect(asked).toEqual(["eleven", "eleven"]);
  });

  it("Paxa switched off in the order is never asked for a clip that named no voice", async () => {
    lane = ["gemini-api"];
    const { f, asked } = net({ gemini: geminiFull });
    await expect(speakClip(two, { ...base, fetch: f })).rejects.toThrow();
    expect(asked).not.toContain("paxa");
  });
});

describe("the forms", () => {
  it("know whether Paxa is offered, and whether it reads first", async () => {
    expect(await paxaOffer()).toEqual({ on: true, first: true });
    lane = ["gemini-api", "paxa"];
    expect(await paxaOffer()).toEqual({ on: true, first: false });
    keys.google = null;
    expect(await paxaOffer()).toEqual({ on: true, first: true });
    keys.paxa = null;
    expect(await paxaOffer()).toEqual({ on: false, first: false });
  });

  it("a clip is started while Paxa can read it, though Google cannot", async () => {
    Object.assign(keys, { google: null, elevenlabs: null });
    net();
    expect(await voiceRefusal({})).toBeNull();
    expect(await voiceRefusal({}, "ru")).toContain("Google");
    lane = ["gemini-api"];
    expect(await voiceRefusal({ paxa: "nomyen" })).toBeNull();
    expect(await voiceRefusal({})).not.toBeNull();
  });

  it("one company's voice is kept, from our lists, in a language it reads", () => {
    expect(pickedVoice({ narrator: "F", paxa: "massaman", gemini: "Kore" })).toEqual({ narrator: "M", paxa: "massaman" });
    expect(pickedVoice({ narrator: "M", paxa: "someone-else" })).toEqual({ narrator: "M" });
    expect(pickedVoice({ paxa: "massaman", gemini: "Puck" }, "my")).toEqual({ narrator: "M", gemini: "Puck" });
    expect(pickedVoice({ voice: "XLXcyPK1jTjw1pYLLcM9", paxa: "nomyen" })).toEqual({ narrator: "M", voice: "XLXcyPK1jTjw1pYLLcM9" });
    expect(pickedVoice(null)).toEqual({ narrator: "F" });
  });

  it("credits are counted by the letter, a tenth at least", () => {
    expect(paxaCredits(["ก".repeat(1000), "ข"])).toBeCloseTo(10.1);
  });
});
