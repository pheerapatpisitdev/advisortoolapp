"use server";
import { headers } from "next/headers";
import { capReached, tooDear } from "@/lib/content/budget-words";
import { finishAfter } from "@/lib/later";
import { revalidatePath } from "next/cache";
import { BudgetExceeded, chat, drawImage } from "@/lib/ai/client";
import { MAX_DIRECTION, backgroundPrompt, posterPrompt, stripThai } from "@/lib/content/background";
import { readPosterText, unreadPosterText } from "@/lib/content/poster-read";
import { ceilingBeforeRound } from "@/lib/content/ceiling";
import { OutOfTime, deadline, within, type Deadline } from "@/lib/content/deadline";
import { pickLook } from "@/lib/content/look-pick";
import { clientIp, limiter } from "@/lib/assistant/rate-limit";
import { AD_LIMITS, adOwnerLines, briefWithoutPremiums } from "@/lib/content/ads";
import { briefFor } from "@/lib/content/brief";
import { parseTemplatize, templatizeMessages } from "@/lib/content/hooks";
import { langOf, type ContentOutput, type Lang } from "@/lib/content/output";
import { englishOutput } from "@/lib/content/lang";
import { isLogoSpot } from "@/lib/content/logo";
import { roundLogo } from "@/lib/content/logo-store";
import { defaultPoster, parsePoster, THEMES, type PosterSpec, type Theme } from "@/lib/content/poster";
import { contentProduct } from "@/lib/content/products";
import { POSES, type PiecePerson } from "@/lib/content/people";
import { personPhotos } from "@/lib/content/people-store";
import { formulaOf, type Formula } from "@/lib/content/formula";
import { MAX_PIECES } from "@/lib/content/plan";
import { checkedText, flagsFor } from "@/lib/content/flags";
import { modeChecks } from "@/lib/content/mode-checks";
import { subjectOf } from "@/lib/content/knowledge";
import { writeKnowledge, type KnowledgeWriteInput } from "@/lib/content/knowledge-run";
import { cleanDraft } from "@/lib/content/draft";
import { occasionOf } from "@/lib/content/thanks";
import { writeThanks, type ThanksWriteInput } from "@/lib/content/thanks-run";
import { readSaying } from "@/lib/content/saying";
import { writeSaying, type SayingWriteInput } from "@/lib/content/saying-run";
import { writeDraft, type DraftWriteInput } from "@/lib/content/draft-run";
import { writeRecruit, type RecruitWriteInput } from "@/lib/content/recruit-run";
import { proofread, type Fix } from "@/lib/content/proofread";
import { ADS_MOVED, GOALS, LENGTHS, angleText, anglesFor, MAX_FACT, MAX_READER, settleExpat, type AngleId, type Format, type GoalId, type Length } from "@/lib/content/prompt";
import {
  DEFAULT_CONTENT_CAP_THB, addHookTemplate, contentCap, deleteHookTemplate, contentSpentThisMonth, countByStatus, countHookUse, deleteContent, getContent,
  getHookTemplate, hasFormulaFrom, holdContentBudget, hookMenu, isContentStatus, listContent, listWords, recentLooks, releaseContentBudget, removeBackground,
  saveBackground, saveContent, saveOutputIf, setFixes, setStatus, recentHooks, usedHooks, type ContentItem, type ContentStatus, type Flags,
} from "@/lib/content/store";
import { DISCLAIMER, UnreadableReply, headlines, plan, write, writeLongAds, writeNumbersAds, writeShortAds } from "@/lib/content/write";
import { adAge, adPick } from "@/lib/ads/headline-input";
import { adKind, adSub, type AdKind, type KnowledgeSub } from "@/lib/ads/ad-kind";
import { kindSteer } from "@/lib/content/ad-kinds";
import { adFactsPlan, numbersAdFigures } from "@/lib/content/ad-figures";
import { hasLadder, headlineFigures, headlineOwner, headlineSheet, otherPeople, premiumTable, restatedFigures, tableText, type HeadlinePick, type PremiumTable } from "@/lib/content/premium-table";
import { NUMBERS_CLOSING, NUMBERS_CLOSING_EN, numbersBody, numbersPoster, numbersYardstick, type NumberSheet } from "@/lib/content/numbers";
import { numberSheets, numbersReady } from "@/lib/content/numbers-plans";
import { OVERHEAD_THB, PAINTERS, painterFor, writerOf } from "@/lib/content/models";
import { maybeOnPage, onPage, publishView } from "@/lib/content/publish-label";
import { CLIP_HREF, forClient } from "@/lib/content/clip";
import { CONCURRENT, clear, move, refused, withdraw } from "@/lib/content/publish-flow";
import { MIN_AHEAD_MS } from "@/lib/facebook/publish";
import { can, paysNothing } from "@/lib/auth/access";
import { myPages, projectPage } from "@/lib/auth/pages";
import { getViewer, requireMember, requireStaff } from "@/lib/auth/viewer";
import { getCampaign, listCampaignPieces, type AdCampaign } from "@/lib/ads/campaign-store";
import { contactBlock, getPageContact } from "@/lib/ads/page-contact";
import { campaignLang } from "@/lib/ads/campaign-lang";
import { allowanceOf, takeRound } from "@/lib/auth/quota";
import { chargeFixed, payRound } from "@/lib/wallet/round";
import { quoted } from "@/lib/ai/activity-alert";
import type { Rounds } from "@/lib/wallet/note";
import { pictureSatang } from "@/lib/wallet/prices";
import { walletPrices, walletView } from "@/lib/wallet/store";
import { closedFor } from "@/lib/switches/store";
import { writeHoldThb } from "@/lib/wallet/money";

/** the kind of piece a ✍️ round wrote, for the owner's Telegram */
const TOPIC_FORMAT: Record<string, string> = { post: "โพสต์", script: "สคริปต์คลิป", ad: "แอด" };

/** the words a คำคม round is written from, whichever way they were given */
function sayingWords(source: unknown): string {
  const o = (typeof source === "object" && source !== null ? source : {}) as Record<string, unknown>;
  for (const k of ["text", "label", "topic"]) if (typeof o[k] === "string" && o[k]) return o[k] as string;
  return "";
}

/**
 * The content workbench's doors: every one asks who is calling (requireMember / requireStaff),
 * then three limits stand behind it — ten rounds an hour per agent, a monthly ceiling for
 * content alone, and the whole system's budget (2026-10-18).
 */

const MAX_CUSTOM = 120;
const perHour = limiter(10, 60 * 60_000);
const proofPerHour = limiter(40, 60 * 60_000);
/** a picture is about ฿0.4 and takes half a minute; every new post orders one, so forty an hour */
const drawPerHour = limiter(40, 60 * 60_000);

/**
 * Whose hour a limit counts: the signed-in agent's own (owner, 2026-10-18 — by address, an
 * office behind one connection shared ten rounds an hour); the address only for nobody signed in.
 */
async function caller(): Promise<string> {
  const viewer = await getViewer().catch(() => null);
  return viewer ? `agent:${viewer.agentId}` : clientIp(await headers());
}
const HOUR_FULL = "สร้างครบ 10 รอบในชั่วโมงนี้แล้ว รอสักพักแล้วลองใหม่นะครับ";

const BUDGET_OUT = "ถึงงบค่า AI ของเดือนนี้แล้ว";

/** a round that ran out of its function's time (deadline.ts), as the owner is told it */
const OUT_OF_TIME = "รอบนี้ใช้เวลานานเกินไป AI ตอบไม่ทัน — ลองใหม่อีกครั้ง หรือลดจำนวนชิ้นนะครับ";

/**
 * A round of writing's time (deadline.ts): the planner's share, and what is kept back at the end
 * to save the pieces — five posts, or six ads, one row each, and the hold given back.
 */
const PLAN_MS = 50_000;
const SAVE_MS = 20_000;
/** a writer's one try (write.ts); the planner leaves at least this for the pieces */
const WRITE_TRY_MS = 60_000;

export interface GenerateInput {
  href: string;
  format: Format;
  angle: AngleId;
  custom: string;
  length: Length | null;
  /** a คลิปวนลูป (scripts only): the closing runs back into the hook */
  loop?: boolean;
  /** the writing formula (formula.ts); posts and scripts */
  formula?: Formula | null;
  /** กันซ้ำกับโพสต์เก่า: false turns the Page's past openings off for the round; a request body, so only false counts */
  avoid?: boolean;
  /** สูตรคอนเทนต์โปร as a page loaded before there were two formulas sends it (2026-10-01) */
  pro?: boolean;
  count: number;
  hookTemplateId: string | null;
  /** an id from WRITERS; anything else is the default */
  writer?: string;
  /** who the piece talks to, what it is for, and something true the owner knows; all optional */
  reader?: string;
  goal?: GoalId;
  fact?: string;
  /** the poster colour the owner picked for the round; "auto", unknown or absent keeps the writer's own */
  theme?: string;
  /** where the Page's logo goes on the round's posters (logo.ts); absent or unknown leaves it off */
  logoSpot?: string;
  /** the Page whose project the round is for (projectPage settles it); its logo goes on the posters */
  page?: string;
  /** written in English for expats in Thailand — held only for an iHealthy Ultra post (settleExpat) */
  expat?: boolean;
  /**
   * An ad is written into a campaign (Ads Studio): of what is sent, only this, `count` (1–4),
   * `angle` and `custom`, `reader`, `age`, `sex` and `rung` are read — the campaign's product, Page, focus,
   * voice and writer stand in for the rest.
   */
  campaignId?: string;
  /** an ad's: the age its premium table is priced at, a whole year from 0 to 80; 30 when absent or not a number */
  age?: number;
  /** an ad's: whose premium the headline shows; anything but "M" is a woman's */
  sex?: "F" | "M";
  /** an ad's: the row of the table (an index into its rows) the headline names; the middle one when absent or off it */
  rung?: number;
  /**
   * an ad's kind (spec 2026-10-06): "long" (the long ad with its premium table), "numbers",
   * "knowledge" or "story"; anything else is "long" (adKind)
   */
  kind?: string;
  /** a knowledge ad's: "myth", "faq" or "checklist"; anything else a myth (adSub) */
  sub?: string;
}

