import { taskTool, type ToolKey } from "@/lib/stats/usage";
import type { RoundCharge, Who } from "./who";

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

/** how much of a topic goes in the message: enough to know the piece, short enough for a phone */
export const TOPIC_MAX = 40;

/** letters as a reader counts them: a Thai vowel or tone mark goes with the letter it sits on */
function letters(text: string): string[] {
  const Seg = (Intl as { Segmenter?: new (l: string, o: { granularity: "grapheme" }) => { segment(t: string): Iterable<{ segment: string }> } }).Segmenter;
  return Seg ? Array.from(new Seg("th", { granularity: "grapheme" }).segment(text), (x) => x.segment) : Array.from(text);
}

/**
 * A topic as the message shows it: its first line, cut at `max` letters with "…". The cut goes
 * back to the last space within a few letters, so a number or a word is not broken in two.
 */
export function topicLine(topic: string | null | undefined, max = TOPIC_MAX): string {
  const line = (topic ?? "").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  const flat = line.replace(/\s+/g, " ");
  const all = letters(flat);
  if (all.length <= max) return flat;
  let cut = all.slice(0, max);
  const space = cut.lastIndexOf(" ");
  if (space >= max - 12 && space > 0) cut = cut.slice(0, space);
  return `${cut.join("").trimEnd()}…`;
}

/** text quoted for the topic line: bare of its own quote marks, cut, then put in one pair */
export function quoted(text: string | null | undefined, max = TOPIC_MAX): string {
  const bare = topicLine(text, Infinity).replace(/^["“”']+/, "").replace(/["“”']+$/, "").trim();
  return bare ? `“${topicLine(bare, max)}”` : "";
}

/**
 * The owner's message: who, what they did, what it was about and the Thai time. No link (owner,
 * 2026-12-16: "ไม่ต้องแนบลิงก์มา แค่บอกรายละเอียดก็พอ").
 */
export function activityText(
  name: string, a: { icon: string; did: string }, at: Date, topic?: string | null, costThb?: number | null, charge?: RoundCharge | null,
  look?: string | null,
): string {
  const about = topicLine(topic, TOPIC_MAX * 2);
  const cost = Number(costThb);
  const lines = [`${a.icon} ${name} ${a.did} · ${bangkokTime(at)} น.`];
  if (about) lines.push(`📌 ${about}`);
  // how a clip looks, on its own line (owner chose ข, 2026-12-22: "ไม่ระบุรูปแบบของวิดีโอ")
  const shown = topicLine(look, TOPIC_MAX * 2);
  if (shown) lines.push(`🎞️ ${shown}`);
  // what the AI behind it cost, the round's ledger lines summed (owner, 2026-12-16: "บอกค่าใช้จ่ายด้วย")
  if (Number.isFinite(cost) && cost > 0) lines.push(`💰 ค่า AI ${bahtText(cost)}`);
  // and what the person paid for it (owner, 2026-12-16: "เพิ่มด้วย")
  const paid = chargeLine(charge);
  if (paid) lines.push(paid);
  return lines.join("\n");
}

/** the "หักจากตัวแทน" line: the wallet's take, or why nothing was taken; nothing when not known */
export function chargeLine(charge?: RoundCharge | null): string {
  if (!charge) return "";
  if (charge.why === "free") return "💳 หักจากตัวแทน ฿0.00 (ใช้รอบฟรี)";
  if (charge.why === "staff") return "💳 ไม่หักเงิน (ทีมงาน)";
  if (charge.why === "free-tool") return "💳 ไม่หักเงิน (ใช้ฟรี)";
  return `💳 หักจากตัวแทน ${bahtText(charge.satang / 100)}`;
}

/** baht with satang, as the admin pages show it: ฿0.42, ฿12.30, ฿1,204.50 */
export function bahtText(thb: number): string {
  return `฿${thb.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** a round already told is marked on its own context, so its later calls stay quiet */
type Marked = Who & { told?: boolean };

/**
 * Tells the owner about the round `who` is running, once, if `task` is a use worth telling.
 * The mark is set before anything is awaited, so two calls of one round made at the same moment
 * still send one message. The message itself goes when the round ends, with the round's topic
 * (nameRound) and its whole AI cost (src/lib/ai/who.ts). Never throws: the work it reports is done already.
 */
export async function noteActivity(who: Who | undefined, task: string, now = new Date()): Promise<boolean> {
  if (!who) return false;
  const marked = who as Marked;
  if (marked.told) return false;
  const a = activityOf(task);
  if (!a) return false;
  marked.told = true;
  // sent when the round ends (asWho, src/lib/ai/who.ts), with what all its calls cost by then
  marked.atEnd = () => tellActivity(who, task, a, now);
  return true;
}

/** the owner's message for a round that is over; never throws */
export async function tellActivity(who: Who, task: string, a: { icon: string; did: string }, at: Date): Promise<boolean> {
  try {
    const { alertActivity } = await import("@/lib/line/owner-alert");
    const { displayNames } = await import("@/lib/auth/viewer");
    return await alertActivity(async () => {
      const names = await displayNames([who.agentId]).catch(() => ({} as Record<string, string>));
      return activityText(names[who.agentId] ?? "ผู้ใช้", a, at, who.topic, who.spentThb, who.charge, who.look);
    });
  } catch (e) {
    console.error(`[activity] ${task} of ${who.agentId} not told:`, e);
    return false;
  }
}
