import type { Viewer } from "@/lib/auth/access";
import { viewerOfAgent } from "@/lib/auth/viewer";
import type { LineMessage } from "@/lib/line/client";
import { NO_DAILY_CASH_SETUP } from "@/lib/daily-cash-said";
import { cancels } from "@/lib/line/clip-order";
import { FANCY, type FancyLook } from "@/lib/line/chat-looks";
import { fancyUrl, lookFor, lookIn, lookWords } from "@/lib/line/fancy-quote";
import { fancyPrice, startBackground } from "@/lib/line/fancy-quote-job";
import { readByAi } from "@/lib/line/premium-ai";
import { answerCard, answerNotes, answerRows, answerTitle, compareMessages, personWords, pictureMessages, quoteQuestion, say } from "@/lib/line/premium-cards";
import {
  asksTheBot, comparesAll, mayBeQuote, planKindIn, quoteNeed, readQuote, SAY, startsQuote, type QuoteDraft, type Read,
} from "@/lib/line/premium-read";
import { assistedAgent, keepQuote, type Assisted } from "@/lib/line/quote-store";
import { checked, payAndPen } from "@/lib/quote-video/check-input";
import { getContact } from "@/lib/quote-video/contact";
import { quoteVideoFacts, type QuoteVideoFacts, type VideoInput } from "@/lib/quote-video/script";

/**
 * คิดเบี้ยในแชท LINE (owner, 2026-12-24): the work behind premium-read.ts's reading and premium-cards.ts's
 * words. Only for a linked agent the owner has turned the assistant on for; everyone else, and anything that is not
 * about a premium, goes on to who answers it today. Rules read first; a small AI reads only what they could not.
 * Pricing is free: nothing here takes a round but a background the agent asks the AI to draw.
 */

const DEFAULT_TERM = { LIFEPROTECT: "WLF19H", ISHIELD: "WLCI10" } as const;
const NOT_PRICED = "แผนนี้คิดเบี้ยไม่ได้ในอายุนี้ครับ ลองเปลี่ยนอายุ ทุน หรือแผน";
export const NO_ACCESS = "บัญชีนี้ยังใช้ส่วนนี้ไม่ได้ครับ ลองเข้าสู่ระบบที่ advisortool.app เพื่อตรวจสอบสิทธิ์";
const GONE = `ใบเสนอนี้หมดเวลาแล้วครับ พิมพ์ลูกค้าใหม่ได้เลย เช่น "หญิง 42 สุขภาพ งบ 3,000"`;
/** a background still not drawn after this long is not waited on */
const DRAW_MINUTES = 6;

/** the draft as the clips' and the pages' own input; its budget is worked out by their own solver */
export function inputOfQuote(d: QuoteDraft): VideoInput | null {
  if (quoteNeed(d) || !d.product) return null;
  const v = {
    age: d.age!, sex: d.sex!, style: "classic" as const, length: "full" as const, ...(d.budget ? { budget: d.budget } : {}),
  };
  switch (d.product) {
    case "IHEALTHY": return { ...v, product: "IHEALTHY", plan: d.plan ?? "SMART", compare: [], ...(d.noDailyCash ? { setup: NO_DAILY_CASH_SETUP } : {}) };
    case "LEGACY": return { ...v, product: "LEGACY", tier: d.tier ?? 1 };
    default: return { ...v, product: d.product, variant: d.variant ?? DEFAULT_TERM[d.product], sumAssured: d.sum ?? 500_000 };
  }
}

export type Priced = { ok: true; input: VideoInput; facts: QuoteVideoFacts } | { ok: false; why: string };

/** what this agent hides or shows on every quote (ตั้งค่าส่วนตัว), as checked() takes it */
export type Prefs = Awaited<ReturnType<typeof payAndPen>>;

/** a quote put through the calculators; many of one agent's may be priced with one reading of their settings */
export function priceQuote(d: QuoteDraft, prefs: Prefs): Priced {
  const asked = inputOfQuote(d);
  if (!asked) return { ok: false, why: NOT_PRICED };
  // checked as the clip form checks it, with the instalments this agent hides (ตั้งค่าส่วนตัว)
  const input = checked(asked, ...prefs);
  if (typeof input === "string") return { ok: false, why: input };
  const facts = quoteVideoFacts(input);
  return facts && facts.prices.length ? { ok: true, input, facts } : { ok: false, why: NOT_PRICED };
}