/** who an English round talks to when the owner names nobody */
const EXPAT_READER = "ชาวต่างชาติที่อาศัยอยู่ในไทย (expat)";

export type GenerateResult =
  | { ok: true; items: ContentItem[]; costThb: number; /** planned pieces whose writing failed */ missing: number }
  | {
    ok: false;
    error: string;
    /** a round that stopped part way: the pieces that were written and saved before it did */
    saved?: number;
    items?: ContentItem[];
  };

/**
 * Saves a round's pieces one by one. A save that fails stops the loop, and what was saved
 * before it is kept and counted, so the owner is told "2 of 4" rather than "failed".
 */
async function saveAll(rows: Omit<Parameters<typeof saveContent>[0], "pageId">[], pageId: string | null): Promise<{ items: ContentItem[]; failed: boolean }> {
  const items: ContentItem[] = [];
  for (const row of rows) {
    try {
      items.push(await saveContent({ ...row, pageId }));
    } catch (e) {
      console.error("content save failed mid-round:", e);
      return { items, failed: true };
    }
  }
  return { items, failed: false };
}

/** A round's answer: whole, or what part of it was kept and why the rest was not. */
function roundResult(r: { items: ContentItem[]; failed: boolean }, planned: number, budgetHit: number): GenerateResult {
  // what goes back to the browser, as every other answer carrying a piece (forClient)
  const items = r.items.map(forClient);
  const costThb = items.reduce((s, i) => s + i.costThb, 0);
  if (r.failed) {
    return items.length
      ? { ok: false, error: `บันทึกได้ ${items.length} จาก ${planned} ชิ้น ที่เหลือบันทึกไม่สำเร็จ — ดูชิ้นที่ได้ในรอตรวจ`, saved: items.length, items }
      : { ok: false, error: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้งนะครับ", saved: 0 };
  }
  if (budgetHit > 0) {
    return { ok: false, error: `${BUDGET_OUT} — บันทึกไว้ ${items.length} ชิ้น ดูได้ในรอตรวจ`, saved: items.length, items };
  }
  return { ok: true, items, costThb, missing: Math.max(0, planned - items.length) };
}

/** how many long ads one press of สร้าง writes */
const AD_MAX = 4;
/** an ad round's campaign, the table its figures come from, and the row and sex its headline names */
interface AdRound {
  campaign: AdCampaign;
  table: PremiumTable;
  age: number;
  pick: Partial<HeadlinePick>;
  /** "en" for iHealthy Ultra on an Expat Page (campaignLang, spec 2026-10-06); Thai otherwise */
  lang: Lang;
  /** what kind of ad the round writes (ad-kind.ts), and a knowledge ad's sub-kind */
  kind: AdKind;
  sub?: KnowledgeSub;
  /** the headline's own sheet (headlineSheet): a ตัวเลขชัดๆ ad's figures; null when it cannot be priced */
  sheet: NumberSheet | null;
  /** an iHealthy round's headline plan, whose benefits its brief stresses (ihealthy-ad.ts); absent for any other plan */
  adPlan?: string;
}

export async function generateContent(given: GenerateInput): Promise<GenerateResult> {
  const viewer = await requireMember();
  // switched off by the Super Admin (เปิด-ปิดฟังก์ชัน); an ad is the owner's, who is never refused
  const closed = await closedFor(viewer, "write");
  if (closed) return { ok: false, error: closed };
  let input = given;
  // an ad is the owner's, written into a campaign: what the campaign holds replaces what was sent
  let ad: AdRound | null = null;
  if (input.format === "ad") {
    if (!input.campaignId) return { ok: false, error: ADS_MOVED };
    // a claim ad is written from the papers the claim form read (/api/content-claim), never here
    if (adKind(input.kind) === "claim") return { ok: false, error: "รีวิวเคลมสร้างจากเอกสารในฟอร์มรีวิวเคลมเท่านั้น" };
    try {
      await requireStaff("owner");
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "ไม่มีสิทธิ์ใช้ส่วนนี้" };
    }
    let campaign;
    try {
      campaign = await getCampaign(input.campaignId);
    } catch (e) {
      console.error("campaign not read:", e);
      return { ok: false, error: "อ่านแคมเปญไม่ได้ ลองใหม่อีกครั้งนะครับ" };
    }
    if (!campaign) return { ok: false, error: "ไม่พบแคมเปญนี้" };
    // a campaign whose Page was disconnected since can be read but not written into
    if (!(await myPages()).some((p) => p.pageId === campaign.pageId)) return { ok: false, error: "เพจนี้ไม่ได้เชื่อมกับระบบแล้ว" };
    const age = adAge(input.age);
    // the campaign's language is derived, never sent: iHealthy Ultra on an Expat Page is English
    const adLang = campaignLang(campaign.planHref, campaign.pageId);
    // a plan with no table at all is not a matter of age
    if (!hasLadder(campaign.planHref, adLang)) return { ok: false, error: "แบบประกันนี้ยังไม่มีตารางเบี้ยสำหรับแอด" };
    // an age the plan prices on no rung is said before anything is counted or held (review focus 1)
    const table = premiumTable(campaign.planHref, age, undefined, adLang);
    if (!table) return { ok: false, error: `อายุ ${age} ปี แบบนี้คิดเบี้ยไม่ได้ ลองอายุอื่น` };
    const pick = adPick(input.sex, input.rung);
    const kind = adKind(input.kind);
    // the headline's sheet, settled as headlineFigures settles it: a ตัวเลขชัดๆ ad is its figures,
    // and one that cannot be priced is refused here, before anything is counted (spec 2026-10-06)
    const head = headlineSheet(campaign.planHref, age, pick, undefined, adLang);
    if (kind === "numbers" && !head) return { ok: false, error: "แบบนี้คิดเบี้ยที่อายุ/เพศนี้ไม่ได้" };
    const adPlan = adFactsPlan(campaign.planHref, head?.rung);
    // headlineFigures and headlineOwner settle a rung off the table to the middle row
    ad = { campaign, table, age, pick, lang: adLang, kind, sub: adSub(kind, input.sub), sheet: head?.sheet ?? null, ...(adPlan ? { adPlan } : {}) };
    // only the count, the angle, the reader, the age and the headline's pick are read from the browser: everything
    // else is the campaign's, its writer too. The angle settles below (settleExpat), against
    // what an ad's menu offers, so ตัวเลขชัดๆ — a post's — becomes the AI's pick.
    input = {
      href: campaign.planHref, format: "ad", angle: given.angle, custom: given.custom ?? "", length: null,
      count: Math.min(AD_MAX, Math.max(1, Math.round(Number(given.count) || 1))), reader: given.reader,
      hookTemplateId: null, page: campaign.pageId, theme: campaign.theme ?? undefined, campaignId: campaign.id,
      writer: campaign.writer ?? undefined,
    };
  }
  // the round's time starts with the request: the planner, the writers and the saves all fit in it
  const clock = deadline();
  // the tick holds only for an iHealthy Ultra post; anything else sent with it is written in Thai
  // an English campaign's round is English (campaignLang), its angle one the English ad menu offers;
  // settleExpat holds the Organic tick to a post, as it always did
  const settled = ad?.lang === "en" ? englishAd(input.href, input.angle) : settleExpat(input);
  const { expat } = settled;
  const lang = expat ? "en" : "th";
  // an iHealthy ad round's brief stresses what its headline plan's yearly limit pays for (ihealthy-ad.ts)
  const brief = briefFor(input.href, undefined, ad?.adPlan ? { expat, adPlan: ad.adPlan } : { expat });
  if (!brief) return { ok: false, error: "ไม่พบผลิตภัณฑ์นี้" };
  if (!["post", "script", "ad"].includes(input.format)) return { ok: false, error: "เลือกประเภทงานก่อนนะครับ" };
  // ตัวเลขชัดๆ asked where it cannot be priced is refused below, as it always was, rather than
  // quietly swapped for the AI's pick — settleExpat keeps only what the menu offers
  const angle: AngleId = settled.angle || (input.angle === "numbers" && !ad ? "numbers" : "");
  const length = input.format === "script" && LENGTHS.some((l) => l.id === input.length) ? input.length : null;
  const loop = input.format === "script" && Boolean(input.loop);
  const formula = formulaOf(input, input.format);
  const custom = (input.custom ?? "").trim().slice(0, MAX_CUSTOM);
  const count = Math.min(MAX_PIECES, Math.max(1, Math.round(Number(input.count) || 1)));
  const reader = (input.reader ?? "").trim().slice(0, MAX_READER) || (expat ? EXPAT_READER : "");
  const goal: GoalId = GOALS.some((g) => g.id === input.goal) ? input.goal! : "";
  // an ad is a stranger's first sight of the page: no true story in it, and no goal but a chat
  const fact = input.format === "ad" ? "" : (input.fact ?? "").trim().slice(0, MAX_FACT);
  // the owner's story is the one other place a number may come from
  const yardstick = fact ? `${brief.text}\n${fact}` : brief.text;
  const theme = (THEMES as readonly string[]).includes(input.theme ?? "") ? (input.theme as Theme) : null;
  // the Page whose project the round goes into (owner, 2026-09-30), settled before anything is counted
  const project = await projectPage(input.page);
  if (!project.ok) return project;
  // a script has no poster to carry a logo
  const logo = input.format === "script" ? null
    : await roundLogo(project.pageId, isLogoSpot(input.logoSpot) ? input.logoSpot : null);
  // the round's colour and the Page's logo on every poster, the writer's own or the one drawn from its hook
  const dressed = (o: ContentOutput): ContentOutput => {
    if (!theme && !logo) return o;
    // in the piece's language: an English one drawn here would otherwise keep the Thai footer
    const poster = o.poster ?? defaultPoster(o.hooks[0], brief.product.name, lang);
    return { ...o, poster: { ...poster, ...(theme ? { theme } : {}), ...(logo ? { logo } : {}) } };
  };
  // an English piece is saved marked, with the English regulator line and always a poster (lang.ts)
  const inTongue = (o: ContentOutput): ContentOutput => (expat ? englishOutput(o, brief.product.name) : o);

  // ตัวเลขชัดๆ that cannot be written is said before a round is counted (owner, 2026-10-18); the
  // "(ตารางเบี้ยอาจหมดอายุ)" only where a rate table is there to have run out
  if (angle === "numbers") {
    if (input.format !== "post") return { ok: false, error: "มุมตัวเลขชัดๆ ใช้ได้กับโพสต์เฟซบุ๊กเท่านั้น" };
    const ready = numbersReady(brief.product.href, undefined, lang);
    if (ready === "none") return { ok: false, error: "แบบนี้ยังไม่มีมุมตัวเลขชัดๆ ลองมุมอื่นก่อนนะครับ" };
    if (ready === "stale") return { ok: false, error: "แบบนี้ยังคำนวณตัวเลขไม่ได้ในตอนนี้ (ตารางเบี้ยอาจหมดอายุ) ลองมุมอื่นก่อนนะครับ" };
  }
  if (!perHour(`content:${await caller()}`)) return { ok: false, error: HOUR_FULL };
  // the owner's ceiling before a round is counted, not after (ceiling.ts, review 2026-10-01)
  const ceiling = await ceilingBeforeRound(viewer);
  if (ceiling !== null) return { ok: false, error: await capReached(ceiling) };
  // the agent's own monthly allowance (src/lib/auth/quota.ts); staff are outside it. The wallet
  // holds what this round may cost, not a fixed ฿5: five pieces on the dearest writer passed it
  // and were charged short (owner, 2026-10-18)
  const pass = await takeRound(viewer, "ai-write", null, writeHoldThb(count, writerOf(input.writer).thb, angle === "numbers"));
  if (!pass.ok) return { ok: false, error: pass.refusal };
  // for the owner's Telegram: which kind of piece, which plan, and the agent's own ask if they typed one
  const topic = [`${TOPIC_FORMAT[input.format] ?? "ชิ้นงาน"} ${brief.product.name}`, quoted(custom)].filter(Boolean).join(" · ");
  return payRound(pass, async (): Promise<GenerateResult> => {
    let hold: string | null = null;
    try {
      const [spent, cap] = await Promise.all([contentSpentThisMonth(), contentCap()]);
      if (spent >= cap) return { ok: false, error: await capReached(cap) };
      // อัตโนมัติ decides on the money actually left, not on what the page last saw
      const writer = writerOf(input.writer, cap - spent);
      const writeWith = writer.model;
      // the round's price set aside first, so rounds started together see each other's money
      const estimate = angle === "numbers" ? OVERHEAD_THB * 2 : count * (writer.thb + OVERHEAD_THB);
      const held = await holdContentBudget(estimate, cap);
      if (!held.ok) return { ok: false, error: await tooDear("รอบนี้", held.left, true) };
      hold = held.id;
      // this Page's latest openings for the product, whatever became of them, then the asker's used ones
      const [recent, used, template, words] = await Promise.all([
        input.avoid === false ? Promise.resolve([]) : recentHooks(brief.product.href, project.pageId),
        input.avoid === false ? Promise.resolve([]) : usedHooks(),
        input.hookTemplateId ? getHookTemplate(input.hookTemplateId) : Promise.resolve(null),
        listWords(),
      ]);
      const avoid = [...new Set([...recent, ...used])];
      // no formula chosen: the planner picks one for each piece from a short menu. The library is
      // Thai, so an English round and an ad (which has its own planner call) keep writing their own
      const menu = !template && lang !== "en" && input.format !== "ad" && angle !== "numbers" ? await hookMenu(project.pageId) : [];
      const told = angleText(angle, custom);

      // ตัวเลขชัดๆ: every figure from the engine, only the headline from a model (spec 2026-09-24)
      if (angle === "numbers") {
        if (input.format !== "post") return { ok: false, error: "มุมตัวเลขชัดๆ ใช้ได้กับโพสต์เฟซบุ๊กเท่านั้น" };
        const sheets = numberSheets(brief.product.href, count, undefined, lang);
        if (sheets.length === 0) return { ok: false, error: "แบบนี้ยังคำนวณตัวเลขไม่ได้ในตอนนี้ (ตารางเบี้ยอาจหมดอายุ) ลองมุมอื่นก่อนนะครับ" };
        const heads = await headlines(sheets, { budgetMs: clock.budget(PLAN_MS, SAVE_MS), lang });
        const rows = sheets.map((s, i) => {
          // the sheet's own figures, kept on the piece: an edit is checked against them again
          const figures = numbersYardstick([s]);
          const output: ContentOutput = inTongue({
            hooks: [heads.lines[i].headline],
            angle: `ตัวเลขชัดๆ · ${s.who}`,
            body: numbersBody(s),
            closing: expat ? NUMBERS_CLOSING_EN : NUMBERS_CLOSING,
            hashtags: [],
            imagePrompt: heads.lines[i].imagePrompt,
            disclaimer: DISCLAIMER,
            poster: { ...numbersPoster(s, theme ?? heads.lines[i].theme ?? "navy", lang), ...(logo ? { logo } : {}) },
            figures,
          });
          return {
            planHref: brief.product.href, format: "post" as const, angle, length: null, output,
            flags: flagsFor(output, lang, `${brief.text}\n${figures}`, words, null),
            rateVersion: brief.rateVersion, model: heads.model, costThb: heads.costThb / sheets.length, hookTemplateId: null,
          };
        });
        return roundResult(await saveAll(rows, project.pageId), count, 0);
      }

      if (ad) {
        const { campaign, table, age, pick, kind, sub } = ad;
        // the planner and the writer never see the brief's premium samples to copy (2026-10-05);
        // the numbers check below still measures against the whole brief
        const shownBrief = briefWithoutPremiums(brief.text);
        // whose ad it is goes to the planner too: its hooks become the openings
        const owner = headlineOwner(table, pick);
        const focus = (campaign.hint ?? "").trim().slice(0, MAX_CUSTOM);
        // the Page's contacts are read before anything is paid for: a round that cannot place
        // them fails whole rather than writing ads that send nobody anywhere. The campaign's
        // earlier headlines only steer the planner, so a read of them that fails is left out.
        const [earlier, pageContact] = await Promise.all([
          listCampaignPieces(campaign.id).catch((e) => {
            console.error("campaign pieces not read for the planner:", e);
            return [] as ContentItem[];
          }),
          getPageContact(campaign.pageId),
        ]);
        // the campaign's earlier headlines first, so the planner's cut of the list keeps them
        const heads = earlier.flatMap((p) => (p.output.hooks[0] ? [p.output.hooks[0]] : []));
        // a shorter kind tells the planner what it plans for; the long ad's planner is told as it always was
        const steer = kind === "long" ? "" : kindSteer(kind, sub, lang);
        const planned = await plan(
          { brief: shownBrief, count, angle: [[focus, told].filter(Boolean).join(" — "), adOwnerLines(owner.line, lang), steer].filter(Boolean).join("\n"), avoid: [...heads, ...avoid], template: null, reader, goal: "", fact: "", lang },
          { budgetMs: clock.budget(PLAN_MS, WRITE_TRY_MS + SAVE_MS) },
        );
        const contact = contactBlock(pageContact, lang);
        const ctx = { table: tableText(table), headline: headlineFigures(table, pick), owner: owner.line, contact, reader, focus, voice: (campaign.brandVoice ?? "").trim() };
        // every figure the ad carries is the code's: kept on the piece, an edit is checked against
        // them again (review focus 2) — the contacts too, whose Line ID and m.me link have digits
        // an iHealthy ad's benefit amounts are in its round's brief only: kept with its figures, an edit is checked against them too
        const facts = ad.adPlan ? brief.text.split("\n").filter((l) => /^- /.test(l) && /\d/.test(l)).join("\n") : "";
        // the kind's own figures: the long ad's table and headline; a ตัวเลขชัดๆ ad's sheet; the others' none but the contacts
        const numbers = kind === "numbers" && ad.sheet ? numbersAdFigures(ad.sheet, theme, lang) : null;
        const figures = kind === "long"
          ? `${ctx.table}\n${ctx.headline}\n${contact}${facts ? `\n${facts}` : ""}`
          : [numbers?.figures ?? "", contact, facts].filter(Boolean).join("\n");
        const writeArgs = { brief: shownBrief, plans: planned.plans, ctx, prefer: writeWith, clock, saveMs: SAVE_MS, lang: lang as Lang };
        // a ตัวเลขชัดๆ round's headlines come from the numbers headline call, written alongside the openings
        const [written, numberHeads] = await Promise.all([
          kind === "long" ? writeLongAds(writeArgs)
            : numbers ? writeNumbersAds({ ...writeArgs, body: numbers.body, poster: { ...numbers.poster, ...(logo ? { logo } : {}) } })
              : writeShortAds({ ...writeArgs, kind: kind === "story" ? "story" : "knowledge", ...(sub ? { sub } : {}) }),
          numbers && ad.sheet ? headlines(planned.plans.map(() => ad.sheet!), { budgetMs: clock.budget(PLAN_MS, SAVE_MS), lang, max: AD_LIMITS.headline }) : Promise.resolve(null),
        ]);
        const planShare = (planned.costThb + (numberHeads?.costThb ?? 0)) / written.pieces.length;
        const rows = written.pieces.map((w, i) => {
          const said = numberHeads ? { ...w.output, hooks: [numberHeads.lines[i].headline] } : w.output;
          const kindOf = w.output.ad?.kind ? { kind: w.output.ad.kind, ...(w.output.ad.sub ? { sub: w.output.ad.sub } : {}) } : {};
          // an English ad is marked and carries the English regulator line, as an English post (lang.ts)
          const output: ContentOutput = inTongue({ ...said, ad: { angle: w.output.ad?.angle ?? "", tone: "", reader, age, sex: owner.sex, head: owner.heading, ...kindOf }, figures });
          const checked = flagsFor(output, lang, `${brief.text}\n${figures}`, words, null);
          // the model's own words against the brief alone, and no premium of the table restated
          // in them: the whole-text check above lets anything the code placed through
          // …and no person of another sex or age than the one the headline prices
          const restated = [...restatedFigures(w.modelText ?? "", brief.text, table), ...otherPeople(w.modelText ?? "", owner.sex, age, lang)];
          return {
            planHref: brief.product.href, format: "ad" as const, angle, length: null, output: dressed(output),
            flags: { ...checked, numbers: [...new Set([...checked.numbers, ...restated])] },
            rateVersion: brief.rateVersion, model: w.model, costThb: w.costThb + planShare, hookTemplateId: null, campaignId: campaign.id,
          };
        });
        return roundResult(await saveAll(rows, project.pageId), count, written.budgetHit);
      }

      // the planner leaves the writers one try's time and the saves theirs; the writers take what
      // is left then, fallbacks included, and the saves still fit (deadline.ts, review 2026-10-01)
      const planned = await plan({ brief: brief.text, count, angle: told, avoid, template, menu, reader, goal, fact, loop, formula, lang }, { budgetMs: clock.budget(PLAN_MS, WRITE_TRY_MS + SAVE_MS) });
      // the writer names the formula on each piece (markFormula), so nothing is added here
      const written = await write({ brief: brief.text, format: input.format, angle, custom, length, loop, formula, plans: planned.plans, reader, goal, fact, lang }, { prefer: writeWith, budgetMs: clock.budget(Infinity, SAVE_MS) });

      // each piece carries its own writing cost and an equal share of the planner's
      const planShare = planned.costThb / written.pieces.length;
      const saved = await saveAll(written.pieces.map((w) => ({
        planHref: brief.product.href, format: input.format, angle, length,
        output: input.format === "script" ? { ...w.output, ...(fact ? { fact } : {}), ...(loop ? { loop: true } : {}) } : inTongue(dressed(fact ? { ...w.output, fact } : w.output)),
        flags: flagsFor(w.output, lang, yardstick, words, null),
        rateVersion: brief.rateVersion, model: w.model, costThb: w.costThb + planShare,
        // the owner's formula, or the one the planner took from the menu for this piece's hook
        hookTemplateId: template?.id ?? (menu[(planned.plans.find((p) => p.hook === w.output.hooks[0])?.formulaNo ?? 0) - 1]?.id ?? null),
      })), project.pageId);
      if (template && saved.items.length) await countHookUse(template, saved.items.length).catch((e) => console.error("hook count failed:", e));
      for (const m of menu) {
        const n = saved.items.filter((i) => i.hookTemplateId === m.id).length;
        if (n) await countHookUse(m, n).catch((e) => console.error("hook count failed:", e));
      }
      // against the count asked for: a planner reply repaired short gives fewer plans, and the
      // owner is told rather than handed two posts for three
      return roundResult(saved, count, written.budgetHit);
    } catch (e) {
      if (e instanceof BudgetExceeded) return { ok: false, error: BUDGET_OUT };
      if (e instanceof UnreadableReply) return { ok: false, error: e.message };
      if (e instanceof OutOfTime) return { ok: false, error: OUT_OF_TIME };
      console.error("content generate failed:", e);
      return { ok: false, error: "สร้างไม่สำเร็จ ระบบขัดข้องชั่วคราว ลองใหม่อีกครั้งนะครับ" };
    } finally {
      // the real costs are in the ledger by now, call by call
      if (hold) await releaseContentBudget(hold);
    }
  }, topic);
}

