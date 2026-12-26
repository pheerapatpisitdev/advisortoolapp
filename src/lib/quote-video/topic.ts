import { quoted } from "@/lib/ai/activity-alert";
import { ipadName } from "./ipad-look-names";
import { PICTURE_STYLES } from "@/lib/prompt-story/types";
import { VIDEO_PLAN } from "@/lib/stats/usage";
import { angleOf, CLIP_LOOKS } from "@/lib/recruit/clip";
import { boardOf } from "./board";
import { readRecipe, RECIPE_NAMES } from "./recipe-keys";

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
    case "recruit":
      return ["คลิปชวนคน", angleOf(i.angle)?.name].filter(Boolean).join(" · ");
    default:
      return [`วิดีโอนำเสนอ ${plan}`.trim(), quoted(str(field(i.lines, "hook")))].filter(Boolean).join(" · ");
  }
}

/** the lengths and sizes as the board's หน้าตาวิดีโอ names them (QuoteVideoBoard.tsx) */
const LENGTH_WORD: Record<string, string> = { short: "สั้น", full: "เต็ม", long: "90 วิ", max: "2 นาที" };
const SIZE_WORD: Record<string, string> = { portrait: "แนวตั้ง 9:16", square: "จัตุรัส 1:1", landscape: "แนวนอน 16:9" };

/** the look alone, in the board's words: ปกติ, แอนิเมชัน, ไวท์บอร์ด, Motion, or a คลิปตามโจทย์'s own; a คลิปเล่าเรื่อง has none to name */
export function clipLookName(input: unknown): string {
  const i = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  if (i.fhc) return "Motion";
  const board = boardOf(i);
  if (board === "story") return "";
  if (board === "recruit") return CLIP_LOOKS.find((l) => l.id === i.look)?.label ?? "";
  if (board === "prompt") {
    return i.design === "motion" ? "โมชันกราฟิก" : i.design === "stage" ? "ละครตัวเส้น" : PICTURE_STYLES.find((s) => s.id === i.style)?.name ?? "";
  }
  return i.style === "motion" ? "Motion" : i.style === "chat" ? "แชท" : i.art === "stick" ? "แอนิเมชัน" : i.art === "whiteboard" ? "ไวท์บอร์ด" : i.art === "ipad" ? ipadName(i.pad, i.padDark === true) : "ปกติ";
}

/**
 * How a finished clip looks, in the words of the board's หน้าตาวิดีโอ, for its own 🎞️ line in the owner's
 * alerts (owner chose ข, 2026-12-22, mockup https://claude.ai/artifact/NNaUhwnfGFTj9FvNptBNZx): ปกติ,
 * แอนิเมชัน, ไวท์บอร์ด or Motion, its length, its size, and รูปลูกค้า when the clip carries the customer's photo
 * (never the photo or the name). A คลิปตามโจทย์ says its own look; a คลิปเล่าเรื่อง its size alone.
 */
export function clipLook(input: unknown): string {
  const i = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const size = SIZE_WORD[str(i.size)] ?? SIZE_WORD.portrait;
  const look = clipLookName(i);
  const board = boardOf(i);
  if (i.fhc || board === "story" || board === "prompt" || board === "recruit") return [look, size].filter(Boolean).join(" · ");
  // วิดีโอนำเสนอ and วิดีโอโฆษณา: a สูตรคลิป Motion clip is named by its recipe and runs its own length, as the board shows it
  const recipe = i.style === "motion" ? readRecipe(i.recipe) : undefined;
  const all4 = i.product === "IHEALTHY" && i.allPlans ? "เทียบ 4 แผน" : "";
  const length = recipe ? RECIPE_NAMES[recipe] : LENGTH_WORD[str(i.length)] ?? LENGTH_WORD.full;
  // แอนิเมชัน and ไวท์บอร์ด draw no photo (the board offers it only without art)
  const photo = i.customerPhoto === true && !i.art ? "รูปลูกค้า" : "";
  return [look, all4, length, size, photo].filter(Boolean).join(" · ");
}
