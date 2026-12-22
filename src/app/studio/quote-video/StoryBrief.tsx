"use client";
import { AUDIENCES, FOR_PARENT, HEADLINE_MAX, HOOKS, NOTE_MAX, WHY_MAX, type Audience, type HookKind, type VideoBrief, type WrittenLines } from "@/lib/quote-video/brief";
import { MIDS, type Mid } from "@/lib/quote-video/life-stage";
import type { SceneKey, SceneScript } from "@/lib/quote-video/script";

/**
 * โจทย์การเล่า, step 4 of the วิดีโอนำเสนอ form (owner, 2026-10-13; mockup
 * https://claude.ai/artifact/G36jyJWaHD7yj248ReEk3E §2, §6): how the clip opens, the story, who
 * the customer is, whether it loops — and ดูสคริปต์, the whole voice before the clip is made, its
 * written lines editable. The board keeps the state; this draws it.
 *
 * A staged plan (Life Protect; owner, 2026-12-20, mockup https://claude.ai/artifact/14t7eJq3e117tUQU5X1Lcd) says
 * its life stage first, offers only that stage's stories and customers — a child's customer is the parents, set
 * by the age — and shows the reason written before each scene's figures.
 */

/** a staged plan's life stage as the form shows it (actions.ts previewQuote) */
export interface StageView {
  /** "ช่วงวัย: เด็ก · คลิปนี้พูดกับพ่อแม่ เรียกผู้เอาประกันว่า ลูก" */
  note: string;
  /** the customers this stage offers */
  keys: Audience[];
  /** the customer the stage sets by itself: "พ่อแม่ซื้อให้ลูก" */
  locked?: string;
  /** "ลูกทำให้พ่อแม่" (owner, 2026-12-20, ข): what the form says once it is pressed, and the insured's name in it ("คุณแม่") */
  forParent?: { note: string; said: string };
}

const WHY_WORD: Record<Mid, string> = { price: "เหตุผลของฉากราคา", cover: "เหตุผลของฉากคุ้มครอง", value: "เหตุผลของฉากมูลค่า", index: "เหตุผลของฉากโบนัสดัชนี" };
/** the reason a scene opens with, as this narrator says it (script.ts spokenBy), where the line still opens with it */
function reasonSaid(voice: string, why: string | undefined): string | undefined {
  if (!why) return undefined;
  const man = why.replace(/นะคะ/g, "นะครับ").replace(/ค่ะ/g, "ครับ").replace(/คะ(?=[\s?!.,…]|$)/g, "ครับ");
  return [why, man].find((x) => voice.startsWith(x));
}

const chip = (on: boolean, off = false) =>
  `min-h-11 rounded-full border px-4 py-1.5 text-sm ${off ? "cursor-not-allowed opacity-40" : ""} ${on ? "border-[var(--ct-solid)] bg-[var(--ct-soft)] font-medium text-[var(--ct-accent)]" : "border-[var(--ct-line)] text-[var(--ct-mute)] hover:bg-[var(--ct-ground)]"}`;
const field = "w-full rounded-lg border border-[var(--ct-line)] bg-[var(--ct-panel)] px-3 py-2 text-sm";
const label = "mb-1 block text-sm font-medium";
const small = "min-h-9 rounded-lg border border-[var(--ct-line)] px-3 text-sm hover:bg-[var(--ct-soft)] inline-flex items-center disabled:opacity-50";

const SCENE_WORD: Record<SceneKey, string> = {
  lead: "เปิด", price: "ราคา", cover: "คุ้มครอง", value: "มูลค่า", compare: "เทียบแผน", critical: "โรคร้ายแรง", terms: "เลือกระยะ", index: "โบนัสดัชนี", family: "ครอบครัว", total: "ออมเทียบรับคืน", contact: "ปิด",
  story: "เรื่องลูกค้า", versus: "เทียบ", qa: "ถาม-ตอบ", steps: "เริ่มต้น",
  riders: "สัญญาเพิ่มเติม", rider1: "สัญญาที่ 1", rider2: "สัญญาที่ 2", rider3: "สัญญาที่ 3", rider4: "สัญญาที่ 4", rider5: "สัญญาที่ 5", rider6: "สัญญาที่ 6",
  payout: "สรุปความคุ้มครอง",
};
/** how many times a clip's lines may be written again (owner, 2026-10-13: 3) */
export const REWRITES = 3;