/**
 * An English campaign's round settled: English, and the angle only if the English ad menu
 * (anglesFor("ad", href, true)) offers it — anything else is the AI's pick, as settleExpat does.
 */
function englishAd(href: string, angle: string): { expat: boolean; angle: AngleId } {
  const offered = anglesFor("ad", href, true).some((a) => a.id === angle);
  return { expat: true, angle: angle === "custom" || offered ? (angle as AngleId) : "" };
}

/** หาทีม: a round from a picked topic (src/lib/content/recruit.ts), under the plan form's hourly limit. */
export async function generateRecruit(input: RecruitWriteInput): Promise<GenerateResult> {
  const viewer = await requireMember();
  const closed = await closedFor(viewer, "write");
  if (closed) return { ok: false, error: closed };
  if (input.format === "ad") return { ok: false, error: ADS_MOVED };
  const project = await projectPage(input.page);
  if (!project.ok) return project;
  // counted once the form is right: a mistake in it costs none of the hour (owner, 2026-10-18)
  if (!perHour(`content:${await caller()}`)) return { ok: false, error: HOUR_FULL };
  const ceiling = await ceilingBeforeRound(viewer);
  if (ceiling !== null) return { ok: false, error: await capReached(ceiling) };
  const pass = await takeRound(viewer, "ai-recruit");
  if (!pass.ok) return { ok: false, error: pass.refusal };
  return payRound(pass, () => writeRecruit(input, project.pageId), "โพสต์ชวนร่วมทีม");
}

