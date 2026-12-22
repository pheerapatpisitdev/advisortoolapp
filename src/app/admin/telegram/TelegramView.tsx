"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { OwnerLine } from "@/lib/line/owner-alert";
import type { Health } from "@/lib/ai/health-rules";
import { Card, Empty } from "../ui";
import { AiStanding, Pill, quiet, Said, when } from "../line/LineTabs";
import {
  notifyAiDownAction, notifyClipFailedAction, notifyNewMemberAction, notifySigninDownAction, testAlertAction, type Result,
} from "../line/actions";
import { confirmTelegramLinkAction, notifyActivityAction, notifyMoneyAction, setUpMenuAction, startTelegramLinkAction, unlinkTelegramAction } from "./actions";

export function TelegramView({ owner, health }: { owner: OwnerLine | null; health: Health[] | null }) {
  if (owner === null) return <Card title="Telegram"><Empty>อ่านการตั้งค่าไม่สำเร็จ ลองเปิดหน้านี้ใหม่</Empty></Card>;
  return (
    <div className="space-y-4">
      <TelegramLink tg={owner.telegram} />
      {(owner.telegram.linked || owner.linked) && <Switches owner={owner} health={health} />}
    </div>
  );
}

/** Linked once by tapping the t.me link and pressing Start; then every back-office alert goes there instead of LINE. */
function TelegramLink({ tg }: { tg: OwnerLine["telegram"] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result | null>(null);
  const [link, setLink] = useState<{ code: string; until: string; url?: string } | null>(
    tg.pendingCode && tg.pendingUntil ? { code: tg.pendingCode, until: tg.pendingUntil } : null,
  );
  const run = (fn: () => Promise<Result>) => start(async () => {
    setResult(await fn());
    router.refresh();
  });
  const newCode = () => start(async () => {
    const r = await startTelegramLinkAction();
    setResult(r.ok ? null : r);
    if (r.ok && r.code && r.until) setLink({ code: r.code, until: r.until, url: r.url });
  });
  const live = link && Date.parse(link.until) > Date.now();

  return (
    <Card title="ผูก Telegram ของฉัน" hint="ส่งไม่จำกัด ไม่ใช้โควตา LINE · ถ้า Telegram ส่งไม่ได้ LINE ที่ผูกไว้จะรับแทน">
      {!tg.ready ? (
        <p className="text-sm">ยังไม่ได้ใส่ token ของบอต Telegram (TELEGRAM_BOT_TOKEN) ใส่แล้วกลับมาหน้านี้เพื่อผูก</p>
      ) : tg.linked ? (
        <div className="space-y-2 text-sm">
          <p><Pill tone="ok">ผูกแล้ว</Pill>{tg.linkedAt && <span className="ml-2 text-[var(--bot-ink-mute)]">เมื่อ {when(tg.linkedAt)}</span>}</p>
          <p>แจ้งเตือนหลังบ้านทั้งหมดไปที่ Telegram นี้</p>
          <p className="text-[var(--bot-ink-mute)]">
            เมนูแดชบอร์ดในแชต: สตูดิโอ (เปิดเป็นหน้าเต็ม) · ภาพรวมวันนี้ · ค่า AI · เติมเงิน · ใครใช้งานวันนี้ · สมาชิกใหม่ · สถานะ AI · สรุป 7 วัน
            — ระบบติดตั้งให้เองภายใน 30 นาที หรือกดปุ่มเพื่อติดตั้งทันที บอตตอบเฉพาะแชตที่ผูกไว้ และดูได้อย่างเดียว
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={quiet} disabled={pending} onClick={() => run(setUpMenuAction)}>ติดตั้งเมนูในแชต</button>
            <button type="button" className={quiet} disabled={pending} onClick={() => run(unlinkTelegramAction)}>ยกเลิกการผูก Telegram</button>
          </div>
        </div>
      ) : live ? (
        <div className="space-y-2 text-sm">
          {link.url
            ? <p>เปิด <a className="font-semibold underline" href={link.url} target="_blank" rel="noreferrer">แชทบอตใน Telegram</a> แล้วกด Start ภายใน {when(link.until)} น.</p>
            : <p>ส่งข้อความนี้ในแชทกับบอต Telegram ภายใน {when(link.until)} น.</p>}
          <p className="inline-block rounded-lg bg-[var(--bot-navy-soft)] px-3 py-1.5 text-2xl font-bold tracking-widest tabular-nums">ผูก {link.code}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={quiet} disabled={pending} onClick={() => run(confirmTelegramLinkAction)}>กด Start แล้ว ตรวจการผูก</button>
            <button type="button" className={quiet} disabled={pending} onClick={newCode}>ขอรหัสใหม่</button>
          </div>
        </div>
      ) : (
        <div className="space-y-2 text-sm">
          <p>ผูก Telegram ของคุณครั้งเดียว แล้วแจ้งเตือนหลังบ้านทั้งหมดจะไปที่บอต Telegram แทน LINE</p>
          <button type="button" className={quiet} disabled={pending} onClick={newCode}>ผูก Telegram</button>
        </div>
      )}
      <Said result={result} />
    </Card>
  );
}

/** Which alerts come: the same four switches as on LINE OA, one setting for both. */
function Switches({ owner, health }: { owner: OwnerLine; health: Health[] | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result | null>(null);
  const run = (fn: () => Promise<Result>) => start(async () => {
    setResult(await fn());
    router.refresh();
  });
  const rows: { on: boolean; label: string; act: (on: boolean) => Promise<Result> }[] = [
    { on: owner.notifyNewMember, label: "แจ้งเมื่อมีสมาชิกใหม่", act: notifyNewMemberAction },
    { on: owner.notifyAiDown, label: "แจ้งเมื่อ AI เจ้าไหนใช้ไม่ได้", act: notifyAiDownAction },
    { on: owner.notifyClipFailed, label: "แจ้งเมื่อคลิปไม่สำเร็จ", act: notifyClipFailedAction },
    { on: owner.notifySigninDown, label: "แจ้งเมื่อทางเข้าระบบใช้ไม่ได้ (UnitOS, Bluewealth, Google)", act: notifySigninDownAction },
    // the money alerts (owner, 2026-12-15); shown once their columns are in the database
    ...(owner.money ? [
      { on: owner.money.notify_ai_cost_daily, label: "สรุปค่า AI แยกตามเจ้า ทุกเช้า 08:00", act: (on: boolean) => notifyMoneyAction("notify_ai_cost_daily", on) },
      { on: owner.money.notify_ai_budget, label: "แจ้งทันทีเมื่อค่า AI ถึงงบของเดือน", act: (on: boolean) => notifyMoneyAction("notify_ai_budget", on) },
      { on: owner.money.notify_wallet_topup, label: "แจ้งเมื่อมีคนเติมเงินเข้ากระเป๋า", act: (on: boolean) => notifyMoneyAction("notify_wallet_topup", on) },
    ] : []),
    // who used which AI tool, as it happens (owner, 2026-12-15); shown once its column is in the database
    ...(typeof owner.activity === "boolean" ? [
      { on: owner.activity, label: "แจ้งทันทีเมื่อมีคนใช้ AI (สร้างรูป สร้างวิดีโอ เขียนโพสต์ ถาม AI ฯลฯ) · Telegram เท่านั้น", act: notifyActivityAction },
    ] : []),
  ];
  return (
    <Card title="แจ้งเรื่องอะไรบ้าง" hint="บัญชีสาธิตใกล้เต็มและการอ่านดัชนี Global Savings แจ้งเสมอ">
      <div className="space-y-2 text-sm">
        {rows.map((r) => (
          <label key={r.label} className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox" checked={r.on} disabled={pending} className="h-5 w-5 accent-[var(--bot-ok)]"
              onChange={() => run(() => r.act(!r.on))}
            />
            {r.label}
          </label>
        ))}
        <AiStanding health={health} />
        <button type="button" className={quiet} disabled={pending} onClick={() => run(testAlertAction)}>ส่งข้อความทดสอบ</button>
      </div>
      <Said result={result} />
    </Card>
  );
}
