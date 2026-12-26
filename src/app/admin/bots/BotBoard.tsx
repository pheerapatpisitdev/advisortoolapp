"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Card } from "../ui";
import { setBotAction } from "../line/actions";
import { setBotSource, setFacebookBot, setPageBot, type BotSwitchResult } from "./actions";

export interface SourceRow {
  key: string;
  label: string;
  note: string;
  /** null: this channel does not use the set, so there is nothing to switch */
  facebook: boolean | null;
  line: boolean | null;
}

export interface BotBoardProps {
  status: string;
  facebookOn: boolean;
  pages: { id: string; name: string; on: boolean }[];
  /** the connected Pages could not be read */
  pagesFailed: boolean;
  lineOn: boolean;
  sources: SourceRow[];
}

function Switch({ label, on, saving, disabled, onFlip }: { label: string; on: boolean; saving: boolean; disabled: boolean; onFlip: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onFlip}
      className={`inline-flex min-h-9 shrink-0 items-center gap-2 text-xs font-semibold disabled:opacity-50 ${on ? "text-[var(--bot-ok)]" : "text-[var(--bot-red-ink)]"}`}
    >
      <span className={`relative inline-block h-[22px] w-10 shrink-0 rounded-full transition-colors ${on ? "bg-[var(--bot-ok)]" : "bg-[var(--bot-line-strong)]"}`}>
        <span className={`absolute top-[3px] h-4 w-4 rounded-full bg-white transition-all ${on ? "left-[21px]" : "left-[3px]"}`} />
      </span>
      <span className="min-w-5 text-left">{saving ? "…" : on ? "เปิด" : "ปิด"}</span>
    </button>
  );
}

const Tag = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-block whitespace-nowrap rounded-full bg-[var(--bot-panel)] px-2 py-0.5 text-xs text-[var(--bot-ink-mute)]">{children}</span>
);

const small = "text-[13px] leading-relaxed text-[var(--bot-ink-mute)]";

