"use server";
import { limiter } from "@/lib/assistant/rate-limit";
import { mayPromptStory } from "@/lib/prompt-story/access";
import { asWho } from "@/lib/ai/who";
import { runLater } from "@/lib/later";
import { NOT_PRICED, startQuoteClip } from "@/lib/quote-video/start";
import { PHOTO_CONSENT, readCustomerPhoto } from "@/lib/quote-video/customer-photo";
import { clipProduce } from "@/lib/quote-video/jobs";
import { myPages } from "@/lib/auth/pages";
import { can, paysNothing } from "@/lib/auth/access";
import { requireMember, requireStaff } from "@/lib/auth/viewer";
import { elevenVoice } from "@/lib/voice/elevenlabs";
import { GEMINI_DEFAULT, geminiVoice } from "@/lib/voice/gemini";
import { paxaVoice } from "@/lib/voice/paxa";
import { pickedVoice } from "@/lib/voice/picked";
import { NAMED, sendToCalendar } from "@/lib/quote-video/calendar";
import { REEL_MAX_SEC } from "@/lib/content/clip";
import { iHealthyCard } from "@/lib/ihealthy-card";
import { setupQuery } from "@/lib/quote-video/ihealthy-setup";
import { WORDS as IH_WORDS } from "@/lib/ihealthy-words";
import { getContact } from "@/lib/quote-video/contact";
import { voiceRefusal } from "@/lib/quote-video/voice-check";
import { cloudUsable, elevenReady, fallbackReader, geminiUsable, paxaUsable } from "@/lib/quote-video/speak";
import { promptStoryCaption } from "@/lib/prompt-story/caption";
import { isPromptStory, paints, promptPicturePrice } from "@/lib/prompt-story/types";
import { formatBaht } from "@/lib/wallet/money";
import { priceBaht } from "@/lib/wallet/prices";
import { walletPrices } from "@/lib/wallet/store";
import { boardOf, type Board } from "@/lib/quote-video/board";
import { paidLine } from "@/lib/quote-video/paid-line";
import { boardClipDays, clipStates } from "@/lib/quote-video/rows";
import { CANCELLED, cancelVideo, clipEstimates, clipSize, costView, createVideo, pressId, videoPrice, deleteVideo, listVideos, savePost, videoLink, videoOf, voiceFullUntil, type CostView, type VideoRow, type VideoStatus } from "@/lib/quote-video/make";
import { clipKind, DEFAULT_ESTIMATES, readNote, type ProgressState } from "@/lib/quote-video/progress";
import { bangkokClock, readInPlace, VOICE_FULL } from "@/lib/quote-video/voice-quota";
import { sizeOf, type VideoSize } from "@/lib/quote-video/timeline";
import { cleanCustomerName, pageCaption, personOf, planInput, productOf, quoteVideoFacts, riderShort, type Product, type VideoInput } from "@/lib/quote-video/script";
import { paPlanOf } from "@/lib/quote-video/pa";
import { GROUP_KIND_SHORT, groupPlanWord } from "@/lib/quote-video/group";
import { quoteCard } from "@/lib/quote-card";
import { fhcVideoFacts, isFhcInput, type FhcVideoInput } from "@/lib/quote-video/fhc";
import { checkedStory, isStoryInput, planName, STORY_TOPICS, storyCaption, previewHealth, storyFigure, storyPension, type StoryVideoInput } from "@/lib/quote-video/story";
import { getCustomer, listCustomers } from "@/lib/fhc/customers";
import { MONTHLY_FACTOR_FIRST } from "@/calc/pension/engine";
import { gsPlanName, gsPlanOf, rateLabel } from "@/lib/quote-video/gsaving";
import { GAP_WORD } from "@/lib/fhc/gaps";
import { formStories, writes, type Audience, type WrittenLines } from "@/lib/quote-video/brief";
import { factsFor, parentSaid, stageAudiences, stageNote, stageOf } from "@/lib/quote-video/life-stage";
import { readVideoLang } from "@/lib/quote-video/video-words";
import { LANG_NAME } from "@/lib/ihealthy-lang";
import { arcOf, readLength } from "@/lib/quote-video/told";
import { DEFAULT_THEME, readTheme, THEME_LABELS } from "@/lib/quote-video/theme-keys";
import { FESTIVALS, readFestival } from "@/lib/quote-video/festival";
import { writeStory } from "@/lib/quote-video/team";
import { quoteVideoScript, type SceneScript } from "@/lib/quote-video/script";
import { readRecipe, RECIPE_NAMES, recipeOf, recipeScript, recipesFor, type RecipeKey } from "@/lib/quote-video/recipes";
import { adBasis, adCaption, adPlanOf } from "@/lib/ad-video/caption";
import { linesBasis, quoteBasis, readPostText, writePost, type PostBasis, type PostText } from "@/lib/quote-video/post-text";
import { POST_TRIES, readTone, readVoice } from "@/lib/quote-video/post-tones";
import { closedFor } from "@/lib/switches/store";
import { hiddenFor } from "@/lib/pay-prefs-store";
import { checked, lookOf, payAndPen, presentationLook, TERMS } from "@/lib/quote-video/check-input";
import { TWELVEPL_PLAN } from "@/lib/twelvepl-table";
import { CANCER_TIERS } from "@/lib/cancer-cta";

/** a group clip on the board: "สุขภาพกลุ่ม แผน 3 + OPD 3 · 20 คน", the groups counted where there are several */
function groupWhat(v: Extract<VideoInput, { product: "GROUP" }>): string {
  const groups = Array.isArray(v.groups) ? v.groups : [];
  const total = groups.reduce((n, g) => n + (Number(g.count) || 0), 0);
  const first = groups[0];
  return `${GROUP_KIND_SHORT[v.kind] ?? "ประกันกลุ่ม"}${first ? ` ${groupPlanWord(v.kind, first)}` : ""} · ${groups.length > 1 ? `${groups.length} กลุ่ม ` : ""}${total.toLocaleString("en-US")} คน`;
}

/** วิดีโอนำเสนอ (owner, 2026-10-11): every agent's — a member's free clips or a UnitClub agent's starter credit, then the Studio wallet. */

const NAMES: Record<Product, string> = { LIFEPROTECT: "Life Protect", ISHIELD: "iShield", IHEALTHY: "iHealthy Ultra", PENSION: "บำนาญ 95", LEGACY: "มรดก", PLB: "Protection Life", GSAVING: "Global Savings 15/8", TWELVEPL: "12PL", EASYPROTECT: "Easy Protect 6", LIFETREASURE: "Life Treasure", CI123: "CI 123", CANCER: "ประกันมะเร็ง", PA: "PA อุบัติเหตุ", GROUP: "ประกันกลุ่ม" };

