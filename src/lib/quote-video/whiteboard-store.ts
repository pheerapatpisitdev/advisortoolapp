import { supabaseAdmin } from "@/lib/supabase/admin";
import type { ArtKind } from "./whiteboard-library";
import type { Stroke } from "./whiteboard-trace";
import type { WbArt } from "./whiteboard";

/**
 * คลังรูปไวท์บอร์ด as kept (supabase/migrations/20261229_whiteboard_library.sql): the rows of ins_wb_art and their
 * pictures in the quote-video bucket under wb-library/. /admin/whiteboard writes them; a clip reads the enabled ones
 * when it is made and hands the renderer each picture it draws with a signed link. Server only.
 */

const TABLE = "ins_wb_art";
const BUCKET = "quote-video";
export const ART_DIR = "wb-library";
/** long enough for a clip queued behind others and rendered, then drawn again from the shelf */
const LINK_SECONDS = 60 * 60 * 24 * 7;

export interface ArtRow {
  id: string;
  kind: ArtKind;
  label_th: string;
  fits: string[];
  plans: string[];
  tags: string[];
  path: string;
  w: number;
  h: number;
  source: "ai" | "upload" | "built-in";
  prompt: string | null;
  enabled: boolean;
  updated_at: string;
}
const COLS = "id, kind, label_th, fits, plans, tags, path, w, h, source, prompt, enabled, updated_at";

/** every picture, newest first; strokes are left out, a list does not need them */
export async function listArt(): Promise<ArtRow[]> {
  const { data, error } = await supabaseAdmin().from(TABLE).select(COLS).order("updated_at", { ascending: false });
  if (error) throw new Error(`อ่านคลังรูปไม่สำเร็จ: ${error.message}`);
  return (data ?? []) as ArtRow[];
}

/** a picture's own link for the page or the renderer */
export async function artLinks(paths: string[], seconds = LINK_SECONDS): Promise<Map<string, string>> {
  if (!paths.length) return new Map();
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).createSignedUrls(paths, seconds);
  if (error) throw new Error(`ทำลิงก์รูปไม่สำเร็จ: ${error.message}`);
  return new Map((data ?? []).flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl] as [string, string]] : [])));
}

export interface NewArt {
  id: string; kind: ArtKind; label_th: string; fits: string[]; plans: string[]; tags: string[];
  w: number; h: number; strokes: Stroke[]; source: ArtRow["source"]; prompt?: string | null;
}

/** a picture and its strokes, the picture first: a row never points at a file that is not there */
export async function saveArt(art: NewArt, png: Buffer): Promise<void> {
  const path = `${ART_DIR}/${art.id}.png`;
  const up = await supabaseAdmin().storage.from(BUCKET).upload(path, png, { contentType: "image/png", upsert: true });
  if (up.error) throw new Error(`อัปโหลดรูปไม่สำเร็จ: ${up.error.message}`);
  // the renderer fetches the strokes by link, so a clip's props carry links and not every stroke; text/plain: the
  // bucket takes no application/json
  const js = await supabaseAdmin().storage.from(BUCKET).upload(strokesPath(art.id), JSON.stringify({ w: art.w, h: art.h, strokes: art.strokes }), { contentType: "text/plain", upsert: true });
  if (js.error) throw new Error(`อัปโหลดเส้นปากกาไม่สำเร็จ: ${js.error.message}`);
  const { error } = await supabaseAdmin().from(TABLE).upsert({ ...art, prompt: art.prompt ?? null, path, enabled: true, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) throw new Error(`บันทึกรูปลงคลังไม่สำเร็จ: ${error.message}`);
}

/** the owner's groups and what a picture tells, changed on the page */
export async function updateArt(id: string, patch: Partial<Pick<ArtRow, "label_th" | "fits" | "plans" | "tags" | "enabled">>): Promise<void> {
  const { error } = await supabaseAdmin().from(TABLE).update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(`แก้รูปในคลังไม่สำเร็จ: ${error.message}`);
}

/** ลบ: the row and its file; a clip already made keeps its own copy of what it drew */
export async function deleteArt(id: string): Promise<void> {
  const { data, error } = await supabaseAdmin().from(TABLE).select("path").eq("id", id).maybeSingle();
  if (error) throw new Error(`อ่านรูปที่จะลบไม่สำเร็จ: ${error.message}`);
  const del = await supabaseAdmin().from(TABLE).delete().eq("id", id);
  if (del.error) throw new Error(`ลบรูปไม่สำเร็จ: ${del.error.message}`);
  if (data?.path) await supabaseAdmin().storage.from(BUCKET).remove([data.path as string, strokesPath(id)]);
}

const strokesPath = (id: string) => `${ART_DIR}/${id}.json`;

/** the enabled pictures a clip may draw, each with a link to it and to its strokes the renderer can open */
export async function clipLibrary(): Promise<WbArt[]> {
  const { data, error } = await supabaseAdmin().from(TABLE).select("id, kind, fits, plans, w, h, path").eq("enabled", true);
  if (error) throw new Error(`อ่านคลังรูปไม่สำเร็จ: ${error.message}`);
  const rows = (data ?? []) as (Omit<WbArt, "url" | "strokesUrl"> & { path: string })[];
  const links = await artLinks(rows.flatMap((r) => [r.path, strokesPath(r.id)]));
  return rows.flatMap(({ path, ...r }) => {
    const url = links.get(path), strokesUrl = links.get(strokesPath(r.id));
    return url && strokesUrl ? [{ ...r, url, strokesUrl }] : [];
  });
}
