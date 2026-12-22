import { chat } from "@/lib/ai/client";
import { parseJsonReply } from "@/lib/ai/json-reply";
import { fallbackLines, type VideoBrief, type WrittenLines } from "./brief";
import { MIDS, type Mid } from "./life-stage";
import type { QuoteVideoFacts, SceneScript } from "./script";
import { factLines } from "./writer";

/**
 * The written lines checked against the plan before a clip is voiced (owner, 2026-12-18: "เหมือนบทพูดจะไม่ตรงกับแบบประกันที่
 * เลือกนะครับ ... ผมให้ทำแบบประกันไลฟ์โปรเทค แต่มีบทพูดว่าคุ้มครองเกี่ยวกับการเจ็บป่วยด้วย ... ลองสร้างเอเจนต์มาสำรวจตรวจสอบความ
 * ถูกต้องอีกครั้ง ก่อนสร้างวิดีโอ").
 *
 * Two checks, in turn: fixed rules (a kind of cover the plan's own facts never name, such as illness for a life plan),
 * then a small model reading every line of the clip against the plan's facts. A written line either flags is told
 * with its fixed line instead (brief.ts fallbackLines), which says only what the plan says. The plan's own fixed
 * scenes are read too, and what is caught there is reported, as those lines are the code's and are fixed there.
 */

export const CHECK_TASK = "quote-video-fact-check";
const TIMEOUT_MS = 20_000;

/** kinds of cover a line can claim: a plan whose own facts never name one does not say it */
/** `known`: what in the plan's facts lets the topic be said, when not the same words */
const TOPICS: { name: string; re: RegExp; known?: RegExp }[] = [
  // an accident plan pays medical bills for injuries only, so illness is its own kind
  { name: "การเจ็บป่วย", re: /ป่วย|โรค|หมอบอก|มะเร็ง/ },
  // a lump sum for a critical illness is money to be treated with, so a plan naming illness may say so
  { name: "ค่ารักษา", re: /รักษาตัว|ค่ารักษา|โรงพยาบาล|ผ่าตัด/, known: /รักษา|โรงพยาบาล|ผ่าตัด|โรค/ },
  { name: "อุบัติเหตุ", re: /อุบัติเหตุ/ },
  { name: "ทุพพลภาพ", re: /ทุพพลภาพ|พิการ/ },
  { name: "ภาษี", re: /ภาษี/ },
  { name: "บำนาญ", re: /บำนาญ/ },
  // a plan whose value passes what was saved says so as "ขอเงินก้อนคืนได้" (writer.ts factLines)
  { name: "เงินคืน", re: /เงินคืน|ขอคืน|รับคืน/, known: /เงินคืน|ขอคืน|รับคืน|เงินก้อนคืน/ },
];

/** everything the plan's own data says, as one text the rules look in */
function known(f: QuoteVideoFacts): string {
  return [...factLines(f), ...f.cover.map((r) => r.label), ...(f.benefits ?? []).map((b) => b.label), ...(f.includes ?? [])].join(" ");
}

/** why a line claims a kind of cover this plan does not have, or null */
export function unsupported(text: string, f: QuoteVideoFacts, facts = known(f)): string | null {
  for (const t of TOPICS) if (t.re.test(text) && !(t.known ?? t.re).test(facts)) return `แผนนี้ไม่มีเรื่อง${t.name}`;
  return null;
}

/** a line the check reads: the written ones can be replaced, the plan's fixed scenes only reported */
interface Line { id: string; text: string; field?: Group }
type Group = "hook" | "story" | "close" | "loopClose" | `why.${Mid}`;

export interface Caught { id: string; text: string; why: string; fixed: boolean }
export interface Checked { lines: WrittenLines; caught: Caught[]; ran: boolean; model?: string }

function prompt(f: QuoteVideoFacts, lines: Line[]): string {
  return [
    "คุณเป็นผู้ตรวจความถูกต้องของบทคลิปนำเสนอประกันก่อนสร้างวิดีโอ",
    "",
    "ข้อมูลของแผนนี้ (ความจริงทั้งหมดที่มี สิ่งที่ไม่อยู่ในนี้ถือว่าแผนนี้ไม่มี):",
    ...factLines(f).map((l) => `- ${l}`),
    "",
    "บทในคลิป (id: ข้อความ):",
    ...lines.map((l) => `${l.id}: ${l.text}`),
    "",
    "หาบรรทัดที่บอกความคุ้มครอง สิทธิ์ เงื่อนไข หรือตัวเลข ที่ข้อมูลของแผนไม่ได้บอก หรือขัดกับข้อมูลของแผน",
    "เช่น แผนประกันชีวิตแต่พูดว่าคุ้มครองการเจ็บป่วยหรือจ่ายค่ารักษา, แผนไม่มีเงินคืนแต่พูดถึงเงินคืน, พูดว่าลดหย่อนภาษีได้ทั้งที่ข้อมูลไม่ได้บอก",
    "ไม่ต้องจับเรื่องสำนวน อารมณ์ หรือภาพชีวิตของลูกค้าที่ไม่ได้อ้างว่าแผนจ่ายหรือคุ้มครองอะไร",
    "",
    'ตอบเป็น JSON object เดียว: {"bad": [{"id": "...", "why": "เหตุผลสั้นๆ"}]} ถ้าไม่มีบรรทัดผิด ให้ "bad": []',
  ].join("\n");
}

