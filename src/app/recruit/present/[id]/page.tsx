import { notFound, redirect } from "next/navigation";
import { gateRecruit, speakerOf } from "@/lib/recruit/gate";
import { goalTable } from "@/lib/recruit/goals";
import { incomeView } from "@/lib/recruit/income";
import { DEFAULT_LOOK } from "@/lib/recruit/looks";
import { currentFigures, readDeck, readStory } from "@/lib/recruit/store";
import { Presenter } from "../../ui/Presenter";
import { TickedShow } from "../../ui/TickedShow";

export default async function PresentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string }> }) {
  const viewer = await gateRecruit();
  if (!viewer) return null;
  const [deck, figures, speaker] = await Promise.all([readDeck(viewer.agentId, (await params).id), currentFigures(), speakerOf(viewer)]);
  if (!deck) notFound();
  if (deck.brief) {
    const start = Number((await searchParams).p) || 1;
    return <TickedShow id={deck.id} brief={deck.brief} story={await readStory(viewer.agentId)} speaker={speaker} goals={figures && goalTable(deck.income, figures)} start={start - 1} />;
  }
  // worked out with another year's figures: its own page says so and works it out again
  if (figures && figures.year !== deck.year) redirect(`/recruit/decks/${deck.id}`);
  return <Presenter deck={deck} speaker={speaker} first={figures ? incomeView(deck.income, figures) : null} look={DEFAULT_LOOK} />;
}
