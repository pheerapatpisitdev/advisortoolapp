import { providerKey } from "@/lib/ai/client";
import { ClosedNotice, LockedPage } from "@/components/ClosedNotice";
import { closedFor } from "@/lib/switches/store";
import { can } from "@/lib/auth/access";
import { myPages } from "@/lib/auth/pages";
import { gatePage } from "@/lib/auth/viewer";
import { mayPromptStory, PROMPT_STORY_CLOSED } from "@/lib/prompt-story/access";
import Link from "next/link";
import { ELEVEN_VOICES, ELEVENLABS } from "@/lib/voice/elevenlabs";
import { paxaOffer } from "@/lib/quote-video/speak";
import { walletPrices } from "@/lib/wallet/store";
import { myCost, myVideos, voiceQuota } from "../quote-video/actions";
import { PromptStoryBoard } from "./PromptStoryBoard";
import { ToolLogo } from "@/components/shell/ToolLogo";
import { promptStartFrom } from "@/lib/scene-library/links";
import { sharedUploads } from "@/lib/scene-library/uploads";

export const dynamic = "force-dynamic";
// a clip is drawn after the request is answered (after()), inside this page's time
export const maxDuration = 300;

export const metadata = {
  title: "คลิปตามโจทย์ | AdvisorTool",
  description: "พิมพ์โจทย์เอง AI เขียนบท แก้บทได้ แล้วทำเป็นคลิปพร้อมรูปและเสียง",
};

/**
 * คลิปตามโจทย์ (owner, 2026-10-16, mockup https://claude.ai/artifact/4SfQNZjNuNR86jKo83D4Bn):
 * every agent's and every สมาชิกทั่วไป's with a live pass, as คลิปเล่าเรื่อง is. The owner's alone
 * 2026-10-17 to 2026-11-18 (mockup https://claude.ai/artifact/LcRWfmRo4opwx7mymfd7fM); open to all
 * again since (owner chose ก, mockup https://claude.ai/artifact/NpbKD2nHykvZXRH5dYMbWP).
 */
export default async function PromptStoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await gatePage("/studio/prompt-story");
  if (!mayPromptStory(viewer)) {
    return (
      <div className="max-w-6xl">
        <h1 className="flex items-center gap-2.5 text-xl font-semibold"><ToolLogo id="pc" size="lg" />คลิปตามโจทย์</h1>
        <p className="mt-3 max-w-md rounded-xl border border-[var(--ct-hair)] bg-[var(--ct-panel)] p-5 text-sm">
          {PROMPT_STORY_CLOSED} ทำคลิปได้ที่ <Link href="/studio/quote-video">วิดีโอนำเสนอ</Link>
        </p>
      </div>
    );
  }
  // switched off by the Super Admin: locked, nothing of the tool shown (owner, 2026-10-17)
  const locked = await closedFor(viewer, "prompt-story");
  if (locked) return <LockedPage feature="prompt-story" message={locked} />;
  // putting a clip on a Page's calendar is the owner's alone, as for the other clips
  const pages = can(viewer, "owner") ? (await myPages().catch(() => [])).map((p) => ({ id: p.pageId, name: p.pageName })) : [];
  const keyed = Boolean(await providerKey(ELEVENLABS).catch(() => null));
  const eleven = keyed ? ELEVEN_VOICES : [];
  // Paxa's voices, and whether it reads first (owner, 2026-12-20)
  const paxa = await paxaOffer();
  // คลังแอนิเมชัน's approved parts and styles, for a scene's ภาพจากคลัง and the ภาพสไตล์ (spec
  // 2026-11-14-library-uploads), from one read beside the others; none of either when unreadable
  const [cost, prices, quota, shared] = await Promise.all([
    myCost(),
    walletPrices(),
    voiceQuota(),
    sharedUploads().catch((e) => {
      console.error("library uploads not read:", e);
      return [];
    }),
  ]);
  // คลังแอนิเมชัน's "ใช้แบบนี้": the format and style the link asked for (spec 2026-11-14)
  const start = promptStartFrom(await searchParams);
  const ofKind = (kind: "part" | "style") => shared.filter((r) => r.kind === kind).map((r) => ({ id: r.id, name: r.name }));
  const assets = ofKind("part");
  const styles = ofKind("style");
  // ?ref= only when it names one of the approved styles; anything else is ignored
  const startRef = styles.some((s) => s.id === start.ref) ? start.ref : undefined;
  const initial = await myVideos("prompt").catch((e) => {
    console.error("prompt story videos not read:", e);
    return null;
  });
  return (
    <div className="max-w-6xl">
      <h1 className="flex items-center gap-2.5 text-xl font-semibold"><ToolLogo id="pc" size="lg" />คลิปตามโจทย์</h1>
      <p className="mt-1 max-w-[70ch] text-sm text-[var(--ct-mute)]">
        พิมพ์โจทย์ของลูกค้าเอง AI เขียนบทให้ฟรี แก้ได้ทุกช่อง แล้วค่อยสร้างเป็นคลิปพร้อมรูป เสียง และการ์ดตัวแทนท้ายคลิป
      </p>
      <ClosedNotice viewer={viewer} feature="prompt-story" />
      <PromptStoryBoard initial={initial} cost={cost} prices={prices} quota={quota} pages={pages} eleven={eleven} paxa={paxa} start={start} assets={assets} startAsset={start.asset} styles={styles} startRef={startRef} />
    </div>
  );
}