/**
 * The clip's written lines with every one the checks catch put back to its fixed line. `script` is the clip as it
 * would be told with these lines; `brief` and `seed` are the ones the lines were written to, for the fixed lines.
 */
export async function checkWritten(f: QuoteVideoFacts, w: WrittenLines, script: SceneScript[], brief: VideoBrief | undefined, seed = 0): Promise<Checked> {
  const facts = known(f);
  const lines: Line[] = [
    { id: "hook", text: w.hook, field: "hook" },
    ...w.headline.map((h, i) => ({ id: `headline${i}`, text: h, field: "hook" as Group })),
    ...(w.story ? [{ id: "story", text: w.story, field: "story" as Group }] : []),
    ...(w.points ?? []).map((p, i) => ({ id: `point${i}`, text: p, field: "story" as Group })),
    ...(w.close ? [{ id: "close", text: w.close, field: "close" as Group }] : []),
    ...(w.loopClose ? [{ id: "loopClose", text: w.loopClose, field: "loopClose" as Group }] : []),
    // a staged plan's reason before each scene's figures (life-stage.ts): written, so it can be put back
    ...MIDS.flatMap((k) => (w.why?.[k] && script.some((s) => s.key === k) ? [{ id: `why:${k}`, text: w.why[k]!, field: `why.${k}` as Group }] : [])),
    // the plan's own scenes, read for what the clip says as a whole (less the reason read above)
    ...script.filter((s) => s.key !== "lead" && s.key !== "story" && s.key !== "contact").map((s) => {
      const said = w.why?.[s.key as Mid];
      return { id: `scene:${s.key}`, text: said && s.voice.startsWith(said) ? s.voice.slice(said.length).trim() : s.voice };
    }),
  ];
  const caught = new Map<string, Caught>();
  for (const l of lines) {
    const why = l.field ? unsupported(l.text, f, facts) : null;
    if (why) caught.set(l.id, { id: l.id, text: l.text, why, fixed: true });
  }
  let ran = false;
  let model: string | undefined;
  try {
    const r = await chat({ tier: "small", task: CHECK_TASK, json: true, maxTokens: 700, timeoutMs: TIMEOUT_MS, messages: [{ role: "user", content: prompt(f, lines) }] });
    ran = true;
    model = r.model;
    const j = parseJsonReply<{ bad?: { id?: unknown; why?: unknown }[] }>(r.text);
    for (const b of Array.isArray(j?.bad) ? j!.bad : []) {
      const l = lines.find((x) => x.id === b.id);
      if (!l || caught.has(l.id)) continue;
      caught.set(l.id, { id: l.id, text: l.text, why: typeof b.why === "string" ? b.why.slice(0, 160) : "ไม่ตรงกับข้อมูลแผน", fixed: Boolean(l.field) });
    }
  } catch (e) {
    console.error("quote video lines not checked by the model:", e instanceof Error ? e.message : "unknown error");
  }
  const bad = new Set([...caught.keys()].map((id) => lines.find((l) => l.id === id)?.field).filter((g): g is Group => Boolean(g)));
  if (!bad.size) return { lines: w, caught: [...caught.values()], ran, ...(model ? { model } : {}) };
  // the fixed lines of the story as it was planned: its technique and, for a staged plan, its reason
  const fixed = fallbackLines(f, { ...(brief ?? { hook: w.kind }), hook: w.kind, ...(w.reason ? { story: w.reason } : {}) }, seed);
  const why = { ...w.why };
  for (const k of MIDS) if (bad.has(`why.${k}`)) { if (fixed.why?.[k]) why[k] = fixed.why[k]; else delete why[k]; }
  const out: WrittenLines = {
    ...w,
    ...(w.why ? { why } : {}),
    // the hook and its headline go together, so the screen says what the voice does
    ...(bad.has("hook") ? { hook: fixed.hook, headline: fixed.headline, kind: fixed.kind } : {}),
    ...(bad.has("story") ? { story: fixed.story, points: fixed.points } : {}),
    ...(bad.has("close") ? { close: fixed.close } : {}),
    ...(bad.has("loopClose") ? { loopClose: fixed.loopClose } : {}),
  };
  return { lines: out, caught: [...caught.values()], ran, ...(model ? { model } : {}) };
}
