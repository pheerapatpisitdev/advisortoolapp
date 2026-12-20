"use server";
import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { clearAiConfigCache } from "@/lib/ai/client";
import { CLOUD_TTS_MODEL, TTS_MODEL } from "@/lib/ai/tts";
import { ELEVEN_MODEL, ELEVENLABS } from "@/lib/voice/elevenlabs";
import { PAXA, PAXA_MODEL } from "@/lib/voice/paxa";
import { requireStaff } from "@/lib/auth/viewer";
import { WRITERS, shortModel } from "@/lib/content/models";
import {
  LANES, READ_TASKS, VIDEO_POST_TASKS, VIDEO_SCRIPT_TASKS, isLaneKey, laneDef, laneEntries, parseLanes,
  type LaneEntry, type LaneKey, type SavedLanes, type VoiceService,
} from "@/lib/ai/lanes";
import { resolveName } from "@/lib/ai/retired";
import { readSwaps, swapMap } from "@/lib/ai/swaps";
import { PROVIDER_LABEL } from "./labels";
import type { Result } from "./actions";

/**
 * ลำดับหลักและสำรอง on ตั้งค่า AI (owner, 2026-10-21, mockup v3
 * https://claude.ai/artifact/JmmL9bs2ZBqhBi829bjUey): what each lane holds, what may be added to it,
 * whether each choice can be used now, and how often it did the lane's work in the last 30 days.
 */

/** can this choice be used now: why not, when it cannot */
export type LaneStatus = "ready" | "no-key" | "off-provider" | "model-off";

export interface LaneOption {
  id: string;
  name: string;
  company: string;
  /** the price in the lane's unit, said as the page shows it */
  price: string;
  status: LaneStatus;
  /** the model the system calls in this one's place, because its company retired it (src/lib/ai/swaps.ts) */
  swappedTo?: string;
}

export interface LaneView {
  key: LaneKey;
  entries: LaneEntry[];
  /** every choice this lane may hold, the ones in it included */
  options: LaneOption[];
  /** the lane's work in the last 30 days, by choice id */
  used: Record<string, number>;
}

const USD_TO_THB = 36;
const DAYS = 30;

/** the companies whose chat models read pictures */
const READS_PICTURES = new Set(["anthropic", "openai", "google", "openrouter"]);
const readsPictures = (m: { provider: string }) => READS_PICTURES.has(m.provider);

/** what the voice services cost, as measured (cloud-tts-move, 2026-10-20); Paxa from its price list, a minute being about 670 letters (2026-12-20) */
const VOICE: Record<VoiceService, { name: string; company: string; price: string; model: string }> = {
  paxa: { name: "Paxa Labs (ฝอยทอง / กะเพรา)", company: "Paxa Labs", price: "≈ ฿0.22 / นาที", model: PAXA_MODEL },
  "gemini-api": { name: "เสียง Gemini (API)", company: "Google", price: "≈ ฿0.54 / นาที", model: TTS_MODEL },
  "gemini-cloud": { name: "เสียง Gemini ผ่าน Google Cloud", company: "Google Cloud", price: "≈ ฿0.54 / นาที", model: CLOUD_TTS_MODEL },
  elevenlabs: { name: "ElevenLabs (อ้อม / สมชาย)", company: "ElevenLabs", price: "ตามเครดิต", model: ELEVEN_MODEL },
};

/** the tasks that write a whole post or ad; the rest of Studio's text work is the helpers' */
const POST_TASKS = new Set(["content", "content-thumbnail-ideas"]);
const BOT_TASK = /^(route|small_talk|smalltalk|plan_info)(_|$)/;

/** the lane a ledger line's work belongs to — the ledger keeps the task, not the size asked for */
function laneOfLine(task: string, kind: "text" | "image" | "voice", model: string): LaneKey | null {
  if (kind === "voice") return "voice";
  if (kind === "image") return model === "gemini-3.1-flash-image" ? "image-face" : "image-plain";
  if (task === "chat-review") return "bot-large";
  if (VIDEO_SCRIPT_TASKS.has(task)) return "video-script";
  if (VIDEO_POST_TASKS.has(task)) return "video-post";
  if (BOT_TASK.test(task)) return "bot-small";
  if (READ_TASKS.has(task)) return "write-read";
  return POST_TASKS.has(task) ? "write-post" : "write-help";
}

interface ModelLine { id: string; provider: string; kind: string; model_name: string; enabled: boolean; price: { inputPerMTokUsd?: number; outputPerMTokUsd?: number; perImageUsd?: number } }

