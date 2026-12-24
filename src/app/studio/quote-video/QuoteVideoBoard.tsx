"use client";
import { LpRiderPicker } from "./LpRiderPicker";
import type { LpRiderMenu } from "@/lib/quote-video/lp-rider-menu";
import Link from "next/link";
import { useFreshLinks } from "./fresh-links";
import { useEffect, useRef, useState } from "react";
import type { CostView } from "@/lib/quote-video/make";
import type { VideoStart } from "@/lib/quote-video/link";
import type { TwelvePlDividend } from "@/lib/quote-video/twelvepl";
import { GS_PLANS, gsPlanName, gsPlanPage, gsPlanTerms, type GsPlan } from "@/lib/quote-video/gsaving";
import type { Product, VideoInput, VideoLength, VideoStyle } from "@/lib/quote-video/script";
import type { PlbVariant } from "@/lib/quote-video/plb";
import type { LifeTreasureVariant } from "@/lib/quote-video/lifetreasure";
import { DEFAULT_THEME, readTheme, STANDING_THEMES, THEME_LABELS, type ThemeKey } from "@/lib/quote-video/theme-keys";
import { QUOTE_VIDEO_COLORS, RECIPE_COLORS } from "@/lib/card-theme";
import { nextRecipe, readRecipe, RECIPE_NAMES, type RecipeKey } from "@/lib/quote-video/recipe-keys";
import { EASYPROTECT_SUMS, LIFETREASURE_SUMS, PLB_SUMS } from "@/lib/quote-pdf/pages";
import { CI123_SUMS, sumWords as ciSumWords } from "@/lib/ci123-cta";
import { CANCER_SUMS, CANCER_TIERS } from "@/lib/cancer-cta";
import { PA_FAMILIES, paPremium, type PaFamilyId } from "@/lib/pa-plans";
import { paClassesTaken, paPlanOf } from "@/lib/quote-video/pa";
import { GROUP_KIND_NAME, GROUP_KIND_SHORT, groupPlanWord } from "@/lib/quote-video/group";
import { GROUP_BIZ, type GroupKind, type GroupPick } from "@/lib/quote-video/group-pick";
import { GI, PRODUCT_LIMITS } from "@/lib/group-insurance/data";
import type { ElevenChoice } from "@/lib/voice/elevenlabs";
import { priceBaht, videoPriceKey, type PriceKey, type Prices } from "@/lib/wallet/prices";
import { formatBaht } from "@/lib/wallet/money";
import { FREE_USE } from "@/lib/wallet/note";
import type { VideoBrief, WrittenLines } from "@/lib/quote-video/brief";
import { REWRITES, StoryBrief, type ScriptState } from "./StoryBrief";
import type { VideoSize } from "@/lib/quote-video/timeline";
import type { PayMode } from "@/calc/types";
import { ClipList } from "./ClipList";
import { geminiOf, PAXA_NOTE, paxaOf, VoicePicker } from "./VoicePicker";
import { NO_PAXA, paxaVoice, type PaxaOffer } from "@/lib/voice/paxa";
import { GEMINI_DEFAULT, geminiVoice, type GeminiChoice } from "@/lib/voice/gemini";
import { makeFhcVideo, makeVideo, myCost, myVideos, previewQuote, previewScript, voiceQuota, type FhcChoice, type Preview, type VideoItem, type VoiceQuota } from "./actions";
import { useClipWatch } from "./useClipWatch";
import { DuplicateAsk, pressWords, STARTED_TONE, usePress } from "./usePress";
import { ELEVEN_TO_GOOGLE, voiceNotice } from "@/lib/quote-video/voice-quota";
import { useElevenOff } from "./useElevenOff";
import { VIDEO_LANGS, type VideoLang } from "@/lib/quote-video/video-words";
import { LANG_NAME } from "@/lib/ihealthy-lang";
import { shelfSize } from "./shelf";
import { canBeDark, ipadName, isIpadLook, looksFor, type IpadLook } from "@/lib/quote-video/ipad-look-names";
import { CustomerPhoto, type CustomerPhotoPick } from "./CustomerPhoto";
import { PHOTO_CONSENT } from "@/lib/quote-video/customer-photo";

const chip = (on: boolean) =>
  `min-h-11 rounded-full border px-4 py-1.5 text-sm ${on ? "border-[var(--ct-solid)] bg-[var(--ct-soft)] font-medium text-[var(--ct-accent)]" : "border-[var(--ct-line)] text-[var(--ct-mute)] hover:bg-[var(--ct-ground)]"}`;
const field = "w-full rounded-lg border border-[var(--ct-line)] bg-[var(--ct-panel)] px-3 py-2 text-sm";
const label = "mb-1 block text-sm font-medium";

/** what the next clip costs, under the button (คลิปเล่าเรื่อง's board too) */
/**
 * `total`: the clip's whole price when its voice or AI cut-outs add to the look's (previewQuote),
 * said as the look plus the extra, so the button never says less than the wallet will hold
 * (owner, 2026-10-18)
 */
export function costLine(c: CostView | null, key: PriceKey, total?: number): { text: string; blocked: boolean; topUp: boolean } | null {
  if (!c) return null;
  if (c.kind === "staff") return { text: c.demo ? "บัญชีทดลอง ใช้ฟรี" : c.freeUse ? FREE_USE : "เจ้าของใช้ฟรี", blocked: false, topUp: false };
  if (c.kind === "free") return { text: `ใช้วิดีโอฟรี 1 ครั้ง · เหลือ ${c.left}/${c.of} ครั้ง`, blocked: false, topUp: false };
  // an agent who never had free clips is not told they used them up (owner, 2026-10-18)
  if (c.kind === "closed") return { text: c.noFree ? "ตอนนี้ยังใช้เครดิตและกระเป๋าเงินไม่ได้" : "ใช้วิดีโอฟรีครบแล้ว", blocked: true, topUp: false };
  const base = c.prices[key];
  if (!base) return null;
  const extra = total !== undefined && Number.isFinite(total) ? total - base.satang : 0;
  const p = extra > 0
    ? { price: `${formatBaht(total!)} (คลิป ${base.price} + เสียง/ภาพ ${formatBaht(extra)})`, enough: c.satang >= total! }
    : base;
  // a member's pass pays from its credit first, then their own money (owner, 2026-10-17)
  if (c.credit) {
    return p.enough
      ? { text: `หักจากเครดิตและกระเป๋า ${p.price} (คงเหลือ ${c.balance})`, blocked: false, topUp: false }
      : { text: `เครดิตและเงินในกระเป๋าไม่พอ (คลิปนี้ ${p.price} · คงเหลือ ${c.balance})`, blocked: true, topUp: true };
  }
  return p.enough
    ? { text: `ใช้วิดีโอฟรีครบแล้ว · หักจากกระเป๋า ${p.price} (ยอดคงเหลือ ${c.balance})`, blocked: false, topUp: false }
    : { text: `ยอดในกระเป๋าไม่พอ (คลิปนี้ ${p.price} · ยอดคงเหลือ ${c.balance})`, blocked: true, topUp: true };
}

const PRODUCTS: { code: Product; name: string; page: string }[] = [
  { code: "LIFEPROTECT", name: "Life Protect", page: "/lifeprotect" },
  { code: "ISHIELD", name: "iShield", page: "/ishield" },
  { code: "IHEALTHY", name: "iHealthy Ultra", page: "/ihealthy-ultra" },
  { code: "PENSION", name: "บำนาญ 95", page: "/bumnan95" },
  { code: "LEGACY", name: "มรดก", page: "/legacy" },
  { code: "PLB", name: "Protection Life", page: "/plb" },
  // one entry for both plans: the form's แบบ picks 15/8 or 25/5 (owner, 2026-11-16)
  { code: "GSAVING", name: "Global Savings", page: "/global-saving" },
  { code: "TWELVEPL", name: "12PL", page: "/12pl" },
  { code: "EASYPROTECT", name: "Easy Protect 6", page: "/easyprotect" },
  { code: "LIFETREASURE", name: "Life Treasure", page: "/lifetreasure" },
  { code: "CI123", name: "CI 123", page: "/ci123" },
  { code: "CANCER", name: "ประกันมะเร็ง", page: "/cancer" },
  { code: "PA", name: "PA อุบัติเหตุ", page: "/pa" },
  { code: "GROUP", name: "ประกันกลุ่ม", page: "/group-insurance" },
];
/** the plan dropdown's value for สรุป FHC, which is its own kind, not a product */
const PICK_FHC = "__fhc";
/** ประกันกลุ่ม's group as the form opens on it: the mockup's, 20 people, business type 1, plan 3 with its rider 3 */
const GROUP_START: GroupPick = { biz: "biz1", plan: 3, rider: 3, count: 20 };
/** PA's plan as the form opens on it, the /pa page's own: Platinum 02, class 1 */
const PA_START = "PAP02";
/** a PA plan's button, as the page's: the short name and the sum, "02 · 2 ล้าน" */
const paPlanWord = (death: number) => (death >= 1_000_000 ? `${death / 1_000_000} ล้าน` : `${death / 100_000} แสน`);
/** a cancer package as the form names it: "ทุน 500,000 · วันละ 2,000" */
const cancerWord = (cpr: number) => `ทุน ${cpr.toLocaleString("en-US")} · วันละ ${(CANCER_TIERS.find((x) => x.cpr === cpr)?.hic ?? 0).toLocaleString("en-US")}`;
/** Global Savings' index returns the agent picks the clip's example at (owner, 2026-10-20): −1% to +5% */
const GS_RATE_CHOICES = [-1, 0, 1, 2, 3, 4, 5];
const gsRateWord = (r: number) => `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r)}%`;
/** 12 พีแอล: the company's dividend example the clip shows (owner, 2026-11-26, ก): none, 2 or 3 */
const TP_DIVIDENDS: { value: TwelvePlDividend; name: string }[] = [{ value: 0, name: "ไม่รวม" }, { value: 2, name: "ตัวอย่างที่ 2" }, { value: 3, name: "ตัวอย่างที่ 3" }];
/** Protection Life's sums as its page's slider steps them (owner, 2026-10-14): "3 แสน", "1.5 ล้าน" */
const plbSumWord = (n: number) => (n >= 1_000_000 ? `${n / 1_000_000} ล้าน` : `${n / 100_000} แสน`);
/** มรดก's sizes (owner, 2026-10-14): the bundle's ten tiers, a million each */
const LEGACY_TIERS = Array.from({ length: 10 }, (_, i) => i + 1);
/** the plans with a list of paying terms by variant */
const termed = (p: Product): p is "LIFEPROTECT" | "ISHIELD" | "PLB" | "LIFETREASURE" => p === "LIFEPROTECT" || p === "ISHIELD" || p === "PLB" || p === "LIFETREASURE";
type PensionPay = "6" | "untilAnnuity";
const PENSION_STARTS = [55, 60, 65, 70];
/** the monthly pension in a sum, as the engine and the page say it (calc/pension/engine.ts MONTHLY_FACTOR_FIRST) */
const pensionMonthly = (sum: number) => Math.round(sum * 0.0127);
const TERMS: Record<"LIFEPROTECT" | "ISHIELD" | "PLB" | "LIFETREASURE", { variant: string; years: number }[]> = {
  // จ่ายถึงอายุ 99 is Life Protect's third term (owner, 2026-10-11: it had gone missing)
  LIFEPROTECT: [{ variant: "WLF09H", years: 9 }, { variant: "WLF19H", years: 19 }, { variant: "WLF99H", years: 99 }],
  ISHIELD: [{ variant: "WLCI05", years: 5 }, { variant: "WLCI10", years: 10 }, { variant: "WLCI15", years: 15 }, { variant: "WLCI20", years: 20 }],
  // Protection Life (owner, 2026-10-14): paid and covered alike
  PLB: [{ variant: "PLB05", years: 5 }, { variant: "PLB10", years: 10 }, { variant: "PLB12", years: 12 }, { variant: "PLB15", years: 15 }],
  // ไลฟ์เทรเชอร์ (owner, 2026-11-26): its page's three paying terms
  LIFETREASURE: [{ variant: "H99F06A", years: 6 }, { variant: "H99F12A", years: 12 }, { variant: "H99F18A", years: 18 }],
};
const NARRATOR_KEY = "quote-video-narrator";
const SIZE_KEY = "quote-video-size";
/** the rest of step 4, remembered too (owner, 2026-10-12) */
const LENGTH_KEY = "quote-video-length";
/** แอนิเมชันแบบใหม่ or แบบธรรมดา, picked last time in this browser (owner, 2026-12-17) */
const ART_KEY = "quote-video-art";
const PAD_KEY = "quote-video-pad";
/** the language an iHealthy clip was told in last time (owner, 2026-10-15) */
const LANG_KEY = "quote-video-lang";
const THEME_KEY = "quote-video-theme";
/** สีของฉัน's colour, kept in this browser (owner, 2026-10-20) */
/** น้องโล่ and the carried figures, kept in this browser (owner, 2026-10-20); on unless turned off here */
const MASCOT_KEY = "quote-video-mascot";
/** ลูกเล่นคลิปใหม่'s music, on unless turned off here (owner, 2026-10-20; src/lib/quote-video/fx.ts) */
const MUSIC_KEY = "quote-video-music";
const CARRY_KEY = "quote-video-carry";
/** โจทย์การเล่า as it was left: the technique, the customer, the loop (owner, 2026-10-13) */
const BRIEF_KEY = "quote-video-brief";
/**
 * การเล่า (owner, 2026-11-12, ก ก, mockup https://claude.ai/artifact/4hZKq9XDjrKwnA9cS1qgbU): สุ่มให้, one of the สูตรคลิป,
 * or แบบเดิม, kept in this browser; and the recipe this browser made last, so สุ่มให้ gives another next time (spec, Form)
 */
