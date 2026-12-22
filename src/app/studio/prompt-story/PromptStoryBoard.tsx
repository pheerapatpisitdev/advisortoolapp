"use client";
import Link from "next/link";
import { useFreshLinks } from "../quote-video/fresh-links";
import { useEffect, useMemo, useState } from "react";
import type { CostView } from "@/lib/quote-video/make";
import { totalLine } from "@/lib/prompt-story/total";
import { BRIEF_MAX, PICTURE_STYLES, PROMPT_FORMATS, REWRITES_PER_DRAFT, SCENE_COUNTS, type PictureStyle, type PromptFormat, type PromptStoryInput, type SceneCount, type StageLook, readStageLook } from "@/lib/prompt-story/types";
import { briefTax, deviceAllowed } from "@/lib/prompt-story/check";
import { layoutGapAt, missingPicture, needLayoutWords, needPictureWords, pictureCount } from "@/lib/prompt-story/editor-state";
import { narratorFaceFor } from "@/lib/story/faces";
import { ELEVEN_TO_GOOGLE, voiceNotice } from "@/lib/quote-video/voice-quota";
import { useElevenOff } from "../quote-video/useElevenOff";
import type { ElevenChoice } from "@/lib/voice/elevenlabs";
import { pictureSatang, priceBaht, type Prices } from "@/lib/wallet/prices";
import { myCost, myVideos, voiceQuota, type VideoItem, type VoiceQuota } from "../quote-video/actions";
import { useClipWatch } from "../quote-video/useClipWatch";
import { usePress } from "../quote-video/usePress";
import { ClipList } from "../quote-video/ClipList";
import { Step } from "../quote-video/QuoteVideoBoard";
import { FamilyEditor } from "./FamilyEditor";
import { revise, type Board } from "@/lib/prompt-story/stage/family";
import { editFamily, openFamily, makePromptStory, writePromptStory, type FigureNums } from "./actions";
import { DEFAULT_FIGURE, FigurePicker, type FigureChoice } from "./FigurePicker";
import { LookStep, type Look } from "./LookStep";
import { designArg, isStale, makeArgs, readDesign, staleWords, writeArgs, type FormDesign } from "@/lib/prompt-story/form-design";
import { geminiVoice } from "@/lib/voice/gemini";
import { paxaVoice, type PaxaOffer } from "@/lib/voice/paxa";
import { ScriptEditor, type Draft, type LibraryPart } from "./ScriptEditor";
import type { PromptStart } from "@/lib/scene-library/links";
import { shelfSize } from "../quote-video/shelf";

/**
 * คลิปตามโจทย์ (owner, 2026-10-16, mockup https://claude.ai/artifact/4SfQNZjNuNR86jKo83D4Bn): the
 * brief, the script written for free and edited, then the clip paid for. The tools are on the left
 * as in คลิปเล่าเรื่อง; the script and the clips on the desk beside them.
 */

const chip = (on: boolean) =>
  `min-h-11 rounded-full border px-4 py-1.5 text-sm ${on ? "border-[var(--ct-solid)] bg-[var(--ct-soft)] font-medium text-[var(--ct-accent)]" : "border-[var(--ct-line)] text-[var(--ct-mute)] hover:bg-[var(--ct-ground)]"}`;
/** หน้าตาเดิม's picture styles in the form's two groups: what the system draws around the picture, then สไตล์ภาพ AI on the plain band */
const STYLE_GROUPS = [
  { label: "หน้าตาที่ระบบวาด", styles: PICTURE_STYLES.filter((s) => !s.ai) },
  { label: "สไตล์ภาพ AI", styles: PICTURE_STYLES.filter((s) => s.ai), note: "คำบนจอใช้แถบกระดาษเรียบ ภาพวาดโดย AI" },
];
const DESIGNS: { id: FormDesign; name: string; tag?: string }[] = [
  { id: "stage", name: "ละครตัวเส้น", tag: "ใหม่" }, { id: "motion", name: "โมชันกราฟิก (ใหม่)" }, { id: "classic", name: "หน้าตาเดิม" },
];
const PAINTERS: { id: PromptStoryInput["painter"]; name: string }[] = [{ id: "standard", name: "มาตรฐาน" }, { id: "sharp", name: "คมชัด" }, { id: "gemini", name: "Gemini" }];
const SCENES = SCENE_COUNTS;
const LOOK_KEY = "prompt-story-look";
const STAGE_LOOKS: { id: StageLook; name: string; tag?: string }[] = [
  { id: "white", name: "พื้นขาว เส้นดำ" },
  { id: "dark", name: "เวทีมืด" },
  { id: "reflection", name: "พื้นดำ เงาสะท้อน", tag: "ใหม่" },
  { id: "cream", name: "กระดาษครีม เส้นหมึก", tag: "ใหม่" },
  { id: "cinematic", name: "ฉากลึก แสงภาพยนตร์", tag: "ใหม่" },
];
const DEFAULT_LOOK: Look = { size: "portrait", narrator: "F", voice: "", paxa: "", gemini: "" };