export interface Preview {
  lead: { label: string; amount: string }; mark: string; prices: { label: string; amount: string; main: boolean }[];
  /** the stories this quote backs, for โจทย์การเล่า (brief.ts formStories) */
  stories: { key: string; name: string; needs?: Audience }[];
  /** the insured's life stage, where the plan is told by one (life-stage.ts): what step 4 says and offers */
  stage?: { note: string; keys: Audience[]; locked?: string; forParent?: { note: string; said: string } };
  /** the สูตรคลิป this quote can be told as, for การเล่า (owner, 2026-11-12, ก ก): none where none fits */
  recipes: RecipeKey[];
  /** what the form asked for settled into: the sum, or iHealthy's plan (a budget works these out); บำนาญ 95's monthly pension too; มรดก's tier */
  resolved: { sum?: number; plan?: string; monthly?: number; tier?: number; premium?: number };
  /** iHealthy from its page (owner, 2026-10-14): the page's arrangement the clip is priced on */
  setup?: { line: string; riders: string };
  /** Life Protect from its page (owner, 2026-10-17, 1ก): the riders the clip's price includes, by name */
  riders?: string;
  /** what this clip costs the agent whole: its look, an ElevenLabs voice and AI cut-outs (owner, 2026-10-18) */
  clipSatang?: number;
}
export interface VideoItem {
  id: string;
  createdAt: string;
  title: string;
  status: VideoStatus;
  error: string | null;
  watch: string | null;
  save: string | null;
  /** the file's name when it is saved or shared */
  fileName: string;
  share: string | null;
  /** "ใช้สิทธิ์ฟรี", "หักจากกระเป๋า ฿1.90"; null for the owner's */
  paid: string | null;
  /** a clip with a customer's name stays off Pages */
  named: boolean;
  /** an FHC summary: one customer's money, never on a Page */
  personal: boolean;
  /** only a portrait clip goes on the Page calendar */
  size: VideoSize;
  /** failed because Gemini's voice was used up for the day */
  voiceFull: boolean;
  /** Google read it in place of the ElevenLabs voice asked for (owner, 2026-10-20) */
  voiceSwap?: string | null;
  /** longer than the Reels API accepts: the calendar sends it through the Page Video API */
  overReel?: boolean;
  /** being made for the first time: ยกเลิกการสร้าง is offered (a redraw of a finished clip is not) */
  cancellable?: true;
  /** what ยกเลิกการสร้าง gives back, for its question ("คืนเงิน ฿30 ที่กันไว้เข้ากระเป๋า"); none for the owner's */
  refund?: string;
  /** cancelled by its maker: ยกเลิกแล้ว, its money back (error says how much) */
  cancelled?: true;
  /** a clip still being made: how far, as read now (progress.ts); null once done or failed */
  progress?: ProgressState | null;
  /** the words the AI wrote to go with it, and the writes left (post-text.ts) */
  post?: ClipPost | null;
  /** a finished คลิปตามโจทย์: its scenes, and what a picture drawn again costs ("1"; null for the owner) */
  /** devices: the scenes (from 0) the system draws or a library part fills, with no AI picture to draw again */
  redraw?: { scenes: number; price: string | null; devices?: number[] };
}
export interface ClipPost { text: string; tone: PostText["tone"]; voice: PostText["voice"]; kind: PostText["kind"]; left: number }
const clipPost = (raw: unknown): ClipPost | null => {
  const p = readPostText(raw);
  return p ? { text: p.text, tone: p.tone, voice: p.voice, kind: p.kind, left: Math.max(0, POST_TRIES - p.tries) } : null;
};
/** `duplicate`: the same clip is still being made — the form asks before making another (owner chose 2ก, 2026-11-28) */
export type Made = { ok: true; id: string } | { ok: false; error: string; needContact?: boolean; duplicate?: true };

/** how a clip's voice reads in the list of clips; a voice no longer listed reads as ElevenLabs */
const voiceLabel = (id: string) => (elevenVoice(id) ? `เสียง ${elevenVoice(id)!.name}` : "เสียง ElevenLabs");
/** " · เสียง X" for the voice a clip asked for */
const voiceWord = (input: { voice?: string; paxa?: string; gemini?: string }) => {
  if (input.voice) return ` · ${voiceLabel(input.voice)}`;
  const paxa = paxaVoice(input.paxa);
  if (paxa) return ` · เสียง ${paxa.name}`;
  // one of Gemini's 30 by name (owner, 2026-10-17); Kore and Orus were never named
  const gemini = geminiVoice(input.gemini);
  return gemini && gemini.name !== GEMINI_DEFAULT[gemini.sex] ? ` · เสียง ${gemini.name}` : "";
};

/** the look a clip's title names: a clip made in ธีมเทศกาล before it left (2026-11-20) by its festival; none for the default or a look taken away */
function lookName(input: { theme?: unknown; festival?: unknown }): string | null {
  if (input.theme === "festival") {
    const festival = readFestival(input.festival);
    return festival ? `ธีม${FESTIVALS[festival].name}` : null;
  }
  const theme = readTheme(input.theme);
  return theme !== DEFAULT_THEME ? THEME_LABELS[theme].name : null;
}

export interface ScriptPreview {
  lines?: WrittenLines;
  /** every line the clip will speak, as the narrator says it */
  script: SceneScript[];
  /** whether a model wrote the lines (false: the fixed ones stood in) */
  written: boolean;
}

/**
 * ดูสคริปต์ (owner, 2026-10-13): the lines a brief is told with, written now, and the whole clip's
 * voice with them. Free; the board allows three more tries per clip. `seed` asks for another try.
 */
const previewsPerHour = limiter(60, 60 * 60_000);