const TELL_KEY = "quote-video-recipe-choice";
const LAST_RECIPE_KEY = "quote-video-last-recipe";
type Tell = "random" | RecipeKey | "old";
const readTell = (v: unknown): Tell | undefined => (v === "random" || v === "old" ? v : readRecipe(v));
// the mockup's words; เส้นชีวิต's ages are the example quote's, so they are said as an example
const TELL_HINT: Record<Tell, string> = {
  random: "กดสร้างแต่ละครั้งได้สูตรที่ไม่ซ้ำครั้งก่อน",
  ask: "พื้นเหลือง ตัวหนังสือหนา เปิดด้วยคำถามแล้วตอบด้วยตัวเลข",
  life: "พื้นเขียวเข้ม เส้นทองวิ่งตามอายุ เช่น 35 → 53 → 60 → 99",
  versus: "พื้นขาว เทียบเบี้ยที่จ่ายกับเงินที่ได้คืนเป็นแท่ง",
  old: "Motion Graphic แบบที่ใช้อยู่ทุกวันนี้ เลือกธีมและความยาวได้",
};
/** the rows a recipe does not use fold into this one line (owner, 2026-11-12, 2ก) */
const RECIPE_FOLD = "สูตรนี้มีสี ความยาว และบทของตัวเอง · ยาวประมาณ 25 วินาที · ไม่ใส่ชื่อลูกค้า · ราคาเท่า Motion Graphic · ใช้ «แบบเดิม» ในการเล่าเพื่อเลือกธีม";
/** สุ่มให้'s little picture: the three recipes' grounds side by side */
const RANDOM_TILE = `linear-gradient(135deg, ${RECIPE_COLORS.ask.yellow} 0 33%, ${RECIPE_COLORS.life.ground} 33% 66%, ${RECIPE_COLORS.versus.blue} 66%)`;
/** the four lengths (owner, 2026-10-13: up to 2 minutes; told.ts sceneOrder) */
const LENGTH_CHOICES: { length: VideoLength; name: string; hint: string }[] = [
  { length: "short", name: "สั้น · ~15 วินาที", hint: "3 ฉาก: ตัวเลขเด่น · ราคา · ชวนทัก ไม่ใส่ชื่อลูกค้า เหมาะลงเพจเป็น Reels" },
  { length: "full", name: "เต็ม · ~50 วินาที", hint: "เล่าครบ 5 ฉากพร้อมตารางมูลค่า ใส่ชื่อลูกค้าได้" },
  { length: "long", name: "ยาว · ~90 วินาที", hint: "7 ฉาก: เพิ่มเรื่องของลูกค้า และถาม-ตอบ 2 ข้อ" },
  { length: "max", name: "2 นาที", hint: "9 ฉาก: เพิ่มเรื่องของลูกค้า เทียบกับเก็บเงินเอง ถาม-ตอบ และขั้นตอนเริ่มต้น · รองรับการโพสต์เป็นวิดีโอเพจ" },
];
/** the three shapes (owner, 2026-10-11, mockup https://claude.ai/artifact/8bhEgAdp4pCBiv581F1weq); icons only (owner ก, 2026-10-20, mockup https://claude.ai/artifact/5sAgpnxR8WqbzoB5QrQu4t) */
/** วิดีโอเทียบ 4 แผน's instalments, as the iHealthy Ultra Package page names them */
const ALL4_MODES: { mode: PayMode; name: string }[] = [
  { mode: "annual", name: "รายปี" }, { mode: "semi", name: "ราย 6 เดือน" }, { mode: "monthly", name: "รายเดือน" },
];

const SIZE_CHOICES: { size: VideoSize; name: string; ratio: string; shape: [number, number] }[] = [
  { size: "portrait", name: "แนวตั้ง 9:16", ratio: "9:16", shape: [16, 28] },
  { size: "square", name: "จัตุรัส 1:1", ratio: "1:1", shape: [24, 24] },
  { size: "landscape", name: "แนวนอน 16:9", ratio: "16:9", shape: [32, 18] },
];
const HOOK_WORD: Record<VideoBrief["hook"], string> = { question: "ถามสะกิด", shock: "ตัวเลขช็อก", myth: "สวนความเชื่อ", story: "เล่าเรื่อง", list: "ลิสต์ 3 ข้อ", plain: "ตรงไปตรงมา", auto: "ระบบเลือกฮุก" };

/** one numbered step of the form, with what it holds in a few words beside its heading */
export function Step({ n, title, summary, first, children }: { n: number; title: string; summary: string; first?: boolean; children: React.ReactNode }) {
  return (
    <section className={`space-y-3 ${first ? "pb-4" : "border-t border-[var(--ct-hair)] py-4"}`}>
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--ct-solid)] text-xs font-semibold text-[var(--ct-solid-ink)]">{n}</span>
        <h2 className="font-semibold">{title}</h2>
        {summary && <span className="ml-auto min-w-0 truncate text-right text-xs text-[var(--ct-mute)]">{summary}</span>}
      </div>
      {children}
    </section>
  );
}

