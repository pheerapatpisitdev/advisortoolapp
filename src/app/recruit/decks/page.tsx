import Link from "next/link";
import { gateRecruit } from "@/lib/recruit/gate";
import { deckLines } from "../deck-lines";
import { DeckRows } from "../ui/DeckRows";
import { Frame } from "../ui/Frame";

export default async function DecksPage() {
  const viewer = await gateRecruit();
  if (!viewer) return null;
  const decks = await deckLines(viewer.agentId);
  return (
    <Frame title="ชุดของฉัน" back="/recruit">
      <div className="rc-narrow">
        {decks.length ? <DeckRows decks={decks} /> : <h2 className="rc-hello">ยังไม่มีชุด</h2>}
        <Link href="/recruit/new" className={decks.length ? "rc-btn tk-more" : "rc-btn rc-btn-main"}>ทำพรีเซนต์ใหม่</Link>
      </div>
    </Frame>
  );
}
