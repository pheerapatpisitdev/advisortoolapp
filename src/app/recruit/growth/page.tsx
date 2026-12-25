import { gateRecruit } from "@/lib/recruit/gate";
import { thaiYear } from "@/lib/recruit/figures";
import { growthView } from "@/lib/recruit/growth";
import { currentFigures } from "@/lib/recruit/store";
import { Frame } from "../ui/Frame";
import { GrowthTool } from "../ui/GrowthTool";
import { NoFigures } from "../ui/NoFigures";

export default async function GrowthPage() {
  if (!(await gateRecruit())) return null;
  const figures = await currentFigures();
  return <Frame title="เส้นทางเติบโต" back="/recruit">{figures ? <GrowthTool first={growthView({}, figures)} /> : <NoFigures year={thaiYear()} />}</Frame>;
}
