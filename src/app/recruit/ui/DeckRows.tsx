"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AUDIENCES, type Audience } from "@/lib/recruit/deck";
import { makeDeck } from "../actions";
import { Icon, type IconName } from "./icons";

export const AUDIENCE_ICON: Record<Audience, IconName> = { zero: "doc", salary: "briefcase", business: "store" };

export interface DeckLine { id: string; name: string; audience: Audience; pages: number; year: number; old: boolean }

export function DeckRows({ decks }: { decks: DeckLine[] }) {
  return (
    <div className="rc-list">
      {decks.map((d) => (
        <Link key={d.id} href={`/recruit/decks/${d.id}`} className="rc-row">
          <span className="rc-tile"><Icon name={AUDIENCE_ICON[d.audience]} /></span>
          <span><strong>{d.name}</strong><small>{d.pages} หน้า · {d.old ? <em>อัตราปี {d.year} ต้องคิดใหม่</em> : `อัตราปี ${d.year}`}</small></span>
          <Icon name="next" size={20} />
        </Link>
      ))}
    </div>
  );
}

/** the three ready-made ones: pressing one makes the agent's own copy and opens it */
export function StartRows() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const pick = (a: Audience) => start(async () => {
    const made = await makeDeck(a).catch(() => ({ ok: false as const, error: "ทำชุดใหม่ไม่สำเร็จ ลองอีกครั้ง" }));
    if (made.ok) router.push(`/recruit/decks/${made.id}`);
    else setError(made.error);
  });
  return (
    <div className="rc-list" aria-busy={busy}>
      {AUDIENCES.map((a) => (
        <button key={a.id} type="button" className="rc-row" disabled={busy} onClick={() => pick(a.id)}>
          <span className="rc-tile"><Icon name={AUDIENCE_ICON[a.id]} /></span>
          <span><strong>{a.label}</strong><small>{a.note}</small></span>
          <Icon name="next" size={20} />
        </button>
      ))}
      {error && <p className="rc-alert" role="alert"><Icon name="alert" size={20} />{error}</p>}
    </div>
  );
}