const priced = async (agentId: string, d: QuoteDraft): Promise<Priced> => priceQuote(d, await payAndPen(agentId));

export const member = async (agentId: string): Promise<Viewer | null> => {
  const viewer = await viewerOfAgent(agentId);
  return viewer && viewer.kind !== "demo" && viewer.kind !== "super" ? viewer : null;
};

/** the next question, the plans side by side, or the card; the draft kept whichever it is */
async function answer(agentId: string, read: Pick<Read, "draft"> & Partial<Read>, compare = false): Promise<LineMessage[]> {
  const d = read.draft;
  const need = quoteNeed(d);
  if (compare || need) {
    // เทียบทุกแผน needs only who it is for
    const missing = compare ? quoteNeed({ ...d, product: "IHEALTHY", plan: "SMART" }) : need;
    if (missing) {
      await keepQuote(agentId, { ...d, ...(compare ? { product: "IHEALTHY" as const, plan: undefined, budget: undefined, comparing: true } : {}) });
      return [quoteQuestion(missing, d)];
    }
  }
  if (!(await member(agentId))) return [say(NO_ACCESS)];
  if (compare) {
    const list = compareMessages(d as QuoteDraft & { age: number; sex: "M" | "F" });
    await keepQuote(agentId, { ...d, product: "IHEALTHY", plan: undefined, comparing: undefined });
    return typeof list === "string" ? [say(list)] : list;
  }
  await keepQuote(agentId, { ...d, comparing: undefined });
  const p = await priced(agentId, d);
  if (!p.ok) return [say(`${p.why}\nพิมพ์แก้ได้เลยครับ`, d.product === "IHEALTHY" ? [SAY.otherPlan, SAY.next] : [SAY.next])];
  return [answerCard(d, p.input, p.facts, { unwell: read.unwell, others: read.others })];
}

/** the same, for a message understood by talk.ts */
export const makeQuote = (agentId: string, read: Pick<Read, "draft"> & Partial<Read>, compare = false): Promise<LineMessage[]> => answer(agentId, read, compare);

/** the quote on the table as lines an answer may be written from: the calculators' own figures */
export async function quoteLines(agentId: string, d: QuoteDraft): Promise<string[]> {
  const p = await priced(agentId, d);
  if (!p.ok) return [];
  const f = p.facts;
  return [
    "## ใบเสนอที่คุยอยู่ตอนนี้",
    `- ${answerTitle(f)} · ${personWords(d)}`,
    ...f.prices.map((x) => `- เบี้ย${x.label} ${x.amount} บาท`),
    ...answerRows(f, p.input).map(([a, b]) => `- ${a} ${b}`),
    ...answerNotes(f, false).map((n) => `- ${n}`),
  ];
}

/* ── the buttons under a card ─────────────────────────────────────────────────────────── */

async function otherPlan(agentId: string, d: QuoteDraft): Promise<LineMessage[]> {
  if (d.product === "IHEALTHY") return answer(agentId, { draft: d }, true);
  await keepQuote(agentId, d);
  const q = quoteQuestion("product", d);
  return [say(`${(q as { text: string }).text.replace("แบบไหน", "แบบไหนแทน")}`, (q.quickReply?.items ?? []).map((i) => i.action))];
}

async function nextCustomer(agentId: string, d: QuoteDraft): Promise<LineMessage[]> {
  // the same plan and figure for another person: what most agents price next
  const { sex: _s, age: _a, customer: _c, ...same } = d;
  void _s; void _a; void _c;
  const draft: QuoteDraft = { ...same, at: new Date().toISOString() };
  await keepQuote(agentId, draft);
  return [say(`คนต่อไปเพศอะไร อายุเท่าไหร่ครับ\nพิมพ์แค่ "ชาย 35" จะคิดแบบเดิมให้ หรือบอกแบบอื่นมาพร้อมกันก็ได้`)];
}