export async function previewScript(v: VideoInput, customer: string, seed = 0, rewrite = true): Promise<ScriptPreview | { error: string }> {
  const viewer = await requireMember();
  // switched off by the Super Admin (เปิด-ปิดฟังก์ชัน): an AI-written script is a job too
  const closed = await closedFor(viewer, "quote-video");
  if (closed) return { error: closed };
  // lines sent back without a rewrite are the agent's own edits: checked, then spoken as they are
  const c = checked(presentationLook(rewrite ? { ...v, lines: undefined } : v), ...(await payAndPen(viewer.agentId)));
  if (typeof c === "string") return { error: c };
  // an AI rewrite is a model call the owner pays for: sixty an hour each, once the form is right (owner, 2026-10-18)
  if (rewrite && !previewsPerHour(`script:${viewer.agentId}`)) return { error: "ดูตัวอย่างบทครบ 60 ครั้งในชั่วโมงนี้แล้ว รอสักพักแล้วลองใหม่นะครับ" };
  const f = quoteVideoFacts(c);
  if (!f) return { error: NOT_PRICED };
  // a สูตรคลิป Motion clip's lines are its recipe's own: fixed, no model writes them
  const recipe = recipeOf(c, f);
  if (recipe) return { script: recipeScript(recipe, f, c.narrator === "M" ? "M" : "F"), written: false };
  const length = readLength(c.length);
  const name = length === "short" ? "" : cleanCustomerName(customer);
  if (!writes(c.brief)) return { script: quoteVideoScript(f, name, c.narrator, length, arcOf(c)), written: false };
  const brief = c.brief;
  if (!rewrite && c.lines) return { lines: c.lines, script: quoteVideoScript(f, name, c.narrator, length, { brief, lines: c.lines, ...arcOf(c) }), written: true };
  const got = await asWho(viewer.agentId, () => writeStory(f, brief, length, Number.isInteger(seed) ? seed : 0));
  return { lines: got.lines, script: quoteVideoScript(f, name, c.narrator, length, { brief, lines: got.lines, ...arcOf(c) }), written: got.written };
}


export interface VoiceQuota { until: string | null; clock: string | null; fallback: boolean }

/**
 * Gemini's voice cannot be used (owner, 2026-10-12, mockup ข; 2026-10-17: also when it is switched off):
 * when it comes back (null while it is off), and whether อ้อม / สมชาย are ready to read in its place.
 * Null when it works. A wrong answer here only hides the note; the clip itself still switches or fails.
 */
export async function voiceQuota(): Promise<VoiceQuota | null> {
  await requireMember();
  // the Gemini voice on Cloud has no day cap: nothing to warn about (owner, 2026-10-20)
  if ((await cloudUsable()) || (await paxaUsable())) return null;
  const [until, on] = await Promise.all([
    voiceFullUntil().catch((e) => {
      console.error("voice quota not read:", e instanceof Error ? e.message : "unknown error");
      return null;
    }),
    geminiUsable(),
  ]);
  if (on && !until) return null;
  const fallback = Boolean(await fallbackReader("F").catch(() => null));
  return { until: until ? until.toISOString() : null, clock: until ? bangkokClock(until) : null, fallback };
}


/** the ElevenLabs voices cannot speak now (no key, free plan, out of credits): the form says Google reads instead (owner, 2026-10-20) */
export async function elevenOff(): Promise<boolean> {
  await requireMember();
  return !(await elevenReady());
}

/** an FHC summary is one customer's money: it never goes to a Page (owner, 2026-10-12) */
const FHC_PRIVATE = "วิดีโอสรุป FHC เป็นข้อมูลส่วนตัวของลูกค้า ลงเพจไม่ได้";

export interface FhcChoice {
  id: string;
  name: string;
  /** "ชาย 35 · 12 ต.ค." */
  line: string;
  /** "ชีวิต ไม่พอ · โรคร้ายแรง ขาด" — what is still open */
  open: string;
}

/** the agent's own FHC customers for the form's list; one more when the address named another the viewer may see (the owner) */
export async function fhcChoices(also?: string): Promise<FhcChoice[]> {
  const viewer = await requireMember();
  // a สำรวจความคุ้มครอง customer has no check to tell
  const own = (await listCustomers(viewer, "mine")).filter((c) => c.kind === "fhc");
  const rows: { id: string; name: string; sex: "M" | "F"; age: number; createdAt: string; gaps: { label?: string; key: string; state: "missing" | "short" | "ok" }[] }[] = [...own];
  if (also && !own.some((c) => c.id === also)) {
    const extra = await getCustomer(viewer, also, can(viewer, "owner")).catch(() => null);
    if (extra?.kind === "fhc") rows.unshift(extra);
  }
  const AREA: Record<string, string> = { life: "ชีวิต", health: "สุขภาพ", ci: "โรคร้ายแรง", retire: "เกษียณ" };
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    line: `${SEX[c.sex]} ${c.age} · ${new Date(c.createdAt).toLocaleDateString("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" })}`,
    open: c.gaps.filter((g) => g.state !== "ok").map((g) => `${AREA[g.key] ?? g.key} ${GAP_WORD[g.state]}`).join(" · ") || "ครบทุกด้าน",
  }));
}

/**
 * วิดีโอสรุป FHC (owner, 2026-10-12): one saved customer's check as a clip. The figures are copied
 * from the check as it was saved; the name goes in only when the agent leaves it ticked.
 */
