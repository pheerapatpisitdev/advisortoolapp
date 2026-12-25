import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { recruitTest } from "@/lib/recruit/test-mode";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cleanCategory, openChanges, type Change, type ItemDraft, type LibraryItem } from "./item";

/** คลังข้อมูล's one table (supabase/migrations/20270103_web_library.sql), and the trial's file in place of it. */

/** the most the library holds: every one the AI may use is read with every question */
export const ITEMS_MAX = 200;
/** a website is looked at again once this long after the last look */
export const LOOK_AGAIN_MS = 7 * 86_400_000;

interface Row {
  id: string; title: string; category: number; points: string[]; url: string | null; use_recruit: boolean; use_ai: boolean;
  /** of the page as last looked at, so an unchanged page costs no AI */
  page_hash: string | null;
  changes: Change[];
  /** points the owner chose to keep though the website says otherwise: the weekly look leaves them be */
  settled: string[];
  read_at: string; checked_at: string;
}

const COLUMNS = "id, title, category, points, url, use_recruit, use_ai, page_hash, changes, settled, read_at, checked_at";
const table = () => supabaseAdmin().from("ins_web_library");
const failed = (what: string, e: { message: string }) => new Error(`${what}: ${e.message}`);

const toItem = (r: Row): LibraryItem => ({
  id: r.id, title: r.title, category: cleanCategory(r.category), points: r.points, url: r.url, recruit: r.use_recruit, ai: r.use_ai,
  changes: openChanges(r.points, r.changes), readAt: r.read_at,
});

/** an item with what only the server needs of it */
export interface KeptItem extends LibraryItem { pageHash: string | null; settled: string[] }
const toKept = (r: Row): KeptItem => ({ ...toItem(r), pageHash: r.page_hash, settled: Array.isArray(r.settled) ? r.settled : [] });

// ---- the trial's file ----
const trialFile = () => path.join(tmpdir(), "advisor-recruit-trial", "library.json");
const at = (day: number) => `2026-12-${day}T03:00:00.000Z`;
const example = (n: number, day: number, r: Partial<Row> & Pick<Row, "title" | "category" | "points">): Row => ({
  id: `00000000-0000-4000-8000-0000000000a${n}`, url: null, use_recruit: true, use_ai: false, page_hash: null, changes: [], settled: [], read_at: at(day), checked_at: at(day), ...r,
});
const EXAMPLES: Row[] = [
  example(1, 25, {
    title: "ขั้นตอนขอใบอนุญาตตัวแทน", category: 0, url: "https://license.example/steps",
    points: ["อบรมให้ครบตามหลักสูตรก่อนสมัครสอบ", "เตรียมบัตรประชาชนและรูปถ่ายวันสมัคร", "สอบผ่านแล้วจึงยื่นขอใบอนุญาต"],
    changes: [{ was: "เตรียมบัตรประชาชนและรูปถ่ายวันสมัคร", now: "เตรียมบัตรประชาชนตัวจริง ไม่ต้องใช้รูปถ่าย" }],
  }),
  example(2, 24, { title: "หลักสูตรอบรมตัวแทนใหม่ของทีม", category: 1, url: "https://team.example/course", points: ["เรียนพื้นฐานแบบประกันกับพี่เลี้ยง", "ฝึกคุยกับลูกค้าจากสถานการณ์จำลอง", "มีคนไปพบลูกค้าด้วยในช่วงแรก"] }),
  example(3, 22, { title: "เปลี่ยนจากงานประจำมาเป็นตัวแทน", category: 2, url: "https://blog.example/change", points: ["เริ่มทำควบคู่กับงานประจำก่อนได้", "จัดเวลาพบลูกค้าหลังเลิกงาน"] }),
  example(4, 20, { title: "เวลาทำการของสำนักงาน", category: 1, use_recruit: false, use_ai: true, points: ["เปิดวันจันทร์ถึงศุกร์", "นัดล่วงหน้าก่อนเข้ามาได้"] }),
];
async function trialRows(): Promise<Row[]> {
  try { return JSON.parse(await readFile(trialFile(), "utf8")) as Row[]; } catch { return EXAMPLES; }
}
async function keepTrial(rows: Row[]): Promise<void> {
  await mkdir(path.dirname(trialFile()), { recursive: true });
  await writeFile(trialFile(), JSON.stringify(rows));
}

