import { notFound } from "next/navigation";
import { deckClips } from "@/lib/recruit/clips";
import { gateRecruit } from "@/lib/recruit/gate";
import { readDeck } from "@/lib/recruit/store";
import { recruitTest } from "@/lib/recruit/test-mode";
import { ClipPage } from "../../../../ui/ClipPage";

export default async function OneClipPage({ params }: { params: Promise<{ id: string; clip: string }> }) {
  const viewer = await gateRecruit();
  if (!viewer) return null;
  const { id, clip } = await params;
  const deck = await readDeck(viewer.agentId, id);
  if (!deck?.brief) notFound();
  const found = (await deckClips(viewer.agentId, deck)).find((c) => c.id === clip);
  if (!found) notFound();
  return <ClipPage deckId={deck.id} brief={deck.brief} clip={found} trial={recruitTest()} />;
}