export async function makeFhcVideo(customerId: string, withName: boolean, v: { narrator?: "F" | "M"; voice?: string; paxa?: string; gemini?: string; size?: VideoSize; theme?: string; myColor?: string; mascot?: boolean; noMusic?: boolean }, press?: string, dupOk?: boolean): Promise<Made> {
  const viewer = await requireMember();
  const closed = await closedFor(viewer, "quote-video");
  if (closed) return { ok: false, error: closed };
  if (typeof customerId !== "string") return { ok: false, error: "เลือกลูกค้า" };
  const c = await getCustomer(viewer, customerId, can(viewer, "owner")).catch(() => null);
  if (!c || c.kind !== "fhc") return { ok: false, error: "ไม่พบลูกค้าคนนี้ในรายชื่อ FHC ของคุณ" };
  const voice = pickedVoice(v);
  const contact = await getContact(viewer.agentId);
  if (!(contact.name || viewer.name).trim() || !contact.phone) {
    return { ok: false, needContact: true, error: "ใส่ชื่อและเบอร์ในบัญชีของฉันก่อน ลูกค้าจะเห็นตอนท้ายวิดีโอนะครับ" };
  }
  const full = await voiceRefusal(voice);
  if (full) return { ok: false, error: full };
  const input: FhcVideoInput = {
    product: "FHC", customerId: c.id, age: c.age, sex: c.sex,
    ...voice,
    style: "motion", length: "full", size: sizeOf(v ?? {}), fhc: fhcVideoFacts(c),
    // the Motion Graphic look, as วิดีโอนำเสนอ's (owner, 2026-10-17); น้ำเงินทอง is no field at all
    ...lookOf(v?.theme, v?.myColor),
    ...(v?.mascot === true ? { mascot: true } : {}),
    // ลูกเล่นคลิปใหม่'s music turned off (fx.ts); kept only when the clip gets the new look (make.ts createVideo)
    ...(v?.noMusic === true ? { noMusic: true } : {}),
  };
  try {
    const made = await createVideo(viewer, input, withName === true ? cleanCustomerName(c.name) : "", pressId(press), { dupOk: dupOk === true });
    if ("refusal" in made) return { ok: false, error: made.refusal, ...(made.duplicate ? { duplicate: true as const } : {}) };
    const { id } = made;
    if (!made.again) runLater(clipProduce, { id, agentName: viewer.name.trim() }, { agentId: viewer.agentId });
    return { ok: true, id };
  } catch (e) {
    console.error("fhc video not started:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, error: "เริ่มทำวิดีโอไม่สำเร็จ ลองใหม่อีกครั้งนะครับ" };
  }
}

/** a premium for คลิปเล่าเรื่อง's jar scene, worked out as the form is filled (story.ts storyFigure) */
export async function previewStoryFigure(v: { plan?: string; variant?: string; sex?: string; age?: number; sumAssured?: number }): Promise<{ annual: number; monthly: number } | { error: string }> {
  const viewer = await requireMember();
  const f = storyFigure(v ?? {});
  if (typeof f === "string") return { error: f };
  // ตั้งค่าส่วนตัว: no monthly premium for an agent who hid it (0: the form shows the yearly alone)
  return { annual: f.annual, monthly: (await hiddenFor(viewer.agentId)).includes("monthly") ? 0 : f.monthly };
}

/** บำนาญ 95's premium for คลิปเล่าเรื่อง's ใกล้เกษียณ, worked out as the form is filled (story.ts storyPension) */
export async function previewStoryPension(v: { sex?: string; age?: number; annuityAge?: number; pay?: string; monthly?: number }): Promise<{ annual: number; monthlyPension: number; annuityAge: number } | { error: string }> {
  await requireMember();
  const p = storyPension(v ?? {});
  return typeof p === "string" ? { error: p } : { annual: p.annual, monthlyPension: p.monthlyPension, annuityAge: p.annuityAge };
}

/** the iHealthy plans for this age and the chosen plan's figures, worked out as คลิปเล่าเรื่อง's health form is filled (story.ts previewHealth) */
export async function previewStoryHealth(v: { plan?: string; sex?: string; age?: number }): Promise<ReturnType<typeof previewHealth>> {
  await requireMember();
  return previewHealth(v ?? {});
}

/**
 * คลิปเล่าเรื่อง (owner, 2026-10-15): a cartoon story clip. The premium it shows, if any, is
 * worked out again here from the plan's table, never taken from the form.
 */
export async function makeStoryVideo(v: Omit<Partial<StoryVideoInput>, "figure" | "ladder" | "pension" | "health" | "home" | "money"> & { figure?: unknown; ladder?: unknown; pension?: unknown; health?: unknown; home?: unknown; money?: unknown }, customer: string, press?: string, dupOk?: boolean): Promise<Made> {
  const viewer = await requireMember();
  const closed = await closedFor(viewer, "story-clip");
  if (closed) return { ok: false, error: closed };
  const voice = pickedVoice(v);
  const asked = checkedStory(v ?? {}, voice.narrator, voice.voice);
  if (typeof asked === "string") return { ok: false, error: asked };
  // ตั้งค่าส่วนตัว (owner, 2026-11-14): what the agent hid goes with the clip (story-objection.ts, story-knowledge.ts)
  const hide = await hiddenFor(viewer.agentId);
  const input: StoryVideoInput = { ...asked, ...voice, ...(hide.length ? { hide } : {}) };
  const contact = await getContact(viewer.agentId);
  if (!(contact.name || viewer.name).trim() || !contact.phone) {
    return { ok: false, needContact: true, error: "ใส่ชื่อและเบอร์ในบัญชีของฉันก่อน ลูกค้าจะเห็นตอนท้ายวิดีโอนะครับ" };
  }
  const full = await voiceRefusal(voice);
  if (full) return { ok: false, error: full };
  try {
    const made = await createVideo(viewer, input, cleanCustomerName(customer), pressId(press), { dupOk: dupOk === true });
    if ("refusal" in made) return { ok: false, error: made.refusal, ...(made.duplicate ? { duplicate: true as const } : {}) };
    const { id } = made;
    if (!made.again) runLater(clipProduce, { id, agentName: viewer.name.trim() }, { agentId: viewer.agentId });
    return { ok: true, id };
  } catch (e) {
    console.error("story video not started:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, error: "เริ่มทำวิดีโอไม่สำเร็จ ลองใหม่อีกครั้งนะครับ" };
  }
}

/** Studio's Page calendar accepts portrait clips. */
const NOT_PORTRAIT = "ลงปฏิทินเพจได้เฉพาะคลิปแนวตั้ง";
const LENGTH_WORD = { short: " (สั้น 15 วิ)", full: "", long: " (ยาว 90 วิ)", max: " (2 นาที)" } as const;
const SIZE_WORD: Record<VideoSize, string> = { portrait: "", square: " · จัตุรัส", landscape: " · แนวนอน" };


export async function previewQuote(v: VideoInput): Promise<Preview | { error: string }> {
  const viewer = await requireMember();
  const c = checked(presentationLook(v), ...(await payAndPen(viewer.agentId)));
  if (typeof c === "string") return { error: c };
  const f = quoteVideoFacts(c);
  if (!f) return { error: NOT_PRICED };
  const stage = stageOf(f);
  // "ลูกทำให้พ่อแม่", where the stage offers it: what the form says once it is pressed
  const parent = factsFor(f, "forparent");
  const said = parentSaid(parent);
  return {
    lead: { label: f.lead.label, amount: f.lead.amount }, mark: f.leadMark, prices: f.prices,
    stories: formStories(f).map((x) => ({ key: x.key, name: x.name, ...(x.needs ? { needs: x.needs } : {}) })),
    ...(stage ? { stage: { note: stageNote(f, stage), ...stageAudiences(stage), ...(said ? { forParent: { note: stageNote(parent, stage), said } } : {}) } } : {}),
    recipes: recipesFor(f),
    resolved: c.product === "IHEALTHY" ? { plan: c.plan }
      : c.product === "PENSION" ? { sum: c.sumAssured, monthly: f.lead.baht }
      : c.product === "LEGACY" ? { tier: c.tier }
      : c.product === "GSAVING" ? { sum: f.gsaving?.sa, premium: c.premium }
      // PA is picked, never worked out from a budget: nothing to carry back
      : c.product === "PA" || c.product === "GROUP" ? {} : { sum: c.sumAssured },
    ...(c.product === "IHEALTHY" && c.setup ? { setup: setupWords(c) } : {}),
    ...("riders" in c && c.riders ? { riders: riderWords(c) } : {}),
    ...(await walletPrices().then((p) => ({ clipSatang: videoPrice(c, p) })).catch(() => ({}))),
  };
}

/** the riders a Life Protect clip is priced with, as the card's split names them */
function riderWords(c: Extract<VideoInput, { variant: string }> | Extract<VideoInput, { product: "TWELVEPL" }>): string {
  const split = quoteCard(c.product === "TWELVEPL"
    ? { kind: "plan", planCode: TWELVEPL_PLAN, variant: TWELVEPL_PLAN, age: c.age, sex: c.sex, sumAssured: c.sumAssured, ...(c.riders ? { riders: c.riders } : {}) }
    : planInput(c))?.summary?.split;
  return split ? split.rows.slice(1).map((r) => riderShort(r.label)).join(" · ") : "";
}

/** the page's arrangement in the form's words: the base, sum and territory, then what is attached */
function setupWords(c: Extract<VideoInput, { product: "IHEALTHY" }>): { line: string; riders: string } {
  const card = iHealthyCard(setupQuery(c));
  const attached = card.lines.slice(2).map((l) => l.label);
  return { line: card.insuredLine, riders: attached.length ? attached.join(" · ") : "ไม่มี" };
}

export async function makeVideo(v: VideoInput, customer: string, press?: string, dupOk?: boolean, photo?: { jpeg: string; consent: boolean; ai?: boolean }): Promise<Made> {
  const viewer = await requireMember();
  // รูปลูกค้า (customer-photo.ts): sent only with the agent's word that the customer agreed
  let bytes: Buffer | undefined;
  if (photo) {
    if (photo.consent !== true) return { ok: false, error: PHOTO_CONSENT };
    const read = readCustomerPhoto(photo.jpeg);
    if (typeof read === "string") return { ok: false, error: read };
    bytes = read;
  }
  // the steps a clip ordered in the LINE chat starts by too (src/lib/quote-video/start.ts)
  return startQuoteClip(viewer, v, customer, { press, ask: { dupOk: dupOk === true }, ...(bytes ? { photo: bytes, photoAi: photo?.ai === true } : {}) });
}

const SEX = { M: "ชาย", F: "หญิง" } as const;
const planWord = (code: string) => code.charAt(0) + code.slice(1).toLowerCase();
const sumWords = (n: number) => (n % 1_000_000 === 0 ? `${n / 1_000_000} ล้าน` : n.toLocaleString("en-US"));

/**
 * ยกเลิกการสร้าง (owner chose 1ก, 2026-11-28, mockup https://claude.ai/artifact/8cHRwStETT11itXLMhTy8h): one of the
 * asker's own clips stopped at any step, its hold or free clip given back (cancelVideo). A clip that finished first
 * stays finished and paid.
 */
export async function stopVideo(id: string): Promise<{ ok: true } | { ok: false; error: string; done?: true }> {
  const viewer = await requireMember();
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id)) return { ok: false, error: "ไม่พบวิดีโอนี้" };
  try {
    const r = await cancelVideo(viewer.agentId, id, formatBaht);
    if (r === "done") return { ok: false, done: true, error: "คลิปเสร็จก่อนยกเลิกได้ทัน หักเงินตามปกติ ลบได้ถ้าไม่ใช้" };
    if (r === "missing") return { ok: false, error: "คลิปนี้ไม่ได้กำลังสร้างอยู่แล้ว" };
    return { ok: true };
  } catch (e) {
    console.error("quote video not cancelled:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, error: "ยกเลิกไม่สำเร็จ ลองใหม่อีกครั้งนะครับ" };
  }
}

/** what cancelling a clip being made gives back, in the words of ยกเลิกการสร้าง's question; null when nothing was taken */
function refundWords(v: Pick<VideoRow, "paid_by" | "held_satang">): string | null {
  const held = Number(v.held_satang ?? 0);
  if (v.paid_by === "wallet" && held > 0) return `คืนเงิน ${formatBaht(held)} ที่กันไว้เข้ากระเป๋า`;
  if (v.paid_by === "free") return held > 0 ? `คืนสิทธิ์คลิปฟรี 1 ครั้งและค่าภาพ ${formatBaht(held)}` : "คืนสิทธิ์คลิปฟรี 1 ครั้ง";
  return null;
}

/** deletes one of the asker's own clips */
export async function removeVideo(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const viewer = await requireMember();
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id)) return { ok: false, error: "ไม่พบวิดีโอนี้" };
  try {
    const r = await deleteVideo(viewer.agentId, id);
    if (r === "busy") return { ok: false, error: "วิดีโอนี้กำลังสร้างอยู่ รอให้เสร็จก่อนจึงลบได้" };
    if (r === "missing") return { ok: false, error: "ไม่พบวิดีโอนี้" };
    return { ok: true };
  } catch (e) {
    console.error("quote video not deleted:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, error: "ลบไม่สำเร็จ ลองใหม่อีกครั้งนะครับ" };
  }
}