/** the picture models as the Studio's painter list calls them */
const IMAGE_NAME: Record<string, string> = {
  "gpt-image-medium": "GPT Image (มาตรฐาน)", "gpt-image-high": "GPT Image (คมชัด)",
  "gemini-image-lite": "Gemini Image Lite", "gemini-image": "Gemini Image",
};

const baht = (n: number) => (n === 0 ? "ฟรี" : `฿${n >= 10 ? Math.round(n).toLocaleString("th-TH") : n.toFixed(2)}`);

/** a text model's price in a lane's unit: 1,000 short answers (1,500 tokens in, 300 out), or one post */
function textPrice(m: ModelLine, key: LaneKey, video?: VideoInfo): string {
  // the วิดีโอ lanes say what their work really cost, from the ledger
  const real = video?.avg[key];
  if (real) return real[m.model_name] !== undefined ? `฿${Math.round(real[m.model_name]).toLocaleString("th-TH")}` : "ยังไม่เคยใช้";
  const cost = (inTok: number, outTok: number) => ((inTok * (m.price.inputPerMTokUsd ?? 0) + outTok * (m.price.outputPerMTokUsd ?? 0)) / 1e6) * USD_TO_THB;
  if (key === "write-post") {
    // the bake-off's measured price where there is one; an estimate of one post's tokens otherwise
    const measured = WRITERS.find((w) => w.model === m.model_name && w.thb > 0)?.thb;
    return measured !== undefined ? `฿${measured.toFixed(2)} / ชิ้น` : `≈ ${baht(cost(3000, 1200))} / ชิ้น`;
  }
  return baht(cost(1500, 300) * 1000);
}

/** one AI (or the render service) in a step of making a clip, with its last 30 days */
export interface VideoUse { model: string; name: string; company: string; uses: number; thb: number }

/**
 * วิดีโอ (owner, 2026-10-27, ก, https://claude.ai/artifact/N3J5kgXMb1XQEogq2Lou7M): every step of making a
 * clip with what did it in the last 30 days, from the ledger. Steps 1–2 are lanes of their own; the
 * rest are shown only, set where they are (รูปภาพ, เสียง) or not set at all.
 */
export interface VideoInfo {
  /** each lane's real average per 1,000 jobs, by model name: what its price column shows */
  avg: Partial<Record<LaneKey, Record<string, number>>>;
  pictures: VideoUse[];
  voice: VideoUse[];
  clipRead: VideoUse[];
  render: VideoUse[];
  /** every AI step's cost (not the render) */
  aiThb: number;
}

const VIDEO_TASKS = ["quote-video-brief", "quote-video-stick-story", "quote-video-fact-check", "quote-video-plan", "quote-video-review", "prompt-story-script", "quote-video-post", "prompt-story-picture", "quote-video-voice", "content-clip", "quote-video-render"];
const PICTURE_NAME: Record<string, [string, string]> = {
  "gpt-image-2": ["GPT Image", "OpenAI"], "gemini-3.1-flash-lite-image": ["Gemini Image Lite", "Google"], "gemini-3.1-flash-image": ["Gemini Image", "Google"],
};
const RENDER_NAME: Record<string, [string, string]> = {
  cloudrun: ["Remotion บน Google Cloud Run", "ทุกคลิป"],
};