export interface ScriptState {
  script: SceneScript[];
  lines?: WrittenLines;
  written: boolean;
}

export function StoryBrief({ brief, setBrief, stories, stage, longClip, script, setLines, busy, rewritesLeft, onPreview, error }: {
  brief: VideoBrief;
  setBrief: (b: VideoBrief) => void;
  /** the stories this quote backs, from the server (brief.ts formStories); one with `needs` shows while that customer is picked */
  stories: { key: string; name: string; needs?: Audience }[];
  /** the insured's life stage, where the plan is told by one */
  stage?: StageView;
  /** a ~90 s or 2-minute clip: it tells the customer's story too */
  longClip: boolean;
  script: ScriptState | null;
  setLines: (l: WrittenLines) => void;
  busy: boolean;
  rewritesLeft: number;
  onPreview: (again: boolean) => void;
  error: string | null;
}) {
  const plain = brief.hook === "plain";
  const set = (patch: Partial<VideoBrief>) => setBrief({ ...brief, ...patch });
  const l = script?.lines;
  const edit = (patch: Partial<WrittenLines>) => l && setLines({ ...l, ...patch });
  // a story kept from another quote, or another age, is not this one's: the first is taken, as the server does
  const fits = (a: Audience) => !stage || stage.keys.includes(a);
  const offered = stories.filter((s) => !s.needs || (s.needs === brief.audience && fits(s.needs)));
  const story = offered.some((s) => s.key === brief.story) ? brief.story : offered[0]?.key;
  const forParent = stage?.forParent;
  const audiences = forParent ? [FOR_PARENT, ...AUDIENCES] : AUDIENCES;
  const whys = l?.why ? MIDS.filter((k) => l.why?.[k] && script?.script.some((s) => s.key === k)) : [];
  return (
    <div className="space-y-4">
      {stage && <p className="rounded-lg bg-[var(--ct-soft)] px-3 py-2 text-sm font-medium text-[var(--ct-accent)]">{forParent && !plain && brief.audience === FOR_PARENT.key ? forParent.note : stage.note}</p>}
      <div>
        <span className={label}>เทคนิคเปิดฮุก</span>
        <div className="flex flex-wrap gap-2">
          {HOOKS.map((h) => (
            <button key={h.kind} type="button" className={chip(brief.hook === h.kind)} onClick={() => set({ hook: h.kind as HookKind, ...(h.kind === "plain" ? { loop: false } : {}) })}>{h.name}</button>
          ))}
        </div>
        <p className="mt-1 text-xs text-[var(--ct-mute)]">{HOOKS.find((h) => h.kind === brief.hook)?.hint}</p>
      </div>
      {!plain && (
        <>
          <div>
            <span className={label}>เรื่องที่เล่า</span>
            <div className="flex flex-wrap gap-2">
              {offered.map((s) => <button key={s.key} type="button" className={chip(story === s.key)} aria-pressed={story === s.key} onClick={() => set({ story: s.key })}>{s.name}</button>)}
            </div>
            <p className="mt-1 text-xs text-[var(--ct-mute)]">{stage ? "มีเฉพาะเรื่องที่เข้ากับช่วงวัยและแผนนี้มีข้อมูลรองรับ" : "มีเฉพาะเรื่องที่แผนนี้มีข้อมูลรองรับ"}</p>
          </div>
          <div>
            <span className={label}>ลูกค้าเป็นใคร {!stage?.locked && <span className="font-normal text-[var(--ct-mute)]">(ไม่บังคับ)</span>}</span>
            <div className="flex flex-wrap gap-2">
              {stage?.locked && <span className={chip(true)} aria-current="true">{stage.locked}</span>}
              {audiences.map((a) => (
                <button key={a.key} type="button" className={chip(fits(a.key) && brief.audience === a.key, !fits(a.key))} disabled={!fits(a.key)} aria-pressed={fits(a.key) && brief.audience === a.key}
                  onClick={() => set({ audience: brief.audience === a.key ? undefined : (a.key as Audience) })}>{a.name}</button>
              ))}
            </div>
            {stage && (
              <p className="mt-1 text-xs text-[var(--ct-mute)]">
                {stage.locked ? "ระบบเลือกให้จากอายุ ตัวเลือกของผู้ใหญ่ถูกปิดไว้" : forParent ? `ไม่เลือกก็ได้ เลือกแล้วคลิปจะพูดกับลูก และเรียกผู้เอาประกันว่า ${forParent.said}` : stage.keys.length < AUDIENCES.length ? "ตัวเลือกที่ไม่เข้ากับช่วงวัยนี้เลือกไม่ได้" : ""}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="qv-note" className={label}>สิ่งที่อยากเน้น <span className="font-normal text-[var(--ct-mute)]">(ไม่บังคับ · {NOTE_MAX} ตัวอักษร)</span></label>
            <input id="qv-note" className={field} maxLength={NOTE_MAX} value={brief.note ?? ""} placeholder="เช่น ลูกค้าเพิ่งซื้อบ้าน ผ่อนอีก 20 ปี" onChange={(e) => set({ note: e.target.value })} />
          </div>
        </>
      )}
      <label htmlFor="qv-loop" className={`flex min-h-11 items-start gap-2.5 rounded-lg border p-3 text-sm ${plain ? "opacity-50" : "cursor-pointer"} ${brief.loop ? "border-[var(--ct-solid)] bg-[var(--ct-soft)]" : "border-[var(--ct-line)]"}`}>
        <input id="qv-loop" type="checkbox" className="mt-0.5 size-5 shrink-0" checked={Boolean(brief.loop)} disabled={plain} onChange={(e) => set({ loop: e.target.checked })} />
        <span>
          <span className="font-medium">คลิปวนลูป ↻</span> <span className="text-[var(--ct-mute)]">(ระบบจำไว้ให้)</span>
          <span className="mt-0.5 block text-xs text-[var(--ct-mute)]">
            ประโยคปิดพูดค้างไว้ แล้ววนกลับไปต่อที่ประโยคเปิด คนดูจะดูซ้ำโดยไม่รู้ตัว · การชวนทักแชทย้ายไปไว้กลางคลิป · ไม่มีการ์ดตัวแทนตอนท้าย
            {plain ? " · ใช้กับฮุก ตรงไปตรงมา ไม่ได้" : ""}
          </span>
        </span>
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="min-h-10 rounded-lg bg-[var(--ct-solid)] px-4 text-sm font-medium text-[var(--ct-solid-ink)] disabled:opacity-50" disabled={busy} onClick={() => onPreview(false)}>
          {busy ? "กำลังเขียนสคริปต์…" : script ? "ดูสคริปต์อีกครั้ง" : "ดูสคริปต์"}
        </button>
        {script?.lines && (
          <button type="button" className={small} disabled={busy || rewritesLeft <= 0} onClick={() => onPreview(true)}>↻ สุ่มใหม่ (เหลือ {rewritesLeft})</button>
        )}
        <span className="text-xs text-[var(--ct-mute)]">ฟรี · ไม่กดดูก็สร้างได้ ระบบเขียนให้ตอนสร้าง</span>
      </div>
      {error && <p role="alert" className="rounded-lg bg-[var(--ct-alert-bg)] px-3 py-2 text-sm text-[var(--ct-alert)]">{error}</p>}

      {script && (
        <div className="space-y-2 rounded-lg border border-dashed border-[var(--ct-line)] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b className="text-sm">สคริปต์ที่จะพากย์</b>
            <span className="text-xs text-[var(--ct-mute)]">
              {script.lines ? (script.written ? "เขียนใหม่ตามโจทย์ · ตัวเลขตรงใบเสนอ" : "ใช้ประโยคสำเร็จรูป (ระบบเขียนไม่ทัน) · ตัวเลขตรงใบเสนอ") : "แบบเดิม"}
            </span>
          </div>
          <ol className="divide-y divide-[var(--ct-hair)] text-sm">
            {script.script.map((s, i) => {
              const own = Boolean(l) && (s.key === "lead" || s.key === "contact" || s.key === "story");
              // a staged plan's scene opens with its written reason: marked, the figures after it are the quote's
              const reason = reasonSaid(s.voice, l?.why?.[s.key as Mid]);
              return (
                <li key={i} className={`grid grid-cols-[5rem_minmax(0,1fr)] gap-2 py-2 ${own ? "rounded bg-[var(--ct-soft)] px-2" : ""}`}>
                  <span className="pt-0.5 text-xs font-medium text-[var(--ct-mute)]">{`ฉาก ${i + 1} ${SCENE_WORD[s.key]}`}</span>
                  <span>{reason ? <><mark className="rounded bg-[var(--ct-soft)] px-1 text-inherit">{reason}</mark>{s.voice.slice(reason.length)}</> : s.voice}</span>
                </li>
              );
            })}
            {brief.loop && script.script[0] && (
              <li className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2 py-2 text-xs text-[var(--ct-mute)]">
                <span className="font-medium text-[var(--ct-accent)]">↻ วนกลับ</span>
                <span>ต่อด้วยประโยคเปิด: “{script.script[0].voice.slice(0, 60)}…” ลองอ่านต่อกันดู</span>
              </li>
            )}
          </ol>
          {l && (
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">✎ แก้ประโยคที่เขียนใหม่เอง</summary>
              <div className="mt-2 space-y-3">
                <div>
                  <label htmlFor="qv-hook" className={label}>ประโยคเปิด (ฮุก)</label>
                  <textarea id="qv-hook" className={field} rows={2} maxLength={150} value={l.hook} onChange={(e) => edit({ hook: e.target.value })} />
                </div>
                <div>
                  <span className={label}>พาดหัวบนจอ (บรรทัดละไม่เกิน {HEADLINE_MAX} ตัวอักษร)</span>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {[0, 1].map((k) => (
                      <input key={k} id={`qv-head-${k}`} aria-label={`พาดหัวบรรทัด ${k + 1}`} className={field} maxLength={HEADLINE_MAX} value={l.headline[k] ?? ""}
                        onChange={(e) => { const h = [...l.headline]; h[k] = e.target.value; edit({ headline: h.filter((x, i) => x || i === 0) }); }} />
                    ))}
                  </div>
                </div>
                {brief.loop ? (
                  <div>
                    <label htmlFor="qv-loopclose" className={label}>ประโยควนลูป (พูดค้าง ไม่ลงท้าย ค่ะ/ครับ)</label>
                    <input id="qv-loopclose" className={field} maxLength={70} value={l.loopClose ?? ""} onChange={(e) => edit({ loopClose: e.target.value })} />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="qv-close" className={label}>ประโยคปิด</label>
                    <input id="qv-close" className={field} maxLength={80} value={l.close ?? ""} onChange={(e) => edit({ close: e.target.value })} />
                  </div>
                )}
                {whys.map((k) => (
                  <div key={k}>
                    <label htmlFor={`qv-why-${k}`} className={label}>{WHY_WORD[k]} <span className="font-normal text-[var(--ct-mute)]">(1 ประโยค ไม่มีตัวเลข ลงท้าย ค่ะ)</span></label>
                    <input id={`qv-why-${k}`} className={field} maxLength={WHY_MAX} value={l.why?.[k] ?? ""} onChange={(e) => edit({ why: { ...l.why, [k]: e.target.value } })} />
                  </div>
                ))}
                {longClip && (
                  <div>
                    <label htmlFor="qv-story" className={label}>เรื่องของลูกค้า</label>
                    <textarea id="qv-story" className={field} rows={3} maxLength={260} value={l.story ?? ""} onChange={(e) => edit({ story: e.target.value })} />
                  </div>
                )}
                <p className="text-xs text-[var(--ct-mute)]">ตอนกดสร้าง ระบบตรวจอีกครั้ง: ตัวเลขต้องอยู่ในใบเสนอ ไม่ใช้คำว่า เบี้ย เสียชีวิต เวนคืน · กดดูสคริปต์อีกครั้งเพื่อฟังลำดับที่แก้แล้ว</p>
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
