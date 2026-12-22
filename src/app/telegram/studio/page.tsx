import type { Metadata } from "next";
import { StudioDashboard } from "./StudioDashboard";

export const metadata: Metadata = { title: "สถิติสตูดิโอ", robots: { index: false, follow: false } };

/** สถิติสตูดิโอ, opened from the owner's Telegram bot. The page holds no figure: /api/telegram/studio checks who opened it. */
export default function Page() {
  return <StudioDashboard />;
}
