import { notFound, redirect } from "next/navigation";
import { gateRecruit, speakerOf } from "@/lib/recruit/gate";
import { incomeView } from "@/lib/recruit/income";
import { DEFAULT_LOOK } from "@/lib/recruit/looks";
import { currentFigures, readDeck } from "@/lib/recruit/store";
import { Presenter } from "../../ui/Presenter";

export default async function PresentPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await gateRecruit();
  if (!viewer) return null;
  const [deck, figures, speaker] = await Promise.all([readDeck(viewer.agentId, (await params).id), currentFigures(), speakerOf(viewer)]);
  if (!deck) notFound();
  // worked out with another year's figures: its own page says so and works it out again
  if (figures && figures.year !== deck.year) redirect(`/recruit/decks/${deck.id}`);
  return <Presenter deck={deck} speaker={speaker} first={figures ? incomeView(deck.income, figures) : null} look={DEFAULT_LOOK} />;
}
