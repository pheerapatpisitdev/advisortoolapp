/**
 * The chatbots' switches (/admin/bots, owner 2026-12-25): which bot answers, and what each may
 * answer from. Pure, so the page, the store and the tests read one definition.
 *
 * Only what is off is kept, with when it was switched off: the moment is what "once a person,
 * until the bot is on again" is counted from (src/lib/facebook/bot-off.ts).
 */

export type BotChannel = "facebook" | "line";

export const SOURCES = [
  { key: "notes", label: "คำตอบที่สอนและโน้ต" },
  { key: "standard", label: "คำตอบมาตรฐาน" },
  { key: "lifeprotect-qa", label: "ถามตอบ Life Protect+ ของบริษัท" },
  { key: "health", label: "ผลประโยชน์ประกันสุขภาพและเกณฑ์นอนโรงพยาบาล" },
  { key: "diseases", label: "รายชื่อโรคร้ายแรง" },
  { key: "hospitals", label: "โรงพยาบาลในเครือ" },
  { key: "handbook", label: "คู่มือ Quick Quote 2023" },
] as const;

export type SourceKey = (typeof SOURCES)[number]["key"];

/** what a channel never reads, so has no switch: the handbook is for agents only, and the LINE assistant has no hospital list */
const NEVER: Record<BotChannel, readonly SourceKey[]> = { facebook: ["handbook"], line: ["hospitals"] };

export const isSource = (key: unknown): key is SourceKey => SOURCES.some((s) => s.key === key);
export const isBotChannel = (c: unknown): c is BotChannel => c === "facebook" || c === "line";
export const readsSource = (channel: BotChannel, key: SourceKey): boolean => !NEVER[channel].includes(key);

/** where they are kept in ins_ai_settings.feature_switches, beside the tools' own */
export const BOTS_KEY = "bots";

export interface BotSwitches {
  /** when every Page's bot was switched off */
  facebookOff: string | null;
  /** Page id → when that Page's bot was switched off */
  pagesOff: Record<string, string>;
  /** set → when it was closed, per channel */
  sourcesOff: Record<BotChannel, Partial<Record<SourceKey, string>>>;
}

export const allOn = (): BotSwitches => ({ facebookOff: null, pagesOff: {}, sourcesOff: { facebook: {}, line: {} } });

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const time = (v: unknown): string | null => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);

/** as stored, anything unreadable being on */
export function botSwitchesOf(featureSwitches: unknown): BotSwitches {
  const row = obj(obj(featureSwitches)[BOTS_KEY]);
  const out = allOn();
  out.facebookOff = time(row.facebookOff);
  for (const [id, at] of Object.entries(obj(row.pagesOff))) {
    const t = time(at);
    if (t && /^\d+$/.test(id)) out.pagesOff[id] = t;
  }
  for (const channel of ["facebook", "line"] as const) {
    for (const [key, at] of Object.entries(obj(obj(row.sourcesOff)[channel]))) {
      const t = time(at);
      if (t && isSource(key) && readsSource(channel, key)) out.sourcesOff[channel][key] = t;
    }
  }
  return out;
}

/** since when this Page's bot has been off without a break; null while it answers */
export function pageOffSince(s: BotSwitches, pageId?: string): string | null {
  const off = [s.facebookOff, pageId ? s.pagesOff[pageId] : undefined].filter((t): t is string => Boolean(t));
  return off.sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
}

export const closedSources = (s: BotSwitches, channel: BotChannel): SourceKey[] => Object.keys(s.sourcesOff[channel]) as SourceKey[];

export type BotChange =
  | { what: "facebook"; on: boolean }
  | { what: "page"; pageId: string; on: boolean }
  | { what: "source"; channel: BotChannel; key: SourceKey; on: boolean };

/** One switch changed. Switching off what is off already keeps the first time. */
export function changed(s: BotSwitches, change: BotChange, now: string): BotSwitches {
  const next: BotSwitches = {
    facebookOff: s.facebookOff,
    pagesOff: { ...s.pagesOff },
    sourcesOff: { facebook: { ...s.sourcesOff.facebook }, line: { ...s.sourcesOff.line } },
  };
  if (change.what === "facebook") next.facebookOff = change.on ? null : s.facebookOff ?? now;
  else if (change.what === "page") {
    if (change.on) delete next.pagesOff[change.pageId];
    else next.pagesOff[change.pageId] ??= now;
  } else if (change.on) delete next.sourcesOff[change.channel][change.key];
  else next.sourcesOff[change.channel][change.key] ??= now;
  return next;
}

/** the line at the top of the page: `pageIds` are the Pages connected now, so one since removed is not counted */
export function statusLine(s: BotSwitches, lineOn: boolean, pageIds: string[]): string {
  const pages = pageIds.filter((id) => s.pagesOff[id]).length;
  const data = closedSources(s, "facebook").length + closedSources(s, "line").length;
  return [
    s.facebookOff ? "บอท Facebook ปิดทุกเพจ" : pages ? `บอท Facebook ปิด ${pages} เพจ` : "",
    lineOn ? "" : "บอท LINE ปิด",
    data ? `ปิดข้อมูลไว้ ${data} จุด` : "",
  ].filter(Boolean).join(" · ") || "บอทเปิดอยู่ทุกช่องทาง";
}