/** ความรู้: a round from a picked subject (src/lib/content/knowledge.ts), under the plan form's hourly limit. */
export async function generateKnowledge(input: KnowledgeWriteInput): Promise<GenerateResult> {
  const viewer = await requireMember();
  const closed = await closedFor(viewer, "write");
  if (closed) return { ok: false, error: closed };
  // a subject not given is said before a round is counted
  if (!subjectOf(String(input.kind ?? ""), String(input.subject ?? ""), typeof input.custom === "string" ? input.custom : "")) {
    return { ok: false, error: "เลือกหัวข้อ หรือพิมพ์หัวข้อเองก่อนนะครับ" };
  }
  const project = await projectPage(input.page);
  if (!project.ok) return project;
  // counted once the form is right: a mistake in it costs none of the hour (owner, 2026-10-18)
  if (!perHour(`content:${await caller()}`)) return { ok: false, error: HOUR_FULL };
  const ceiling = await ceilingBeforeRound(viewer);
  if (ceiling !== null) return { ok: false, error: await capReached(ceiling) };
  const pass = await takeRound(viewer, "ai-knowledge");
  if (!pass.ok) return { ok: false, error: pass.refusal };
  return payRound(pass, () => writeKnowledge(input, project.pageId),
    ["โพสต์ความรู้", quoted(subjectOf(String(input.kind ?? ""), String(input.subject ?? ""), typeof input.custom === "string" ? input.custom : "")?.label)].filter(Boolean).join(" · "));
}

/** เขียนเอง: the agent's draft polished into versions (src/lib/content/draft.ts), under the hourly limit. */
export async function generateDraft(input: DraftWriteInput): Promise<GenerateResult> {
  const viewer = await requireMember();
  const closed = await closedFor(viewer, "write");
  if (closed) return { ok: false, error: closed };
  if (input.format === "ad") return { ok: false, error: ADS_MOVED };
  // an empty draft is said before a round is counted
  if (!cleanDraft(input.draft)) return { ok: false, error: "พิมพ์ร่างก่อนนะครับ" };
  const project = await projectPage(input.page);
  if (!project.ok) return project;
  // counted once the form is right: a mistake in it costs none of the hour (owner, 2026-10-18)
  if (!perHour(`content:${await caller()}`)) return { ok: false, error: HOUR_FULL };
  const ceiling = await ceilingBeforeRound(viewer);
  if (ceiling !== null) return { ok: false, error: await capReached(ceiling) };
  const pass = await takeRound(viewer, "ai-draft");
  if (!pass.ok) return { ok: false, error: pass.refusal };
  return payRound(pass, () => writeDraft(input, project.pageId), ["เกลาร่างที่เขียนเอง", quoted(cleanDraft(input.draft))].filter(Boolean).join(" · "));
}