async function videoInfo(): Promise<VideoInfo> {
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
  const sums = new Map<string, { uses: number; thb: number }>();
  // a few thousand lines a month: read a page at a time
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin().from("ins_usage_ledger").select("task, model, cost_thb")
      .in("task", VIDEO_TASKS).gte("created_at", since).range(from, from + 999);
    if (error) throw new Error(`video usage not read: ${error.message}`);
    for (const r of (data ?? []) as { task: string; model: string; cost_thb: number | string }[]) {
      const k = `${r.task}|${r.model}`;
      const s = sums.get(k) ?? { uses: 0, thb: 0 };
      sums.set(k, { uses: s.uses + 1, thb: s.thb + Number(r.cost_thb) });
    }
    if (!data || data.length < 1000) break;
  }
  const of = (tasks: string[], name: (model: string) => [string, string]): VideoUse[] => {
    const by = new Map<string, { uses: number; thb: number }>();
    for (const [k, v] of sums) {
      const [task, model] = k.split("|");
      if (!tasks.includes(task)) continue;
      const s = by.get(model) ?? { uses: 0, thb: 0 };
      by.set(model, { uses: s.uses + v.uses, thb: s.thb + v.thb });
    }
    return [...by].map(([model, v]) => ({ model, name: name(model)[0], company: name(model)[1], ...v })).sort((a, b) => b.uses - a.uses);
  };
  const avgOf = (tasks: string[]) => Object.fromEntries(of(tasks, (m) => [m, ""]).map((u) => [u.model, (u.thb / u.uses) * 1000]));
  const voiceName = (m: string): [string, string] => {
    const id = (Object.keys(VOICE) as VoiceService[]).find((v) => VOICE[v].model === m);
    return id ? [VOICE[id].name, VOICE[id].company] : [m, ""];
  };
  const pictures = of(["prompt-story-picture"], (m) => PICTURE_NAME[m] ?? [m, ""]);
  const voice = of(["quote-video-voice"], voiceName);
  const clipRead = of(["content-clip"], (m) => [shortModel(m), "Google"]);
  const render = of(["quote-video-render"], (m) => RENDER_NAME[m] ?? [m, ""]);
  const script = [...VIDEO_SCRIPT_TASKS];
  const post = [...VIDEO_POST_TASKS];
  const aiThb = [...of(script, (m) => [m, ""]), ...of(post, (m) => [m, ""]), ...pictures, ...voice, ...clipRead].reduce((n, u) => n + u.thb, 0);
  return { avg: { "video-script": avgOf(script), "video-post": avgOf(post) }, pictures, voice, clipRead, render, aiThb };
}

async function context() {
  const supabase = supabaseAdmin();
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
  const [models, prefs, keys, settings, counts, swapRows] = await Promise.all([
    supabase.from("model_configs").select("id, provider, kind, model_name, enabled, price"),
    supabase.from("ins_model_prefs").select("model_id, enabled"),
    supabase.from("ins_api_keys").select("provider, enabled"),
    supabase.from("ins_ai_settings").select("lanes").maybeSingle(),
    supabase.rpc("ins_task_model_counts", { p_since: since }),
    readSwaps().catch(() => null),
  ]);
  const off = new Set((prefs.data ?? []).filter((p) => !p.enabled).map((p) => p.model_id as string));
  const held = new Map(((keys.data ?? []) as { provider: string; enabled: boolean | null }[]).map((k) => [k.provider, k.enabled !== false]));
  const known = new Set(Object.keys(PROVIDER_LABEL));
  const lines = ((models.data ?? []) as ModelLine[])
    // the reference table is shared with another product: only the companies this system calls,
    // and never a free model, which a fallback must not reach (owner, 2026-10-14)
    .filter((m) => known.has(m.provider) && m.provider !== "moonshot" && !m.model_name.endsWith(":free"))
    .map((m) => ({ ...m, enabled: m.enabled && !off.has(m.id) }));
  const status = (provider: string, enabled = true): LaneStatus =>
    !held.has(provider) ? "no-key" : !held.get(provider) ? "off-provider" : enabled ? "ready" : "model-off";
  return {
    lines, status,
    swaps: swapMap(swapRows),
    saved: settings.error ? {} : parseLanes((settings.data as { lanes?: unknown } | null)?.lanes),
    counts: counts.error ? [] : ((counts.data ?? []) as { task: string; model: string; calls: number | string }[]),
    savable: !settings.error,
  };
}

function optionsOf(key: LaneKey, ctx: Awaited<ReturnType<typeof context>>, video?: VideoInfo): LaneOption[] {
  const def = laneDef(key);
  if (def.kind === "voice") {
    return (Object.keys(VOICE) as VoiceService[]).map((id) => ({
      id, name: VOICE[id].name, company: VOICE[id].company, price: VOICE[id].price,
      status: id === "gemini-api" ? ctx.status("google") : id === "gemini-cloud" ? ctx.status("gcp") : ctx.status(id === "paxa" ? PAXA : ELEVENLABS),
    }));
  }
  return ctx.lines
    .filter((m) => m.kind === def.kind && (!def.readsPictures || readsPictures(m)))
    .map((m) => ({
      // text lanes name a model by its name; picture lanes by its row, two qualities sharing a name
      id: def.kind === "text" ? m.model_name : m.id,
      name: def.kind === "text" ? shortModel(m.model_name) : IMAGE_NAME[m.id] ?? m.id,
      company: PROVIDER_LABEL[m.provider] ?? m.provider,
      price: def.kind === "text" ? textPrice(m, key, video) : `${baht((m.price.perImageUsd ?? 0) * USD_TO_THB)} / รูป`,
      status: ctx.status(m.provider, m.enabled),
      ...(def.kind === "text" && resolveName(m.model_name, ctx.swaps) !== m.model_name ? { swappedTo: resolveName(m.model_name, ctx.swaps) } : {}),
    }));
}