/**
 * A finished clip onto a Page's posting calendar (owner, 2026-10-11): the owner's alone, and only
 * a clip without a customer's name — the name would go up on a public Page.
 */
export async function calendarCaption(id: string): Promise<{ ok: true; caption: string } | { ok: false; error: string }> {
  const viewer = await requireStaff("owner");
  const row = await videoOf(viewer.agentId, id).catch(() => null);
  if (!row || row.status !== "done") return { ok: false, error: "ไม่พบวิดีโอนี้" };
  if (row.customer_name) return { ok: false, error: NAMED };
  if (isFhcInput(row.input)) return { ok: false, error: FHC_PRIVATE };
  if (clipSize(row.input) !== "portrait") return { ok: false, error: NOT_PORTRAIT };
  // the words the agent's AI wrote for this clip, as they kept them (owner, 2026-10-15)
  const post = readPostText(row.post_text);
  if (post?.kind === "post") return { ok: true, caption: post.text };
  if (isStoryInput(row.input)) return { ok: true, caption: storyCaption(row.input) };
  if (isPromptStory(row.input)) return { ok: true, caption: promptStoryCaption(row.input) };
  // an ad clip's post says what the clip says, then the disclaimer (owner, 2026-11-22)
  const adPlan = adPlanOf(row.input);
  if (adPlan) return { ok: true, caption: adCaption(adPlan) };
  const f = quoteVideoFacts(row.input);
  return { ok: true, caption: f ? pageCaption(f) : "" };
}