async function fancyPicture(agentId: string, d: QuoteDraft, p: Extract<Priced, { ok: true }>, look: FancyLook, bg?: string): Promise<LineMessage[]> {
  const contact = await getContact(agentId).catch(() => null);
  const ask = {
    input: p.input, look, ...(bg ? { bg } : {}), ...(d.customer ? { customer: d.customer } : {}),
    ...(contact?.name ? { agent: contact.name } : {}), ...(contact?.phone ? { phone: contact.phone } : {}),
    ...(p.input.hide?.length ? { hide: p.input.hide } : {}),
  };
  return [
    { type: "image", originalContentUrl: fancyUrl(ask), previewImageUrl: fancyUrl({ ...ask, small: true }) },
    say("กดค้างที่รูปเพื่อส่งต่อให้ลูกค้าได้เลยครับ", [
      ...(Object.keys(FANCY) as FancyLook[]).filter((l) => bg || l !== look).map(lookWords), SAY.next,
    ]),
  ];
}

const drawingFor = (d: QuoteDraft, now = Date.now()) => d.fancy?.state === "drawing" && now - Date.parse(d.fancy.at) < DRAW_MINUTES * 60_000;

async function fancy(agentId: string, d: QuoteDraft, asked: string): Promise<LineMessage[]> {
  const viewer = await member(agentId);
  if (!viewer) return [say(NO_ACCESS)];
  const p = await priced(agentId, d);
  if (!p.ok) return [say(p.why)];
  const own = lookIn(asked);
  if (own) return fancyPicture(agentId, d, p, own);
  const look = lookFor(p.input);

  if (asked.startsWith(SAY.fancyAi)) {
    if (drawingFor(d)) return [say("กำลังวาดอยู่ครับ อีกสักครู่กดรับได้เลย", [SAY.fancyGet])];
    const at = new Date().toISOString();
    await keepQuote(agentId, { ...d, at, fancy: { state: "drawing", at } });
    const started = await startBackground(viewer, look, at);
    if (!started.ok) {
      await keepQuote(agentId, { ...d, at });
      return [say(`${started.why}\nใช้พื้นหลังที่มีอยู่แล้วได้ฟรีครับ`, (Object.keys(FANCY) as FancyLook[]).map(lookWords))];
    }
    return [say(`กำลังวาดพื้นหลังให้ครับ ใช้เวลาราว 1 นาที\nเสร็จแล้วกด "${SAY.fancyGet}"`, [SAY.fancyGet])];
  }

  if (asked.startsWith(SAY.fancyGet)) {
    if (d.fancy?.state === "done" && d.fancy.bg) return fancyPicture(agentId, d, p, look, d.fancy.bg);
    if (drawingFor(d)) return [say("ยังวาดไม่เสร็จครับ อีกสักครู่กดอีกครั้งนะครับ", [SAY.fancyGet])];
    return [say(`${d.fancy?.why ?? "ยังไม่มีพื้นหลังที่วาดไว้ครับ"}\nเลือกพื้นหลังได้เลย`, (Object.keys(FANCY) as FancyLook[]).map(lookWords))];
  }

  await keepQuote(agentId, { ...d, at: new Date().toISOString() });
  const price = await fancyPrice();
  return [say(`เลือกพื้นหลังได้เลยครับ 3 แบบแรกฟรี\nให้ AI วาดใหม่เฉพาะใบนี้ ${price} หักจากกระเป๋าเงิน`, [
    ...(Object.keys(FANCY) as FancyLook[]).map(lookWords), { label: `${SAY.fancyAi} ${price}`, text: `${SAY.fancyAi} ${price}` },
  ])];
}

const isFancy = (t: string) => t.startsWith(SAY.fancy) || t.startsWith(SAY.fancyAi) || t.startsWith(SAY.fancyGet) || lookIn(t) !== undefined;
export const isButton = (t: string) => t === SAY.picture || t === SAY.otherPlan || t === SAY.next || isFancy(t);

/**
 * Whether a message is the premium's although a clip order waits in the same chat: a premium card's own button, a
 * new customer asked for by the word เบี้ย, or an answer while the premium is the later of the two.
 */
export function premiumFirst(asked: string, who: Assisted): boolean {
  const text = asked.trim();
  if (!who.clip) return false;
  if (isButton(text)) return true;
  if (/คลิป|วิดีโอ|วีดีโอ/.test(text)) return false;
  if (startsQuote(text) && /เบี้ย|ใบเสนอ/.test(text)) return true;
  return Boolean(who.quote && Date.parse(who.quote.at) > Date.parse(who.clip.at));
}