/** ขอบคุณลูกค้า: a thank-you from a picked occasion (src/lib/content/thanks.ts), under the hourly limit. */
export async function generateThanks(input: ThanksWriteInput): Promise<GenerateResult> {
  const viewer = await requireMember();
  const closed = await closedFor(viewer, "write");
  if (closed) return { ok: false, error: closed };
  if (input.format === "ad") return { ok: false, error: ADS_MOVED };
  // an occasion not given is said before a round is counted
  if (!occasionOf(String(input.occasion ?? ""), typeof input.custom === "string" ? input.custom : "")) {
    return { ok: false, error: "เลือกโอกาส หรือพิมพ์เองก่อนนะครับ" };
  }
  const project = await projectPage(input.page);
  if (!project.ok) return project;
  // counted once the form is right: a mistake in it costs none of the hour (owner, 2026-10-18)
  if (!perHour(`content:${await caller()}`)) return { ok: false, error: HOUR_FULL };
  const ceiling = await ceilingBeforeRound(viewer);
  if (ceiling !== null) return { ok: false, error: await capReached(ceiling) };
  const pass = await takeRound(viewer, "ai-thanks");
  if (!pass.ok) return { ok: false, error: pass.refusal };
  return payRound(pass, () => writeThanks(input, project.pageId),
    ["โพสต์ขอบคุณลูกค้า", quoted(occasionOf(String(input.occasion ?? ""), typeof input.custom === "string" ? input.custom : "")?.label)].filter(Boolean).join(" · "));
}

/** คำคม: a saying from a picked topic or the agent's own words (src/lib/content/saying.ts), under the hourly limit. */
export async function generateSaying(input: SayingWriteInput): Promise<GenerateResult> {
  const viewer = await requireMember();
  const closed = await closedFor(viewer, "write");
  if (closed) return { ok: false, error: closed };
  if (input.format === "ad") return { ok: false, error: ADS_MOVED };
  // nothing to write from, or words too long for the poster, is said before a round is counted
  const read = readSaying(input);
  if (!read.ok) return { ok: false, error: read.error };
  const project = await projectPage(input.page);
  if (!project.ok) return project;
  // counted once the form is right: a mistake in it costs none of the hour (owner, 2026-10-18)
  if (!perHour(`content:${await caller()}`)) return { ok: false, error: HOUR_FULL };
  const ceiling = await ceilingBeforeRound(viewer);
  if (ceiling !== null) return { ok: false, error: await capReached(ceiling) };
  const pass = await takeRound(viewer, "ai-saying");
  if (!pass.ok) return { ok: false, error: pass.refusal };
  return payRound(pass, () => writeSaying(input, project.pageId), ["โพสต์คำคม", quoted(sayingWords(read.source))].filter(Boolean).join(" · "));
}

export interface ProofreadResult {
  fixes: Fix[];
  /** why there are none this time, when the owner should know: the month's content money is gone */
  error?: string;
}

/**
 * Runs after the piece is on screen; a failure here only means no suggestions.
 *
 * The model takes a few seconds, and the owner may save an edit meanwhile. So the row is read
 * again before writing, and only the fixes are put in — the checks' newer findings stay —
 * and fixes for words that are no longer there are not written at all.
 */
export async function proofreadPiece(id: string): Promise<ProofreadResult> {
  await requireMember();
  if (!proofPerHour(`proof:${await caller()}`)) return { fixes: [] };
  try {
    const item = await getContent(id);
    if (!item) return { fixes: [] };
    if (item.flags.fixes) return { fixes: item.flags.fixes };
    const [spent, cap] = await Promise.all([contentSpentThisMonth(), contentCap()]);
    if (spent >= cap) return { fixes: [], error: `งบสร้างคอนเทนต์เดือนนี้ครบ ${cap} บาทแล้ว เลยไม่ได้ตรวจคำผิดให้` };
    const text = checkedText(item.output);
    const { fixes } = await proofread(text, langOf(item.output));
    const latest = await getContent(id);
    if (!latest || checkedText(latest.output) !== text) return { fixes: [] };
    await setFixes(latest, fixes);
    return { fixes };
  } catch (e) {
    console.error("content proofread failed:", e);
    return { fixes: [] };
  }
}

/**
 * Draw a formula out of a used piece's hook, for the library.
 *
 * Skipped when the piece was written to a formula already: its hook would give that formula
 * back, and the call would buy nothing. Failure is silent — the piece is still marked used.
 *
 * The formula joins the one library everybody writes from; the hook it came from is kept with
 * it as its example, and shown only to whoever may see this piece (store.ts, examplesShown —
 * it was shown to every tenant, review 2026-10-01).
 */
async function learnFormula(item: ContentItem): Promise<void> {
  const hook = item.output.hooks[0];
  // the formula library is Thai, and every Thai round writes from it: an English hook stays out
  if (item.hookTemplateId || !hook || langOf(item.output) === "en") return;
  try {
    // used, binned and used again: the formula it gave the first time stands
    if (await hasFormulaFrom(item.id)) return;
    // a formula is nice to have; it does not spend past the owner's ceiling
    const [spent, cap] = await Promise.all([contentSpentThisMonth(), contentCap()]);
    if (spent >= cap) return;
    const r = await chat({ tier: "small", task: "content-hook-template", messages: templatizeMessages(hook), maxTokens: 300, json: true });
    const formula = parseTemplatize(r.text);
    if (formula) await addHookTemplate({ ...formula, exampleHook: hook, sourceId: item.id });
  } catch (e) {
    console.error("hook formula failed:", e);
  }
}

/** A formula out of the shared library: the owner's (owner, 2026-10-11). */
export async function deleteHookFormula(id: string): Promise<{ ok: boolean }> {
  await requireStaff("owner");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return { ok: false };
  try {
    await deleteHookTemplate(id);
    revalidatePath("/studio/hooks");
    return { ok: true };
  } catch (e) {
    console.error("hook formula not deleted:", e);
    return { ok: false };
  }
}

/** a piece Facebook shows or holds stays out of the bin: throwing it away here would leave the post up */
const ON_PAGE_TRASH = "ชิ้นนี้ขึ้นเพจหรือตั้งเวลาไว้แล้ว — ยกเลิกในปฏิทินโพสต์ก่อน แล้วค่อยทิ้ง";

export async function setContentStatus(id: string, status: ContentStatus): Promise<{ ok: boolean; error?: string }> {
  const viewer = await requireMember();
  if (!isContentStatus(status)) return { ok: false };
  try {
    const item = await getContent(id);
    if (!item) return { ok: false };
    const kind = publishView(item.publish).kind;
    if (status === "trashed" && (kind === "posting" || kind === "scheduled" || kind === "published")) return { ok: false, error: ON_PAGE_TRASH };
    await setStatus(id, status);
    // the card moves now; the formula is a model call of a few seconds, made once the answer
    // has gone back — awaited here, every ✓ใช้จริง waited on it and held the page's other actions
    // an ad's headline is written for Ads Studio, not as an organic hook: it stays out of the library
    const isAd = item.format === "ad" || Boolean(item.campaignId);
    // the library is everyone's menu, so only the team's ✓ใช้จริง adds to it (owner, 2026-10-11:
    // any member's hook went in unreviewed, and could not be taken out)
    if (status === "used" && item.status !== "used" && !isAd && viewer.staff) finishAfter(() => learnFormula(item));
    return { ok: true };
  } catch (e) {
    console.error("content status failed:", e);
    return { ok: false };
  }
}

/** a held post belongs to the Page, and the Page to the staff who post to it */
const PAGE_STAFF_ONLY = "ชิ้นนี้ตั้งเวลาลงเพจไว้แล้ว — ให้ทีมงานที่ดูแลเพจเป็นคนแก้หรือเอาออก";

/** a piece Facebook shows, or is putting up this moment: its words are Facebook's now */
const ON_PAGE_EDIT = "ชิ้นนี้ขึ้นเพจแล้ว แก้ที่นี่ไม่มีผลกับเพจ — แก้ในเพจโดยตรง";
const ON_PAGE_DELETE = "ชิ้นนี้ขึ้นเพจแล้ว ลบที่นี่ไม่มีผลกับเพจ — ลบในเพจโดยตรง";

/** Facebook may show it already (a stuck send, a refusal that came back with a post id) */
const MAYBE_ON_PAGE_DELETE = "โพสต์นี้อาจขึ้นเพจไปแล้ว — เปิดเพจเช็กก่อน ถ้าขึ้นแล้วให้ลบในเพจ";

/**
 * Deletes a piece outright — ลบถาวร, from the bin. The page confirms before calling.
 *
 * Not a piece on the Page: deleting the row would leave the post up with nothing here saying
 * so. A piece Facebook is holding has its post taken back first, and is deleted only if that
 * worked — otherwise the post would go up on its day with its piece gone. A piece that may be
 * on the Page (a stuck send, a refusal with a post id) is deleted only with `force`, once the
 * owner has checked the Page.
 */
