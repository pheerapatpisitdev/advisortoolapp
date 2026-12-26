import { visibleSlides } from "@/lib/recruit/deck";
import { currentFigures, listDecks, readStory } from "@/lib/recruit/store";
import { hasStory, pagesOf, saidOf } from "@/lib/recruit/ticks";
import type { DeckLine } from "./ui/DeckRows";

/**
 * An agent's presentations as the lists show them; `old` when this year's figures are not the ones it was worked
 * out with. A ticked one is worked out afresh every time it is opened, so it is never old.
 */
export async function deckLines(agentId: string): Promise<DeckLine[]> {
  const [decks, figures, story] = await Promise.all([listDecks(agentId), currentFigures(), readStory(agentId)]);
  return decks.map((d) => ({
    id: d.id, name: d.name, audience: d.audience, year: d.year,
    ...(d.brief
      ? { pages: pagesOf(d.brief, { story: hasStory(story), money: !!figures }).length, old: false, job: saidOf(d.brief, "job") }
      : { pages: visibleSlides(d).length, old: !!figures && figures.year !== d.year }),
  }));
}
