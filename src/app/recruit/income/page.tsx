import { gateRecruit } from "@/lib/recruit/gate";
import { DEFAULT_INPUT, incomeView } from "@/lib/recruit/income";
import { thaiYear } from "@/lib/recruit/figures";
import { DEFAULT_LOOK } from "@/lib/recruit/looks";
import { currentFigures, listDecks } from "@/lib/recruit/store";
import { screensOf } from "../looks";
import { Frame } from "../ui/Frame";
import { NoFigures } from "../ui/NoFigures";

export default async function IncomePage() {
  const viewer = await gateRecruit();
  if (!viewer) return null;
  const [figures, decks] = await Promise.all([currentFigures(), listDecks(viewer.agentId)]);
  const { IncomeTool } = screensOf(DEFAULT_LOOK);
  return (
    <Frame title="เครื่องคิดรายได้" back="/recruit">
      {figures ? <IncomeTool first={incomeView(DEFAULT_INPUT, figures)} decks={decks.map(({ id, name }) => ({ id, name }))} /> : <NoFigures year={thaiYear()} />}
    </Frame>
  );
}
