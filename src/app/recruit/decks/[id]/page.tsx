import { notFound } from "next/navigation";
import { deckClips } from "@/lib/recruit/clips";
import { gateRecruit } from "@/lib/recruit/gate";
import { currentFigures, readDeck, readStory } from "@/lib/recruit/store";
import { itemsForRecruit } from "@/lib/web-library/store";
import { DeckEditor } from "../../ui/DeckEditor";
import { Frame } from "../../ui/Frame";
import { TickedDeck } from "../../ui/TickedDeck";

export default async function DeckPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await gateRecruit();
  if (!viewer) return null;
  const [deck, figures] = await Promise.all([readDeck(viewer.agentId, (await params).id), currentFigures()]);
  if (!deck) notFound();
  if (deck.brief) {
    // the clips not read, the presentation still opens
    const [story, clips] = await Promise.all([readStory(viewer.agentId), deckClips(viewer.agentId, deck).catch((e: unknown) => { console.error("recruit clips unreadable:", e instanceof Error ? e.message : e); return []; })]);
    return <TickedDeck id={deck.id} brief={deck.brief} story={story} clips={clips} money={!!figures} />;
  }
  const library = await itemsForRecruit();
  return <Frame title="จัดพรีเซนต์" back="/recruit/decks"><DeckEditor deck={deck} year={figures?.year ?? null} library={library} /></Frame>;
}