export async function addToCalendar(id: string, pageId: string, caption: string): Promise<{ ok: true; pageId: string } | { ok: false; error: string }> {
  const viewer = await requireStaff("owner");
  const pages = await myPages().catch(() => []);
  if (!pages.some((p) => p.pageId === pageId)) return { ok: false, error: "เลือกเพจที่จะลง" };
  const row = await videoOf(viewer.agentId, id).catch(() => null);
  if (!row || row.status !== "done") return { ok: false, error: "ไม่พบวิดีโอนี้" };
  if (row.customer_name) return { ok: false, error: NAMED };
  if (isFhcInput(row.input)) return { ok: false, error: FHC_PRIVATE };
  if (clipSize(row.input) !== "portrait") return { ok: false, error: NOT_PORTRAIT };
  try {
    await sendToCalendar(row, pageId, typeof caption === "string" ? caption : "");
    return { ok: true, pageId };
  } catch (e) {
    console.error("quote video not put on the calendar:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, error: "เพิ่มลงปฏิทินไม่สำเร็จ ลองใหม่อีกครั้งนะครับ" };
  }
}

/** how the next clip would be paid for */
export async function myCost(): Promise<CostView | null> {
  const viewer = await requireMember();
  return costView(viewer).catch((e) => {
    console.error("quote video cost not read:", e);
    return null;
  });
}

/** how far a clip being made is: the board runs the bar on from here between its reads */
function progressAt(v: Pick<VideoRow, "status" | "job" | "progress" | "created_at" | "input">, est: Awaited<ReturnType<typeof clipEstimates>>, now: number): ProgressState | null {
  if (v.status !== "drawing" && v.status !== "rendering") return null;
  const started = v.status === "rendering" ? Date.parse(v.job?.startedAt ?? "") : NaN;
  return {
    status: v.status, note: readNote(v.progress),
    sinceStart: Math.max(0, (now - Date.parse(v.created_at)) / 1000),
    sinceRender: Number.isFinite(started) ? Math.max(0, (now - started) / 1000) : null,
    est: est[clipKind(v.input as { fhc?: unknown; style?: unknown; length?: unknown; product?: unknown; engine?: unknown; recipe?: unknown })],
  };
}

/**
 * The clips a board is waiting on, their state and bar alone (owner chose ก, 2026-10-19, mockup
 * https://claude.ai/artifact/7HwmKFHWKpBXwWncZQU9Nj): what the board asks every few seconds in
 * place of the whole list and its links, which it reads again once one of them ends.
 */
export async function clipsMaking(ids: string[]): Promise<{ id: string; status: VideoStatus; progress: ProgressState | null }[]> {
  const viewer = await requireMember();
  const wanted = (Array.isArray(ids) ? ids : []).filter((id) => typeof id === "string" && /^[0-9a-f-]{36}$/.test(id)).slice(0, 30);
  if (!wanted.length) return [];
  const list = await clipStates(viewer.agentId, wanted);
  const est = list.some((v) => v.status === "drawing" || v.status === "rendering") ? await clipEstimates().catch(() => DEFAULT_ESTIMATES) : DEFAULT_ESTIMATES;
  const now = Date.now();
  return list.map((v) => ({ id: v.id, status: v.status, progress: progressAt(v, est, now) }));
}

/** how many clips a board lists at first, and how many more each แสดงเพิ่ม brings */
const SHELF_STEP = 30;
const SHELF_MAX = 600;

/**
 * Every clip a board holds for the agent, only its state and when it was made (owner, 2026-11-27,
 * 1ก ข): the tabs and the day buttons count all of them, though the list shows only the newest.
 */
export async function myClipDays(board: Board = "quote"): Promise<ClipDay[]> {
  const viewer = await requireMember();
  return (await boardClipDays(viewer.agentId, board)).map((v) => ({ id: v.id, status: v.status, createdAt: v.created_at }));
}
export interface ClipDay { id: string; status: VideoStatus; createdAt: string }

/**
 * The agent's clips for one board: วิดีโอนำเสนอ's quotes and FHC summaries, or คลิปเล่าเรื่อง's
 * stories (owner, 2026-10-15), or คลิปตามโจทย์'s — each board lists its own.
 */
export async function myVideos(board: Board = "quote", size: number = SHELF_STEP): Promise<VideoItem[]> {
  const viewer = await requireMember();
  // แสดงเพิ่ม asks for 30 more each time (owner, 2026-11-27); never more than the shelf may hold
  const want = Math.min(SHELF_MAX, Math.max(SHELF_STEP, Math.floor(Number(size) || SHELF_STEP)));
  const list = (await listVideos(viewer.agentId, want, board)).filter((v) => boardOf(v.input) === board);
  const making = (v: VideoRow) => v.status === "drawing" || v.status === "rendering";
  const est = list.some(making) ? await clipEstimates().catch(() => DEFAULT_ESTIMATES) : DEFAULT_ESTIMATES;
  const now = Date.now();
  // the owner, or an agent given ใช้ฟรี (2026-12-20): a redraw is named no price
  const free = paysNothing(viewer);
  const mayRedraw = mayPromptStory(viewer);
  const prices = !free && list.some((v) => v.status === "done" && isPromptStory(v.input)) ? await walletPrices().catch(() => null) : null;
  const progressOf = (v: VideoRow) => progressAt(v, est, now);
  // ยกเลิกการสร้าง (owner chose 1ก, 2026-11-28): a clip being made for the first time may be cancelled; one cancelled says so
  const endOf = (v: VideoRow) => ({
    ...(making(v) && !v.video_path ? { cancellable: true as const, ...(refundWords(v) ? { refund: refundWords(v)! } : {}) } : {}),
    ...(v.status === "failed" && v.fail_reason === CANCELLED ? { cancelled: true as const } : {}),
  });
  return Promise.all(list.map(async (v) => {
    const done = v.status === "done" && v.video_path;
    const links = async (file: string) => ({
      watch: done ? await videoLink(v.video_path!, 3600) : null,
      save: done ? await videoLink(v.video_path!, 3600, file) : null,
      // a link that can go to a customer: a week
      share: done ? await videoLink(v.video_path!, 7 * 24 * 3600) : null,
    });
    if (isFhcInput(v.input)) {
      const input = v.input;
      const file = `สรุปFHC-${v.customer_name || `${SEX[input.sex]}${input.age}`}.mp4`;
      const who = `สรุป FHC${lookName(input) ? ` (${lookName(input)})` : ""}${SIZE_WORD[clipSize(input)]} · ${SEX[input.sex]} ${input.age}${voiceWord(input)}`;
      return {
        id: v.id, named: true, personal: true, size: clipSize(input), createdAt: v.created_at,
        title: v.customer_name ? `คุณ${v.customer_name} · ${who}` : who,
        status: v.status, error: v.error, voiceFull: isVoiceFull(v), voiceSwap: voiceSwapOf(v), progress: progressOf(v), ...endOf(v), fileName: file, ...(await links(file)), paid: paidLine(v), post: clipPost(v.post_text),
      };
    }
    if (isStoryInput(v.input)) {
      const input = v.input;
      const topic = STORY_TOPICS.find((x) => x.key === input.topic)?.name ?? "คลิปเล่าเรื่อง";
      const fig = input.figure ? ` · ${planName(input.figure.plan)} ${SEX[input.figure.sex]} ${input.figure.age}` : "";
      const who = `${topic}${SIZE_WORD[clipSize(input)]}${fig}${voiceWord(input)}`;
      const file = `เล่าเรื่อง-${v.customer_name || topic.replace(/\s+/g, "")}.mp4`;
      return {
        id: v.id, named: Boolean(v.customer_name), personal: false, size: clipSize(input), createdAt: v.created_at,
        title: v.customer_name ? `คุณ${v.customer_name} · ${who}` : who,
        status: v.status, error: v.error, voiceFull: isVoiceFull(v), voiceSwap: voiceSwapOf(v), progress: progressOf(v), ...endOf(v),
        overReel: Number(v.duration_sec ?? 0) > REEL_MAX_SEC, fileName: file, ...(await links(file)), paid: paidLine(v), post: clipPost(v.post_text),
      };
    }
    if (isPromptStory(v.input)) {
      const input = v.input;
      const who = `${input.title}${SIZE_WORD[clipSize(input)]}${voiceWord(input)}`;
      const file = `ตามโจทย์-${v.customer_name || input.title.replace(/\s+/g, "")}.mp4`;
      return {
        id: v.id, named: Boolean(v.customer_name), personal: false, size: clipSize(input), createdAt: v.created_at,
        title: v.customer_name ? `คุณ${v.customer_name} · ${who}` : who,
        status: v.status, error: v.error, voiceFull: isVoiceFull(v), voiceSwap: voiceSwapOf(v), progress: progressOf(v), ...endOf(v),
        overReel: Number(v.duration_sec ?? 0) > REEL_MAX_SEC, fileName: file, ...(await links(file)), paid: paidLine(v), post: clipPost(v.post_text),
        // only who may make a คลิปตามโจทย์ may draw a scene again (redrawPicture refuses the rest, owner 2026-10-18)
        ...(v.status === "done" && mayRedraw && (free || prices) ? { redraw: { scenes: input.scenes.length, price: free || !prices ? null : priceBaht(promptPicturePrice(input, prices)), devices: input.scenes.flatMap((x, i) => (!paints(x, input.design) ? [i] : [])) } } : {}),
      };
    }
    const input = v.input;
    const product = productOf(input);
    // Global Savings is two plans told by one clip: the row is named for the one it is of
    const clipName = input.product === "GSAVING" ? gsPlanName(gsPlanOf(input)) : NAMES[product];
    const what = input.product === "IHEALTHY"
      ? `${input.allPlans ? `เทียบ 4 แผน · ${IH_WORDS.th.mode[input.allPlans]}` : planWord(input.plan)}${input.lang && input.lang !== "th" ? ` · ${LANG_NAME[readVideoLang(input.lang)]}` : ""}`
      : input.product === "PENSION"
        ? `เดือนละ ${Math.round(input.sumAssured * MONTHLY_FACTOR_FIRST).toLocaleString("en-US")} · รับ ${input.annuityAge} · ${input.pay === "6" ? "จ่าย 6 ปี" : "จ่ายจนรับ"}`
        : input.product === "LEGACY"
        ? `มรดก ${input.tier} ล้าน`
        : input.product === "PLB"
        ? `${sumWords(input.sumAssured)} · ${input.variant.slice(3).replace(/^0/, "")} ปี`
        : input.product === "GSAVING"
        ? `ออมปีละ ${input.premium.toLocaleString("en-US")} · ดัชนี ${rateLabel(input.rate)}`
        : input.product === "EASYPROTECT"
        ? `${sumWords(input.sumAssured)} · 6 ปี`
        : input.product === "LIFETREASURE"
        ? `${sumWords(input.sumAssured)} · ${Number(input.variant.slice(4, 6))} ปี`
        : input.product === "CI123"
        ? `ทุน ${sumWords(input.sumAssured)}`
        : input.product === "CANCER"
        ? `ทุน ${sumWords(input.sumAssured)} · วันละ ${(CANCER_TIERS.find((x) => x.cpr === input.sumAssured)?.hic ?? 0).toLocaleString("en-US")}`
        : input.product === "TWELVEPL"
        ? `${sumWords(input.sumAssured)} · 12 ปี${input.riders ? " · + สัญญาเพิ่มเติม" : ""}`
        : input.product === "PA"
        ? `${paPlanOf(input.plan)?.plan.name ?? input.plan} · อาชีพชั้น ${input.cls}`
        // ประกันกลุ่ม: the kind, the first group's plan, everyone's head count
        : input.product === "GROUP"
        ? groupWhat(input)
        : `${sumWords(input.sumAssured)} · ${TERMS[product as "LIFEPROTECT" | "ISHIELD"].find((x) => x.variant === input.variant)?.years ?? "?"} ปี`.replace("99 ปี", "ถึงอายุ 99");
    // a สูตรคลิป Motion clip is named by its recipe, so an agent who got one by chance can ask for it again; its
    // length is the recipe's own, not the 15-second clip it is stored as. Named only where the row is still made
    // with it (recipeOf, as make.ts reads it), so the title never names a recipe the clip does not tell
    const facts = input.style === "motion" && readRecipe(input.recipe) ? quoteVideoFacts(input) : undefined;
    const recipe = facts ? recipeOf(input, facts) : undefined;
    // the insured, where the price is a person's; PA's is its plan and class, already in `what` (script.ts personOf)
    const person = personOf(input);
    // วิดีโอโฆษณา (owner chose ก ×6, 2026-11-22): named as its own kind, always the 15-second portrait Motion clip
    const who = input.ad
      ? `วิดีโอโฆษณา · ${clipName}${voiceWord(input)}${person ? ` · ${SEX[person.sex]} ${person.age}` : ""} · ${what}`
      : recipe
      ? `${clipName} (Motion · ${RECIPE_NAMES[recipe]})${voiceWord(input)}${person ? ` · ${SEX[person.sex]} ${person.age}` : ""} · ${what}`
      : `${clipName}${input.style === "motion" ? ` (Motion${lookName(input) ? ` · ${lookName(input)}` : ""})` : input.style === "chat" ? " (แชท)" : ""}${SIZE_WORD[clipSize(input)]}${LENGTH_WORD[readLength(input.length)]}${input.brief?.loop ? " ↻" : ""}${voiceWord(input)}${person ? ` · ${SEX[person.sex]} ${person.age}` : ""} · ${what}`;
    const file = `${clipName.replace(/[\s/]+/g, "")}-${v.customer_name || (person ? `${SEX[person.sex]}${person.age}` : what.replace(/[\s·]+/g, ""))}.mp4`;
    return {
      id: v.id,
      named: Boolean(v.customer_name),
      createdAt: v.created_at,
      title: v.customer_name ? `คุณ${v.customer_name} · ${who}` : who,
      status: v.status,
      error: v.error,
      voiceFull: isVoiceFull(v), voiceSwap: voiceSwapOf(v),
      progress: progressOf(v), ...endOf(v),
      overReel: Number(v.duration_sec ?? 0) > REEL_MAX_SEC,
      personal: false,
      size: clipSize(input),
      fileName: file,
      ...(await links(file)),
      paid: paidLine(v),
      post: clipPost(v.post_text),
    };
  }));
}

/** What a clip's words are written from, or null when the clip cannot say. */
function postBasis(row: VideoRow): PostBasis | null {
  const input = row.input;
  if (isFhcInput(input)) {
    // one customer's money: the message says what the clip covers, and no figure of it
    return linesBasis("customer", "คลิปสรุปผลตรวจสุขภาพการเงิน (Financial Health Check) ของลูกค้าคนนี้", [
      "ในคลิปมี ผลตรวจ 6 ด้าน · ยังขาดเรื่องไหน · เหตุการณ์ที่อาจเกิดขึ้น · แผนที่แนะนำ · ช่องทางติดต่อ",
      "เป็นข้อมูลส่วนตัว ห้ามใส่ตัวเลขใดๆ ในข้อความ",
    ], row.customer_name || undefined, true);
  }
  if (isStoryInput(input)) {
    const topic = STORY_TOPICS.find((x) => x.key === input.topic)?.name ?? "คลิปเล่าเรื่อง";
    const facts = storyCaption(input).split("\n").map((l) => l.replace(/^\*/, "").trim()).filter((l) => l && !l.startsWith("#"));
    if (input.figure) {
      const f = input.figure;
      facts.push(`ตัวอย่างเบี้ย ${planName(f.plan)} ${SEX[f.sex]} อายุ ${f.age} ทุน ${f.sumAssured.toLocaleString("en-US")} บาท ปีละ ${f.annual.toLocaleString("en-US")} บาท (เดือนละ ${f.monthly.toLocaleString("en-US")} บาท)`);
    }
    if (input.ladder) facts.push(...input.ladder.rows.map((r) => `Life Protect ${SEX[input.ladder!.sex]} อายุ ${r.age} เบี้ยปีละ ${r.annual.toLocaleString("en-US")} บาท`));
    if (input.home?.kind === "spend") facts.push(`ค่าใช้จ่ายบ้านเดือนละ ${input.home.monthly.toLocaleString("en-US")} บาท ลูกยังต้องพึ่งอีก ${input.home.years} ปี`);
    if (input.home?.kind === "school") facts.push(`ลูกอายุ ${input.home.childAge} ค่าเรียนปีละ ${input.home.tuition.toLocaleString("en-US")} บาท`);
    if (input.due?.amount) facts.push(`เบี้ยที่ต้องชำระ ${input.due.amount.toLocaleString("en-US")} บาท`);
    return linesBasis(row.customer_name ? "customer" : "post", `คลิปเล่าเรื่อง "${topic}"`, facts, row.customer_name || undefined);
  }
  if (isPromptStory(input)) {
    return linesBasis(row.customer_name ? "customer" : "post", `คลิป "${input.title}"`, [input.brief, ...input.scenes.map((x) => x.voice)], row.customer_name || undefined);
  }
  const f = quoteVideoFacts(input);
  if (!f) return null;
  const adPlan = adPlanOf(input);
  if (adPlan) return adBasis(f, adPlan);
  const lang = input.product === "IHEALTHY" && readVideoLang(input.lang) !== "th" ? LANG_NAME[readVideoLang(input.lang)] : undefined;
  return quoteBasis(f, row.customer_name, lang);
}

/**
 * ข้อความโพสต์ (owner, 2026-10-15, option ก): the AI writes the words to go up with a clip —
 * free, three writes a clip. A write that does not come back is not counted.
 */
export async function writePostText(id: string, tone: unknown, voice: unknown): Promise<{ ok: true; post: ClipPost } | { ok: false; error: string }> {
  const viewer = await requireMember();
  const row = await videoOf(viewer.agentId, id).catch(() => null);
  if (!row || row.status !== "done") return { ok: false, error: "ไม่พบวิดีโอนี้" };
  const was = readPostText(row.post_text);
  if (was && was.tries >= POST_TRIES) return { ok: false, error: `เขียนครบ ${POST_TRIES} ครั้งแล้ว แก้ข้อความเองได้ในช่องนี้` };
  const basis = postBasis(row);
  if (!basis) return { ok: false, error: NOT_PRICED };
  const t = readTone(tone);
  const v = readVoice(voice);
  const text = await asWho(viewer.agentId, () => writePost(basis, t, v));
  if (!text) return { ok: false, error: "AI เขียนไม่สำเร็จ ลองกดใหม่อีกครั้ง (ไม่นับครั้ง)" };
  const post: PostText = { text, tone: t, voice: v, kind: basis.kind, tries: (was?.tries ?? 0) + 1, writtenAt: new Date().toISOString() };
  try {
    await savePost(viewer.agentId, id, post);
  } catch (e) {
    console.error("clip post not kept:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, error: "เก็บข้อความไม่สำเร็จ ลองใหม่อีกครั้งนะครับ" };
  }
  return { ok: true, post: clipPost(post)! };
}

/** the agent's own edit of the words, kept with the clip; the writes used stay as they were */
export async function keepPostText(id: string, text: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const viewer = await requireMember();
  if (typeof text !== "string" || !text.trim()) return { ok: false, error: "ข้อความว่าง" };
  if (text.length > 2000) return { ok: false, error: "ข้อความยาวเกิน 2,000 ตัวอักษร" };
  const row = await videoOf(viewer.agentId, id).catch(() => null);
  const was = row ? readPostText(row.post_text) : null;
  if (!row || !was) return { ok: false, error: "ไม่พบข้อความของวิดีโอนี้" };
  try {
    await savePost(viewer.agentId, id, { ...was, text: text.trim() });
    return { ok: true };
  } catch (e) {
    console.error("clip post edit not kept:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, error: "เก็บข้อความไม่สำเร็จ ลองใหม่อีกครั้งนะครับ" };
  }
}

const voiceSwapOf = (v: VideoRow): string | null => {
  const google = v.cost_parts?.googleVoice;
  const by = v.cost_parts?.readBy ?? (google ? `Google (${google})` : null);
  if (!by) return null;
  const { voice, paxa } = v.input as { voice?: string; paxa?: string };
  return readInPlace((paxa && !voice ? paxaVoice(paxa)?.name : elevenVoice(voice)?.name) ?? (voice ? "ElevenLabs" : "Paxa"), by, Boolean(voice) || !paxa);
};
const isVoiceFull = (v: VideoRow) => v.status === "failed" && Boolean(v.error?.startsWith(VOICE_FULL));

