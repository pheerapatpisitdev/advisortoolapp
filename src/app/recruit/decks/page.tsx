import Link from "next/link";
import { gateRecruit } from "@/lib/recruit/gate";
import { deckLines } from "../deck-lines";
import { DeckRows, StartRows } from "../ui/DeckRows";
import { Frame } from "../ui/Frame";

export default async function DecksPage() {
  const viewer = await gateRecruit();
  if (!viewer) return null;
  const decks = await deckLines(viewer.agentId);
  return (
    <Frame title="ชุดของฉัน" back="/recruit">
      <div className="rc-narrow">
        {decks.length ? <><DeckRows decks={decks} /><Link href="/recruit/new" className="rc-btn">ทำชุดใหม่</Link></> : <><h2 className="rc-hello">ยังไม่มีชุด เลือกหนึ่งแบบเพื่อเริ่ม</h2><StartRows /></>}
      </div>
    </Frame>
  );
}
