"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Brief } from "@/lib/recruit/ticks";
import { makeTicked } from "../actions";
import { Quiz } from "./Quiz";

/** all the questions, then the presentation they made */
export function NewTicked() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const done = (b: Brief) => start(async () => {
    setError("");
    const made = await makeTicked(b).catch(() => ({ ok: false as const, error: "ทำพรีเซนต์ไม่สำเร็จ ลองอีกครั้ง" }));
    if (made.ok) router.replace(`/recruit/decks/${made.id}`);
    else setError(made.error);
  });
  return <Quiz start={{ nick: "", a: {} }} busy={busy} error={error} onDone={done} />;
}
