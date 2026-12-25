"use client";
import { useEffect, useRef, useState } from "react";
import type { IncomeInput, IncomeView } from "@/lib/recruit/income";
import { calcIncome } from "../actions";

/**
 * The calculator behind every look: what is typed, and what the server made of it. `stale` is true from a
 * change until its own answer is in, and stays true when none comes, so a figure never stands under numbers
 * it was not worked out from.
 */
export function useIncome(first: IncomeView) {
  const [input, setInput] = useState<IncomeInput>(first.input);
  const [view, setView] = useState<IncomeView>(first);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const turn = useRef(0);
  const stale = JSON.stringify(view.input) !== JSON.stringify(input);

  useEffect(() => {
    if (!stale) return;
    const mine = ++turn.current;
    const wait = setTimeout(async () => {
      try {
        const next = await calcIncome(input);
        if (mine !== turn.current) return;
        if (next) setView(next);
        setFailed(!next);
      } catch {
        if (mine === turn.current) setFailed(true);
      }
    }, 120);
    return () => clearTimeout(wait);
  }, [input, stale, tries]);

  return {
    input, view, stale,
    failed: failed && stale,
    set: (patch: Partial<IncomeInput>) => { setFailed(false); setInput((i) => ({ ...i, ...patch })); },
    retry: () => { setFailed(false); setTries((t) => t + 1); },
  };
}

export type Income = ReturnType<typeof useIncome>;