function usedOf(key: LaneKey, ctx: Awaited<ReturnType<typeof context>>, options: LaneOption[]): Record<string, number> {
  const def = laneDef(key);
  const used: Record<string, number> = {};
  for (const line of ctx.counts) {
    let id: string | undefined;
    if (def.kind === "voice") id = (Object.keys(VOICE) as VoiceService[]).find((v) => VOICE[v].model === line.model);
    else if (def.kind === "image") id = ctx.lines.find((m) => m.kind === "image" && m.model_name === line.model && options.some((o) => o.id === m.id))?.id;
    else id = options.find((o) => o.id === line.model)?.id;
    const model = ctx.lines.find((m) => m.model_name === line.model);
    const kind = def.kind === "voice" ? (id ? "voice" : null) : model?.kind === def.kind ? def.kind : null;
    if (!id || !kind || laneOfLine(line.task, kind, line.model) !== key) continue;
    used[id] = (used[id] ?? 0) + Number(line.calls);
  }
  return used;
}

export async function loadLanes(): Promise<{ lanes: LaneView[]; savable: boolean; video: VideoInfo | null }> {
  await requireStaff("backoffice");
  const [ctx, video] = await Promise.all([
    context(),
    // the วิดีโอ group's numbers are extra: without them its lanes still show, priced as the others
    videoInfo().catch((e) => { console.error("อ่านการใช้ AI ทำวิดีโอไม่สำเร็จ:", e instanceof Error ? e.message : e); return null; }),
  ]);
  return {
    savable: ctx.savable,
    video,
    lanes: LANES.map((l) => {
      const options = optionsOf(l.key, ctx, video ?? undefined);
      return { key: l.key, entries: laneEntries(ctx.saved, l.key), options, used: usedOf(l.key, ctx, options) };
    }),
  };
}

/**
 * Saves one group's lanes. Every id must be a choice that lane may hold, none twice; and each lane
 * must keep at least one choice that is switched on and can be used now, or its work would stop.
 */
export async function saveLanes(lanes: { key: string; entries: LaneEntry[] }[]): Promise<Result> {
  await requireStaff("backoffice");
  const ctx = await context();
  if (!ctx.savable) return { ok: false, error: "บันทึกลำดับไม่ได้ ฐานข้อมูลยังไม่พร้อม (รอ migration)" };
  const next: SavedLanes = { ...ctx.saved };
  for (const { key, entries } of lanes) {
    if (!isLaneKey(key) || !Array.isArray(entries)) return { ok: false, error: "ลำดับที่ส่งมาไม่ถูกต้อง ลองโหลดหน้าใหม่" };
    const options = optionsOf(key, ctx);
    const ids = entries.map((e) => e?.id);
    if (new Set(ids).size !== ids.length) return { ok: false, error: `“${laneDef(key).title}” มีตัวเลือกซ้ำกัน` };
    const unknown = entries.find((e) => typeof e?.on !== "boolean" || !options.some((o) => o.id === e.id));
    if (unknown) return { ok: false, error: `“${laneDef(key).title}” ใส่ ${String(unknown?.id)} ไม่ได้` };
    const ready = entries.some((e) => e.on && options.find((o) => o.id === e.id)?.status === "ready");
    if (!ready) {
      return { ok: false, error: `บันทึกไม่ได้: “${laneDef(key).title}” ไม่มีตัวที่พร้อมใช้เลย งานนี้จะหยุดทำงาน ติ๊กเปิดอย่างน้อยหนึ่งตัวที่ขึ้นว่า พร้อม` };
    }
    next[key] = entries.map(({ id, on }) => ({ id, on }));
  }
  try {
    const { error } = await supabaseAdmin().from("ins_ai_settings")
      .upsert({ id: true, lanes: next, updated_at: new Date().toISOString() }, { onConflict: "id" });
    if (error) return { ok: false, error: `บันทึกลำดับไม่สำเร็จ (${error.message})` };
  } catch (e) {
    console.error("บันทึกลำดับไม่สำเร็จ:", e);
    return { ok: false, error: "บันทึกลำดับไม่สำเร็จ ลองใหม่อีกครั้ง" };
  }
  clearAiConfigCache();
  revalidatePath("/admin/ai");
  return { ok: true };
}