export function BotBoard({ status, facebookOn, pages, pagesFailed, lineOn, sources }: BotBoardProps) {
  const router = useRouter();
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // the refresh is part of the wait: a switch shows what was saved, never a guess
  const [pending, start] = useTransition();
  const busy = saving !== null || pending;

  async function flip(id: string, save: () => Promise<BotSwitchResult>) {
    setSaving(id);
    setError(null);
    const res = await save().catch(() => ({ ok: false as const, error: "ติดต่อเซิร์ฟเวอร์ไม่ได้" }));
    setSaving(null);
    if (!res.ok) setError(res.error);
    start(() => router.refresh());
  }

  const cell = (row: SourceRow, channel: "facebook" | "line", name: string) => {
    const on = row[channel];
    if (on === null) return <Tag>ไม่ใช้</Tag>;
    const id = `${channel}:${row.key}`;
    return <Switch label={`${row.label} ${name}`} on={on} saving={saving === id} disabled={busy} onFlip={() => flip(id, () => setBotSource(channel, row.key, !on))} />;
  };

  return (
    <>
      <p role="status" className={`mb-4 rounded-md px-3 py-2 text-sm font-semibold ${status === "บอทเปิดอยู่ทุกช่องทาง" ? "bg-[var(--bot-ok-soft)] text-[var(--bot-ok)]" : "bg-[var(--bot-red-soft)] text-[var(--bot-red-ink)]"}`}>{status}</p>
      {error && <p role="alert" className="mb-4 rounded-md bg-[var(--bot-red-soft)] px-3 py-2 text-sm text-[var(--bot-red-ink)]">{error}</p>}

      <div className="grid items-start gap-x-5 lg:grid-cols-2">
        <Card title="บอท Facebook" hint="ตอบลูกค้าใน Messenger">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--bot-line)] pb-2">
            <b>ทุกเพจ</b>
            <Switch label="บอท Facebook ทุกเพจ" on={facebookOn} saving={saving === "fb"} disabled={busy} onFlip={() => flip("fb", () => setFacebookBot(!facebookOn))} />
          </div>
          {pages.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 border-b border-[var(--bot-line)] py-1 text-sm">
              <span className="min-w-0 break-words">{p.name}</span>
              <Switch label={`บอท ${p.name}`} on={p.on} saving={saving === p.id} disabled={busy || !facebookOn} onFlip={() => flip(p.id, () => setPageBot(p.id, !p.on))} />
            </div>
          ))}
          {pagesFailed && <p role="alert" className="mt-3 text-sm text-[var(--bot-red-ink)]">อ่านรายชื่อเพจไม่ได้ ลองเปิดหน้านี้ใหม่</p>}
          {!pagesFailed && pages.length === 0 && <p className={`mt-3 ${small}`}>ยังไม่มีเพจที่เชื่อมไว้</p>}
          <p className={`mt-3 ${small}`}>
            ปิดแล้วลูกค้าได้ข้อความเดียวว่า “ได้รับข้อความแล้วครับ เดี๋ยวแอดมินมาตอบในแชทนี้นะครับ” ส่งครั้งเดียวต่อคน จนกว่าจะเปิดบอทอีกครั้ง
          </p>
          <p className={`mt-1 ${small}`}>ข้อความลูกค้ายังเก็บไว้ในหน้าลูกค้าจากแชท และข้อความตามต่ออัตโนมัติจะหยุดด้วย</p>
        </Card>

        <Card title="บอท LINE OA" hint="ตอบเฉพาะตัวแทนที่เชื่อม LINE แล้ว">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--bot-line)] pb-2">
            <b>@006crkvq</b>
            <Switch label="บอท LINE" on={lineOn} saving={saving === "line"} disabled={busy} onFlip={() => flip("line", () => setBotAction(!lineOn))} />
          </div>
          <p className={`mt-3 ${small}`}>ปิดแล้วปุ่มในเมนู LINE จะไม่ตอบ และเตรียมนัดกับสั่งคลิปทางแชทจะหยุดด้วย</p>
          <p className={`mt-1 ${small}`}>เป็นสวิตช์ตัวเดียวกับในหน้า LINE OA กดที่ไหนก็ได้ ค่าตรงกัน</p>
        </Card>
      </div>

      <Card title="ข้อมูลที่บอทใช้ตอบ" hint="ปิดแล้วบอทจะไม่ใช้ข้อมูลชุดนั้น และบอกว่าขอเช็กให้ก่อน แทนการเดา">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-[var(--bot-navy)] text-left text-white">
              <th scope="col" className="px-2 py-2 font-semibold sm:px-3">ชุดข้อมูล</th>
              <th scope="col" className="px-2 py-2 font-semibold sm:px-3">Facebook</th>
              <th scope="col" className="px-2 py-2 font-semibold sm:px-3">LINE</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-[var(--bot-line)]">
              <th scope="row" className="px-2 py-2.5 text-left font-normal sm:px-3">
                <b className="block">กฎแบบประกันและตารางเบี้ย</b>
                <span className="text-xs text-[var(--bot-ink-mute)]">ปิดไม่ได้ เพราะบอทจะบอกเงื่อนไขหรือราคาผิด</span>
              </th>
              <td className="px-2 py-2.5 sm:px-3"><Tag>เปิดเสมอ</Tag></td>
              <td className="px-2 py-2.5 sm:px-3"><Tag>เปิดเสมอ</Tag></td>
            </tr>
            {sources.map((r) => (
              <tr key={r.key} className="border-b border-[var(--bot-line)]">
                <th scope="row" className="px-2 py-2.5 text-left font-normal sm:px-3">
                  <b className="block">{r.label}</b>
                  <span className="text-xs text-[var(--bot-ink-mute)]">{r.note}</span>
                </th>
                <td className="px-2 py-2.5 sm:px-3">{cell(r, "facebook", "Facebook")}</td>
                <td className="px-2 py-2.5 sm:px-3">{cell(r, "line", "LINE")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
