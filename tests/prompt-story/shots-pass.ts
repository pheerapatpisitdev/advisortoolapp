import { checkShots } from "@/lib/prompt-story/check";

/** the brief both writer tests use ("ครอบครัวอายุ 40 ค่าห้อง 5000") allows 40 and 5000: do these shots pass checkShots? */
export const shotsPass = (shots: unknown, allowed = new Set([40, 5000])) => { const r = checkShots(shots, allowed, allowed); return !(r.length && typeof r[0] === "string"); };
