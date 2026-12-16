import { quoted } from "@/lib/ai/activity-alert";
import { VIDEO_PLAN } from "@/lib/stats/usage";
import { boardOf } from "./board";

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const field = (o: unknown, key: string): unknown =>
  typeof o === "object" && o !== null ? (o as Record<string, unknown>)[key] : undefined;

/**
 * What a finished clip was, for the owner's Telegram (src/lib/ai/activity-alert.ts): its kind and
 * plan, and the words it opens with — the hook of a วิดีโอนำเสนอ or an ad, the title (or the brief)
 * of a คลิปตามโจทย์ (owner, 2026-12-16: "ระบุได้ว่าวิดีโอนั้นคือวิดีโออะไร").
 *
 * The clip row's customer_name is never read here: whose clip it was is the agent's business,
 * and the message leaves the site.
 */
export function clipTopic(input: unknown): string {
  const i = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const plan = VIDEO_PLAN[str(i.product)] ?? "";
  if (i.fhc) return "สรุป FHC";
  switch (boardOf(i)) {
    case "ad":
      return [`วิดีโอโฆษณา ${plan}`.trim(), quoted(str(field(i.ad, "hook")))].filter(Boolean).join(" · ");
    case "prompt":
      return ["คลิปตามโจทย์", quoted(str(i.title) || str(i.brief))].filter(Boolean).join(" · ");
    case "story":
      return ["คลิปเล่าเรื่อง", quoted(str(i.title))].filter(Boolean).join(" · ");
    default:
      return [`วิดีโอนำเสนอ ${plan}`.trim(), quoted(str(field(i.lines, "hook")))].filter(Boolean).join(" · ");
  }
}
