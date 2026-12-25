import { notFound } from "next/navigation";
import { gateRecruit } from "@/lib/recruit/gate";
import { currentFigures, readDeck } from "@/lib/recruit/store";
import { itemsForRecruit } from "@/lib/web-library/store";
import { DeckEditor } from "../../ui/DeckEditor";
import { Frame } from "../../ui/Frame";

export default async function DeckPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await gateRecruit();
  if (!viewer) return null;
  const [deck, figures, library] = await Promise.all([readDeck(viewer.agentId, (await params).id), currentFigures(), itemsForRecruit()]);
  if (!deck) notFound();
  return <Frame title="จัดพรีเซนต์" back="/recruit/decks"><DeckEditor deck={deck} year={figures?.year ?? null} library={library} /></Frame>;
}
