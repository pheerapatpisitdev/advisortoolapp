import { taskTool, type ToolKey } from "@/lib/stats/usage";
import type { Who } from "./who";

/** VIDEO_TASK_RENDER in src/lib/quote-video/rows.ts, which reaches the ledger and so cannot be imported here */
export const RENDER_TASK = "quote-video-render";

/**
 * Who used which AI tool, sent to the owner's Telegram as it happens (owner, 2026-12-15: "ตัวแทน
 * เข้าไป gen รูปภาพหรือสร้างวิดีโอ ... ส่งมาให้ผมแบบ real time"). Each AI round of a person is one
 * message: the ledger's first line of the round names it (recordUsage, src/lib/ai/ledger.ts).
 *
 * A clip is told once, when Cloud Run's render is back: its script, voice and pictures are steps
 * of the same clip and stay quiet. The customer bots and the system's own calls are no one's use
 * and are never told. Only the person's name, the tool and the time go out, never their words.
 */

/** what each tool is called in the message */
export const ACTIVITY: Partial<Record<ToolKey, { icon: string; did: string }>> = {
  video: { icon: "🎬", did: "สร้างวิดีโอเสร็จ" },
  draw: { icon: "🎨", did: "สร้างรูปภาพด้วย AI" },
  write: { icon: "✍️", did: "เขียนโพสต์ด้วย AI" },
  claim: { icon: "📄", did: "ใช้รีวิวเคลม" },
  describe: { icon: "🖼️", did: "ถอดรูปเป็น prompt" },
  clip: { icon: "✂️", did: "ถอดเสียง/ตัดต่อคลิป" },
  thumbnail: { icon: "🖼️", did: "สร้างภาพปกคลิป" },
  ask: { icon: "💬", did: "ถาม AI" },
  fhc: { icon: "📊", did: "สรุป Financial Health Check" },
};

/** The message line for a ledger task, or null when that task is not a use worth telling. */
export function activityOf(task: string): { icon: string; did: string } | null {
  const tool = taskTool(task);
  // a clip's script, voice and pictures come before it is made; its render is the clip
  if (tool === "video" && task !== RENDER_TASK) return null;
  return (ACTIVITY as Record<string, { icon: string; did: string } | undefined>)[tool] ?? null;
}

/** HH:MM in Thailand, which keeps UTC+7 all year */
export function bangkokTime(at: Date): string {
  const t = new Date(at.getTime() + 7 * 60 * 60_000);
  return `${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}`;
}

export function activityText(name: string, a: { icon: string; did: string }, at: Date, historyUrl: string): string {
  return `${a.icon} ${name} ${a.did} · ${bangkokTime(at)} น.\nดูประวัติ: ${historyUrl}`;
}

/** a round already told is marked on its own context, so its later calls stay quiet */
type Marked = Who & { told?: boolean };

/**
 * Tells the owner about the round `who` is running, once, if `task` is a use worth telling.
 * The mark is set before anything is awaited, so two calls of one round made at the same moment
 * still send one message. Never throws: the work it reports is done already.
 */
export async function noteActivity(who: Who | undefined, task: string, now = new Date()): Promise<boolean> {
  if (!who) return false;
  const marked = who as Marked;
  if (marked.told) return false;
  const a = activityOf(task);
  if (!a) return false;
  marked.told = true;
  try {
    const { alertActivity } = await import("@/lib/line/owner-alert");
    const { displayNames } = await import("@/lib/auth/viewer");
    const { siteUrl } = await import("@/lib/site-url");
    return await alertActivity(async () => {
      const names = await displayNames([who.agentId]).catch(() => ({} as Record<string, string>));
      return activityText(names[who.agentId] ?? "ผู้ใช้", a, now, siteUrl(`/admin/history/${who.agentId}`));
    });
  } catch (e) {
    console.error(`[activity] ${task} of ${who.agentId} not told:`, e);
    return false;
  }
}