/* ── one message ──────────────────────────────────────────────────────────────────────── */

const empty = (): QuoteDraft => ({ at: new Date().toISOString() });
/** a new customer in the same chat; a background already drawn and paid for stays theirs to use */
function fresh(text: string, before: QuoteDraft): Read {
  const read = readQuote(empty(), text, null);
  return { ...read, draft: { ...read.draft, ...(before.fancy ? { fancy: before.fancy } : {}) } };
}

/** what the AI read, put where the rules read nothing; the rules' own reading always stands */
function withAi(d: QuoteDraft, patch: Partial<QuoteDraft>): QuoteDraft {
  const out: QuoteDraft = { ...d };
  if (!out.product && patch.product) out.product = patch.product;
  if (!out.sex && patch.sex) out.sex = patch.sex;
  if (out.age === undefined && patch.age !== undefined) out.age = patch.age;
  if (!out.sum && !out.plan && !out.tier && !out.budget) {
    if (patch.budget) out.budget = patch.budget;
    else if (patch.sum) {
      if (out.product === "LEGACY") { if (patch.sum % 1_000_000 === 0 && patch.sum <= 10_000_000) out.tier = patch.sum / 1_000_000; }
      else if (out.product !== "IHEALTHY") out.sum = patch.sum;
    }
  }
  return out;
}

/** The bot's answer when an agent the assistant is on for asks for a premium, or null: the message is somebody else's to answer. */
export async function answerPremiumChat(asked: string, lineUserId: string, who?: Assisted | null): Promise<LineMessage[] | null> {
  const text = asked.trim();
  if (!text) return null;
  const chat = who === undefined ? await assistedAgent(lineUserId) : who;
  if (!chat) return null;
  const { agentId, quote } = chat;

  if (quote) {
    if (cancels(text)) {
      await keepQuote(agentId, null);
      return [say("ล้างใบเสนอนี้แล้วครับ")];
    }
    if (text === SAY.next) return nextCustomer(agentId, quote);
    if (text === SAY.otherPlan) return otherPlan(agentId, quote);
    if (isButton(text)) {
      const need = quoteNeed(quote);
      if (need) return [quoteQuestion(need, quote)];
      if (isFancy(text)) return fancy(agentId, quote, text);
      const p = await priced(agentId, quote);
      if (!p.ok) return [say(p.why)];
      await keepQuote(agentId, { ...quote, at: new Date().toISOString() });
      return pictureMessages(quote, p.input, p.facts);
    }
    if (comparesAll(text)) return answer(agentId, { draft: { ...readQuote(quote, text, null).draft, product: "IHEALTHY" } }, true);
    if (!asksTheBot(text)) {
      const need = quoteNeed(quote);
      const read = readQuote(quote, text, need);
      // a whole new customer typed over the last one is a fresh quote, not a change to it
      if (read.took) return answer(agentId, startsQuote(text) && planKindIn(text) ? fresh(text, quote) : read, Boolean(quote.comparing) && !read.draft.plan && !read.draft.budget);
    }
  } else if (isButton(text)) return [say(GONE)];

  if (comparesAll(text) && (planKindIn(text) ?? "IHEALTHY") === "IHEALTHY") {
    return answer(agentId, { draft: { ...readQuote(empty(), text, null).draft, product: "IHEALTHY" } }, true);
  }
  if (startsQuote(text)) {
    const read = readQuote(empty(), text, null);
    const need = quoteNeed(read.draft);
    // said in a way the rules read only part of: one small AI reading before asking for what may be there already
    if (need && text.length > 24) {
      const ai = await readByAi(text, agentId);
      if (ai && ai.about !== "clip") return answer(agentId, { ...read, draft: withAi(read.draft, ai.patch) });
    }
    return answer(agentId, read);
  }
  if (mayBeQuote(text)) {
    const ai = await readByAi(text, agentId);
    if (ai?.about === "quote" && (ai.patch.product || ai.patch.age !== undefined)) return answer(agentId, { draft: withAi(empty(), ai.patch) });
  }
  return null;
}
