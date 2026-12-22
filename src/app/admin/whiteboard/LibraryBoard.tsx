"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { SHAPE_TH } from "@/lib/quote-video/whiteboard-library";
import { trace, type Traced } from "@/lib/quote-video/whiteboard-trace";
import type { ArtRow } from "@/lib/quote-video/whiteboard-store";
import { Card, Empty } from "../ui";
import { addArt, drawArt, editArt, removeArt, type ArtForm, type ArtResult } from "./actions";

type Row = ArtRow & { url: string };

const btn = "rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50";
const input = "w-full rounded-lg border px-3 py-2 text-sm";
const SHAPES = Object.entries(SHAPE_TH) as [string, string][];
/** the AI's picture costs about this on the lane รูปภาพ (gpt-image medium, 2026-12-21); the real cost shows after */
const DRAW_PRICE = "ราว ฿0.43 ต่อรูป";
const MAX = 1024;

/** a picture as the library keeps it: grey, near-white made white, cut to its ink, at most 1024 px; and its pen strokes */
async function prepare(src: string): Promise<{ png: string; traced: Traced }> {
  const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("เปิดรูปไม่ได้")); i.src = src; });
  const k = Math.min(1, MAX / Math.max(img.width, img.height));
  const W = Math.round(img.width * k), H = Math.round(img.height * k);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H);
  const grey = new Uint8Array(W * H);
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let i = 0; i < W * H; i++) {
    let v = Math.round((d.data[i * 4] + d.data[i * 4 + 1] + d.data[i * 4 + 2]) / 3);
    if (v > 205) v = 255;
    grey[i] = v;
    if (v < 245) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 <= x0 || y1 <= y0) throw new Error("ไม่เห็นเส้นในรูป");
  const pad = 12, cx = Math.max(0, x0 - pad), cy = Math.max(0, y0 - pad), cw = Math.min(W, x1 + pad) - cx, ch = Math.min(H, y1 + pad) - cy;
  const out = document.createElement("canvas"); out.width = cw; out.height = ch;
  const og = out.getContext("2d")!; const od = og.createImageData(cw, ch); const cut = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const v = grey[(y + cy) * W + x + cx], j = y * cw + x;
    cut[j] = v; od.data[j * 4] = od.data[j * 4 + 1] = od.data[j * 4 + 2] = v; od.data[j * 4 + 3] = 255;
  }
  og.putImageData(od, 0, 0);
  return { png: out.toDataURL("image/png"), traced: trace(cut, cw, ch) };
}

const fileUrl = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error("อ่านไฟล์ไม่ได้")); r.readAsDataURL(f); });

function AddPanel() {
  const router = useRouter();
  const [mode, setMode] = useState<"upload" | "ai">("upload");
  const [form, setForm] = useState<ArtForm>({ label: "", kind: "person", fits: "", plans: "", tags: "" });
  const [ask, setAsk] = useState("");
  const [ready, setReady] = useState<{ png: string; traced: Traced; prompt?: string; cost?: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (k: keyof ArtForm) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  async function run<T>(work: () => Promise<T>) {
    setBusy(true); setMsg(null);
    try { return await work(); } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "ทำไม่สำเร็จ" }); } finally { setBusy(false); }
  }
  const onFile = (f?: File) => f && run(async () => { setReady(await prepare(await fileUrl(f))); });
  const onDraw = () => run(async () => {
    const res = await drawArt(ask);
    if (!res.ok) throw new Error(res.error);
    setReady({ ...(await prepare(res.value!.png)), prompt: ask, cost: res.value!.costThb });
  });
  const onSave = () => ready && run(async () => {
    const res: ArtResult = await addArt(form, ready.png, ready.traced, mode, ready.prompt);
    if (!res.ok) throw new Error(res.error);
    setReady(null); setAsk(""); setForm({ ...form, label: "" });
    setMsg({ ok: true, text: "เพิ่มเข้าคลังแล้ว คลิปใหม่ใช้ได้ทันที" });
    router.refresh();
  });
  const toggleFit = (k: string) => {
    const now = new Set(form.fits.split(",").map((s) => s.trim()).filter(Boolean));
    if (now.has(k)) now.delete(k); else now.add(k);
    setForm({ ...form, fits: [...now].join(",") });
  };

  return (
    <Card title="เพิ่มรูปเข้าคลัง" hint="รูปลายเส้นสีดำบนพื้นขาวได้ผลดีที่สุด ระบบหาเส้นปากกาให้เองก่อนบันทึก">
      <div className="mb-3 flex gap-2">
        {(["upload", "ai"] as const).map((m) => (
          <button key={m} type="button" className={`${btn} border ${mode === m ? "bg-[var(--bot-navy)] text-white" : ""}`} onClick={() => { setMode(m); setReady(null); }}>
            {m === "upload" ? "⬆️ อัปโหลดรูปเอง" : "✏️ สั่ง AI วาด"}
          </button>
        ))}
      </div>
      {mode === "upload" ? (
        <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => onFile(e.target.files?.[0])} />
      ) : (
        <div className="space-y-2">
          <textarea className={input} rows={2} placeholder="เช่น ผู้หญิงวัยทำงานถือกระปุกออมสิน ยิ้ม" value={ask} onChange={(e) => setAsk(e.target.value)} />
          <button type="button" className={`${btn} border`} disabled={busy || !ask.trim()} onClick={onDraw}>{busy ? "กำลังวาด…" : `วาดรูปนี้ (${DRAW_PRICE})`}</button>
        </div>
      )}
      {ready && (
        <div className="mt-4 grid gap-4 sm:grid-cols-[160px_1fr]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ready.png} alt="" className="max-h-64 rounded-lg border bg-white object-contain" />
          <div className="space-y-2">
            <p className="text-xs opacity-70">หาเส้นปากกาได้ {ready.traced.strokes.length} เส้น{ready.cost !== undefined ? ` · ค่าวาด ฿${ready.cost.toFixed(2)}` : ""}</p>
            <input className={input} placeholder="ชื่อรูป เช่น คนถือกระปุกออมสิน" value={form.label} onChange={set("label")} />
            <select className={input} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as ArtForm["kind"] })}>
              <option value="person">🧍 รูปคน (เล่าฉากได้เอง)</option>
              <option value="prop">💰 สิ่งของ (วางข้างรูปคน)</option>
            </select>
            <input className={input} placeholder="หมวด คั่นด้วยจุลภาค เช่น บำนาญ, ออมเงิน" value={form.tags} onChange={set("tags")} />
            <input className={input} placeholder="แบบประกันที่เหมาะ (เว้นว่าง = ทุกแบบ) เช่น PENSION, ISHIELD" value={form.plans} onChange={set("plans")} />
            <p className="text-xs font-semibold">ใช้กับฉาก</p>
            <div className="flex flex-wrap gap-1">
              {SHAPES.map(([k, th]) => {
                const on = form.fits.split(",").map((s) => s.trim()).includes(k);
                return <button key={k} type="button" onClick={() => toggleFit(k)} className={`rounded-full border px-2 py-0.5 text-xs ${on ? "bg-[var(--bot-navy)] text-white" : ""}`}>{th}</button>;
              })}
            </div>
            <button type="button" className={`${btn} bg-[var(--bot-navy)] text-white`} disabled={busy || !form.label.trim()} onClick={onSave}>บันทึกเข้าคลัง</button>
          </div>
        </div>
      )}
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-[var(--bot-ok)]" : "text-[var(--bot-red-ink)]"}`}>{msg.text}</p>}
    </Card>
  );
}

