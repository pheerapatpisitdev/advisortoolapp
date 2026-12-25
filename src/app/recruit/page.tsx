import { gateRecruit } from "@/lib/recruit/gate";
import { DEFAULT_LOOK } from "@/lib/recruit/looks";
import { screensOf } from "./looks";
import { deckLines } from "./deck-lines";
import { Frame } from "./ui/Frame";

export default async function RecruitHome() {
  const viewer = await gateRecruit();
  if (!viewer) return null;
  const { Home } = screensOf(DEFAULT_LOOK);
  return <Frame title="Advisor Recruit"><Home decks={await deckLines(viewer.agentId)} /></Frame>;
}