/** the last read first */
export async function listItems(): Promise<LibraryItem[]> {
  if (recruitTest()) return (await trialRows()).sort((a, b) => b.read_at.localeCompare(a.read_at)).map(toItem);
  const { data, error } = await table().select(COLUMNS).order("read_at", { ascending: false }).limit(ITEMS_MAX);
  if (error) throw failed("อ่านคลังข้อมูลไม่ได้", error);
  return (data as Row[]).map(toItem);
}

const isId = (id: string) => /^[0-9a-f-]{36}$/.test(id);

export async function readItem(id: string): Promise<KeptItem | null> {
  if (!isId(id)) return null;
  if (recruitTest()) {
    const row = (await trialRows()).find((r) => r.id === id);
    return row ? toKept(row) : null;
  }
  const { data, error } = await table().select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw failed("อ่านคลังข้อมูลไม่ได้", error);
  return data ? toKept(data as Row) : null;
}

export async function addItem(draft: ItemDraft, from: { url: string; hash: string } | null): Promise<string> {
  const now = new Date().toISOString();
  const row: Row = {
    id: randomUUID(), title: draft.title, category: draft.category, points: draft.points, url: from?.url ?? null, use_recruit: draft.recruit, use_ai: draft.ai,
    page_hash: from?.hash ?? null, changes: [], settled: [], read_at: now, checked_at: now,
  };
  if (recruitTest()) {
    await keepTrial([...(await trialRows()), row]);
    return row.id;
  }
  const { error } = await table().insert(row);
  if (error) throw failed("เก็บเข้าคลังไม่สำเร็จ", error);
  return row.id;
}

export async function countItems(): Promise<number> {
  if (recruitTest()) return (await trialRows()).length;
  const { count, error } = await table().select("id", { count: "exact", head: true });
  if (error) throw failed("อ่านคลังข้อมูลไม่ได้", error);
  return count ?? 0;
}

type Patch = Partial<Omit<Row, "id">>;

export async function changeItem(id: string, patch: Patch): Promise<void> {
  if (recruitTest()) {
    await keepTrial((await trialRows()).map((r) => (r.id === id ? { ...r, ...patch } : r)));
    return;
  }
  const { error } = await table().update(patch).eq("id", id);
  if (error) throw failed("บันทึกไม่สำเร็จ", error);
}

export async function dropItem(id: string): Promise<void> {
  if (recruitTest()) {
    await keepTrial((await trialRows()).filter((r) => r.id !== id));
    return;
  }
  const { error } = await table().delete().eq("id", id);
  if (error) throw failed("ลบไม่สำเร็จ", error);
}

/** read off a website and not looked at for a week, the longest ago first */
export async function dueItems(now = Date.now(), most = 40): Promise<KeptItem[]> {
  const before = new Date(now - LOOK_AGAIN_MS).toISOString();
  const { data, error } = await table().select(COLUMNS).not("url", "is", null).lt("checked_at", before).order("checked_at", { ascending: true }).limit(most);
  if (error) throw failed("อ่านคลังข้อมูลไม่ได้", error);
  return (data as Row[]).map(toKept);
}

/** what Advisor Recruit may choose from: a title and its points, nothing else of the item */
export interface Pickable { id: string; title: string; points: string[] }

/** none when the library cannot be read: a presentation is still edited without it */
export async function itemsForRecruit(): Promise<Pickable[]> {
  try {
    return (await listItems()).filter((i) => i.recruit).map(({ id, title, points }) => ({ id, title, points }));
  } catch (e) {
    console.error("recruit cannot read the library:", e instanceof Error ? e.message : e);
    return [];
  }
}

/** what the AI answers agents and customers with, in the shape of the back office's notes; none when unreadable */
export async function notesForAi(): Promise<{ question: string; answer: string }[]> {
  try {
    const { data, error } = await table().select("title, points").eq("use_ai", true).order("read_at", { ascending: false }).limit(ITEMS_MAX);
    if (error) throw new Error(error.message);
    return ((data ?? []) as { title: string; points: string[] }[]).filter((r) => Array.isArray(r.points)).map((r) => ({ question: r.title, answer: r.points.join(" · ") }));
  } catch (e) {
    console.error("อ่านคลังข้อมูลสำหรับ AI ไม่สำเร็จ:", e instanceof Error ? e.message : e);
    return [];
  }
}