function ArtCard({ row }: { row: Row }) {
  const router = useRouter();
  const [tags, setTags] = useState(row.tags.join(", "));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function run(work: () => Promise<ArtResult>) {
    setBusy(true); setErr("");
    const res = await work().catch((): ArtResult => ({ ok: false, error: "ติดต่อเซิร์ฟเวอร์ไม่ได้" }));
    setBusy(false);
    if (!res.ok) return setErr(res.error);
    router.refresh();
  }
  return (
    <div className={`rounded-xl border bg-white p-3 ${row.enabled ? "" : "opacity-50"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {row.url ? <img src={row.url} alt={row.label_th} className="mx-auto h-40 object-contain" /> : <div className="h-40" />}
      <p className="mt-2 text-sm font-semibold">{row.kind === "person" ? "🧍" : "💰"} {row.label_th}</p>
      <p className="text-xs opacity-70">{row.fits.map((f) => SHAPE_TH[f as keyof typeof SHAPE_TH] ?? f).join(" · ") || "ยังไม่ระบุฉาก"}</p>
      <input className={`${input} mt-2`} value={tags} onChange={(e) => setTags(e.target.value)} onBlur={() => tags !== row.tags.join(", ") && run(() => editArt(row.id, { tags }))} placeholder="หมวด" />
      <div className="mt-2 flex gap-2">
        <button type="button" className={`${btn} border px-2 py-1 text-xs`} disabled={busy} onClick={() => run(() => editArt(row.id, { enabled: !row.enabled }))}>{row.enabled ? "⏸ ปิดใช้" : "▶️ เปิดใช้"}</button>
        <button type="button" className={`${btn} border border-[var(--bot-red-soft)] px-2 py-1 text-xs text-[var(--bot-red-ink)]`} disabled={busy} onClick={() => confirm(`ลบ "${row.label_th}" ออกจากคลัง? ลบแล้วเอากลับไม่ได้`) && run(() => removeArt(row.id))}>🗑 ลบ</button>
      </div>
      {err && <p className="mt-1 text-xs text-[var(--bot-red-ink)]">{err}</p>}
    </div>
  );
}

export function LibraryBoard({ rows }: { rows: Row[] }) {
  const [tag, setTag] = useState("ทั้งหมด");
  const [kind, setKind] = useState<"all" | "person" | "prop">("all");
  const tags = useMemo(() => ["ทั้งหมด", ...[...new Set(rows.flatMap((r) => r.tags))].sort()], [rows]);
  const shown = rows.filter((r) => (tag === "ทั้งหมด" || r.tags.includes(tag)) && (kind === "all" || r.kind === kind));
  const people = rows.filter((r) => r.kind === "person").length;
  return (
    <div className="space-y-4">
      <AddPanel />
      <Card title={`รูปในคลัง ${rows.length} รูป`} hint={`รูปคน ${people} · สิ่งของ ${rows.length - people} · เปิดใช้ ${rows.filter((r) => r.enabled).length}`}>
        <div className="mb-3 flex flex-wrap gap-1">
          {(["all", "person", "prop"] as const).map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)} className={`rounded-full border px-3 py-1 text-xs ${kind === k ? "bg-[var(--bot-navy)] text-white" : ""}`}>{k === "all" ? "ทุกแบบ" : k === "person" ? "🧍 รูปคน" : "💰 สิ่งของ"}</button>
          ))}
          <span className="mx-1 opacity-40">|</span>
          {tags.map((t) => (
            <button key={t} type="button" onClick={() => setTag(t)} className={`rounded-full border px-3 py-1 text-xs ${tag === t ? "bg-[var(--bot-navy)] text-white" : ""}`}>{t}</button>
          ))}
        </div>
        {shown.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{shown.map((r) => <ArtCard key={r.id} row={r} />)}</div>
        ) : <Empty>ยังไม่มีรูปในหมวดนี้</Empty>}
      </Card>
    </div>
  );
}
