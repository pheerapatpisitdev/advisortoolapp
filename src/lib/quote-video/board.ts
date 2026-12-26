/** which board lists a clip: วิดีโอนำเสนอ ("quote"), คลิปเล่าเรื่อง ("story"), คลิปตามโจทย์ ("prompt") or วิดีโอโฆษณา ("ad"); คลิปชวนคน ("recruit") is in Advisor Recruit, on none of Studio's */
export type Board = "quote" | "story" | "prompt" | "ad" | "recruit";

/** an ad clip is a quote clip carrying its plan (owner, 2026-11-22), so it is told apart by the plan, not the product */
export const boardOf = (input: { product?: unknown; ad?: unknown }): Board =>
  typeof input.ad === "object" && input.ad !== null ? "ad"
    : input.product === "FREESTORY" ? "prompt" : input.product === "STORY" ? "story" : input.product === "RECRUIT" ? "recruit" : "quote";