export function SizePicker({ size, pick }: { size: VideoSize; pick: (s: VideoSize) => void }) {
  return (
    <div>
      <span className={label}>ขนาดวิดีโอ</span>
      <div className="flex flex-wrap gap-2">
        {SIZE_CHOICES.map((c) => (
          <button key={c.size} type="button" onClick={() => pick(c.size)} title={c.name} aria-label={c.name} aria-pressed={size === c.size}
            className={`flex h-[72px] w-[72px] flex-col items-center justify-center gap-1.5 rounded-xl border text-xs tabular-nums ${size === c.size ? "border-[var(--ct-solid)] bg-[var(--ct-soft)] text-[var(--ct-accent)]" : "border-[var(--ct-line)] text-[var(--ct-mute)] hover:bg-[var(--ct-ground)]"}`}>
            <span aria-hidden className="shrink-0 rounded-[3px] border-2 border-current opacity-80" style={{ width: c.shape[0], height: c.shape[1] }} />
            <span aria-hidden>{c.ratio}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
const VOICE_KEY = "quote-video-eleven";
const PAXA_KEY = "quote-video-paxa";
const GEMINI_KEY = "quote-video-gemini";
/**
 * a voice's sample in the clip's language: the 15-second iHealthy lines, read by Kore or Orus (owner,
 * 2026-10-15); the other 28 have their Thai sample only
 */
const sampleIn = (g: GeminiChoice, lang: VideoLang) => (lang === "th" || g.name !== GEMINI_DEFAULT[g.sex] ? g.sample : `/voice-samples/gemini-${g.sex}-${lang}.mp3`);
const DEFAULT_TERM = { LIFEPROTECT: "WLF19H", ISHIELD: "WLCI10", PLB: "PLB12", LIFETREASURE: "H99F12A" } as const;
/** the plans a clip compares, the main one included (owner, 2026-10-11: three fit a phone screen) */
const MAX_COMPARE = 3;

export interface PlanChoice { code: string; name: string }

export function QuoteVideoBoard({ ihuPlans, ages, pensionAges, initial, cost: firstCost, start, pages, eleven, paxa: paxaOn = NO_PAXA, fhc, quota: firstQuota, prices, fx = false, hide = [], riderMenu, tpRiderMenu }: {
  /** 12 พีแอล's, the same riders on its own table */
  tpRiderMenu?: LpRiderMenu;
  /** Life Protect's riders as its page offers them, for the form's own picker (lp-rider-menu.ts) */
  riderMenu?: LpRiderMenu;
  ihuPlans: PlanChoice[]; initial: VideoItem[] | null; cost: CostView | null; start?: VideoStart;
  /** ตั้งค่าส่วนตัว (owner, 2026-11-14): the instalments this agent switched off; the server applies them to the clip, the form only stops offering them */
  hide?: PayMode[];
  /** the owner's price list (/admin/wallet), for the prices on the chips */
  prices: Prices;
  /** Gemini's voice used up for the day, and when it comes back; null while it is there */
  quota: VoiceQuota | null;
  /** the agent's FHC customers, for วิดีโอสรุป FHC (owner, 2026-10-12) */
  fhc: FhcChoice[];
  /** the ages each product sells at, for the age dropdown */
  ages: Record<Product, { min: number; max: number }>;
  /** บำนาญ 95: the pension ages each age may choose, for each way of paying */
  pensionAges: Record<PensionPay, Record<number, number[]>>;
  /** the Pages the owner may put a clip on; empty for everyone else, who see no button */
  pages: { id: string; name: string }[];
  /** the ElevenLabs voices this viewer may pick; empty hides the AI-voice switch */
  eleven: ElevenChoice[];
  /** Paxa's voices, and whether it reads a clip that named none */
  paxa?: PaxaOffer;
  /** this viewer's clips get ลูกเล่นคลิปใหม่ (fx-switch.ts): the music switch shows */
  fx?: boolean;
}) {
  // a plan page's shortcut (owner, 2026-10-11) fills the form with the quote it was showing
  const startProduct = start?.product && start.product !== "FHC" ? start.product : "LIFEPROTECT";
  // a quote, or one FHC customer's summary (the customer page's button opens this one)
  const [kind, setKind] = useState<"quote" | "fhc">(start?.product === "FHC" ? "fhc" : "quote");
  const [fhcId, setFhcId] = useState(start?.fhc && fhc.some((c) => c.id === start.fhc) ? start.fhc : fhc[0]?.id ?? "");
  // the name goes in unless the agent takes the tick off (owner, 2026-10-12)
  const [withName, setWithName] = useState(true);
  const fhcPick = fhc.find((c) => c.id === fhcId);
  // the size picked last time, kept in this browser only (owner, 2026-10-11: like the voice)
  const [pickedSize, setSize] = useState<VideoSize>("portrait");
  useEffect(() => {
    try {
      const kept = localStorage.getItem(SIZE_KEY);
      if (kept === "square" || kept === "landscape") setSize(kept);
    } catch { /* storage closed: portrait stands */ }
  }, []);
  function pickSize(s: VideoSize) {
    setSize(s);
    try { localStorage.setItem(SIZE_KEY, s); } catch { /* not remembered, still used */ }
  }
  // แอนิเมชันแบบใหม่ (owner, 2026-12-17: "สร้างวิดีโออาจจะมีให้เลือก ว่าเป็นอนิเมชั่น แบบใหม่ กับแบบธรรมดา"): the same
  // แบบปกติ clip, its scenes and voice, drawn as the stick-figure stage; upright only, kept in this browser
  const [pickedArt, setArt] = useState<"card" | "stick" | "whiteboard" | "ipad">("card");
  useEffect(() => {
    try { const a = localStorage.getItem(ART_KEY); if (a === "stick" || a === "whiteboard" || a === "ipad") setArt(a); } catch { /* storage closed: แบบธรรมดา stands */ }
  }, []);
  // เขียนบน iPad's page (owner, 2026-12-24: he picked every sample look, and sent stills with a black page): kept in this browser too
  const [pickedPad, setPad] = useState<IpadLook | "book">("book"), [padNight, setNight] = useState(false);
  useEffect(() => {
    try { const [l, n] = (localStorage.getItem(PAD_KEY) ?? "").split(":"); if (isIpadLook(l)) setPad(l); if (n === "dark") setNight(true); } catch { /* storage closed: the white note book stands */ }
  }, []);
  function pickPad(l: IpadLook | "book", night: boolean) {
    setPad(l); setNight(night);
    try { localStorage.setItem(PAD_KEY, `${l}:${night ? "dark" : "light"}`); } catch { /* not remembered, still used */ }
  }
  // รูปลูกค้า (owner chose 1, 2026-12-21): kept for this page only, never stored in the browser
  const [photo, setPhoto] = useState<CustomerPhotoPick | null>(null);
  function pickArt(a: "card" | "stick" | "whiteboard" | "ipad") {
    setArt(a);
    try { localStorage.setItem(ART_KEY, a); } catch { /* not remembered, still used */ }
  }
  const startVariant = termed(startProduct) && start?.variant && TERMS[startProduct].some((x) => x.variant === start.variant)
    ? start.variant : termed(startProduct) ? DEFAULT_TERM[startProduct] : DEFAULT_TERM.LIFEPROTECT;
  const [product, setProduct] = useState<Product>(startProduct);
  const [narrator, setNarrator] = useState<"F" | "M">("F");
  // the voice picked last time, kept in this browser only (owner, 2026-10-11)
  useEffect(() => {
    try { if (localStorage.getItem(NARRATOR_KEY) === "M") setNarrator("M"); } catch { /* storage closed: the default stands */ }
  }, []);
  function pickNarrator(n: "F" | "M") {
    setNarrator(n);
    try { localStorage.setItem(NARRATOR_KEY, n); } catch { /* not remembered, still used */ }
  }
  // the AI-voice switch (owner, 2026-10-11): an ElevenLabs voice's id, or "" for Gemini
  const [voice, setVoice] = useState("");
  useEffect(() => {
    try {
      const kept = localStorage.getItem(VOICE_KEY) ?? "";
      if (eleven.some((v) => v.id === kept)) setVoice(kept);
    } catch { /* storage closed: Gemini stands */ }
  }, [eleven]);
  function pickVoice(id: string) {
    setVoice(id);
    try { localStorage.setItem(VOICE_KEY, id); } catch { /* not remembered, still used */ }
  }
  // one of Gemini's 30 voices (owner, 2026-10-17), or "" for the narrator's own; kept like the others
  const [gemini, setGemini] = useState("");
  useEffect(() => {
    try {
      const kept = geminiVoice(localStorage.getItem(GEMINI_KEY));
      if (kept) setGemini(kept.name);
    } catch { /* storage closed: the narrator's own stands */ }
  }, []);
  function pickGemini(name: string) {
    setGemini(name);
    try { localStorage.setItem(GEMINI_KEY, name); } catch { /* not remembered, still used */ }
  }
  // one of Paxa's voices (owner, 2026-12-20), or "" for none picked; kept like the others
  const [paxa, setPaxa] = useState("");
  useEffect(() => {
    try {
      const kept = paxaVoice(localStorage.getItem(PAXA_KEY));
      if (kept) setPaxa(kept.id);
    } catch { /* storage closed: none picked */ }
  }, []);
  function pickPaxa(id: string) {
    setPaxa(id);
    try { localStorage.setItem(PAXA_KEY, id); } catch { /* not remembered, still used */ }
  }
  const [plan, setPlan] = useState(start?.plan && ihuPlans.some((p) => p.code === start.plan) ? start.plan : "GOLD");
  // วิดีโอเทียบ 4 แผน (owner chose ข, 2026-11-11): the iHealthy Ultra Package page in one clip, in its instalment;
  // null = the one-plan clip. It is Motion Graphic, upright and the whole length only: the form holds those
  // the 4-plan clip's instalments, less what the agent hid; a page's link in a hidden one opens yearly
  const all4Modes = ALL4_MODES.filter((m) => m.mode === "annual" || !hide.includes(m.mode));
  const [all4, setAll4] = useState<PayMode | null>(startProduct === "IHEALTHY" && start?.allPlans ? (hide.includes(start.allPlans) ? "annual" : start.allPlans) : null);
  const allOn = kind === "quote" && product === "IHEALTHY" && all4 !== null;
  // แอนิเมชันแบบใหม่ is drawn upright only
  // ไวท์บอร์ด (owner, 2026-12-21) too
  const artAsked = kind === "quote" && !allOn && pickedArt !== "card";
  const size: VideoSize = allOn || artAsked ? "portrait" : pickedSize;
  const [compare, setCompare] = useState<string[]>([]);
  // iHealthy from its page (owner, 2026-10-14): the page's base, sum, territory, coverage and riders
  const [setup, setSetup] = useState(startProduct === "IHEALTHY" ? start?.setup : undefined);
  // Life Protect from its page (owner, 2026-10-17, 1ก): the riders its price included
  const [riders, setRiders] = useState(startProduct === "LIFEPROTECT" || startProduct === "TWELVEPL" ? start?.riders : undefined);
  // 12 พีแอล (owner, 2026-11-26): the dividend example the clip shows; example 2 to start, as its page does
  const [dividend, setDividend] = useState<TwelvePlDividend>(start?.dividend ?? 2);
  // PA (owner, 2026-11-26): a plan by its code and an occupation class, from its page or picked here; no age, no sex
  const [paCode, setPaCode] = useState(startProduct === "PA" && start?.plan && paPlanOf(start.plan) ? start.plan : PA_START);
  const [paCls, setPaCls] = useState(() => {
    const p = paPlanOf(startProduct === "PA" && start?.plan && paPlanOf(start.plan) ? start.plan : PA_START)!.plan;
    return start?.cls !== undefined && paPremium(p, start.cls) !== null ? start.cls : paClassesTaken(p)[0];
  });
  const paPicked = paPlanOf(paCode) ?? paPlanOf(PA_START)!;
  /** a plan picked: the class kept where it takes it, else the highest it does, as the page falls back */
  const pickPaPlan = (code: string) => {
    const p = paPlanOf(code);
    if (!p) return;
    setPaCode(code);
    setPaCls((c) => (paPremium(p.plan, c) !== null ? c : Math.max(...paClassesTaken(p.plan))));
  };
  const pickPaFamily = (id: PaFamilyId) => pickPaPlan(PA_FAMILIES.find((f) => f.id === id)!.plans[0].code);
  // ประกันกลุ่ม (owner, 2026-11-26, ข): health or PA, one group edited here; the page's other groups ride along as they were
  const [grKind, setGrKind] = useState<GroupKind>(startProduct === "GROUP" && start?.kind ? start.kind : "health");
  const [grGroups, setGrGroups] = useState<GroupPick[]>(startProduct === "GROUP" && start?.groups?.length ? start.groups : [GROUP_START]);
  const [grCount, setGrCount] = useState(String((startProduct === "GROUP" && start?.groups?.[0]?.count) || GROUP_START.count));
  const grFirst: GroupPick = { ...grGroups[0], count: Number(grCount) || 0 };
  const grAll: GroupPick[] = [grFirst, ...grGroups.slice(1)];
  const grTotal = grAll.reduce((n, g) => n + g.count, 0);
  /** the first group changed; a rider more than one plan above its plan comes down with it, as the page's does */
  const patchGroup = (patch: Partial<GroupPick>) => setGrGroups((was) => {
    const next = { ...was[0], ...patch };
    if (next.rider !== undefined && next.rider > next.plan + 1) next.rider = next.plan + 1;
    if ("rider" in patch && patch.rider === undefined) delete next.rider;
    return [next, ...was.slice(1)];
  });
  /** the other kind: its rider means another thing, so the form starts on its own group again */
  const pickGrKind = (k: GroupKind) => {
    if (k === grKind) return;
    setGrKind(k);
    setGrGroups([GROUP_START]);
    setGrCount(String(GROUP_START.count));
  };
  const [sex, setSex] = useState<"M" | "F">(start?.sex ?? "M");
  const [age, setAge] = useState(String(start?.age ?? 35));
  const [sum, setSum] = useState((start?.sumAssured ?? 1_000_000).toLocaleString("en-US"));
  const [variant, setVariant] = useState(startVariant);
  const [customer, setCustomer] = useState("");
  // Global Savings (owner, 2026-10-20): the yearly premium, and the index return the clip's example is worked at
  const [gsPremium, setGsPremium] = useState((start?.premium ?? 50_000).toLocaleString("en-US"));
  const [gsRate, setGsRate] = useState(3);
  // which Global Savings plan the clip is of: 15/8, or 25/5 when its page sent the agent here (owner, 2026-11-16)
  const [gsPlan, setGsPlan] = useState<GsPlan>(start?.product === "GSAVING" && start.gsPlan ? start.gsPlan : "15/8");
  // มรดก (owner, 2026-10-14): how many millions the family receives
  const [tier, setTier] = useState(start?.tier ?? 1);
  // บำนาญ 95 (owner, 2026-10-13): when the pension starts, how it is paid for, and how much a month
  const [annuityAge, setAnnuityAge] = useState(start?.annuityAge ?? 60);
  const [pay, setPay] = useState<PensionPay>(start?.pay ?? "untilAnnuity");
  const startPension = startProduct === "PENSION" ? start?.sumAssured : undefined;
  const [monthly, setMonthly] = useState((startPension ? pensionMonthly(startPension) : 10_000).toLocaleString("en-US"));
  // the page's own sum, sent as it is until the monthly figure is typed over, so the clip prices as the page did
  const [pensionSum, setPensionSum] = useState<number | undefined>(startPension);
  const startsFor = (a: number, p: PensionPay) => pensionAges[p]?.[a] ?? [];
  const pensionStart = (() => {
    const ok = startsFor(Number(age), pay);
    return ok.includes(annuityAge) ? annuityAge : ok[ok.length - 1] ?? annuityAge;
  })();
  const pensionYears = pay === "6" ? 6 : Math.max(0, pensionStart - Number(age));
  const [preview, setPreview] = useState<Preview | { error: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // กันกดซ้ำ (owner chose 2ก, 2026-11-28): one press at a time, each made once, the same clip asked about first
  const pressing = usePress();
  const [error, setError] = useState<{ text: string; contact?: boolean } | null>(null);
  const [items, setItems] = useState<VideoItem[] | null>(initial);
  const [cost, setCost] = useState<CostView | null>(firstCost);
  // the voice-used-up warning (owner, 2026-10-12, mockup ข): gone by itself when the day turns over
  const [quota, setQuota] = useState<VoiceQuota | null>(firstQuota);
  useEffect(() => {
    if (!quota?.until) return;
    const t = setTimeout(() => setQuota(null), Math.max(0, Date.parse(quota.until) - Date.now()) + 5000);
    return () => clearTimeout(t);
  }, [quota]);
  const refreshQuota = () => voiceQuota().then(setQuota).catch(() => undefined);
  /** an ElevenLabs voice instead, of the narrator's sex where there is one */
  const elevenInstead = eleven.find((v) => v.sex === narrator) ?? eleven[0];
  // แชทถาม-ตอบ (owner, 2026-11-21, ก) and Motion Graphic (owner, 2026-12-17: "ลบออกให้หน่อย", "ผมว่ามันไม่สวย") are off
  // the form: every clip is แบบปกติ, a Motion choice kept in this browser from before is not read. Only เทียบ 4 แผน,
  // drawn as Motion alone, stays Motion; the server holds to the same (check-input.ts presentationLook).
  const style: VideoStyle = allOn ? "motion" : "classic";
  // ธีม (owner, 2026-10-17): the Motion Graphic look, remembered in this browser
  const [theme, setTheme] = useState<ThemeKey>(DEFAULT_THEME);
  // สีของฉัน (owner, 2026-10-20): the agent's colour, chosen once and kept
  // น้องโล่ and ตัวเลขลอยต่อ (owner, 2026-10-20): on for every Motion clip unless turned off
  const [mascot, setMascot] = useState(true);
  const [carry, setCarry] = useState(true);
  const [music, setMusic] = useState(true);
  const [pickedLength, setLength] = useState<VideoLength>("full");
  // การเล่า: สุ่มให้ unless another was picked here last
  const [pickedTell, setTell] = useState<Tell>("random");
  // ภาษาในวิดีโอ (owner, 2026-10-15, mockup https://claude.ai/artifact/H3HkP5iMpLD1rvEiCtdngb): iHealthy Ultra only
  // the iHealthy page's shortcut opens in the language the page was read in; otherwise the one kept
  const fromPage = start?.product === "IHEALTHY";
  const [lang, setLang] = useState<VideoLang>(fromPage ? start?.lang ?? "th" : "th");
  useEffect(() => {
    if (fromPage) return;
    try {
      const kept = localStorage.getItem(LANG_KEY);
      if ((VIDEO_LANGS as readonly string[]).includes(kept ?? "")) setLang(kept as VideoLang);
    } catch { /* storage closed: Thai stands */ }
  }, [fromPage]);
  function pickLang(l: VideoLang) {
    setLang(l);
    try { localStorage.setItem(LANG_KEY, l); } catch { /* not remembered, still used */ }
  }
  /** another language: fixed lines, Gemini's narrator, the 15-second clip or the whole one */
  const foreign = kind === "quote" && product === "IHEALTHY" && lang !== "th";
  /** the stick-figure stage: Thai only, as the server keeps it (check-input.ts) */
  const art = artAsked && !foreign;
  // the page kept from last time stands only where this plan can be told in it
  const pad = looksFor(product).find((l) => l.id === pickedPad)?.id, padDark = padNight && canBeDark(pad);
  // รูปลูกค้า: แบบธรรมดา's card only (แอนิเมชันแบบใหม่ and Motion draw no photo)
  const photoOn = kind === "quote" && !allOn && !art && !foreign;
  /** the length the form's own chips give; a recipe clip is the 15-second one whatever was picked (below) */
  const baseLength: VideoLength = allOn || (foreign && pickedLength !== "short") ? "full" : pickedLength;
  // โจทย์การเล่า (owner, 2026-10-13): a new agent starts on ให้ระบบเลือก, so every clip opens on a hook
  const [brief, setBriefState] = useState<VideoBrief>({ hook: "auto" });
  const [script, setScript] = useState<ScriptState | null>(null);
  const [scriptBusy, setScriptBusy] = useState(false);
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [rewrites, setRewrites] = useState(REWRITES);
  const [seed, setSeed] = useState(0);
  function setBrief(b: VideoBrief) {
    setBriefState(b);
    // "ลูกทำให้พ่อแม่" is this customer's alone: kept, the next 70-year-old's clip would speak to their child unasked
    try { localStorage.setItem(BRIEF_KEY, JSON.stringify({ hook: b.hook, audience: b.audience === "forparent" ? undefined : b.audience, loop: b.loop })); } catch { /* not remembered, still used */ }
  }
  // step 4 as it was left last time, in this browser only (owner, 2026-10-12)
  useEffect(() => {
    try {
      if (localStorage.getItem(MASCOT_KEY) === "off") setMascot(false);
      if (localStorage.getItem(CARRY_KEY) === "off") setCarry(false);
      if (localStorage.getItem(MUSIC_KEY) === "off") setMusic(false);
      // ธีมเทศกาล left the form (owner chose ก, 2026-11-20): readTheme reads a kept "festival" as the default
      setTheme(readTheme(localStorage.getItem(THEME_KEY)));
      const l = localStorage.getItem(LENGTH_KEY);
      if (l === "short" || l === "long" || l === "max") setLength(l);
      const b = JSON.parse(localStorage.getItem(BRIEF_KEY) ?? "null") as Partial<VideoBrief> | null;
      if (b && typeof b.hook === "string") setBrief({ hook: b.hook, ...(b.audience ? { audience: b.audience } : {}), ...(b.loop ? { loop: true } : {}) });
      const t = readTell(localStorage.getItem(TELL_KEY));
      if (t) setTell(t);
    } catch { /* storage closed: the defaults stand */ }
  }, []);
  function pickMascot(on: boolean) {
    setMascot(on);
    try { localStorage.setItem(MASCOT_KEY, on ? "on" : "off"); } catch { /* not remembered, still used */ }
  }
  function pickMusic(on: boolean) {
    setMusic(on);
    try { localStorage.setItem(MUSIC_KEY, on ? "on" : "off"); } catch { /* not remembered, still used */ }
  }
  function pickCarry(on: boolean) {
    setCarry(on);
    try { localStorage.setItem(CARRY_KEY, on ? "on" : "off"); } catch { /* not remembered, still used */ }
  }
  function pickTheme(v: ThemeKey) {
    setTheme(v);
    try { localStorage.setItem(THEME_KEY, v); } catch { /* not remembered, still used */ }
  }
  function pickTell(v: Tell) {
    setTell(v);
    try { localStorage.setItem(TELL_KEY, v); } catch { /* not remembered, still used */ }
  }
  function pickLength(v: VideoLength) {
    setLength(v);
    try { localStorage.setItem(LENGTH_KEY, v); } catch { /* not remembered, still used */ }
  }
  // where the clip begins: a sum (or plan), or what the customer can save each month / year
  const [source, setSource] = useState<"sum" | "month" | "year">("sum");
  // Life Protect's riders, from its page or picked on this form; a budget pays for them too (owner, 2026-11-18, 1ก)
  const lpRiders = product === "LIFEPROTECT" || product === "TWELVEPL" ? riders : undefined;
  const [budget, setBudget] = useState("3,000");
  // การเล่า stands only for a portrait Life Protect Motion clip, Thai, without riders or a budget, where the quote on
  // the form fits a recipe; the server says which fit (previewQuote) and makes the standing clip if one stops fitting
  const fitting = preview && !("error" in preview) ? preview.recipes : [];
  const tellRow = kind === "quote" && product === "LIFEPROTECT" && style === "motion" && size === "portrait" && !lpRiders && source === "sum" && fitting.length > 0;
  // a recipe picked here last that this quote cannot tell is not offered: สุ่มให้ stands in
  const tell: Tell = pickedTell === "random" || pickedTell === "old" || fitting.includes(pickedTell) ? pickedTell : "random";
  const recipeOn = tellRow && tell !== "old";
  /** the recipe picked by hand; none under สุ่มให้ until สร้าง is pressed */
  const chosen = recipeOn ? readRecipe(tell) : undefined;
  // a recipe clip is kept as the 15-second clip and priced as one (recipes.ts recipeInput)
  const length: VideoLength = recipeOn ? "short" : baseLength;
  // an FHC summary has its own price, whatever its look (owner, 2026-10-12: ฿3); a quote clip its look's and length's
  const lineKey: PriceKey = kind === "fhc" ? "videoFhc" : videoPriceKey(style, length);
  const clipTotal = kind === "fhc" || !preview || "error" in preview ? undefined : preview.clipSatang;
  // รูปลูกค้า redrawn by the AI is paid from the wallet on top, on a free clip too (owner, 2026-12-21: หักจากตัวแทน)
  const polish = photoOn && photo?.ai && (cost?.kind === "wallet" || cost?.kind === "free") ? prices.photoPolish : 0;
  const polishPay = cost?.kind === "wallet" || cost?.kind === "free" ? `+${priceBaht(prices.photoPolish)} บาท หักจากกระเป๋า` : undefined;
  const line0 = costLine(cost, lineKey, polish && cost?.kind === "wallet" ? (clipTotal ?? cost.prices[lineKey]?.satang ?? 0) + polish : clipTotal);
  const line = line0 && polish && cost?.kind === "free" ? { ...line0, text: `${line0.text} · AI ปรับรูปลูกค้า ${priceBaht(polish)} บาท หักจากกระเป๋า` } : line0;

  const budgetOf = () => (source === "sum" ? undefined : { baht: Number(budget.replace(/[^\d]/g, "")), per: source });
  // the music only means something on a clip with the new look, which the server decides (make.ts createVideo)
  const quiet = fx && !music ? { noMusic: true as const } : {};
  /**
   * What is asked for. The preview asks for the recipe clip as it is kept: no theme, น้องโล่, carried figures or brief, the
   * 15-second length, so the price under the button is the Motion price. สร้าง (`standing`) sends the standing clip's
   * fields exactly as แบบเดิม does, with the recipe on top: the server keeps the recipe only where it still fits the quote
   * (recipes.ts recipeInput), so a recipe offered by a preview that had not caught up with a new age or term makes the
   * clip the agent set up, not a bare navy one (final review, 2026-11-12).
   */
  const lookOf = (asRecipe: boolean) => {
    const themed = style === "motion" && !asRecipe
      ? { ...(theme !== DEFAULT_THEME ? { theme } : {}), ...(mascot ? { mascot: true } : {}), ...(carry ? { carry: true } : {}) }
      : {};
    return foreign
      ? { ...quiet, narrator, ...(gemini ? { gemini } : {}), style, ...themed, length, size, budget: budgetOf() }
      : { ...quiet, narrator, ...(voice ? { voice } : {}), ...(gemini ? { gemini } : {}), style, ...themed, length: asRecipe ? length : baseLength, size, budget: budgetOf(),
          ...(art && style === "classic" ? { art: pickedArt === "whiteboard" || pickedArt === "ipad" ? pickedArt : "stick" as const, ...(pickedArt === "ipad" ? { ...(pad ? { pad } : {}), ...(padDark ? { padDark: true as const } : {}) } : {}) } : {}),
          ...(asRecipe ? {} : { brief, ...(script?.lines ? { lines: script.lines } : {}) }),
          // a picked recipe goes with every ask; สุ่มให้'s is chosen at the press of สร้าง (make)
          ...(chosen ? { recipe: chosen } : {}) };
  };
  const input = (standing = false): VideoInput => {
    const look = lookOf(recipeOn && !standing);
    return product === "IHEALTHY"
      ? (allOn
        ? { product, sex, age: Number(age), plan, compare: [], allPlans: all4!, ...(foreign ? { lang } : {}), ...look, budget: undefined, brief: undefined, lines: undefined }
        : { product, sex, age: Number(age), plan, compare: compare.filter((c) => c !== plan), ...(setup ? { setup } : {}), ...(foreign ? { lang } : {}), ...look })
      : product === "PENSION"
        ? {
            product, sex, age: Number(age), annuityAge: pensionStart, pay, ...look,
            // from the monthly pension typed, or the page's own sum; a budget works the sum out itself
            sumAssured: pensionSum ?? 0,
            ...(source === "sum" && pensionSum === undefined ? { monthly: Number(monthly.replace(/[^\d]/g, "")) } : {}),
          }
        : product === "LEGACY"
          // a budget works the tier out itself
          ? { product, sex, age: Number(age), tier, ...look }
        : product === "PLB"
          ? { product, variant: variant as PlbVariant, sex, age: Number(age), sumAssured: Number(sum.replace(/[^\d]/g, "")), ...look }
        : product === "GSAVING"
          // paid yearly only: the premium typed is the whole ask, no budget
          ? { product, sex, age: Number(age), premium: Number(gsPremium.replace(/[^\d]/g, "")), rate: gsRate, ...(gsPlan === "25/5" ? { plan: gsPlan } : {}), ...look, budget: undefined }
        : product === "EASYPROTECT"
          ? { product, sex, age: Number(age), sumAssured: Number(sum.replace(/[^\d]/g, "")), ...look }
        : product === "LIFETREASURE"
          ? { product, variant: variant as LifeTreasureVariant, sex, age: Number(age), sumAssured: Number(sum.replace(/[^\d]/g, "")), ...look }
        : product === "CI123" || product === "CANCER"
          ? { product, sex, age: Number(age), sumAssured: Number(sum.replace(/[^\d]/g, "")), ...look }
        : product === "TWELVEPL"
          ? { product, sex, age: Number(age), sumAssured: Number(sum.replace(/[^\d]/g, "")), dividend, ...(lpRiders ? { riders: lpRiders } : {}), ...look }
        // PA asks no age or sex, and takes no budget: the plan is picked
        : product === "PA"
          ? { product, plan: paCode, cls: paCls, ...look, budget: undefined }
        // ประกันกลุ่ม asks no age or sex either, and takes no budget: every group, the first as edited here
        : product === "GROUP"
          ? { product, kind: grKind, groups: grAll, ...look, budget: undefined }
          : { product, variant, sex, age: Number(age), sumAssured: Number(sum.replace(/[^\d]/g, "")), ...(lpRiders ? { riders: lpRiders } : {}), ...look };
  };

  function pickProduct(p: Product) {
    setProduct(p);
    // an age the new product does not sell at is pulled onto its range
    setAge((a) => String(Math.min(ages[p].max, Math.max(ages[p].min, Number(a) || 35))));
    if (termed(p)) setVariant(DEFAULT_TERM[p]);
    // Protection Life's sums are its page's steps: anything else opens on its page's 1 ล้าน
    if (p === "EASYPROTECT") setSum((was) => (EASYPROTECT_SUMS.includes(Number(was.replace(/[^\d]/g, ""))) ? was : "1,000,000"));
    // ไลฟ์เทรเชอร์'s sums start at ten million: anything else opens on its page's first
    if (p === "LIFETREASURE") setSum((was) => (LIFETREASURE_SUMS.includes(Number(was.replace(/[^\d]/g, ""))) ? was : "10,000,000"));
    if (p === "PLB") setSum((was) => (PLB_SUMS.includes(Number(was.replace(/[^\d]/g, ""))) ? was : "1,000,000"));
    // CI 123's sums are its page's seven: anything else opens on its page's 1 ล้าน
    if (p === "CI123") setSum((was) => (CI123_SUMS.includes(Number(was.replace(/[^\d]/g, ""))) ? was : "1,000,000"));
    // the cancer plan's sums are its page's eight packages: anything else opens on its 1 ล้าน
    if (p === "CANCER") setSum((was) => (CANCER_SUMS.includes(Number(was.replace(/[^\d]/g, ""))) ? was : "1,000,000"));
    // PA is never worked out from a budget (owner, 2026-11-26), nor is Global Savings: its yearly premium is typed (owner, 2026-12-20)
    if (p === "PA" || p === "GROUP" || p === "GSAVING") setSource("sum");
  }
  function toggleCompare(code: string) {
    if (code === plan) return;
    setCompare((was) => (was.includes(code) ? was.filter((c) => c !== code) : was.length < MAX_COMPARE - 1 ? [...was, code] : was));
  }

  // the figures under the form follow what is typed, a moment after typing stops
  const seq = useRef(0);
  useEffect(() => {
    const n = ++seq.current;
    if (kind === "fhc") return;
    const t = setTimeout(() => {
      // the figures need no script: the lines shown were written for what the form held before this change, and a
      // child's lines sent with an adult's age are refused (found 2026-12-20: age 10 → ดูสคริปต์ → age 50 showed the
      // refusal where the price belongs, and no stories)
      previewQuote({ ...input(), lines: undefined }).then((p) => { if (n === seq.current) setPreview(p); }).catch(() => undefined);
    }, 400);
    return () => clearTimeout(t);
    // style, length and voice too: the price under the button is the clip's whole (clipSatang), and a recipe changes the length
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, product, sex, age, sum, variant, plan, compare, source, budget, pensionStart, pay, monthly, pensionSum, tier, gsPremium, gsRate, gsPlan, setup, lpRiders, dividend, all4, lang, style, length, voice, paCode, paCls, grKind, grGroups, grCount]);

  // the script shown is the one for what the form holds: anything changed, and it is written again
  useEffect(() => {
    setScript(null);
    setScriptError(null);
  }, [kind, product, sex, age, sum, variant, plan, compare, source, budget, pensionStart, pay, monthly, pensionSum, tier, gsPremium, gsRate, gsPlan, length, brief, customer, narrator, voice, gemini, setup, lang, lpRiders, dividend, all4, recipeOn, tell, paCode, paCls, grKind, grGroups, grCount]);

  /** ดูสคริปต์: written to the brief (again: another try), or the agent's edits read back */
  async function showScript(again: boolean) {
    setScriptBusy(true);
    setScriptError(null);
    const next = again ? seed + 1 : seed;
    try {
      const edited = !again && script?.lines;
      const r = await previewScript(input(), customer, next, !edited);
      if ("error" in r) setScriptError(r.error);
      else {
        setScript(r);
        if (again) { setSeed(next); setRewrites((n) => n - 1); }
      }
    } catch {
      setScriptError("เขียนสคริปต์ไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setScriptBusy(false);
    }
  }

  // links renewed when the agent comes back to a board left open past the hour they last
  useFreshLinks(() => { myVideos("quote", shelfSize("quote")).then(setItems).catch(() => undefined); });
  // a clip still being made is asked after every few seconds, alone (useClipWatch); when it ends:
  useClipWatch("quote", items, setItems, () => {
    // a clip that ended may have given a free clip or money back, or found the voice used up
    myCost().then(setCost).catch(() => undefined);
    refreshQuota();
  });

  async function make(dupOk = false) {
    if (!pressing.free()) return;
    // the photo goes only with แบบธรรมดา's card, and only with the agent's word that the customer agreed
    const sendPhoto = kind === "quote" && photoOn && photo ? photo : null;
    if (sendPhoto && !sendPhoto.consent) { setError({ text: PHOTO_CONSENT }); return; }
    setBusy(true);
    setError(null);
    // สุ่มให้: one of the recipes that fit, never the one this browser made last where another fits
    const recipe = chosen ?? (recipeOn ? nextRecipe(fitting, () => localStorage.getItem(LAST_RECIPE_KEY), Math.random()) : undefined);
    try {
      const r = await pressing.run((press, ok) => kind === "fhc"
        ? makeFhcVideo(fhcId, withName, { narrator, ...(voice ? { voice } : {}), ...(gemini ? { gemini } : {}), size, theme, ...(mascot ? { mascot: true } : {}), ...(fx && !music ? { noMusic: true } : {}) }, press, ok)
        : makeVideo(recipe ? { ...input(true), recipe } : input(), customer, press, ok, sendPhoto ?? undefined), dupOk);
      if (!r) return;
      if (!r.ok) {
        // the same clip still being made is a question (DuplicateAsk), not an error
        if (!r.duplicate) setError({ text: r.error, contact: r.needContact });
        refreshQuota();
      } else {
        if (recipe) try { localStorage.setItem(LAST_RECIPE_KEY, recipe); } catch { /* not remembered: the next pick may repeat it */ }
        setItems(await myVideos("quote", shelfSize("quote")));
        // the next clip gets its own three tries
        setRewrites(REWRITES);
        setScript(null);
        // one customer's photo never carries over to the next clip
        setPhoto(null);
      }
      setCost(await myCost());
    } catch {
      setError({ text: "ติดต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง" });
    } finally {
      setBusy(false);
    }
  }

  const ok = preview && !("error" in preview) ? preview : null;
  const resolvedPlan = ok?.resolved.plan ? ihuPlans.find((p) => p.code === ok.resolved.plan)?.name : undefined;
  /** what the budget bought, to keep and adjust by hand */
  function keepResolved() {
    if (!ok) return;
    if (ok.resolved.sum) setSum(ok.resolved.sum.toLocaleString("en-US"));
    if (ok.resolved.plan) setPlan(ok.resolved.plan);
    if (ok.resolved.tier) setTier(ok.resolved.tier);
    if (ok.resolved.monthly) {
      setMonthly(ok.resolved.monthly.toLocaleString("en-US"));
      setPensionSum(ok.resolved.sum);
    }
    setSource("sum");
  }
  // what each step holds, in a few words beside its heading (mockup https://claude.ai/artifact/3eguSuTE45fiV8WnHymyfC)
  const termWord = (v: string) => {
    const x = termed(product) ? TERMS[product].find((t) => t.variant === v) : undefined;
    return x ? (x.years === 99 ? "ถึงอายุ 99" : `${x.years} ปี`) : "";
  };
  const sumWord = (n: number) => (n % 1_000_000 === 0 ? `${n / 1_000_000} ล้าน` : n.toLocaleString("en-US"));
  // every clip comes in every shape (owner, 2026-10-13)
  const shownSize = size;
  // a Gemini-voiced clip would only fail while the voice is used up
  const elevenIsOff = useElevenOff(eleven.length > 0);
  const notice = voice && !foreign && elevenIsOff ? ELEVEN_TO_GOOGLE : quota && (!voice || foreign) ? voiceNotice(quota, !foreign) : null;
  const voiceBlocked = Boolean(notice?.blocked);
  const named = geminiOf({ narrator, gemini });
  const paxaNow = paxaOf({ narrator, gemini, paxa }, paxaOn, foreign ? lang : "th");
  const voiceWord = voice && !foreign ? eleven.find((v) => v.id === voice)?.name ?? "ElevenLabs"
    : paxaNow ? `เสียง ${paxaNow.name}` : named.name !== GEMINI_DEFAULT[named.sex] ? `เสียง ${named.name}` : narrator === "M" ? "เสียงชาย" : "เสียงหญิง";
  // the Motion Graphic look: วิดีโอนำเสนอ's in Motion, and สรุป FHC's (owner, 2026-10-17)
  // ลูกเล่นคลิปใหม่ (fx.ts): every look gets the music, so its switch stands apart from the Motion Graphic's chips
  const musicChips = fx ? (
    <div>
      <span className={label}>เพลงพื้นหลัง</span>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={chip(music)} onClick={() => pickMusic(true)}>ใส่เพลง</button>
        <button type="button" className={chip(!music)} onClick={() => pickMusic(false)}>ไม่ใส่</button>
      </div>
      <p className="mt-1 text-xs text-[var(--ct-mute)]">เพลงเบาๆ ลดเสียงลงเองตอนพูด · เสียงประกอบ (วูบ ติ๊ง เหรียญ) มีทุกคลิป</p>
    </div>
  ) : null;
  const themeChips = (
    <div>
      <span className={label}>ธีม</span>
      <div className="flex flex-wrap gap-2">
        {STANDING_THEMES.map((k) => (
          <button key={k} type="button" aria-pressed={theme === k} className={chip(theme === k)} onClick={() => pickTheme(k)}>
            <span aria-hidden className="inline-block h-3.5 w-5 shrink-0 rounded-[3px] border border-black/15" style={{ background: THEME_LABELS[k].swatch }} />
            {THEME_LABELS[k].name}
          </button>
        ))}
      </div>
      <p className="mt-1 text-xs text-[var(--ct-mute)]">{THEME_LABELS[theme].note} · ราคาเท่ากันทุกธีม</p>
      <div className="mt-2">
        <span className={label}>น้องโล่</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={chip(mascot)} onClick={() => pickMascot(true)}>ใส่ตัวการ์ตูน</button>
          <button type="button" className={chip(!mascot)} onClick={() => pickMascot(false)}>ไม่ใส่</button>
        </div>
        <p className="mt-1 text-xs text-[var(--ct-mute)]">โล่ตัวน้อยมุมซ้ายล่าง กะพริบตา ชี้ ตกใจตอนเห็นยอดเงิน และโบกมือตอนจบ</p>
      </div>
      {kind === "quote" && (
        <div className="mt-2">
          <span className={label}>รอยต่อฉาก</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={chip(carry)} onClick={() => pickCarry(true)}>ตัวเลขลอยต่อ</button>
            <button type="button" className={chip(!carry)} onClick={() => pickCarry(false)}>แบบเดิม</button>
          </div>
          <p className="mt-1 text-xs text-[var(--ct-mute)]">ตัวเลขสำคัญของฉากถัดไปขยายขึ้นกลางจอตอนเปลี่ยนฉาก แล้วลอยหายเข้าฉากใหม่</p>
        </div>
      )}
    </div>
  );
  // การเล่า (owner, 2026-11-12, ก ก): a tile with a small still each, under สไตล์
  const tellTiles = (
    <div>
      <span className={label}>
        การเล่า <span className="ml-1 rounded-full bg-[var(--ct-warn-bg)] px-2 text-[11px] font-semibold text-[var(--ct-warn-ink)]">ใหม่</span>
      </span>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2" role="group" aria-label="การเล่า">
        {(["random", ...fitting, "old"] as Tell[]).map((k) => {
          const name = k === "random" ? "สุ่มให้" : k === "old" ? "แบบเดิม" : RECIPE_NAMES[k];
          return (
            <button key={k} type="button" aria-pressed={tell === k} onClick={() => pickTell(k)}
              className={`flex min-w-0 flex-col items-center gap-1 rounded-xl border p-1.5 text-center text-xs leading-tight ${tell === k ? "border-[var(--ct-solid)] bg-[var(--ct-soft)] font-medium text-[var(--ct-accent)]" : "border-[var(--ct-line)] text-[var(--ct-mute)] hover:bg-[var(--ct-ground)]"}`}>
              {k === "random" ? (
                <span aria-hidden className="flex h-24 w-[54px] items-center justify-center rounded-md text-2xl" style={{ background: RANDOM_TILE, color: RECIPE_COLORS.life.ink }}>⟳</span>
              ) : k === "old" ? (
                <span aria-hidden className="flex h-24 w-[54px] items-center justify-center rounded-md text-[11px] font-semibold" style={{ background: QUOTE_VIDEO_COLORS.motionNavy, color: QUOTE_VIDEO_COLORS.motionGold }}>แบบเดิม</span>
              ) : (
                // a few-KB still of the recipe, made from its rendered stills (public/video/recipes); too small to optimise
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/video/recipes/${k}.jpg`} alt="" width={54} height={96} loading="lazy" className="h-24 w-[54px] rounded-md object-cover" />
              )}
              {name}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-xs text-[var(--ct-mute)]">{TELL_HINT[tell]}</p>
    </div>
  );
  const summary = {
    brief: [HOOK_WORD[brief.hook], brief.loop ? "วนลูป" : ""].filter(Boolean).join(" · "),
    what: kind === "fhc" ? "สรุป FHC" : `${product === "GSAVING" ? gsPlanName(gsPlan) : PRODUCTS.find((p) => p.code === product)?.name ?? ""}${foreign ? ` · ${LANG_NAME[lang]}` : ""}`,
    who: kind === "fhc"
      ? fhcPick?.name ?? ""
      : product === "PA" || product === "GROUP"
        // no age or sex for PA or a group: the customer's name, if one is typed
        ? (customer.trim() && length !== "short" ? `คุณ${customer.trim()}` : "ไม่ต้องใส่อายุ เพศ")
      : `${sex === "M" ? "ชาย" : "หญิง"} ${age}${customer.trim() && length !== "short" ? ` · ${foreign ? "" : "คุณ"}${customer.trim()}` : ""}`,
    plan: product === "IHEALTHY"
      ? allOn ? `เทียบ 4 แผน · ${ALL4_MODES.find((m) => m.mode === all4)?.name ?? ""}`
      : (source === "sum" ? ihuPlans.find((p) => p.code === plan)?.name ?? "" : `งบ${source === "month" ? "เดือน" : "ปี"}ละ ${budget}`)
      : product === "PENSION"
        ? `${source === "sum" ? `บำนาญเดือนละ ${monthly}` : `งบ${source === "month" ? "เดือน" : "ปี"}ละ ${budget}`} · รับ ${pensionStart} · ${pay === "6" ? "จ่าย 6 ปี" : "จ่ายจนรับ"}`
      : product === "LEGACY"
        ? (source === "sum" ? `มรดก ${tier} ล้าน` : `งบ${source === "month" ? "เดือน" : "ปี"}ละ ${budget}`)
      : product === "CI123"
        ? (source === "sum" ? `ทุน ${ciSumWords(Number(sum.replace(/[^\d]/g, "")) || 0)}` : `งบ${source === "month" ? "เดือน" : "ปี"}ละ ${budget}`)
      : product === "CANCER"
        ? (source === "sum" ? cancerWord(Number(sum.replace(/[^\d]/g, "")) || 0) : `งบ${source === "month" ? "เดือน" : "ปี"}ละ ${budget}`)
      : product === "PA"
        ? `${paPicked.plan.name} · อาชีพชั้น ${paCls}`
      : product === "GROUP"
        ? `${GROUP_KIND_SHORT[grKind]} ${groupPlanWord(grKind, grFirst)} · ${grAll.length > 1 ? `${grAll.length} กลุ่ม ` : ""}${grTotal.toLocaleString("en-US")} คน`
      : product === "GSAVING"
        ? `เบี้ยปีละ ${gsPremium}`
      : product === "TWELVEPL" || product === "EASYPROTECT"
        ? `${source === "sum" ? sumWord(Number(sum.replace(/[^\d]/g, "")) || 0) : `งบ${source === "month" ? "เดือน" : "ปี"}ละ ${budget}`} · ${product === "EASYPROTECT" ? 6 : 12} ปี`
      : `${source === "sum" ? sumWord(Number(sum.replace(/[^\d]/g, "")) || 0) : `งบ${source === "month" ? "เดือน" : "ปี"}ละ ${budget}`} · ${termWord(variant)}`,
    look: [
      kind === "quote" && !recipeOn ? ({ short: "สั้น", full: "เต็ม", long: "90 วิ", max: "2 นาที" } as const)[length] : "",
      kind === "quote" ? (style === "motion" ? "Motion" : art ? (pickedArt === "whiteboard" ? "ไวท์บอร์ด" : pickedArt === "ipad" ? ipadName(pad, padDark) : "แอนิเมชัน") : "ปกติ") : THEME_LABELS[theme].name,
      kind === "quote" && style === "motion" && !recipeOn && theme === "cinematic" ? THEME_LABELS[theme].name : "",
      // the recipe, as the finished clip's card names it
      recipeOn ? (chosen ? RECIPE_NAMES[chosen] : "สุ่มสูตร") : "",
      SIZE_CHOICES.find((c) => c.size === shownSize)?.name.split(" ")[0] ?? "",
      voiceWord,
    ].filter(Boolean).join(" · "),
  };
  const money = (e: React.ChangeEvent<HTMLInputElement>) => {
    const n = Number(e.target.value.replace(/[^\d]/g, "").slice(0, 8));
    return n ? n.toLocaleString("en-US") : "";
  };
  // หน้าตาวิดีโอ: under both columns on a wide screen for a quote, its fields in two columns there;
  // a FHC summary has no โจทย์การเล่า, so there it fills the right column
  const lookStep = (
    <Step n={kind === "quote" ? 5 : 4} title="หน้าตาวิดีโอ" summary={summary.look}>
      <div className={kind === "quote" ? "space-y-3 xl:grid xl:grid-cols-2 xl:items-start xl:gap-x-5 xl:gap-y-3 xl:space-y-0" : "space-y-3"}>
        {allOn && (
          <>
            <p className="rounded-lg bg-[var(--ct-soft)] px-3 py-2 text-sm xl:col-span-2">
              เทียบ 4 แผน ทำเป็น Motion Graphic แนวตั้ง 9:16 ความยาวเต็มเท่านั้น · {priceBaht(prices[videoPriceKey("motion", "full")])} บาท
            </p>
            {themeChips}
            {musicChips}
          </>
        )}
        {kind === "quote" && !allOn && (
          <>
            {!foreign && <div>
              <span className={label}>สไตล์</span>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={chip(!art)} onClick={() => pickArt("card")} aria-pressed={!art}>แบบธรรมดา</button>
                <button type="button" className={chip(art && pickedArt === "stick")} onClick={() => pickArt("stick")} aria-pressed={art && pickedArt === "stick"}>แอนิเมชันแบบใหม่</button>
                <button type="button" className={chip(art && pickedArt === "whiteboard")} onClick={() => pickArt("whiteboard")} aria-pressed={art && pickedArt === "whiteboard"}>✍️ ไวท์บอร์ด</button>
                <button type="button" className={chip(art && pickedArt === "ipad")} onClick={() => pickArt("ipad")} aria-pressed={art && pickedArt === "ipad"}>📱 เขียนบน iPad</button>
              </div>
              <p className="mt-1 text-xs text-[var(--ct-mute)]">{!art ? "การ์ด รูปครอบครัว และตารางมูลค่า แบบเดียวกับใบเสนอ" : pickedArt === "ipad" ? "มือเขียนลงบน iPad บนโต๊ะ ลายมือไทยตัวบรรจง ไฮไลต์สี เส้นช่วงอายุ และตัวเลขตามเสียงพากย์ · แนวตั้งเท่านั้น ราคาเท่าเดิม" : pickedArt === "whiteboard" ? "มือจริงวาดรูปคนลายเส้นบนไวท์บอร์ด เขียนตัวเลขทีละตัวด้วยหมึกดำ น้ำเงิน แดง ตามเสียงพากย์ · แนวตั้งเท่านั้น ราคาเท่าเดิม" : "ตัวการ์ตูนเส้นบนเวทีมืด เล่าเรื่องตามเสียงพากย์ ตัวเลขทองขึ้นตามที่พูด · แนวตั้งเท่านั้น ราคาเท่าเดิม"}</p>
              {art && pickedArt === "ipad" && (
                <div className="mt-3">
                  <span className={label}>หน้าจอ iPad</span>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={chip(!pad)} onClick={() => pickPad("book", padNight)} aria-pressed={!pad}>สมุดโน้ต</button>
                    {looksFor(product).map((l) => <button key={l.id} type="button" className={chip(pad === l.id)} onClick={() => pickPad(l.id, padNight)} aria-pressed={pad === l.id}>{l.name}</button>)}
                  </div>
                  <p className="mt-1 text-xs text-[var(--ct-mute)]">{looksFor(product).find((l) => l.id === pad)?.hint ?? "หัวข้อ รูปวาด และตัวเลข จัดหน้าตามเรื่องที่พูด"}</p>
                  {canBeDark(pad) && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" className={chip(!padDark)} onClick={() => pickPad(pickedPad, false)} aria-pressed={!padDark}>พื้นขาว</button>
                      <button type="button" className={chip(padDark)} onClick={() => pickPad(pickedPad, true)} aria-pressed={padDark}>พื้นดำ</button>
                    </div>
                  )}
                </div>
              )}
            </div>}
            {photoOn && <CustomerPhoto value={photo} onChange={setPhoto} label={label} aiPay={polishPay} />}
            {/* a recipe has its own length: the row folds into the line under การเล่า */}
            {!recipeOn && <div>
              <span className={label}>ความยาว</span>
              <div className="flex flex-wrap gap-2">
                {LENGTH_CHOICES.filter((c) => !foreign || c.length === "short" || c.length === "full").map((c) => (
                  <button key={c.length} type="button" className={chip(length === c.length)} onClick={() => pickLength(c.length)}>
                    {c.name} <span className="font-normal opacity-80">· {priceBaht(prices[videoPriceKey(style, c.length)])} บาท</span>
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-[var(--ct-mute)]">{LENGTH_CHOICES.find((c) => c.length === length)?.hint}</p>
            </div>}
            {/* one cell, so on a wide screen the fold line stays under the tiles, beside สไตล์ */}
            {tellRow && (
              <div className="space-y-3">
                {tellTiles}
                {recipeOn && <p className="rounded-lg border border-dashed border-[var(--ct-line)] bg-[var(--ct-ground)] px-3 py-2.5 text-sm text-[var(--ct-mute)]">{RECIPE_FOLD}</p>}
              </div>
            )}
            {style === "motion" && !recipeOn && themeChips}
            {musicChips}
          </>
        )}
        {kind === "fhc" && themeChips}
        {kind === "fhc" && musicChips}
        {!allOn && !art && <SizePicker size={size} pick={pickSize} />}
        <VoicePicker
          id="qv-voice" pick={{ narrator, voice, paxa, gemini }} eleven={eleven} paxa={paxaOn} lang={foreign ? lang : "th"} extraBaht={priceBaht(prices.elevenExtra)} foreign={foreign}
          onPick={(p) => { pickVoice(p.voice); if (!p.voice) { pickNarrator(p.narrator); pickPaxa(p.paxa); pickGemini(p.gemini); } }}
          sampleOf={(g) => sampleIn(g, foreign ? lang : "th")}
          note={`${foreign
            ? `เสียง AI ของ ${paxaNow ? "Paxa Labs" : "Google"} พูด ${LANG_NAME[lang]} · เสียง ElevenLabs ซ่อนไว้ เพราะเป็นเสียงคนไทย`
            : voice ? `เสียงเหมือนคนพูด ใช้เสียงในบัญชี ElevenLabs · +${priceBaht(prices.elevenExtra)} บาท` : paxaNow ? PAXA_NOTE : "เสียง AI ของ Google ราคาเดิม"} · ครั้งหน้าเปิดมาเป็นค่าเดิมทั้งขั้นนี้`}
        />
      </div>
    </Step>
  );
  return (
    // Organic Studio's desk (owner, 2026-10-15, mockup https://claude.ai/artifact/8B39tj4VDgrd9RsdCC23RL, option ค):
    // the form in a tools column that scrolls on its own, the clips on the squared desk beside it;
    // on a wide screen the tools column splits in two, steps 1–3 left, โจทย์การเล่า right and
    // หน้าตาวิดีโอ across both underneath (owner chose ก, mockup https://claude.ai/artifact/M7JUpGcpRLPpRh69dDRV29)
    <div className="mt-5 grid items-start gap-3 lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[640px_minmax(0,1fr)]">
      <aside className="@container min-w-0 rounded-xl border border-[var(--ct-hair)] bg-[var(--ct-panel)] p-4 pb-0 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
        <div className="-mx-4 -mt-4 mb-4 border-b border-[var(--ct-hair)] px-4 py-2.5">
          <h2 className="font-semibold">เครื่องมือ</h2>
          <p className="mt-0.5 text-xs text-[var(--ct-mute)]">เลือกแล้วกดสร้าง คลิปจะขึ้นบนโต๊ะ “กำลังสร้าง”</p>
        </div>
        <div className="xl:grid xl:grid-cols-2">
        <div className="min-w-0 xl:pr-5">
        <Step n={1} title="ทำวิดีโอเรื่อง" summary={summary.what} first>
          {/* one dropdown instead of 15 buttons (owner, 2026-12-17: "อยากได้เป็น drop down") */}
          <div>
            <label htmlFor="qv-plan" className={label}>แผน</label>
            <select
              id="qv-plan"
              className={`${field} min-h-11`}
              value={kind === "fhc" ? PICK_FHC : product}
              onChange={(e) => {
                const v = e.target.value;
                if (v === PICK_FHC) { setKind("fhc"); return; }
                setKind("quote");
                pickProduct(v as Product);
              }}
            >
              <optgroup label="แผนประกัน">
                {PRODUCTS.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
              </optgroup>
              <optgroup label="อื่นๆ">
                <option value={PICK_FHC}>สรุป FHC</option>
              </optgroup>
            </select>
          </div>
          {kind === "quote" && product === "IHEALTHY" && (
            <div>
              <span className={label}>ภาษาในวิดีโอ</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="ภาษาในวิดีโอ">
                {VIDEO_LANGS.map((l) => <button key={l} type="button" lang={l} className={chip(lang === l)} onClick={() => pickLang(l)}>{LANG_NAME[l]}</button>)}
              </div>
              <p className="mt-1 text-xs text-[var(--ct-mute)]">
                {foreign
                  ? "เสียงพากย์ คำบรรยาย และตัวหนังสือบนจอเป็นภาษานี้ทั้งคลิป บทแปลไว้ตายตัว ตัวเลขจากใบเสนอเดิม · ครั้งหน้าเปิดมาเป็นภาษาเดิม"
                  : "เลือกภาษาอื่นได้ สำหรับลูกค้าต่างชาติ · ครั้งหน้าเปิดมาเป็นภาษาเดิม"}
              </p>
            </div>
          )}
        </Step>

        {kind === "fhc" ? (
          <>
            <Step n={2} title="ลูกค้า" summary={summary.who}>
              {fhc.length === 0 ? (
                <p className="rounded-lg bg-[var(--ct-soft)] px-3 py-2 text-sm">
                  ยังไม่มีลูกค้า FHC — ตรวจสุขภาพการเงินกับลูกค้าแล้วกดเก็บรายชื่อก่อน{" "}
                  <Link href="/fhc" className="font-medium underline">ไปที่ Financial Health Check</Link>
                </p>
              ) : (
                <>
                  <div>
                    <label htmlFor="qv-fhc" className={label}>ลูกค้า (จากรายชื่อ FHC ของฉัน)</label>
                    <select id="qv-fhc" className={field} value={fhcId} onChange={(e) => setFhcId(e.target.value)}>
                      {fhc.map((c) => <option key={c.id} value={c.id}>{`${c.name} · ${c.line}`}</option>)}
                    </select>
                    {fhcPick && <p className="mt-1 text-xs text-[var(--ct-mute)]">{fhcPick.open}</p>}
                  </div>
                  <label className="flex items-start gap-2 text-sm" htmlFor="qv-fhc-name">
                    <input id="qv-fhc-name" type="checkbox" className="mt-1 h-4 w-4" checked={withName} onChange={(e) => setWithName(e.target.checked)} />
                    <span>
                      ใส่ชื่อ &quot;คุณ{fhcPick?.name ?? "…"}&quot; ในเสียงและบนจอ
                      <span className="block text-xs text-[var(--ct-mute)]">เอาติ๊กออก = เสียงพูด &quot;สวัสดีค่ะ&quot; เฉยๆ</span>
                    </span>
                  </label>
                </>
              )}
            </Step>
            <Step n={3} title="ผลตรวจ" summary="จากวันที่เก็บ">
              <p className="text-xs text-[var(--ct-mute)]">
                Motion Graphic 6 ฉาก ~70 วินาที: ผล 6 ด้าน · ขาดเท่าไร · 5 เหตุการณ์ · แผนที่แนะนำ · ช่องทางติดต่อ ·
                ตัวเลขมาจากผลตรวจวันที่เก็บ ไม่โชว์รายได้ ค่าใช้จ่าย หนี้ เป็นข้อมูลส่วนตัว ส่งให้ลูกค้าคนนี้เท่านั้น ลงเพจไม่ได้
              </p>
            </Step>
          </>
        ) : (
          <>
            <Step n={2} title="ลูกค้า" summary={summary.who}>
              {product === "PA" ? (
                <p className="text-xs text-[var(--ct-mute)]">PA ราคาตามแผนและขั้นอาชีพ เท่ากันทุกอายุ ไม่ต้องใส่อายุ เพศ · คลิปไม่บอกอายุ เพศ</p>
              ) : product === "GROUP" ? (
                <p className="text-xs text-[var(--ct-mute)]">ประกันกลุ่มเล่าให้เจ้าของกิจการฟัง ราคาตามแผน ลักษณะธุรกิจ และจำนวนพนักงาน ไม่ต้องใส่อายุ เพศ · ชื่อลูกค้าคือชื่อผู้ติดต่อของบริษัท</p>
              ) : (
              <div className="grid gap-4 @sm:grid-cols-2">
                <div>
                  <span className={label}>เพศ</span>
                  <div className="flex gap-2">
                    <button type="button" className={chip(sex === "M")} onClick={() => setSex("M")}>ชาย</button>
                    <button type="button" className={chip(sex === "F")} onClick={() => setSex("F")}>หญิง</button>
                  </div>
                </div>
                <div>
                  <label htmlFor="qv-age" className={label}>อายุ</label>
                  <select id="qv-age" className={field} value={age} onChange={(e) => setAge(e.target.value)}>
                    {Array.from({ length: ages[product].max - ages[product].min + 1 }, (_, i) => ages[product].min + i).map((a) => (
                      <option key={a} value={String(a)}>{a} ปี</option>
                    ))}
                  </select>
                </div>
              </div>
              )}
              {length !== "short" ? (
                <div>
                  <label htmlFor="qv-customer" className={label}>ชื่อลูกค้า (ไม่บังคับ)</label>
                  <input id="qv-customer" className={field} value={customer} maxLength={40} placeholder={foreign ? "เช่น Anna" : "เช่น สมชาย"} onChange={(e) => setCustomer(e.target.value)} />
                  <p className="mt-1 text-xs text-[var(--ct-mute)]">
                    {foreign
                      ? `พิมพ์ชื่อเป็นตัวอังกฤษ เสียงพากย์จะทัก "Hello, ${customer.trim() || "Anna"}" และขึ้นชื่อบนภาพในคลิป`
                      : "ใส่แล้วเสียงพากย์จะทักชื่อ และขึ้นชื่อบนภาพในคลิป"}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[var(--ct-mute)]">คลิปสั้นไม่ใส่ชื่อลูกค้า (ทำไว้ลงเพจ)</p>
              )}
            </Step>

            <Step n={3} title="แผน" summary={summary.plan}>
              {product === "IHEALTHY" && (
                <div>
                  <span className={label}>แบบคลิป</span>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={chip(!allOn)} onClick={() => setAll4(null)}>แผนเดียว</button>
                    <button type="button" className={chip(allOn)} onClick={() => setAll4((m) => m ?? "annual")}>เทียบ 4 แผน</button>
                  </div>
                  <p className="mt-1 text-xs text-[var(--ct-mute)]">
                    {allOn
                      ? "ทุกแผนในตารางหน้า iHealthy Ultra Package ราคาชุดเดียวกับหน้านั้น · อายุ 6–10 ปีซื้อได้ 2 แผน"
                      : "แผนหลัก 1 แผน เทียบได้อีก 2 แผน ราคาจากหน้า iHealthy Ultra"}
                  </p>
                </div>
              )}
              {allOn && (
                <div>
                  <span className={label}>งวดชำระ</span>
                  <div className="flex flex-wrap gap-2">
                    {all4Modes.map((m) => <button key={m.mode} type="button" className={chip(all4 === m.mode)} onClick={() => setAll4(m.mode)}>{m.name}</button>)}
                  </div>
                </div>
              )}
              {!allOn && (<>
              {product === "PENSION" && (
                <div className="grid gap-4 @sm:grid-cols-2">
                  <div>
                    <span className={label}>เริ่มรับบำนาญอายุ</span>
                    <div className="flex flex-wrap gap-2">
                      {PENSION_STARTS.map((a) => (
                        <button key={a} type="button" className={`${chip(pensionStart === a)} disabled:cursor-not-allowed disabled:opacity-40`} onClick={() => setAnnuityAge(a)}
                          disabled={!startsFor(Number(age), pay).includes(a)}>{a}</button>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-[var(--ct-mute)]">รับบำนาญถึงอายุ 95 · อายุที่เลือกไม่ได้จะกดไม่ได้</p>
                  </div>
                  <div>
                    <span className={label}>ชำระเบี้ย</span>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={chip(pay === "6")} onClick={() => setPay("6")}>6 ปี</button>
                      <button type="button" className={chip(pay === "untilAnnuity")} onClick={() => setPay("untilAnnuity")}>
                        {pay === "untilAnnuity" && pensionYears > 0 ? `จนถึงอายุรับบำนาญ (${pensionYears} ปี)` : "จนถึงอายุรับบำนาญ"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {product === "GROUP" ? (
                <div className="space-y-4">
                  <div>
                    <span className={label}>แบบ</span>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="แบบประกันกลุ่ม">
                      {(["health", "pa"] as const).map((k) => <button key={k} type="button" aria-pressed={grKind === k} className={chip(grKind === k)} onClick={() => pickGrKind(k)}>{GROUP_KIND_SHORT[k]}</button>)}
                    </div>
                    <p className="mt-1 text-xs text-[var(--ct-mute)]">{GROUP_KIND_NAME[grKind]} รับ {PRODUCT_LIMITS[grKind].min.toLocaleString("en-US")}–{PRODUCT_LIMITS[grKind].max.toLocaleString("en-US")} คน (รวมทุกกลุ่ม) · ราคาต่อคนตามจำนวนคนรวม</p>
                  </div>
                  <div>
                    <span className={label}>ลักษณะธุรกิจ</span>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="ลักษณะธุรกิจ">
                      {GROUP_BIZ.map((b, i) => <button key={b} type="button" aria-pressed={grFirst.biz === b} className={chip(grFirst.biz === b)} onClick={() => patchGroup({ biz: b })}>ธุรกิจ {i + 1}</button>)}
                    </div>
                    {grKind === "health" ? <p className="mt-1 text-xs text-[var(--ct-mute)]">{GI.healthBizTypes.find((b) => b.value === grFirst.biz)?.desc}</p> : null}
                  </div>
                  <div>
                    <label htmlFor="qv-gr-count" className={label}>{grAll.length > 1 ? "จำนวนพนักงาน กลุ่มแรก (คน)" : "จำนวนพนักงาน (คน)"}</label>
                    <input id="qv-gr-count" className={field} inputMode="numeric" value={grCount} maxLength={4} onChange={(e) => setGrCount(e.target.value.replace(/\D/g, ""))} />
                  </div>
                  <div>
                    <span className={label}>{grKind === "pa" ? "แผนหลัก" : "แผน (นอนโรงพยาบาล)"}</span>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="แผน">
                      {[1, 2, 3, 4, 5, 6].map((n) => <button key={n} type="button" aria-pressed={grFirst.plan === n} className={chip(grFirst.plan === n)} onClick={() => patchGroup({ plan: n })}>{grKind === "pa" ? `P${n}` : n}</button>)}
                    </div>
                  </div>
                  <div>
                    <span className={label}>{grKind === "pa" ? "ค่ารักษาต่ออุบัติเหตุ (ME)" : "ผู้ป่วยนอก (OPD)"}</span>
                    <div className="flex flex-wrap gap-2" role="group" aria-label={grKind === "pa" ? "ME" : "OPD"}>
                      <button type="button" aria-pressed={grFirst.rider === undefined} className={chip(grFirst.rider === undefined)} onClick={() => patchGroup({ rider: undefined })}>ไม่มี</button>
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <button key={n} type="button" aria-pressed={grFirst.rider === n} disabled={n > grFirst.plan + 1} className={`${chip(grFirst.rider === n)} disabled:cursor-not-allowed disabled:opacity-40`} onClick={() => patchGroup({ rider: n })}>
                          {grKind === "pa" ? GI.paMeCoverLevels[n - 1] : `แผน ${n}`}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-[var(--ct-mute)]">{grKind === "pa" ? "ME" : "OPD"} สูงกว่าแผนหลักได้ไม่เกิน 1 แผน · ไม่มี{grKind === "pa" ? " ME คลิปไม่มีฉากค่ารักษา" : " OPD คลิปไม่มีฉากผู้ป่วยนอก"}</p>
                  </div>
                  {grAll.length > 1 ? (
                    <div className="rounded-lg border border-[var(--ct-line)] p-3 text-xs text-[var(--ct-mute)]">
                      <p>จากหน้าประกันกลุ่ม: อีก {grAll.length - 1} กลุ่ม · รวม {grAll.length} กลุ่ม {grTotal.toLocaleString("en-US")} คน · คลิปเล่าแผนของกลุ่มแรก และบอกจำนวนคนกับยอดรวมทั้งบริษัท</p>
                      <button type="button" className="mt-2 underline" onClick={() => setGrGroups((was) => [was[0]])}>ใช้กลุ่มแรกกลุ่มเดียว</button>
                    </div>
                  ) : null}
                </div>
              ) : product === "PA" ? (
                <div className="space-y-4">
                  <div>
                    <span className={label}>แบบ</span>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="แบบ PA">
                      {PA_FAMILIES.map((x) => <button key={x.id} type="button" aria-pressed={paPicked.family.id === x.id} className={chip(paPicked.family.id === x.id)} onClick={() => pickPaFamily(x.id)}>{x.name}</button>)}
                    </div>
                    <p className="mt-1 text-xs text-[var(--ct-mute)]">{paPicked.family.tagline} · รับอายุ {paPicked.family.ageMin === 0 ? "แรกเกิด" : paPicked.family.ageMin}–{paPicked.family.ageMax} ปี</p>
                  </div>
                  <div>
                    <span className={label}>แผน · ทุนอุบัติเหตุ</span>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="แผน PA">
                      {paPicked.family.plans.map((x) => (
                        <button key={x.code} type="button" aria-pressed={paCode === x.code} className={chip(paCode === x.code)} onClick={() => pickPaPlan(x.code)}>
                          {`${x.name.replace(/^(Classic|Platinum|Max) /, "")} · ${paPlanWord(x.death)}`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className={label}>ขั้นอาชีพ</span>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="ขั้นอาชีพ">
                      {paClassesTaken(paPicked.plan).map((c) => <button key={c} type="button" aria-pressed={paCls === c} className={chip(paCls === c)} onClick={() => setPaCls(c)}>ชั้น {c}</button>)}
                    </div>
                    <p className="mt-1 text-xs text-[var(--ct-mute)]">{paPicked.plan.name} รับขั้นอาชีพ {paClassesTaken(paPicked.plan).join(", ")} · ขั้น 4 ไม่รับทุกแบบ{paPicked.family.id === "max" ? " · Max ไม่มีค่ารักษาและชดเชยรายสัปดาห์ คลิปจึงมี 5 ฉาก" : paPicked.family.id === "classic" ? " · Classic ไม่มีชดเชยรายสัปดาห์" : ""}</p>
                  </div>
                </div>
              ) : (<>
              {/* Global Savings is paid once a year and its premium is typed as it is: no budget to start from (owner, 2026-12-20) */}
              {product !== "GSAVING" && (
                <div>
                  <span className={label}>เริ่มจาก</span>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={chip(source === "sum")} onClick={() => setSource("sum")}>{product === "IHEALTHY" ? "เลือกแผนเอง" : product === "PENSION" ? "บำนาญต่อเดือน" : product === "LEGACY" ? "ขนาดมรดก" : product === "PLB" ? "ทุน" : "ทุนประกัน"}</button>
                    {/* a monthly budget is said as a monthly amount: not offered to an agent who hid the monthly instalment */}
                    {!hide.includes("monthly") && <button type="button" className={chip(source === "month")} onClick={() => setSource("month")}>{product === "LEGACY" || product === "PLB" ? "งบเดือน" : "งบต่อเดือน"}</button>}
                    <button type="button" className={chip(source === "year")} onClick={() => setSource("year")}>{product === "LEGACY" || product === "PLB" ? "งบปี" : "งบต่อปี"}</button>
                  </div>
                </div>
              )}
              {product === "LEGACY" && source === "sum" && (
                <div>
                  <span className={label}>ขนาดมรดก</span>
                  <div className="flex flex-wrap gap-2">
                    {LEGACY_TIERS.map((n) => <button key={n} type="button" className={chip(tier === n)} onClick={() => setTier(n)}>{n} ล้าน</button>)}
                  </div>
                  <p className="mt-1 text-xs text-[var(--ct-mute)]">ครอบครัวได้รับเท่านี้ (ก่อนอายุ 60 ได้มากกว่า) · รับอายุ 20–65 ปี</p>
                </div>
              )}
              {(source !== "sum" || (product !== "IHEALTHY" && product !== "LEGACY")) && (
                <div className={`grid gap-4 ${product === "PLB" ? "" : "@sm:grid-cols-2"}`}>
                  {source !== "sum" ? (
                    <div>
                      <label htmlFor="qv-budget" className={label}>{product === "LEGACY" || product === "PLB"
                        ? (source === "month" ? "งบที่ลูกค้าจ่ายไหวต่อเดือน (บาท)" : "งบที่ลูกค้าจ่ายไหวต่อปี (บาท)")
                        : source === "month" ? "งบที่ลูกค้าออมไหวต่อเดือน (บาท)" : "งบที่ลูกค้าออมไหวต่อปี (บาท)"}</label>
                      <input id="qv-budget" inputMode="numeric" className={field} value={budget} onChange={(e) => setBudget(money(e))} />
                      <p className="mt-1 text-xs text-[var(--ct-mute)]">{product === "IHEALTHY" ? "ระบบเลือกแผนที่วงเงินสูงสุดที่เบี้ยไม่เกินงบ" : product === "PENSION" ? "ระบบคิดทุนจากงบนี้ ด้วยเครื่องคิดเดียวกับหน้า บำนาญ 95"
                        : product === "LEGACY" ? "ระบบเลือกขนาดมรดกที่ใหญ่ที่สุดที่ค่าใช้จ่ายปีแรกไม่เกินงบ · รายเดือนขั้นต่ำ 1,000 บาท"
                        : product === "PLB" ? "ระบบเลือกทุนสูงสุด (ตามขั้นของหน้า Protection Life) ที่ค่าใช้จ่ายไม่เกินงบ ในระยะที่เลือก · รายเดือนขั้นต่ำ 1,000 บาท"
                        : product === "CI123" ? "ระบบเลือกทุน CI 123 สูงสุด (ตามขั้นของหน้า CI 123) ที่ยอดออมปีแรกไม่เกินงบ · รายเดือนขั้นต่ำ 1,000 บาท"
                        : product === "CANCER" ? "ระบบเลือกแพ็กสูงสุด (ตามแพ็กของหน้าประกันมะเร็ง) ที่ยอดออมปีแรกไม่เกินงบ · รายเดือนขั้นต่ำ 1,000 บาท"
                        : product === "TWELVEPL" || product === "EASYPROTECT" || product === "LIFETREASURE" ? `ระบบเลือกทุนสูงสุด (ตามขั้นของหน้า ${product === "TWELVEPL" ? "12PL" : product === "EASYPROTECT" ? "Easy Protect 6" : "Life Treasure"}) ที่เบี้ยไม่เกินงบ${product === "LIFETREASURE" ? " ในระยะจ่ายที่เลือก" : ""}` : "ระบบเลือกทุนสูงสุด (ทีละ 50,000) ที่เบี้ยไม่เกินงบ"}</p>
                    </div>
                  ) : product === "PENSION" ? (
                    <div>
                      <label htmlFor="qv-monthly" className={label}>บำนาญที่อยากได้ต่อเดือน (บาท)</label>
                      <input id="qv-monthly" inputMode="numeric" className={field} value={monthly} onChange={(e) => { setMonthly(money(e)); setPensionSum(undefined); }} />
                      <p className="mt-1 text-xs text-[var(--ct-mute)]">ทุนประกัน 75,000 – 20 ล้านบาท</p>
                    </div>
                  ) : product === "GSAVING" ? (
                    <div>
                      <label htmlFor="qv-gs-premium" className={label}>เบี้ยต่อปี (บาท)</label>
                      <input id="qv-gs-premium" inputMode="numeric" className={field} value={gsPremium} onChange={(e) => setGsPremium(money(e))} />
                      <p className="mt-1 text-xs text-[var(--ct-mute)]">ขั้นต่ำ 20,000 · {gsPlanTerms(gsPlan)}</p>
                    </div>
                  ) : product === "CI123" ? (
                    <div>
                      <span className={label}>ทุน CI 123</span>
                      <div className="flex flex-wrap gap-2">
                        {CI123_SUMS.map((n) => <button key={n} type="button" className={chip(Number(sum.replace(/[^\d]/g, "")) === n)} onClick={() => setSum(n.toLocaleString("en-US"))}>{ciSumWords(n)}</button>)}
                      </div>
                      <p className="mt-1 text-xs text-[var(--ct-mute)]">คู่แบบหลัก Life Protect x2 ทุน 150,000 · รับอายุแรกเกิด–75 ปี</p>
                    </div>
                  ) : product === "CANCER" ? (
                    <div className="@sm:col-span-2">
                      <span className={label}>แพ็กประกันมะเร็ง</span>
                      <div className="flex flex-wrap gap-2">
                        {CANCER_SUMS.map((n) => <button key={n} type="button" className={chip(Number(sum.replace(/[^\d]/g, "")) === n)} onClick={() => setSum(n.toLocaleString("en-US"))}>{cancerWord(n)}</button>)}
                      </div>
                      <p className="mt-1 text-xs text-[var(--ct-mute)]">ทุนมะเร็ง · ชดเชยนอนโรงพยาบาลต่อวัน · คู่แบบหลัก Life Protect x2 · รับอายุแรกเกิด–{ages.CANCER.max} ปี</p>
                    </div>
                  ) : product === "PLB" ? (
                    <div>
                      <span className={label}>ทุนประกัน</span>
                      <div className="flex flex-wrap gap-2">
                        {PLB_SUMS.map((n) => <button key={n} type="button" className={chip(Number(sum.replace(/[^\d]/g, "")) === n)} onClick={() => setSum(n.toLocaleString("en-US"))}>{plbSumWord(n)}</button>)}
                      </div>
                      <p className="mt-1 text-xs text-[var(--ct-mute)]">ถ้าเป็นอะไรไปในช่วงสัญญา ครอบครัวได้เท่าทุน · รับอายุ 20–59 ปี</p>
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="qv-sum" className={label}>ทุนประกัน (บาท)</label>
                      <input id="qv-sum" inputMode="numeric" className={field} value={sum} onChange={(e) => setSum(money(e))} />
                      <p className="mt-1 text-xs text-[var(--ct-mute)]">{product === "LIFEPROTECT" ? "150,000 – 50,000,000 ใส่ได้ทุกบาท เหมือนหน้า Life Protect" : product === "EASYPROTECT" ? "500,000 – 10,000,000 ทีละแสน เกิน 3 ล้านทีละห้าแสน · รับอายุ 0–80 ปี" : product === "LIFETREASURE" ? "10,000,000 – 50,000,000 ทีละล้าน เกิน 30 ล้านทีละ 5 ล้าน · รับอายุ 0–70 ปี" : product === "TWELVEPL" ? "100,000 – 50,000,000 เหมือนหน้า 12PL · รับอายุ 0–60 ปี" : "ทีละ 50,000"}</p>
                    </div>
                  )}
                  {termed(product) && (
                    <div>
                      <span className={label}>{product === "PLB" ? "ระยะเวลา (จ่ายเท่าไหร่ คุ้มครองเท่านั้น)" : "ชำระเบี้ย"}</span>
                      <div className="flex flex-wrap gap-2">
                        {TERMS[product].map((x) => <button key={x.variant} type="button" className={chip(variant === x.variant)} onClick={() => setVariant(x.variant)}>{x.years === 99 ? "ถึงอายุ 99" : `${x.years} ปี`}</button>)}
                      </div>
                    </div>
                  )}
                </div>
              )}
              </>)}
              {product === "GSAVING" && (
                <div>
                  <span className={label}>แบบ</span>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="แบบ Global Savings">
                    {GS_PLANS.map((p) => <button key={p} type="button" aria-pressed={gsPlan === p} className={chip(gsPlan === p)} onClick={() => setGsPlan(p)}>{gsPlanName(p)}</button>)}
                  </div>
                </div>
              )}
              {product === "GSAVING" && (
                <div>
                  <span className={label}>ดัชนีต่อปี (ตัวอย่างในคลิป)</span>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="ดัชนีต่อปี">
                    {GS_RATE_CHOICES.map((r) => <button key={r} type="button" aria-pressed={gsRate === r} className={chip(gsRate === r)} onClick={() => setGsRate(r)}>{gsRateWord(r)}</button>)}
                  </div>
                  <p className="mt-1 text-xs text-[var(--ct-mute)]">ใช้กับโบนัสในฉากที่ 4 และเสียง · ส่วนการันตีเท่าเดิมทุกค่า · คลิปบอกว่า “ประมาณ” และ “ไม่การันตี” ทุกครั้ง</p>
                </div>
              )}
              {product === "TWELVEPL" && (
                <div>
                  <span className={label}>เงินปันผลในคลิป (ไม่การันตี)</span>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="เงินปันผลในคลิป">
                    {TP_DIVIDENDS.map((x) => <button key={x.value} type="button" aria-pressed={dividend === x.value} className={chip(dividend === x.value)} onClick={() => setDividend(x.value)}>{x.name}</button>)}
                  </div>
                  <p className="mt-1 text-xs text-[var(--ct-mute)]">คลิปบอกว่า “ประมาณ” และ “ไม่การันตี” ทุกครั้ง · ส่วนการันตีเท่าเดิมทุกตัวเลือก</p>
                </div>
              )}
              {product === "TWELVEPL" && tpRiderMenu && (
                <div className="space-y-1">
                  <LpRiderPicker
                    menu={tpRiderMenu} age={Number(age)} value={riders} onChange={setRiders}
                    baseSum={source === "sum" ? Number(sum.replace(/[^\d]/g, "")) || undefined : undefined}
                  />
                  {riders && ok?.riders && <p className="text-xs text-[var(--ct-mute)]">ในคลิป: {ok.riders}</p>}
                </div>
              )}
              {product === "LIFEPROTECT" && riderMenu && (
                <div className="space-y-1">
                  <LpRiderPicker
                    menu={riderMenu} age={Number(age)} value={riders} onChange={setRiders}
                    baseSum={source === "sum" ? Number(sum.replace(/[^\d]/g, "")) || undefined : undefined}
                  />
                  {riders && ok?.riders && <p className="text-xs text-[var(--ct-mute)]">ในคลิป: {ok.riders}</p>}
                </div>
              )}
              {product === "IHEALTHY" && (
                <>
                  {setup && (
                    <div className="space-y-1 rounded-lg border-[1.5px] border-[var(--ct-accent)] px-4 py-3 text-sm">
                      <p className="font-semibold">ใช้แผนจากหน้า iHealthy Ultra</p>
                      {ok?.setup && (
                        <ul className="list-disc pl-5">
                          <li>{ok.setup.line}</li>
                          <li>สัญญาเพิ่มเติม: {ok.setup.riders}</li>
                        </ul>
                      )}
                      <button type="button" className="text-xs text-[var(--ct-mute)] underline" onClick={() => setSetup(undefined)}>กลับไปใช้ค่าเริ่มต้น</button>
                    </div>
                  )}
                  {source === "sum" && (
                    <div>
                      <span className={label}>แผนหลัก</span>
                      <div className="flex flex-wrap gap-2">
                        {ihuPlans.map((p) => <button key={p.code} type="button" className={chip(plan === p.code)} onClick={() => { setPlan(p.code); setCompare((c) => c.filter((x) => x !== p.code)); }}>{p.name}</button>)}
                      </div>
                    </div>
                  )}
                  <div>
                    <span className={label}>แผนที่จะเทียบในวิดีโอ (ไม่บังคับ เลือกได้อีก {MAX_COMPARE - 1} แผน)</span>
                    <div className="flex flex-wrap gap-2">
                      {ihuPlans.filter((p) => p.code !== plan).map((p) => (
                        <button key={p.code} type="button" className={chip(compare.includes(p.code))} onClick={() => toggleCompare(p.code)}
                          disabled={!compare.includes(p.code) && compare.length >= MAX_COMPARE - 1}>{p.name}</button>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-[var(--ct-mute)]">ไม่เลือก = ไม่มีช่วงเทียบแผน{setup ? "" : " · พื้นที่ประเทศไทย ทุนชีวิต 50,000 ค่าชดเชยรายวัน 1,000 ตามค่าเริ่มต้นหน้า iHealthy Ultra"}</p>
                  </div>
                </>
              )}
              </>)}
              <div className="rounded-lg bg-[var(--ct-soft)] px-4 py-3 text-sm tabular-nums">
                {ok ? (
                  <div className="space-y-0.5">
                    {!allOn && <div className="flex justify-between gap-2"><span>{ok.lead.label}</span><b>{ok.lead.amount} บาท</b></div>}
                    {ok.prices.map((p) => (
                      <div key={p.label} className="flex justify-between gap-2"><span>{p.label}</span><b>{p.amount} บาท</b></div>
                    ))}
                    {source !== "sum" && !allOn && (
                      <p className="font-medium">
                        {ok.resolved.tier ? `เลือกขนาดให้: มรดก ${ok.resolved.tier} ล้าน` : ok.resolved.sum ? `คิดทุนให้: ${ok.resolved.sum.toLocaleString("en-US")} บาท` : `เลือกแผนให้: ${resolvedPlan ?? ""}`}{" "}
                        <button type="button" className="underline" onClick={keepResolved}>ใช้ค่านี้แล้วแก้เอง</button>
                      </p>
                    )}
                    <p className="text-xs text-[var(--ct-mute)]">{ok.mark} · ตัวเลขชุดเดียวกับหน้า {allOn ? "/ihealthy-ultra/compare" : product === "GSAVING" ? gsPlanPage(gsPlan) : PRODUCTS.find((p) => p.code === product)?.page}</p>
                  </div>
                ) : (
                  <p className="text-[var(--ct-mute)]">{preview && "error" in preview ? preview.error : "กำลังคิดราคา…"}</p>
                )}
              </div>
            </Step>
          </>
        )}
        </div>

        {/* the right column: its first step drops the top rule, the column rule stands in for it */}
        <div className="min-w-0 xl:border-l xl:border-[var(--ct-hair)] xl:pl-5 xl:[&>section:first-child]:border-t-0 xl:[&>section:first-child]:pt-0">
        {allOn && !foreign && (
          <Step n={4} title="โจทย์การเล่า" summary="บทเทียบ 4 แผน">
            <p className="rounded-lg bg-[var(--ct-soft)] px-3 py-2 text-sm">
              เทียบ 4 แผนใช้บทมาตรฐาน 6 ฉาก ตัวเลขทุกตัวจากหน้า iHealthy Ultra Package ขั้นนี้จึงไม่ต้องเลือก
            </p>
          </Step>
        )}
        {kind === "quote" && foreign && (
          <Step n={4} title="โจทย์การเล่า" summary="บทมาตรฐาน">
            <p className="rounded-lg bg-[var(--ct-soft)] px-3 py-2 text-sm">
              {LANG_NAME[lang]} ใช้บทมาตรฐานที่แปลไว้ตายตัว ตรวจคำได้ทุกคำ ขั้นนี้จึงไม่ต้องเลือก · อยากใช้โจทย์การเล่า เลือกภาษา <b>ไทย</b>
            </p>
          </Step>
        )}
        {/* a recipe's lines are its own, fixed: โจทย์การเล่า folds to one line (owner, 2026-11-12, 2ก) */}
        {kind === "quote" && recipeOn && (
          <Step n={4} title="โจทย์การเล่า" summary="บทของสูตร">
            <p className="rounded-lg bg-[var(--ct-soft)] px-3 py-2 text-sm">
              {chosen
                ? `${RECIPE_NAMES[chosen]} มีบทของตัวเอง เขียนไว้ตายตัว ตัวเลขทุกตัวจากใบเสนอ ขั้นนี้จึงไม่ต้องเลือก`
                : "สุ่มสูตรให้ตอนกดสร้าง แต่ละสูตรมีบทของตัวเอง เขียนไว้ตายตัว ตัวเลขทุกตัวจากใบเสนอ ขั้นนี้จึงไม่ต้องเลือก"}
              {" · "}อยากใช้โจทย์การเล่า เลือก <b>แบบเดิม</b> ในแถวการเล่า
            </p>
          </Step>
        )}
        {kind === "quote" && !foreign && !allOn && !recipeOn && (
          <Step n={4} title="โจทย์การเล่า" summary={summary.brief}>
            <StoryBrief
              brief={brief} setBrief={setBrief} stories={ok?.stories ?? []} stage={ok?.stage} longClip={length === "long" || length === "max"}
              script={script} setLines={(l: WrittenLines) => setScript((was) => (was ? { ...was, lines: l } : was))}
              busy={scriptBusy} rewritesLeft={rewrites} onPreview={(again) => void showScript(again)} error={scriptError}
            />
          </Step>
        )}
        {kind === "fhc" && lookStep}
        </div>
        {kind === "quote" && <div className="min-w-0 xl:col-span-2">{lookStep}</div>}
        </div>

        {/* the cost and the button: pinned to the foot of a phone's screen, so they are always in view;
            on a wide screen the notes sit left of the button */}
        <div className="sticky bottom-0 -mx-4 space-y-2 border-t border-[var(--ct-hair)] bg-[var(--ct-panel)] px-4 pb-4 pt-3 shadow-[0_-6px_16px_rgba(0,0,0,0.08)] xl:grid xl:grid-cols-[minmax(0,1fr)_220px] xl:items-center xl:gap-3 xl:space-y-0">
          <div className="min-w-0 space-y-2">
          {error && (
            <p role="alert" className="rounded-lg bg-[var(--ct-alert-bg)] px-3 py-2 text-sm text-[var(--ct-alert)]">
              {error.text}{" "}
              {error.contact && <Link href="/studio/account" className="font-medium underline">ไปที่บัญชีของฉัน</Link>}
            </p>
          )}
          {/* why the button is off, beside it: the price box that also says so may be scrolled away (owner, 2026-11-20) */}
          {kind === "quote" && !error && preview && "error" in preview && (
            <p role="alert" className="rounded-lg bg-[var(--ct-alert-bg)] px-3 py-2 text-sm text-[var(--ct-alert)]">{preview.error}</p>
          )}
          {notice && (
            <p role="status" className={notice.ok ? "rounded-lg bg-[var(--ct-soft)] px-3 py-2 text-sm text-[var(--ct-accent)]" : "rounded-lg border border-[var(--ct-warn-line)] bg-[var(--ct-warn-bg)] px-3 py-2 text-sm text-[var(--ct-warn-ink)]"}>
              {notice.text}
              {notice.blocked && elevenInstead && !foreign && (
                <>{" "}หรือ <button type="button" className="font-semibold underline" onClick={() => pickVoice(elevenInstead.id)}>เปลี่ยนไปใช้เสียง ElevenLabs</button> ซึ่งทำได้ทันที</>
              )}
            </p>
          )}
          {line && (
            <p className={`rounded-lg px-3 py-2 text-sm ${line.blocked ? "bg-[var(--ct-alert-bg)] text-[var(--ct-alert)]" : "bg-[var(--ct-soft)]"}`}>
              {line.text}{" "}
              {line.topUp && <Link href="/studio/wallet" className="font-medium underline">เติมเงิน</Link>}
            </p>
          )}
          <p className="hidden text-xs text-[var(--ct-mute)] xl:block">ใช้เวลาประมาณ 1–2 นาที ปิดหน้านี้ได้ คลิปจะขึ้นบนโต๊ะ</p>
          </div>
          {pressing.dup && <DuplicateAsk words={pressing.dup} onNo={pressing.clearDup} onAgain={() => void make(true)} />}
          <button
            type="button" onClick={() => void make()} disabled={busy || pressing.started || Boolean(pressing.dup) || (kind === "fhc" ? !fhcPick : !ok) || Boolean(line?.blocked) || voiceBlocked}
            className={`w-full rounded-lg bg-[var(--ct-solid)] px-5 py-2.5 text-sm font-medium text-[var(--ct-solid-ink)] hover:opacity-90 disabled:opacity-50 ${pressing.started ? STARTED_TONE : ""}`}
          >
            {pressWords(busy, pressing.started, "สร้างวิดีโอ")}
          </button>
          <p className="hidden text-xs text-[var(--ct-mute)] lg:block xl:hidden">ใช้เวลาประมาณ 1–2 นาที ปิดหน้านี้ได้ คลิปจะขึ้นบนโต๊ะ</p>
        </div>
      </aside>

      <section aria-label="วิดีโอที่สร้างแล้ว" className="studio-desk min-w-0 rounded-xl border border-[var(--ct-hair)] p-3 lg:min-h-[70dvh] lg:self-stretch">
        <ClipList board="quote" items={items} setItems={setItems} pages={pages} />
      </section>
    </div>
  );
}
