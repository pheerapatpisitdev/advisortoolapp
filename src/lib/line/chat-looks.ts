/**
 * The colours of what the assistant sends into a LINE chat, in one place: ใบเสนอแบบสวย's three looks, drawn into a
 * fixed picture, and the quiet grey of its cards. Neither can read the stylesheet (tests/calc/palette.test.ts).
 */

/** the small words on a LINE card, on LINE's own white */
export const CARD_GREY = "#667085";

export type FancyLook = "emerald" | "night" | "cream";

export interface FancyStyle { label: string; file: string; ink: string; mute: string; figure: string; line: string; panel: string }
export const FANCY: Record<FancyLook, FancyStyle> = {
  emerald: { label: "มรกตทอง", file: "card/fancy-emerald.jpg", ink: "#F7F0DD", mute: "#C9D8C9", figure: "#F0CE86", line: "rgba(240,206,134,0.45)", panel: "rgba(0,30,24,0.55)" },
  night: { label: "คืนดาว", file: "card/fancy-night.jpg", ink: "#FFFFFF", mute: "#C4D0EE", figure: "#F5D28C", line: "rgba(245,210,140,0.45)", panel: "rgba(6,14,46,0.55)" },
  cream: { label: "ดอกไม้ครีม", file: "card/fancy-cream.jpg", ink: "#3D3227", mute: "#6E5D4C", figure: "#B4532F", line: "rgba(180,120,80,0.45)", panel: "rgba(255,255,255,0.7)" },
};
