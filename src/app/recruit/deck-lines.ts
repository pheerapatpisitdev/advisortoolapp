import { visibleSlides } from "@/lib/recruit/deck";
import { currentFigures, listDecks } from "@/lib/recruit/store";
import type { DeckLine } from "./ui/DeckRows";

/** an agent's presentations as the lists show them; `old` when this year's figures are not the ones it was worked out with */
export async function deckLines(agentId: string): Promise<DeckLine[]> {
  const [decks, figures] = await Promise.all([listDecks(agentId), currentFigures()]);
  return decks.map((d) => ({ id: d.id, name: d.name, audience: d.audience, pages: visibleSlides(d).length, year: d.year, old: !!figures && figures.year !== d.year }));
}