export async function removeContent(id: string, opts: { force?: boolean } = {}): Promise<{ ok: boolean; error?: string; confirmDelete?: boolean }> {
  const viewer = await requireMember();
  try {
    const item = await getContent(id);
    if (!item) return { ok: true };
    const view = publishView(item.publish);
    if (view.kind === "posting" || view.kind === "published") return { ok: false, error: ON_PAGE_DELETE };
    if (maybeOnPage(item.publish) && !opts.force) return { ok: false, error: MAYBE_ON_PAGE_DELETE, confirmDelete: true };
    if (view.kind === "scheduled") {
      // the Page is the staff's: only they take a held post back (owner, 2026-09-27)
      if (!can(viewer, "publish")) return { ok: false, error: PAGE_STAFF_ONLY };
      // taken back, and the row says cancelled, before it goes
      const w = await withdraw(item);
      if (!w.ok) return { ok: false, error: w.error === CONCURRENT ? CONCURRENT : `${w.error} — เลยยังไม่ลบ` };
    }
    await deleteContent(id);
    return { ok: true };
  } catch (e) {
    console.error("content delete failed:", e);
    return { ok: false, error: "ลบไม่สำเร็จ ลองใหม่อีกครั้งนะครับ" };
  }
}

export type EditResult =
  | { ok: true; item: ContentItem }
  | { ok: false; error: string; /** new amounts not in the rate tables, to confirm before a held post is sent again */ confirmNumbers?: string[] };

/** the piece changed under the save (a redraw landed, another edit): read again and try once more */
const RACED = Symbol("raced");

/**
 * An edit of a piece Facebook is holding: the held post is taken back and the edited one held
 * for the same time on the same Page, so the Page never posts words the owner has changed.
 *
 * Everything that could refuse is asked first, against the edited copy, before anything is
 * written or taken back. If Facebook then refuses to take the old post back, the edit is
 * undone (the Page still holds the old words); if it refuses the new one, the old post is
 * gone and the row says failed, with why.
 */
async function rescheduleEdited(item: ContentItem, output: ContentOutput, flags: Flags, at: Date, confirmNumbers?: boolean): Promise<EditResult | typeof RACED> {
  if (at.getTime() - Date.now() < MIN_AHEAD_MS) {
    return { ok: false, error: "ใกล้เวลาโพสต์แล้ว แก้ตอนนี้ไม่ทัน — รอโพสต์ขึ้นแล้วแก้ในเพจโดยตรง" };
  }
  // amounts the owner confirmed when scheduling stay confirmed; only new ones are asked about
  const fresh = flags.numbers.filter((n) => !item.flags.numbers.includes(n));
  const confirmed = Boolean(confirmNumbers) || fresh.length === 0;
  const pre = await clear(
    { id: item.id, pageId: item.publish?.pageId ?? "", at: at.toISOString(), confirmNumbers: confirmed, moving: true },
    { ...item, output, flags },
  );
  if (refused(pre)) {
    return pre.confirmNumbers ? { ok: false, error: "มีตัวเลขใหม่ที่ไม่ตรงกับตารางเบี้ย", confirmNumbers: fresh } : { ok: false, error: pre.error };
  }
  const saved = await saveOutputIf(item.id, output, flags, item.output.rev ?? null);
  if (!saved) return RACED;
  const sent = await move(item.id, at, confirmed);
  if (sent.ok) return { ok: true, item: forClient(sent.item) };
  // the old words go back when the Page still holds them: Facebook would not take the old
  // post back, or another request had the piece — unless something wrote over this edit since
  const undo = () => saveOutputIf(item.id, item.output, item.flags, saved.output.rev ?? null)
    .catch((e) => { console.error("edit not undone:", e); return null; });
  if (sent.error === CONCURRENT) {
    await undo();
    return { ok: false, error: "มีการแก้ชิ้นนี้พร้อมกันอยู่ — โหลดหน้าใหม่แล้วบันทึกอีกครั้ง" };
  }
  const now = await getContent(item.id).catch(() => null);
  if (now?.publish?.state === "scheduled" && now.publish.postId === item.publish?.postId) {
    await undo();
    return { ok: false, error: `ส่งฉบับแก้ไปเพจไม่สำเร็จ ข้อความยังเป็นฉบับเดิม: ${sent.error}` };
  }
  return { ok: false, error: `บันทึกข้อความแล้ว — ${sent.error}` };
}

/**
 * Why a poster sent from the editor cannot be drawn, in the owner's words; null when it can.
 * parsePoster says only yes or no, and "no" had one message for every reason.
 */
function posterProblem(raw: unknown): string | null {
  if (parsePoster(raw)) return null;
  if (!raw || typeof raw !== "object") return "ข้อมูลภาพเสีย — ปิดหน้าแก้แล้วเปิดใหม่อีกครั้ง";
  const blocks = (raw as { blocks?: unknown }).blocks;
  if (!Array.isArray(blocks) || blocks.length === 0) return "ภาพไม่มีข้อความเลย — ใส่พาดหัวก่อนบันทึก";
  const heads = blocks.filter((b): b is { kind: string; text?: unknown } => Boolean(b) && typeof b === "object" && (b as { kind?: unknown }).kind === "headline");
  if (heads.length === 0) return "ภาพไม่มีพาดหัว — เพิ่มพาดหัวก่อนบันทึก";
  return "พาดหัวบนภาพว่างอยู่ — ใส่พาดหัวก่อนบันทึก";
}

/** The owner's edits, kept — and checked again, because an edit can add a number too. */
export async function saveContentEdits(
  id: string,
  edits: Pick<ContentOutput, "hooks" | "body" | "closing" | "hashtags" | "poster">,
  opts: { plain?: boolean; confirmNumbers?: boolean } = {},
): Promise<EditResult> {
  const viewer = await requireMember();
  try {
    // the poster the browser sent is parsed like one from the model: nothing reaches the
    // table that the drawing route could not draw — and one it could not draw is said so,
    // not quietly swapped for the old one
    const problem = edits.poster ? posterProblem(edits.poster) : null;
    if (problem) return { ok: false, error: problem };
    const poster = edits.poster ? parsePoster(edits.poster) : null;
    const words = await listWords();
    // A redraw can land between reading the piece and writing it. The write is made only if the
    // piece is still the one read (saveOutputIf, by its rev); otherwise it is read again.
    for (let attempt = 0; attempt < 3; attempt++) {
      const item = await getContent(id);
      if (!item) return { ok: false, error: "ไม่พบชิ้นงานนี้" };
      const view = publishView(item.publish);
      if (view.kind === "posting" || view.kind === "published") return { ok: false, error: ON_PAGE_EDIT };
      // an English piece was written from the expat brief, and is checked against it again
      const lang = langOf(item.output);
      const brief = briefFor(item.planHref, undefined, { expat: lang === "en" });
      const output: ContentOutput = {
        ...item.output,
        hooks: edits.hooks.map((h) => h.slice(0, 400)),
        body: edits.body.slice(0, 6000),
        closing: edits.closing.slice(0, 600),
        hashtags: edits.hashtags.slice(0, 12).map((h) => h.slice(0, 60)),
        ...(poster ? { poster } : {}),
      };
      // The photograph is the server's: only drawBackground sets it. An edit keeps the one on
      // file now — an editor opened before it landed does not know it exists, and one opened
      // before a redraw knows only the old one — unless the owner chose the plain colour.
      const kept = item.output.poster?.background;
      if (output.poster) {
        const drawn = { ...output.poster };
        delete drawn.background;
        output.poster = kept && !opts.plain ? { ...drawn, background: kept } : drawn;
        // รีวิวเคลม papers are the server's too: it was blacked out and checked before it was
        // filed, and no edit from a browser may swap it for another path
        delete output.poster.documents;
        if (item.output.poster?.documents) output.poster.documents = item.output.poster.documents;
        // so is the record of words the model drew: only the drawing writes it, only markPosterText ticks it
        delete output.poster.aiText;
        if (item.output.poster?.aiText) output.poster.aiText = item.output.poster.aiText;
        // and the poster's language, which is the piece's: the browser's word for it is not taken
        delete output.poster.lang;
        if (lang === "en") output.poster.lang = "en";
      }
      // back to the plain colour: nobody drew it any more, and its file can go
      const dropped = opts.plain && kept && output.poster && !output.poster.background ? kept : null;
      if (opts.plain && !output.poster?.background) delete output.pictureBy;
      // the figures a numbers post was written from are allowed again, as the brief and the story are
      const yardstick = [brief?.text ?? "", item.output.fact ?? "", item.output.figures ?? ""].join("\n");
      const flags = flagsFor(output, lang, yardstick, words, item.flags.fixes, modeChecks(item.planHref, item.output.fact));
      if (view.kind === "scheduled" && item.output.video) {
        // the edit never reaches a Reel (it goes up with the clip's own caption), and re-sending
        // would delete the held Reel and upload the whole file again for nothing
        return { ok: false, error: "Reel นี้ตั้งเวลาไว้แล้ว — ยกเลิกคิวก่อนแก้ข้อความ" };
      }
      if (view.kind === "scheduled") {
        // an edit of a held post re-sends it to the Page, which is the staff's to do
        if (!can(viewer, "publish")) return { ok: false, error: PAGE_STAFF_ONLY };
        const r = await rescheduleEdited(item, output, flags, view.at, opts.confirmNumbers);
        if (r === RACED) continue;
        if (r.ok && dropped) await removeBackground(id, dropped);
        return r;
      }
      const saved = await saveOutputIf(id, output, flags, item.output.rev ?? null);
      if (!saved) continue;
      if (dropped) await removeBackground(id, dropped);
      return { ok: true, item: forClient(saved) };
    }
    return { ok: false, error: "ภาพเพิ่งวาดใหม่ระหว่างบันทึก — กดบันทึกอีกครั้งนะครับ" };
  } catch (e) {
    console.error("content save failed:", e);
    return { ok: false, error: "บันทึกไม่สำเร็จ ลองใหม่อีกครั้งนะครับ" };
  }
}