/** the remembered look and, with it, the remembered design (read from the same stored object) */
function readDesignKept(): FormDesign {
  try {
    return readDesign((JSON.parse(localStorage.getItem(LOOK_KEY) ?? "null") as { design?: unknown } | null)?.design);
  } catch {
    return readDesign(undefined);
  }
}

/** the remembered look of ละครตัวเส้น, from the same stored object */
function readStageLookKept(): StageLook {
  try {
    return readStageLook((JSON.parse(localStorage.getItem(LOOK_KEY) ?? "null") as { stageLook?: unknown } | null)?.stageLook);
  } catch {
    return "white";
  }
}

/** the looks offered under ละครตัวเส้น */
export function StageLookChips({ design, look, onPick }: { design: FormDesign; look: StageLook; onPick: (l: StageLook) => void }) {
  if (design !== "stage") return null;
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="หน้าตาละครตัวเส้น">
      {STAGE_LOOKS.map((l) => <button key={l.id} type="button" role="radio" aria-checked={look === l.id} className={chip(look === l.id)} onClick={() => onPick(l.id)}>{l.name}{l.tag && <span className="ml-1.5 rounded-full bg-[var(--bot-red)] px-1.5 py-0.5 align-middle text-[11px] font-semibold leading-none text-white">{l.tag}</span>}</button>)}
    </div>
  );
}

function readLook(): Look {
  try {
    const raw = JSON.parse(localStorage.getItem(LOOK_KEY) ?? "null") as Partial<Look> | null;
    if (!raw) return DEFAULT_LOOK;
    return {
      size: raw.size === "square" || raw.size === "landscape" ? raw.size : "portrait", narrator: raw.narrator === "M" ? "M" : "F",
      voice: typeof raw.voice === "string" ? raw.voice : "", paxa: paxaVoice(raw.paxa)?.id ?? "", gemini: geminiVoice(raw.gemini)?.name ?? "",
    };
  } catch {
    return DEFAULT_LOOK;
  }
}

/**
 * สไตล์รูป. หน้าตาเดิม: the two groups as they were (owner, 2026-11-14, spec 2026-11-14-ai-picture-styles-design), the
 * looks the system draws, then สไตล์ภาพ AI on the plain band. โมชันกราฟิก (spec 2026-11-26): the clip's words and colours
 * are the look's own, so the fourteen are one group headed สไตล์ภาพ AI, deciding only how the pictures are painted.
 * ละครตัวเส้น paints no pictures, so it draws no style chips at all.
 */
export function StyleChips({ design, style, onPick }: { design: FormDesign; style: PictureStyle; onPick: (s: PictureStyle) => void }) {
  const button = (s: (typeof PICTURE_STYLES)[number]) => (
    <button key={s.id} type="button" role="radio" aria-checked={style === s.id} className={chip(style === s.id)} onClick={() => onPick(s.id)}>{s.name}</button>
  );
  // ละครตัวเส้น is drawn by the system: no picture is painted, so there is no style to choose
  if (design === "stage") return null;
  if (design === "motion") {
    return (
      <>
        <p className="text-sm font-semibold">สไตล์ภาพ AI</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="สไตล์รูป">{PICTURE_STYLES.map(button)}</div>
      </>
    );
  }
  return (
    <div className="space-y-3" role="radiogroup" aria-label="สไตล์รูป">
      {STYLE_GROUPS.map((g) => (
        <div key={g.label} className="space-y-1.5">
          <p className="text-xs font-medium">{g.label}</p>
          <div className="flex flex-wrap gap-2">{g.styles.map(button)}</div>
          {g.note && <p className="text-xs text-[var(--ct-mute)]">{g.note}</p>}
        </div>
      ))}
    </div>
  );
}

