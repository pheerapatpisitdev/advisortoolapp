import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Viewer } from "@/lib/auth/access";
import { runLater } from "@/lib/later";
import { getContact } from "@/lib/quote-video/contact";
import { clipProduce } from "@/lib/quote-video/jobs";
import { clipEstimates, createVideo, deleteVideo, pressId, videoLink } from "@/lib/quote-video/make";
import { DEFAULT_ESTIMATES, progressAt, progressView } from "@/lib/quote-video/progress";
import type { RecruitVideoInput } from "@/lib/quote-video/recruit";
import { FAILED, recruitVideos, type VideoRow } from "@/lib/quote-video/rows";
import { voiceRefusal } from "@/lib/quote-video/voice-check";
import { clipLibrary } from "@/lib/quote-video/whiteboard-store";
import { angleOf, clipPages, isLook, isWho, type AngleId, type ClipLook, type Who } from "./clip";
import type { Deck } from "./deck";
import { readStory } from "./store";
import { recruitTest } from "./test-mode";
import { youOf } from "./ticks";

/** A presentation's clips: ordered, followed and listed. Made and paid for as every other clip is (src/lib/quote-video). */

export interface ClipView {
  id: string; angle: AngleId; who: Who; look: ClipLook;
  state: "making" | "done" | "failed";
  pct: number;
  error?: string;
  watch?: string; save?: string; file?: string;
  /** LINE, opened with the clip's link written */
  line?: string;
}
export type ClipMade = { ok: true; id: string } | { ok: false; error: string; /** บัญชีของฉัน has no name or number yet */ needContact?: true };

/** how long the link sent in LINE plays: a chat is read later than a page */
const SENT_DAYS = 30;
const DAY = 24 * 3600;
const lineLink = (you: string, url: string) => `https://line.me/R/msg/text/?${encodeURIComponent(`คลิปสำหรับ${you} ดูได้ที่นี่\n${url}`)}`;

// ---- the trial: nothing is spoken or drawn; a clip is "made" in a few seconds and plays the sample ----
interface TrialClip { id: string; deckId: string; angle: AngleId; who: Who; look: ClipLook; at: number }
const TRIAL_MS = 7000;
const trialFile = () => path.join(tmpdir(), "advisor-recruit-trial", "clips.json");
async function trialClips(): Promise<TrialClip[]> {
  try { return JSON.parse(await readFile(trialFile(), "utf8")) as TrialClip[]; } catch { return []; }
}
async function keepTrial(clips: TrialClip[]): Promise<void> {
  await mkdir(path.dirname(trialFile()), { recursive: true });
  await writeFile(trialFile(), JSON.stringify(clips));
}
const trialView = (c: TrialClip): ClipView => {
  const pct = Math.min(100, Math.round(((Date.now() - c.at) / TRIAL_MS) * 100)), url = `/recruit/clip/trial/${c.look}.mp4`;
  return { id: c.id, angle: c.angle, who: c.who, look: c.look, state: pct >= 100 ? "done" : "making", pct, ...(pct >= 100 ? { watch: url, save: url, file: "sample.mp4" } : {}) };
};

async function viewOf(v: VideoRow, you: string): Promise<ClipView> {
  const input = v.input as RecruitVideoInput;
  const base = { id: v.id, angle: input.angle, who: input.who, look: input.look };
  if (v.status === "failed") return { ...base, state: "failed", pct: 0, error: v.error || FAILED };
  if (v.status !== "done" || !v.video_path) {
    const now = progressAt(v, await clipEstimates().catch(() => DEFAULT_ESTIMATES), Date.now());
    return { ...base, state: "making", pct: now ? progressView(now).pct : 0 };
  }
  const file = `${angleOf(input.angle)?.name ?? "คลิป"}-${you}.mp4`;
  const [watch, save, sent] = await Promise.all([videoLink(v.video_path, 3600), videoLink(v.video_path, 3600, file), videoLink(v.video_path, SENT_DAYS * DAY)]);
  return { ...base, state: "done", pct: 100, file, ...(watch ? { watch } : {}), ...(save ? { save } : {}), ...(sent ? { line: lineLink(you, sent) } : {}) };
}

/** the presentation's own clips, newest first */
export async function deckClips(agentId: string, deck: Pick<Deck, "id" | "brief">): Promise<ClipView[]> {
  if (recruitTest()) return (await trialClips()).filter((c) => c.deckId === deck.id).sort((a, b) => b.at - a.at).map(trialView);
  const you = deck.brief ? youOf(deck.brief) : "คุณ";
  return Promise.all((await recruitVideos(agentId, deck.id)).map((v) => viewOf(v, you)));
}

export async function startClip(viewer: Viewer, deck: Deck, raw: { angle: unknown; who: unknown; look: unknown; press?: unknown }): Promise<ClipMade> {
  const angle = angleOf(raw.angle)?.id;
  if (!deck.brief || !angle || !isWho(raw.who) || !isLook(raw.look)) return { ok: false, error: "เลือกไม่ครบ ลองอีกครั้ง" };
  const pages = clipPages(angle, deck.brief, await readStory(viewer.agentId), raw.who);
  if (!pages.length) return { ok: false, error: "ต้องกรอกเรื่องของฉันก่อน" };
  if (recruitTest()) {
    const id = randomUUID();
    await keepTrial([...(await trialClips()), { id, deckId: deck.id, angle, who: raw.who, look: raw.look, at: Date.now() }]);
    return { ok: true, id };
  }
  const contact = await getContact(viewer.agentId);
  if (!(contact.name || viewer.name).trim() || !contact.phone) return { ok: false, needContact: true, error: "ใส่ชื่อและเบอร์ในบัญชีของฉันก่อน จะขึ้นตอนท้ายคลิป" };
  const input: RecruitVideoInput = { product: "RECRUIT", deckId: deck.id, angle, who: raw.who, look: raw.look, pages };
  // asked before anything is spoken and paid for: a clip short of a picture would only fail
  const have = new Set((await clipLibrary()).map((a) => a.id));
  if (pages.some((p) => p.scene.art && !have.has(p.scene.art))) return { ok: false, error: "รูปในคลังยังไม่ครบสำหรับมุมนี้" };
  const full = await voiceRefusal(input);
  if (full) return { ok: false, error: full };
  const made = await createVideo(viewer, input, "", pressId(raw.press));
  if ("refusal" in made) return { ok: false, error: made.refusal };
  if (!made.again) runLater(clipProduce, { id: made.id, agentName: viewer.name.trim() }, { agentId: viewer.agentId });
  return { ok: true, id: made.id };
}

/** the presentation is going, and its clips with it: the person's name is in them. False while one is still being made. */
export async function dropClips(agentId: string, deckId: string): Promise<boolean> {
  if (recruitTest()) {
    await keepTrial((await trialClips()).filter((c) => c.deckId !== deckId));
    return true;
  }
  const clips = await recruitVideos(agentId, deckId);
  if (clips.some((v) => v.status === "drawing" || v.status === "rendering")) return false;
  for (const v of clips) if ((await deleteVideo(agentId, v.id)) === "busy") return false;
  return true;
}
