import { PAXA_MODEL } from "./paxa";

/**
 * Speaking through Paxa Labs (docs read 2026-12-20). It sends headerless 16-bit mono PCM at 24 kHz when
 * asked for `pcm`: the shape Gemini's and ElevenLabs' come in, so the clip's mixing does not care who read it.
 */
const API = "https://api.paxalabs.com/v1";
/** ฿329 buys 10,000 credits; 1,000 letters cost 10 */
const THB_PER_CREDIT = 329 / 10_000;
const CREDITS_PER_LETTER = 10 / 1000;
const TIMEOUT_MS = 90_000;

/** asked again this many times: while other lines are being read (no wait is named), and in a full minute (its retry-after is) */
export const PAXA_BUSY_TRIES = 8;
const PAXA_MINUTE_TRIES = 2;
const BUSY_WAIT_MS = 1_500;
const MINUTE_WAIT_MS = 60_000;

/** the credits these lines will take, rounded up a tenth each, the least a request costs */
export const paxaCredits = (lines: string[]): number => lines.reduce((n, l) => n + Math.max(0.1, l.length * CREDITS_PER_LETTER), 0);

/** Paxa reads [warm] and <whisper> as directions and refuses ones it does not know: a script's own brackets go */
export const paxaText = (text: string): string => text.replace(/[[\]<>]/g, " ").replace(/\s+/g, " ").trim();

interface Problem { title?: string; detail?: string }
async function refusal(res: Response): Promise<string> {
  const b = (await res.json().catch(() => ({}))) as Problem;
  return [b.title, b.detail].filter(Boolean).join(" - ").slice(0, 200);
}

/** The account behind the key: credits left and its plan. Free to ask, so the key check asks this rather than speaking. */
export async function paxaAccount(apiKey: string, opts: { fetch?: typeof fetch; signal?: AbortSignal } = {}): Promise<{ left: number; plan: string }> {
  const res = await (opts.fetch ?? fetch)(`${API}/me`, {
    headers: { Authorization: `Bearer ${apiKey}` }, signal: opts.signal ?? AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`api.paxalabs.com ${res.status}: ${await refusal(res)}`);
  const b = (await res.json()) as { balance?: { total?: unknown }; plan?: { key?: unknown } };
  const left = Number(b.balance?.total);
  if (!Number.isFinite(left)) throw new Error("api.paxalabs.com: no balance in the answer");
  return { left, plan: typeof b.plan?.key === "string" ? b.plan.key : "" };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One line spoken. A busy moment is waited out; a fault on their side is asked once more. Throws on any other failure. */
export async function speakPaxa(apiKey: string, text: string, voice: string, opts: { lang?: string; fetch?: typeof fetch } = {}): Promise<{ pcm: Buffer; credits: number; costThb: number }> {
  const f = opts.fetch ?? fetch;
  const said = paxaText(text);
  let busy = 0;
  let minutes = 0;
  let faults = 0;
  for (;;) {
    const res = await f(`${API}/tts`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ text: said, voice, model: PAXA_MODEL, format: "pcm", sample_rate: 24_000, language: opts.lang ?? "th" }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) {
      const pcm = Buffer.from(await res.arrayBuffer());
      if (pcm.length < 2) throw new Error("api.paxalabs.com: no audio");
      const credits = Number(res.headers.get("x-credits-charged")) || paxaCredits([said]);
      return { pcm, credits, costThb: credits * THB_PER_CREDIT };
    }
    const why = await refusal(res);
    if (res.status === 429 && why.includes("concurrency_limited") && busy < PAXA_BUSY_TRIES) {
      await sleep(BUSY_WAIT_MS * ++busy);
      continue;
    }
    if (res.status === 429 && !why.includes("concurrency_limited") && minutes < PAXA_MINUTE_TRIES) {
      minutes++;
      const named = Number(res.headers.get("retry-after")) * 1000;
      await sleep(Math.min(named > 0 ? named : MINUTE_WAIT_MS, MINUTE_WAIT_MS) + 500);
      continue;
    }
    if (res.status >= 500 && faults++ < 1) {
      await sleep(BUSY_WAIT_MS);
      continue;
    }
    throw new Error(`api.paxalabs.com ${res.status}: ${why}`);
  }
}