export interface Workbench {
  items: ContentItem[];
  counts: Record<ContentStatus, number>;
  /**
   * The list could not be read. It used to come back as an empty list with zero counts, so a
   * database hiccup read as "ยังไม่มีชิ้นงาน" and a reload after a round wiped the new pieces.
   */
  failed?: boolean;
}

/** pieces a tab shows at a time; โหลดเพิ่ม asks for the next ones (`offset`) */
const WORKBENCH_PAGE = 40;

/** `page`: the Page whose project is open; the server settles it (projectPage), so another Page's cannot be asked for */
/** `before`: the oldest piece the board shows, to load the ones after it (a cursor, not a count: owner 2026-10-18) */
/**
 * Every piece but the clips: a Reel piece (วิดีโอนำเสนอ's ลงปฏิทินเพจ) is reached from the Page
 * calendar. Its list page, ตัดต่อคลิป, was removed (owner chose ก + 1, 2026-11-15).
 */
export async function contentWorkbench(filter: { status: ContentStatus; planHref?: string; offset?: number; before?: string; page?: string }): Promise<Workbench> {
  await requireMember();
  try {
    const project = await projectPage(filter.page);
    // a Page taken from the caller while the page was open: nothing of it is listed
    if (!project.ok) return { items: [], counts: { draft: 0, used: 0, trashed: 0 }, failed: true };
    const pageId = project.pageId ?? undefined;
    const offset = Math.max(0, Math.floor(Number(filter.offset) || 0));
    const planHref = filter.planHref === CLIP_HREF ? undefined : filter.planHref;
    const notPlanHref = CLIP_HREF;
    const [items, counts] = await Promise.all([
      listContent({
        status: filter.status, planHref, notPlanHref, pageId,
        ...(typeof filter.before === "string" && !Number.isNaN(Date.parse(filter.before)) ? { before: filter.before } : {}),
      }, WORKBENCH_PAGE, typeof filter.before === "string" ? 0 : offset),
      countByStatus(planHref, pageId, notPlanHref),
    ]);
    // a clip's render job keeps its round and webhook secret's hash on the row; the browser gets neither
    return { items: items.map(forClient), counts };
  } catch (e) {
    console.error("content workbench failed:", e);
    return { items: [], counts: { draft: 0, used: 0, trashed: 0 }, failed: true };
  }
}

/** the most of the owner's monthly room shown to anyone but the owner */
const ROOM_SHOWN_THB = 100;

export async function contentSpend(): Promise<ContentSpend> {
  const viewer = await requireMember();
  try {
    // the owner has no wallet and uses the tools free (owner, 2026-09-30); assistants have one (2026-10-02)
    const [spent, cap, allowance, wallet] = await Promise.all([
      contentSpentThisMonth(), contentCap(), allowanceOf(viewer),
      paysNothing(viewer) || viewer.kind === "demo" ? Promise.resolve(null) : walletView(viewer.agentId),
    ]);
    const rounds: Rounds | null = viewer.freeUse && !can(viewer, "owner") ? { used: 0, limit: 0, free: true }
      : allowance.limit === null ? null : { used: allowance.used, limit: allowance.limit, wallet };
    if (can(viewer, "owner")) return { spent, cap, rounds };
    // the owner's ceiling and spend are the owner's (2026-10-18): anyone else is told only how much
    // room is left, up to ฿100, which is all the page needs to pick a painter and warn of a round too dear
    return { spent: 0, cap: Math.max(0, Math.min(ROOM_SHOWN_THB, cap - spent)), rounds };
  } catch {
    return { spent: 0, cap: DEFAULT_CONTENT_CAP_THB, rounds: null };
  }
}

export interface ContentSpend {
  spent: number;
  cap: number;
  /** the agent's free AI rounds and their wallet (src/lib/auth/quota.ts); null for staff */
  rounds: Rounds | null;
}

/**
 * The owner's picture request in English. Image models read Thai badly and try to draw it, so
 * a request typed in Thai is translated first by the cheap model — once, a fraction of a baht.
 */
async function inEnglish(request: string, clock: Deadline): Promise<string> {
  const text = request.trim().slice(0, MAX_DIRECTION);
  if (!text || !/[\u0E00-\u0E7F]/.test(text)) return text;
  // the picture and its saving must still fit after it: no time for the translation is no
  // picture, said before one is paid for (the request is the picture; it is not dropped)
  const ms = clock.budget(TRANSLATE_MS, BEFORE_DRAW_MS);
  if (!ms) throw new OutOfTime("translation");
  // a full art direction is kept whole: every instruction, in order, not a summary of it
  const r = await within(chat({
    tier: "small", task: "content-image-brief", maxTokens: 2500, timeoutMs: Math.min(TRANSLATE_TRY_MS, ms),
    messages: [
      {
        role: "system",
        content: "Translate the Thai art direction into English for an image model. Keep every instruction and detail, in the same order and structure; do not summarise, shorten or add anything. English terms already in it stay as they are. Reply with the translation only.",
      },
      { role: "user", content: text },
    ],
  }), ms, "translation");
  return stripThai(r.text).slice(0, MAX_DIRECTION);
}

/**
 * A picture's time (deadline.ts). The image call has no timeout of its own to pass: it gives
 * each of its two image models 90 s (src/lib/ai/client.ts), so that much is kept for it, and
 * the upload and the save after it. What comes before it — the translation, the look — gets
 * what is left once that is kept back, with a little over; reading the drawn words back comes
 * after the picture is on the piece, and only when there is time for it.
 */
const IMAGE_WORST_MS = 180_000;
const AFTER_IMAGE_MS = 15_000;
/** the picture can start only with this much left */
const DRAW_NEEDS_MS = IMAGE_WORST_MS + AFTER_IMAGE_MS;
/** what the steps before the picture keep back for it */
const BEFORE_DRAW_MS = DRAW_NEEDS_MS + 10_000;
const TRANSLATE_MS = 60_000;
/** each provider's try at the translation: the providers' own 25 s, as before */
const TRANSLATE_TRY_MS = 25_000;
const LOOK_MS = 20_000;
const READ_BACK_MS = 60_000;
/** the read-back's own save */
const WRITE_BACK_MS = 5_000;

const OUT_OF_TIME_DRAW = "วาดรูปไม่ทันเวลา (AI ตอบช้า) — ยังไม่ได้วาดรูปนี้ ลองใหม่อีกครั้งนะครับ";

/**
 * The words the model drew, read back off the picture once it is on the piece, and written
 * over the "not read" record the picture went on with. Optional: no time, a reader that is
 * down, a piece redrawn, posted or ticked by the agent meanwhile — the record stays "not
 * read", and the agent reads the words themselves before it may be posted. Null when nothing
 * was written.
 */
async function readBack(id: string, background: string, img: { bytes: Buffer; mimeType: string }, poster: PosterSpec, clock: Deadline): Promise<ContentItem | null> {
  const ms = clock.budget(READ_BACK_MS, WRITE_BACK_MS);
  if (!ms) return null;
  try {
    const aiText = await readPosterText(img.bytes, img.mimeType, poster, { timeoutMs: ms });
    for (let attempt = 0; attempt < 3; attempt++) {
      const latest = await getContent(id);
      const now = latest?.output.poster;
      if (!latest || !now || now.background !== background || !now.aiText || now.aiText.checked || onPage(latest.publish)) return null;
      const saved = await saveOutputIf(id, { ...latest.output, poster: { ...now, aiText } }, undefined, latest.output.rev ?? null);
      if (saved) return saved;
    }
  } catch (e) {
    console.error("poster words not written back:", e);
  }
  return null;
}

/** A picture for a piece Facebook has or holds: the post would keep the old one, so this one is not put on. */
const ON_PAGE_DRAW = "ชิ้นนี้ลงเพจหรือตั้งเวลาไว้แล้ว — ภาพบนเพจเป็นภาพเดิม ถ้าจะเปลี่ยนภาพให้ยกเลิกการตั้งเวลาก่อน";
const WENT_UP_WHILE_DRAWING = "ชิ้นนี้ถูกตั้งเวลาหรือลงเพจระหว่างวาด เพจจึงใช้ภาพเดิม — ภาพใหม่ไม่ได้ใส่";

/** `note`: drawn, with something the owner should know — the person asked for was gone */
export type DrawBackgroundResult = { ok: true; item: ContentItem; note?: string } | { ok: false; error: string };

/**
 * A photograph behind a piece's poster, drawn by an image model and kept with the piece.
 *
 * The words on the poster are not the model's business: it is asked for a picture with no
 * lettering at all, calm on the side the words will sit, and the drawing route sets the Thai
 * over it. Counted against the content ceiling like every other content call.
 */
/**
 * `person`: undefined keeps the piece's own person, if it has one; null draws without; a
 * person and pose draws them in. A person since deleted is drawn without, and said so.
 */
