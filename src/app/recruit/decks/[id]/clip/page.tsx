import { notFound } from "next/navigation";
import { gateRecruit } from "@/lib/recruit/gate";
import { readDeck, readStory } from "@/lib/recruit/store";
import { ClipMaker } from "../../../ui/ClipMaker";

export default async function MakeClipPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await gateRecruit();
  if (!viewer) return null;
  const [deck, story] = await Promise.all([readDeck(viewer.agentId, (await params).id), readStory(viewer.agentId)]);
  if (!deck?.brief) notFound();
  return <ClipMaker id={deck.id} brief={deck.brief} story={story} />;
}
