import Link from "next/link";
import type { Audience } from "@/lib/recruit/deck";
import { Icon, type IconName } from "./icons";

const AUDIENCE_ICON: Record<Audience, IconName> = { zero: "doc", salary: "briefcase", business: "store" };

export interface DeckLine {
  id: string; name: string; audience: Audience; pages: number; year: number; old: boolean;
  /** a ticked presentation: what the person does, in place of the year its figures are of */
  job?: string;
}

export function DeckRows({ decks }: { decks: DeckLine[] }) {
  return (
    <div className="rc-list">
      {decks.map((d) => (
        <Link key={d.id} href={`/recruit/decks/${d.id}`} className="rc-row">
          <span className="rc-tile"><Icon name={d.job ? "users" : AUDIENCE_ICON[d.audience]} /></span>
          <span><strong>{d.name}</strong><small>{d.pages} หน้า · {d.job ?? (d.old ? <em>อัตราปี {d.year} ต้องคิดใหม่</em> : `อัตราปี ${d.year}`)}</small></span>
          <Icon name="next" size={20} />
        </Link>
      ))}
    </div>
  );
}
