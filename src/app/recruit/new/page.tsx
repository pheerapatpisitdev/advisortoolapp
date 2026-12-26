import { gateRecruit } from "@/lib/recruit/gate";
import { NewTicked } from "../ui/NewTicked";

export default async function NewDeckPage() {
  if (!(await gateRecruit())) return null;
  return <NewTicked />;
}