/** what the script was written from: the clip is made from these, not from a form edited since */
interface Written {
  creative: boolean;
  brief: string;
  scenes: SceneCount;
  figure: FigureChoice | null;
  format: PromptFormat;
  design: FormDesign;
  /** the figure's numbers a device may show, as the server worked them out when writing; null with no figure */
  nums: FigureNums | null;
}

export function PromptStoryBoard({ initial, cost: firstCost, prices, quota: firstQuota, pages, eleven, paxa, start, assets = [], startAsset, styles = [], startRef }: {
  initial: VideoItem[] | null;
  cost: CostView | null;
  prices: Prices;
  quota: VoiceQuota | null;
  pages: { id: string; name: string }[];
  eleven: ElevenChoice[];
  paxa?: PaxaOffer;
  /** คลังแอนิเมชัน's link: the format and style to open on (links.ts has checked them); neither is remembered in this browser, so nothing restored overrides them */
  start?: PromptStart;
  /** คลังแอนิเมชัน's approved parts, for a scene's ภาพจากคลัง; none when the library cannot be read */
  assets?: LibraryPart[];
  /** the part a library link named (?asset=), first in the script editor's row */
  startAsset?: string;
  /** คลังแอนิเมชัน's approved style pictures, for ภาพสไตล์; none when the library cannot be read (the group is then not drawn) */
  styles?: LibraryPart[];
  /** the style a library link named (?ref=), chosen when the form opens */
  startRef?: string;
}) {
  // a library link naming a picture style or reference paints pictures, which ละครตัวเส้น does not: it opens in โมชันกราฟิก and keeps what the link chose
  const linkedPictures = Boolean(start?.style) || Boolean(startRef && styles.some((s) => s.id === startRef));
  const [brief, setBrief] = useState("");
  const [scenes, setScenes] = useState<SceneCount>(5);
  const [style, setStyle] = useState<PictureStyle>(start?.style ?? "paper");
  const [painter, setPainter] = useState<PromptStoryInput["painter"]>("standard");
  // ภาพสไตล์: "" is ไม่ใช้; a linked style only when it is one of the approved styles
  const [styleRef, setStyleRef] = useState(() => (startRef && styles.some((s) => s.id === startRef) ? startRef : ""));
  const [withFigure, setWithFigure] = useState(false);
  const [figure, setFigure] = useState<FigureChoice>(DEFAULT_FIGURE);
  const [premium, setPremium] = useState<{ annual: number; monthly: number } | null>(null);
  const [creative, setCreative] = useState(start?.format !== "claimreview");
  const [format, setFormat] = useState<PromptFormat>(start?.format ?? "free");
  const [look, setLook] = useState<Look>(DEFAULT_LOOK);
  const [design, setDesign] = useState<FormDesign>(() => (linkedPictures ? "motion" : readDesign(undefined)));
  // the look of ละครตัวเส้น: white until a kept one is read; drawing only, so changing it never makes the script stale
  const [stageLook, setStageLook] = useState<StageLook>("white");
  const [dynamic,setDynamic]=useState(false);
  const [family, setFamily] = useState(false);
  const [saved, setSaved] = useState<Board | null>(null);
  const [resume, setResume] = useState("");
  const useFamily = family && design === "stage";
  const [customer, setCustomer] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notes, setNotes] = useState<number[]>([]);
  const [written, setWritten] = useState<Written | null>(null);
  const [writing, setWriting] = useState(false);
  const [making, setMaking] = useState(false);
  // กันกดซ้ำ (2026-11-28): one press at a time; the draft taken by the server (claimDraft) makes a second press refused anyway
  const pressing = usePress();
  const [error, setError] = useState<{ text: string; contact?: boolean } | null>(null);
  const [items, setItems] = useState<VideoItem[] | null>(initial);
  const [cost, setCost] = useState<CostView | null>(firstCost);
  const [quota, setQuota] = useState<VoiceQuota | null>(firstQuota);

  // the clip's look, as it was left in this browser
  useEffect(() => {
    // a voice no longer listed (the cloned ones, gone 2026-10-17) falls back to Gemini's
    try {setResume(localStorage.getItem("family-draft")??"")} catch {}
    const kept = readLook();
    setLook(eleven.some((v) => v.id === kept.voice) ? kept : { ...kept, voice: "" });
    if (!linkedPictures) { setDesign(readDesignKept()); setStageLook(readStageLookKept()); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once, as the page opens
  }, []);
  function pickLook(next: Partial<Look>) {
    setLook((was) => {
      const l = { ...was, ...next };
      try { localStorage.setItem(LOOK_KEY, JSON.stringify({ ...l, design, stageLook })); } catch { /* not remembered, still used */ }
      return l;
    });
  }
  function pickStageLook(next: StageLook) {
    setStageLook(next);
    try { localStorage.setItem(LOOK_KEY, JSON.stringify({ ...look, design, stageLook: next })); } catch { /* not remembered, still used */ }
  }
  function pickDesign(next: FormDesign) {
    setDesign(next);
    try { localStorage.setItem(LOOK_KEY, JSON.stringify({ ...look, design: next, stageLook })); } catch { /* not remembered, still used */ }
  }

  // Gemini's voice used up for the day: the warning goes by itself when the day turns over
  useEffect(() => {
    if (!quota?.until) return;
    const t = setTimeout(() => setQuota(null), Math.max(0, Date.parse(quota.until) - Date.now()) + 5000);
    return () => clearTimeout(t);
  }, [quota]);

  // links renewed when the agent comes back to a board left open past the hour they last
  useFreshLinks(() => { myVideos("prompt", shelfSize("prompt")).then(setItems).catch(() => undefined); });
  // a clip still being made is asked after every few seconds, alone (useClipWatch); when it ends:
  useClipWatch("prompt", items, setItems, () => {
    myCost().then(setCost).catch(() => undefined);
    voiceQuota().then(setQuota).catch(() => undefined);
  });

  const figureAsked = withFigure ? figure : null;
  const briefOk = brief.trim().length > 0 && brief.length <= BRIEF_MAX;
  const modeChanged = !!written && written.creative !== creative;
  const stale = modeChanged || (!!written && isStale(written, { brief, scenes, format, design, figure: figureAsked }));
  // the figures a device may show, from what the script was written from: the server's very test (checkedPromptStory)
  const forDevice = useMemo(() => (written ? deviceAllowed(written.brief, written.nums ?? undefined) : new Set<number>()), [written]);
  // a taxback's bracket and premium: the brief's own, never the plan's (briefTax)
  const tax = useMemo(() => briefTax(written?.brief ?? ""), [written]);
  // a device that fails is a picture scene to the server, and is charged as one
  // the draft keeps the design it was written with, as the clip is made from it
  const draftDesign = designArg(written?.design ?? design);
  // ละครตัวเส้น paints nothing: no picture is charged, with or without a draft
  const pictures = draft ? pictureCount(draft.scenes, forDevice, tax, draftDesign) : design === "stage" ? 0 : undefined;
  const missing = draft ? missingPicture(draft.scenes, forDevice, tax, draftDesign) : null;
  // a layout with an empty box: the server would refuse it (checkMotion), so สร้างคลิป waits, as for picture words
  const gap = draft ? layoutGapAt(draft.scenes, draftDesign) : null;
  const elevenIsOff = useElevenOff(eleven.length > 0);
  const notice = look.voice && elevenIsOff ? ELEVEN_TO_GOOGLE : quota && !look.voice ? voiceNotice(quota, true) : null;
  const voiceBlocked = Boolean(notice?.blocked);
  const total = totalLine({ scenes: draft?.scenes.length ?? scenes, pictures, painter, voice: look.voice || undefined, prices, kind: cost?.kind ?? "wallet", walletOff: cost?.kind === "free" && cost.walletOff, demo: cost?.kind === "staff" && cost.demo === true, freeUse: cost?.kind === "staff" && cost.freeUse === true, design });
  const closed = cost?.kind === "closed";

  const board = saved && draft ? revise(saved, draft.scenes) : null;
  const dirty = !!board && saved?.scenes !== draft?.scenes;
  const needsReview = modeChanged || (board ? board.approved !== 3 || dirty || !useFamily || Boolean(board.dynamic)!==dynamic || stale : useFamily);
  function remember(id: string) {
    setResume(id);
    try {
      if (id) localStorage.setItem("family-draft", id);
      else localStorage.removeItem("family-draft");
    } catch {}
  }
  function showBoard(id: string, b: Board) {
    setDraft({ id, title: b.title, caption: b.caption, scenes: b.scenes });
    setSaved(b);
    remember(id);
  }
  async function restore(id: string) {
    if (writing || making || !id || (dirty && !window.confirm("เปิดฉบับล่าสุดและทิ้งการแก้ไขที่ยังไม่ได้บันทึกหรือไม่")))
      return;
    setWriting(true);
    setError(null);
    try {
      const row = await openFamily(id);
      if (!row) {
        remember("");
        setError({ text: "ไม่พบร่างที่ยังแก้ไขได้ในบัญชีนี้" });
        return;
      }
      const { brief, scenes, format = "free", figure } = row.brief;
      setDesign("stage");
      setFamily(true);setDynamic(!!row.script.dynamic);
      setBrief(brief);
      setScenes(scenes);
      setFormat(format);
      setCreative(row.brief.creative === true);
      setWithFigure(!!figure);
      if (figure) setFigure(figure);
      setWritten({ creative: row.brief.creative === true, brief, scenes, format, figure, design: "stage", nums: figure });
      showBoard(id, row.script);
    } catch {
      setError({ text: "เปิดฉบับล่าสุดไม่ได้ ลองอีกครั้ง" });
    } finally {
      setWriting(false);
    }
  }
  async function save(advance: boolean) {
    if (!draft || !board || writing || making) return;
    setWriting(true);
    setError(null);
    try {
      const result = await editFamily(draft.id, board.revision, draft.scenes, advance);
      if ("error" in result) setError({ text: result.error });
      else showBoard(draft.id, result.board);
    } catch {
      setError({ text: "บันทึกไม่สำเร็จ ลองเปิดฉบับล่าสุด" });
    } finally {
      setWriting(false);
    }
  }
  async function write() {
    if(writing||making|| (dirty&&!window.confirm("เขียนใหม่และทิ้งการแก้ไขที่ยังไม่ได้บันทึกหรือไม่")))return;
    setWriting(true);
    setError(null);
    try {
      const r = await writePromptStory({creative, ...writeArgs({ brief, scenes, format, figure: figureAsked, design, stageLook }), ...(useFamily?{family:true,dynamic}:{})});
      if (!r.ok) { setError({ text: r.error }); return; }
      if (r.board) showBoard(r.id, r.board);
      else {
        setDraft({ id: r.id, title: r.title, caption: r.caption, scenes: r.scenes, left: REWRITES_PER_DRAFT });
        setSaved(null);
      }
      setNotes(r.notes);
      // the server's own figure, never the page's preview: devices are checked against what the clip will use
      setWritten({ creative, brief, scenes, figure: figureAsked, format, design, nums: r.figureNums });
    } catch {
      setError({ text: "ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง" });
    } finally {
      setWriting(false);
    }
  }

  async function make() {
    if (needsReview || !draft || !written || !pressing.free()) return;
    setMaking(true);
    setError(null);
    try {
      const r = await pressing.run(() => makePromptStory({
        draftId: draft.id, brief: written.brief, title: draft.title, caption: draft.caption, scenes: draft.scenes, format: written.format,
        style, ...(styleRef && written.design !== "stage" ? { styleRef } : {}), painter, size: board?"portrait":look.size, narrator: look.narrator, ...(look.voice ? { voice: look.voice } : {}), ...(look.paxa ? { paxa: look.paxa } : {}), ...(look.gemini ? { gemini: look.gemini } : {}),
        ...makeArgs(written.design, board?"cream":stageLook), ...(board?{familyRevision:board.revision}:{}), faces: { narrator: narratorFaceFor(look.narrator) }, ...(written.figure ? { figure: written.figure } : {}),
      }, customer));
      if (!r) return;
      if (!r.ok) {
        setError({ text: r.error, contact: r.needContact });
        voiceQuota().then(setQuota).catch(() => undefined);
      } else {
        // the draft is the clip's now: a second press would be refused
        if (board) { setSaved(null); remember(""); }
        setDraft(null);
        setWritten(null);
        setItems(await myVideos("prompt", shelfSize("prompt")));
      }
      setCost(await myCost());
    } catch {
      setError({ text: "ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง" });
    } finally {
      setMaking(false);
    }
  }

  const figureReady = !withFigure || premium !== null;
  const painterWord = (id: string) => `฿${priceBaht(pictureSatang(prices, id) ?? 0)}/รูป`;

  return (
    <div className="mt-5 grid items-start gap-3 lg:grid-cols-[340px_minmax(0,1fr)]">
      <aside className="@container min-w-0 rounded-xl border border-[var(--ct-hair)] bg-[var(--ct-panel)] p-4 pb-0 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
        <div className="-mx-4 -mt-4 mb-4 border-b border-[var(--ct-hair)] px-4 py-2.5">
          <h2 className="font-semibold">เครื่องมือ</h2>
          <p className="mt-0.5 text-xs text-[var(--ct-mute)]">พิมพ์โจทย์ → เขียนบท (ฟรี) → แก้บท → สร้างคลิป</p>
        </div>
        <Step n={1} title="โจทย์" summary={`${PROMPT_FORMATS.find((f) => f.id === format)?.name ?? ""} · ${brief.length.toLocaleString("en-US")}/${BRIEF_MAX.toLocaleString("en-US")}`} first>
          <div className="grid grid-cols-2 gap-1" role="group" aria-label="โหมดเรื่อง">
            <button type="button" aria-pressed={!creative} className={chip(!creative)} onClick={() => { setCreative(false); setError(null); }}>Insurance Story</button>
            <button type="button" aria-pressed={creative} className={chip(creative)} onClick={() => {
              setCreative(true);
              setWithFigure(false);
              if (format === "claimreview") setFormat("free");
              setError(null);
            }}>Creative Story</button>
          </div>
          <textarea
            aria-label="โจทย์" value={brief} maxLength={BRIEF_MAX} rows={10} onChange={(e) => setBrief(e.target.value)}
            placeholder={creative ? "เช่น เส้นชัยของพ่อ ครอบครัวสี่คนออกวิ่งด้วยกัน แต่พ่อกลับพบว่าการเข้าเส้นชัยพร้อมลูกสำคัญกว่าการชนะ" : "เช่น ลูกค้าเป็นพ่อค้าออนไลน์ อายุ 40 ไม่มีประกันกลุ่ม กลัวป่วยแล้วร้านต้องหยุด อยากเล่าให้เห็นว่าเงินก้อนช่วยร้านได้ยังไง"}
            className="min-h-[220px] w-full resize-y rounded-lg border border-[var(--ct-line)] bg-[var(--ct-ground)] px-3 py-2 text-sm"
          />
          <p className="text-xs text-[var(--ct-mute)]">{creative ? "เรื่องทั่วไป นิทาน หรือหนังสั้น" : "เรื่องประกันและการเงินครอบครัวเท่านั้น"} · {brief.length.toLocaleString("en-US")}/{BRIEF_MAX.toLocaleString("en-US")} ตัวอักษร</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="รูปแบบบท">
            {PROMPT_FORMATS.filter((f) => !creative || f.id !== "claimreview").map((f) => <button key={f.id} type="button" role="radio" aria-checked={format === f.id} className={chip(format === f.id)} onClick={() => setFormat(f.id)}>{f.name}</button>)}
          </div>
          {format === "claimreview" && <p className="text-xs text-[var(--ct-warn-ink)]">ไม่ใส่ชื่อลูกค้า ตัวเลขตามที่คุณพิมพ์</p>}
        </Step>
        <Step n={2} title={design === "stage" ? "หน้าตาคลิป" : "หน้าตาคลิป และสไตล์รูป"} summary={`${scenes} ฉาก`}>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="หน้าตาคลิป">
            {DESIGNS.map((d) => <button key={d.id} type="button" role="radio" aria-checked={design === d.id} className={chip(design === d.id)} onClick={() => pickDesign(d.id)}>{d.name}{d.tag && <span className="ml-1.5 rounded-full bg-[var(--bot-red)] px-1.5 py-0.5 align-middle text-[11px] font-semibold leading-none text-white">{d.tag}</span>}</button>)}
          </div>
          {design==="stage" && <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={family&&dynamic} className={chip(family&&dynamic)} onClick={()=>{setFamily(true);setDynamic(true)}}>ลายเส้น A · AI ออกแบบตามบท</button>
            <button type="button" aria-pressed={family&&!dynamic} className={chip(family&&!dynamic)} onClick={()=>{setFamily(true);setDynamic(false)}}>ลายเส้นครอบครัว · A</button>
            <button type="button" aria-pressed={!family} className={chip(!family)} onClick={()=>setFamily(false)}>สไตล์เดิม</button>
          </div>}
          {useFamily?<p className="text-xs text-[var(--ct-mute)]">{dynamic?"อนุมัติบท → AI ออกแบบตัวละครและท่าทาง → ตรวจช็อต":"พ่อกับลูกสาว · เขียนบท → ยืนยันสไตล์ → AI จัดช็อต → ตรวจเวลา"}</p>:<StageLookChips design={design} look={stageLook} onPick={pickStageLook} />}
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="จำนวนฉาก">
            {SCENES.map((n) => <button key={n} type="button" role="radio" aria-checked={scenes === n} className={chip(scenes === n)} onClick={() => setScenes(n)}>{n} ฉาก</button>)}
          </div>
          <StyleChips design={design} style={style} onPick={setStyle} />
          {design !== "stage" && styles.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium">ภาพอ้างอิงสไตล์จากคลัง (ไม่บังคับ)</p>
              <div role="radiogroup" aria-label="ภาพอ้างอิงสไตล์จากคลัง (ไม่บังคับ)" className="flex gap-2 overflow-x-auto pb-1">
                <button type="button" role="radio" aria-checked={!styleRef} className={`shrink-0 self-center ${chip(!styleRef)}`} onClick={() => setStyleRef("")}>ไม่ใช้</button>
                {styles.map((s) => {
                  const on = styleRef === s.id;
                  return (
                    <button
                      key={s.id} type="button" role="radio" aria-checked={on} aria-label={s.name} onClick={() => setStyleRef(s.id)}
                      className={`flex min-h-11 w-20 shrink-0 flex-col items-center gap-1 rounded-lg border-2 bg-[var(--ct-ground)] p-1 ${on ? "border-[var(--ct-solid)]" : "border-[var(--ct-line)] hover:border-[var(--ct-accent)]"}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- the upload route's own picture, behind the viewer's sign-in */}
                      <img src={`/api/library-upload?id=${s.id}&n=0`} alt="" loading="lazy" className="size-16 rounded object-cover" />
                      <span className={`w-full truncate text-center text-xs ${on ? "font-medium text-[var(--ct-accent)]" : "text-[var(--ct-mute)]"}`}>{s.name}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[var(--ct-mute)]">AI เลียนโทนสีและลายเส้นได้คร่าวๆ ไม่ตรงทุกเส้น</p>
            </div>
          )}
          {design !== "stage" && (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="คุณภาพรูป">
              {PAINTERS.map((p) => <button key={p.id} type="button" role="radio" aria-checked={painter === p.id} className={chip(painter === p.id)} onClick={() => setPainter(p.id)}>{p.name} {painterWord(p.id)}</button>)}
            </div>
          )}
        </Step>
        {!creative && <Step n={3} title="ใส่เบี้ยจริงจากตาราง (ไม่ใส่ก็ได้)" summary={withFigure ? "ใส่เบี้ยจริง" : "ไม่ใส่"}>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={chip(!withFigure)} onClick={() => setWithFigure(false)}>ไม่ใส่</button>
            <button type="button" className={chip(withFigure)} onClick={() => setWithFigure(true)}>ใส่เบี้ยจริง</button>
          </div>
          {withFigure && <FigurePicker value={figure} onChange={setFigure} onPremium={setPremium} />}
        </Step>}
        <Step n={creative ? 3 : 4} title={design === "stage" ? "เสียงและขนาด" : "หน้าตาคลิป"} summary="">
          <LookStep portraitOnly={useFamily||!!board} look={look} pick={pickLook} customer={customer} setCustomer={setCustomer} eleven={eleven} paxa={paxa} prices={prices} />
        </Step>

        {/* what it costs and the buttons: pinned to the foot of the tools, always in view */}
        <div className="sticky bottom-0 -mx-4 space-y-2 border-t border-[var(--ct-hair)] bg-[var(--ct-panel)] px-4 pb-4 pt-3 shadow-[0_-6px_16px_rgba(0,0,0,0.08)]">
          {error && (
            <p role="alert" className="rounded-lg bg-[var(--ct-alert-bg)] px-3 py-2 text-sm text-[var(--ct-alert)]">
              {error.text}{" "}
              {error.contact && <Link href="/studio/account" className="font-medium underline">ไปที่บัญชีของฉัน</Link>}
              {!error.contact && error.text.includes("กระเป๋า") && <Link href="/studio/wallet" className="font-medium underline">เติมเงิน</Link>}
            </p>
          )}
          {notice && (
            <p role="status" className={notice.ok ? "rounded-lg bg-[var(--ct-soft)] px-3 py-2 text-sm text-[var(--ct-accent)]" : "rounded-lg border border-[var(--ct-warn-line)] bg-[var(--ct-warn-bg)] px-3 py-2 text-sm text-[var(--ct-warn-ink)]"}>{notice.text}</p>
          )}
          {draft && (
            <>
              {!board && useFamily && <p role="status">กดเขียนใหม่ทั้งบทเพื่อใช้ลายเส้น A</p>}
              {board && (!useFamily||stale||Boolean(board.dynamic)!==dynamic) && <p role="status">กลับไปใช้โจทย์และโหมดเดิม หรือเขียนบทใหม่</p>}
              {!board && stale && <p role="status" className="text-xs text-[var(--ct-warn-ink)]">{modeChanged ? "กลับไปใช้โหมดเดิม หรือเขียนบทใหม่" : staleWords(written!.design, design)}</p>}
              {missing !== null && <p role="status" className="text-xs text-[var(--ct-alert)]">{needPictureWords(missing + 1)}</p>}
              {gap !== null && <p role="status" className="text-xs text-[var(--ct-alert)]">{needLayoutWords(gap + 1)}</p>}
              <p className="rounded-lg bg-[var(--ct-soft)] px-3 py-2 text-sm tabular-nums">
                <b>ยอดตอนกดสร้างคลิป</b><br />{total.text}
                {cost?.kind === "wallet" && <><br /><span className="text-xs text-[var(--ct-mute)]">ยอดคงเหลือ {cost.balance}</span></>}
              </p>
              <button
                type="button" onClick={() => void make()} disabled={needsReview || making || writing || closed || voiceBlocked || Boolean(total.blocked) || missing !== null || gap !== null}
                className="w-full rounded-lg bg-[var(--ct-solid)] px-5 py-2.5 text-sm font-medium text-[var(--ct-solid-ink)] hover:opacity-90 disabled:opacity-50"
              >
                {making ? "กำลังเริ่ม…" : total.baht === "0" || total.blocked ? "สร้างคลิป" : `สร้างคลิป ฿${total.baht}`}
              </button>
            </>
          )}
          {closed && <p className="rounded-lg bg-[var(--ct-alert-bg)] px-3 py-2 text-sm text-[var(--ct-alert)]">ใช้วิดีโอฟรีครบแล้ว</p>}
          <button
            type="button" onClick={write} disabled={writing || making || !briefOk || !figureReady}
            className={draft ? "w-full rounded-lg border border-[var(--ct-solid)] px-5 py-2.5 text-sm font-medium text-[var(--ct-accent)] hover:bg-[var(--ct-soft)] disabled:opacity-50" : "w-full rounded-lg bg-[var(--ct-solid)] px-5 py-2.5 text-sm font-medium text-[var(--ct-solid-ink)] hover:opacity-90 disabled:opacity-50"}
          >
            {writing ? "กำลังเขียนบท…" : draft ? "เขียนใหม่ทั้งบท (ฟรี)" : "เขียนบท (ฟรี)"}
          </button>
          <p className="text-xs text-[var(--ct-mute)]">เขียนได้ 20 ครั้งต่อชั่วโมง กดเขียนใหม่กี่ครั้งก็ได้ จ่ายเมื่อกด “สร้างคลิป” เท่านั้น</p>
        </div>
      </aside>

      <section aria-label="บทและวิดีโอ" className="studio-desk min-w-0 space-y-4 rounded-xl border border-[var(--ct-hair)] p-3 lg:min-h-[70dvh] lg:self-stretch">
        {resume && !board && <button className={chip(false)} disabled={writing||making} type="button" onClick={()=>void restore(resume)}>เปิดร่างลายเส้น A ล่าสุด</button>}
        {draft && board && <FamilyEditor key={draft.id} board={board} dirty={dirty} busy={writing||making} save={save} reload={()=>void restore(draft.id)} onChange={scenes=>setDraft({...draft,scenes})}/>}
        {draft && !board && <ScriptEditor draft={draft} design={designArg(written?.design ?? design)} stageLook={stageLook} size={look.size} notes={notes} onChange={setDraft} forDevice={forDevice} tax={tax} assets={assets} startAsset={startAsset} />}
        <ClipList board="prompt" items={items} setItems={setItems} pages={pages} />
      </section>
    </div>
  );
}