export async function drawBackground(id: string, request = "", painter?: string, person?: PiecePerson | null): Promise<DrawBackgroundResult> {
  const viewer = await requireMember();
  const closed = await closedFor(viewer, "write");
  if (closed) return { ok: false, error: closed };
  // the picture's time starts with the request (deadline.ts, review 2026-10-01)
  const clock = deadline();
  if (!drawPerHour(`draw:${await caller()}`)) {
    return { ok: false, error: "วาดรูปครบ 40 รูปในชั่วโมงนี้แล้ว รอสักพักนะครับ" };
  }
  // the owner's ceiling before a round is counted, not after (ceiling.ts, review 2026-10-01)
  const ceiling = await ceilingBeforeRound(viewer);
  if (ceiling !== null) return { ok: false, error: await capReached(ceiling) };
  // asked before the piece is read: a piece that is not theirs costs a look, not a round
  const seen = await getContent(id).catch(() => null);
  if (!seen) return { ok: false, error: "ไม่พบชิ้นงานนี้" };
  // A picture has a fixed price the owner sets (owner, 2026-10-12: มาตรฐาน ฿1, คมชัด ฿2, Gemini
  // ฿5 — src/lib/wallet/prices.ts). The wallet sets aside the price of the painter this picture
  // would be drawn by — Gemini when a person is in it — and is charged the price of the one
  // actually chosen, which is never dearer. A fallback to another model when the chosen one is
  // down costs the agent nothing more: they pay for what they picked.
  // The piece's own person is settled here, from this read, and the round draws that one: read
  // again inside the round, a person put on meanwhile was drawn by Gemini at a hold priced
  // without them. Whether their photos exist is only known inside the round, so a person is the
  // dearer guess. "none" has no price: the default hold stays.
  if (person === undefined) person = seen.output.person ?? null;
  const prices = await walletPrices();
  const priced = pictureSatang(prices, painterFor(painter, Infinity, Boolean(person)).id);
  const pass = await takeRound(viewer, "ai-draw", id, priced ? { satang: priced } : undefined);
  if (!pass.ok) return { ok: false, error: pass.refusal };
  // for the owner's Telegram: the picture of which piece
  const drawTopic = [`รูปประกอบ ${contentProduct(seen.planHref)?.name ?? ""}`.trim(), quoted(seen.output.hooks[0])].filter(Boolean).join(" · ");
  return payRound(pass, async (): Promise<DrawBackgroundResult> => {
    let hold: string | null = null;
    try {
      const item = await getContent(id);
      if (!item) return { ok: false, error: "ไม่พบชิ้นงานนี้" };
      if (onPage(item.publish)) return { ok: false, error: ON_PAGE_DRAW };
      const wanted = person === undefined ? item.output.person : person ?? undefined;
      const found = wanted ? await personPhotos(wanted.id) : null;
      const who = found && wanted ? { id: wanted.id, pose: POSES.some((p) => p.id === wanted.pose) ? wanted.pose : "auto" } : undefined;
      const [spent, cap] = await Promise.all([contentSpentThisMonth(), contentCap()]);
      if (spent >= cap) {
        return { ok: false, error: await capReached(cap) };
      }
      // only an id from the list, อัตโนมัติ settled on the money left; "none" draws nothing; a
      // person in it is drawn by Gemini whatever was picked, and priced so
      const chosen = painterFor(painter, cap - spent, Boolean(found?.photos.length));
      if (!chosen.modelId) return { ok: false, error: "งบคอนเทนต์เหลือน้อย อัตโนมัติจึงไม่วาดภาพ เลือกโมเดลวาดเองได้ครับ" };
      // the agent pays the chosen painter's fixed price, whatever the drawing costs (owner, 2026-10-12)
      const price = pictureSatang(prices, chosen.id);
      if (price !== null) chargeFixed(price);
      // the picture's price set aside first (plus the request's translation), so forty orders at once cannot all fit in the last baht
      // a brief is translated and, when the model draws the words too, they are read back: a second small call
      const held = await holdContentBudget(chosen.thb + OVERHEAD_THB * (request.trim() ? 2 : 1), cap);
      if (!held.ok) return { ok: false, error: await tooDear("วาดรูปนี้", held.left) };
      hold = held.id;
      const lang = langOf(item.output);
      const poster = item.output.poster ?? defaultPoster(item.output.hooks[0], contentProduct(item.planHref)?.name ?? "", lang);
      // what the owner typed decides the whole picture; without it, the kind of picture is chosen
      // for this scene away from the Page's last few (looks.ts) — a picker or a list that cannot
      // be read leaves the original look, and the picture is drawn
      const direction = await inEnglish(request, clock);
      // with a brief the model draws the whole poster, words and all — but not over a รีวิวเคลม's
      // papers, which only the code may lay (they were blacked out and checked)
      const wordsDrawn = Boolean(direction) && !poster.documents?.length;
      const look = direction ? undefined : await pickLook({
        scene: stripThai(item.output.imagePrompt), person: Boolean(who),
        recent: await recentLooks(item.pageId).catch(() => []),
        timeoutMs: clock.budget(LOOK_MS, BEFORE_DRAW_MS),
      });
      const prompt = wordsDrawn
        ? posterPrompt({ direction, poster, layout: poster.layout, person: who ? { pose: who.pose } : null, lang })
        : backgroundPrompt({
          scene: item.output.imagePrompt, layout: poster.layout, theme: poster.theme, look,
          request: direction,
          // on a claim poster the papers cover the lower half, so the person stands beside them
          person: who ? { pose: who.pose, aside: Boolean(poster.documents?.length) } : null,
          lang,
        });
      // a picture that could not be kept is not paid for: with too little time left it is not ordered
      if (clock.left() < DRAW_NEEDS_MS) return { ok: false, error: OUT_OF_TIME_DRAW };
      const img = await drawImage({ task: "content-image", prompt, prefer: chosen.modelId, references: found?.photos });
      // the fallback may have drawn it; name what actually did
      const by = PAINTERS.find((p) => p.modelId === img.id)?.short ?? (img.id === "gemini-image-lite" ? "Gemini Lite Image" : img.model);
      const background = await saveBackground(item.id, img.bytes, img.mimeType);
      // The picture goes on the piece first, its drawn words marked "not read" — the agent is
      // asked to read them — and is read back after (readBack). Reading came first, and three
      // readers at a minute each could run the function out of time with the picture paid for,
      // uploaded and on no piece (review, 2026-10-01).
      const aiText = wordsDrawn ? unreadPosterText(poster) : undefined;
      // The drawing takes half a minute; an edit saved meanwhile is read again, not written over.
      // The write goes through only if the piece is still as just read (its rev); an edit that
      // lands between the read and the write sends it round again, three times at most.
      for (let attempt = 0; attempt < 3; attempt++) {
        const latest = await getContent(id);
        if (!latest) {
          await removeBackground(item.id, background);
          return { ok: false, error: "ไม่พบชิ้นงานนี้ (อาจถูกลบไปแล้ว)" };
        }
        // posted or held while it drew: Facebook has the poster as it was, and the piece must
        // show what Facebook shows, so the new picture goes instead of onto it
        if (onPage(latest.publish)) {
          await removeBackground(item.id, background);
          return { ok: false, error: WENT_UP_WHILE_DRAWING };
        }
        const previous = latest.output.poster?.background;
        const words = latest.output.poster ?? poster;
        // the person as drawn now: set when there is one, gone when the picture has none
        // the papers make room only while a person is in the picture (undefined is not stored)
        const drawn = { ...words, background, personAside: who && words.documents?.length ? true : undefined, aiText };
        // a picture drawn behind the code's words has no drawn words to check
        if (!aiText) delete drawn.aiText;
        const output = { ...latest.output, poster: drawn, pictureBy: by, person: who, look };
        if (!who) delete output.person;
        // drawn from the owner's own direction: no look of ours to name, nor to avoid next time
        if (!look) delete output.look;
        // the output alone: the words are unchanged, so the checks' flags are left as they are now
        const saved = await saveOutputIf(item.id, output, undefined, latest.output.rev ?? null);
        if (!saved) continue;
        // the picture it replaced is shown nowhere any more
        if (previous && previous !== background) await removeBackground(item.id, previous);
        // the words the model drew, read back off the picture against the words it was given
        const read = wordsDrawn ? await readBack(item.id, background, img, poster, clock) : null;
        return wanted && !found
          ? { ok: true, item: forClient(read ?? saved), note: "ไม่พบบุคคลที่เลือกในคลัง (อาจถูกลบไปแล้ว) เลยวาดภาพโดยไม่มีคน" }
          : { ok: true, item: forClient(read ?? saved) };
      }
      // edited three times over while it was being saved: the picture is not put on the piece
      await removeBackground(item.id, background);
      return { ok: false, error: "ชิ้นนี้ถูกแก้ระหว่างวาดรูป — กดวาดใหม่อีกครั้งนะครับ" };
    } catch (e) {
      if (e instanceof BudgetExceeded) return { ok: false, error: BUDGET_OUT };
      if (e instanceof OutOfTime) return { ok: false, error: OUT_OF_TIME_DRAW };
      console.error("content background failed:", e);
      return { ok: false, error: "วาดรูปไม่สำเร็จ ลองใหม่อีกครั้งนะครับ" };
    } finally {
      if (hold) await releaseContentBudget(hold);
    }
  }, drawTopic);
}
