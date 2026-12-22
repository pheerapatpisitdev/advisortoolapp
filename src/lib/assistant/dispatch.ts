import type { ChatMessage } from "@/lib/ai/types";
import { aboutAGroup, askWhich, askWhichAgain, namedExplicitly, pickedFromMenu, productByTopic, productNamedIn, type Product } from "./choose";
import {
  aboutCompany, ageIn, ASKS_SOMETHING, asksAboutCompany, asksAboutMoney, handOverForm, handOverGroup, peopleIn, tookUpTheOffer,
  wantsToBuy, type Reply,
} from "./common";
import { answerHealth } from "./ihealthy/answer";
import { answerLegacy, type LegacySlots } from "./legacy/answer";
import { answerIShield, type IShieldSlots } from "./ishield/answer";
import { answerPlb, type PlbSlots } from "./plb/answer";
import type { HealthSlots } from "./ihealthy/route";
import { answerQuestion } from "./lifeprotect/answer";
import type { Routed } from "./lifeprotect/route";
import type { AnySlots, Undecided, WithIntro, WithPdf } from "./slots";
import { withIntroPicture, withoutIntro } from "./intro";
import { pricedAnswer } from "./priced";
import { cleanPdfMemory, pdfTurn, withPdfOffer } from "./pdf";
import { planNamedIn, priceNamedPlan } from "@/lib/copilot/price";
import { asksPensionPrice, pensionNamedIn, pricePension } from "@/lib/copilot/pension-price";
import { asksCi123Price, ci123NamedIn, priceCi123 } from "@/lib/copilot/ci123-price";
import { asksCancerPrice, cancerNamedIn, priceCancer } from "@/lib/copilot/cancer-price";
import { continuesPa, lastWasPa, paNamedIn, pricePa } from "@/lib/copilot/pa-price";
import type { GuideItem } from "@/lib/copilot/guide";
import { writtenFor, type Channel } from "./channel";
import { answerFromLibrary } from "@/lib/copilot/library";
import { recruitReply } from "./recruit";
import { asksForEnglish, isExpatPage } from "./expat";
import { answerExpat, expatLanguage } from "./ihealthy-en/door";
import { usTurn } from "./ihealthy-en/us";
import { answerInEnglish, inEnglish, toEnglish } from "./ihealthy-en/switch";
import type { PageWelcome } from "./page-welcome";
import { matchLesson, type Lesson } from "./lessons";

/** The last line of the menu, which is how a turn knows the menu was the last thing said. */
const ASKED_WHICH = "สนใจแบบไหนครับ";

/** Asking for more of the answer just given, rather than for anything new. */
const FOLLOW_UP = /รายละเอียด|เพิ่มเติม|อธิบาย|ขยายความ|ละเอียด|ต่อเลย|ยังไงต่อ|แล้วถ้า|ไม่เข้าใจ|หมายถึง|ตัวอย่าง|กำลังถาม|ถามเรื่อง|เกี่ยวกับ/;

/** One answer, and everything the bot should remember about this customer next turn. */
export type AnyAnswer = Reply & {
  slots: AnySlots;
  /**
   * Set when the words came out of the library rather than a brain.
   *
   * It saves the website asking the same question twice: it used to answer anything the
   * dispatcher could not place by calling the library itself, which is now where the
   * dispatcher sends it too — so without this the question would be paid for twice and
   * answered once.
   */
  fromLibrary?: true;
  /**
   * What to offer next, for the plans priced here rather than by a brain.
   *
   * The page draws them as buttons and the inbox has no use for them, but they belong to the
   * answer rather than to the page: it is this code that knows a PLB quotation has three
   * other paying terms worth comparing, and the page that used to know it no longer prices
   * anything itself.
   */
  guide?: GuideItem[];
  /** someone who wants to join the team, handed to the owner (recruit.ts) — never a customer */
  recruit?: true;
  /**
   * This answer came out of the Life Protect or iShield brain itself, which is what the intro
   * picture (./intro) is for. Not the slots' product: a CI 123 or cancer quote asked in the
   * middle of a Life Protect conversation keeps that conversation's slots and is not theirs.
   * Taken off again before the answer leaves `answerAny`.
   */
  introFor?: true;
  /** the id of the taught answer (./lessons) this turn was answered with, word for word */
  taught?: string;
};

/**
 * A first message with nothing in it to answer: "สวัสดี", "สนใจ", "ขอรายละเอียด".
 *
 * Anything a door below would act on is something: a plan or a subject, a person or an age, a
 * figure, a question, the group cover, joining the team. Those go their usual way, with the
 * Page's own plan standing behind them; only a message that says none of it is greeted.
 */
function opensWithNothing(asked: string): boolean {
  return !productNamedIn(asked) && !productByTopic(asked) && !planNamedIn(asked)
    && !pensionNamedIn(asked) && !ci123NamedIn(asked) && !cancerNamedIn(asked) && !paNamedIn(asked)
    && !aboutAGroup(asked) && !recruitReply(asked, undefined)
    && !peopleIn(asked).length && ageIn(asked) === undefined
    && !/[0-9๐-๙]/.test(asked) && !ASKS_SOMETHING.test(asked);
}

/** What of a person is worth carrying from one contract to the other: not much, and not more. */
interface Person {
  age?: number;
  sex?: "M" | "F";
  /**
   * Everyone the message named, when it named more than one.
   *
   * Carried because it was not: a family of three wrote "ช 23 / ญ 25 / ช 53" before saying
   * which plan, and only the first of them survived the question — the other two were asked
   * for again, given again, and never priced.
   */
  people?: { age: number; sex: "M" | "F" }[];
}

/**
 * Which plan a stored session was about.
 *
 * A row with no `product` was written before there was more than one plan to be about, so it
 * can only have been the life one. Guessing anything else would take a customer mid-quotation
 * and start them over.
 */
function settled(slots: AnySlots | null): Product | "undecided" | undefined {
  if (!slots) return undefined;
  if ("product" in slots && slots.product) return slots.product;
  return "lifeprotect";
}

/** The age and the sex, whichever kind of slots they are in. */
function personIn(slots: AnySlots | null): Person {
  if (!slots) return {};
  const { age, sex } = slots as Routed | HealthSlots | Undecided;
  const { people } = slots as Routed | Undecided;
  return {
    ...(age !== undefined ? { age } : {}),
    ...(sex ? { sex } : {}),
    ...(people?.length ? { people } : {}),
  };
}

/**
 * The one door the webhook knocks on.
 *
 * Which plan the message is about is decided before any model is paid, and from the strongest
 * evidence available: a plan named outright can turn a conversation around; a subject can only
 * settle one that has not begun; and where neither says anything, the customer is asked with
 * two buttons rather than guessed at.
 */
/**
 * One turn of the conversation. The intro picture (./intro) is decided here, around everything
 * the turn might do, because it is the customer's and the turn can end in several places.
 */
export async function answerAny(
  rawHistory: ChatMessage[], stored: AnySlots | null, channel: Channel = "web",
  cameFor?: Product, pageId?: string, welcome?: PageWelcome, lessons?: readonly Lesson[],
  /** the pictures ahead of a first quotation, as /admin/teach sets them for this Page; the built-in one when unset */
  intro?: readonly string[],
): Promise<AnyAnswer> {
  const history = rawHistory.map((m) => (m.role === "user" ? { ...m, content: withoutInvisible(m.content) } : m));
  const seen = Boolean((stored as WithIntro<AnySlots> | null)?.introSeen);
  const answer = await answerTurn(history, withoutIntro(stored), channel, cameFor, pageId, welcome, lessons);
  return withIntroPicture(answer, seen, channel, intro);
}

async function answerTurn(
  history: ChatMessage[], stored: AnySlots | null, channel: Channel = "web",
  /**
   * What the advertisement that sent this customer was selling, where one did.
   *
   * The weakest of the three signals on purpose, and last of them: what the customer says now
   * outranks what they clicked, and a subject they raise outranks it too. Someone who came
   * through a Life Protect advertisement and opens with "ค่าห้องเท่าไหร่" is asking about
   * health cover, whatever they pressed to get here.
   */
  cameFor?: Product,
  /**
   * The Page the message arrived on. The Expat Pages sell iHealthy Ultra to foreigners and
   * answer in English, so they go through their own door before any of the doors below.
   */
  pageId?: string,
  /**
   * How this Page greets, as the owner set it on /admin/welcome; undefined for the built-in
   * menu. Read by the caller, so nothing in here waits on the database.
   */
  welcome?: PageWelcome,
  /** the answers the owner taught word for word (/admin/teach), read by the caller like `welcome` */
  lessons?: readonly Lesson[],
): Promise<AnyAnswer> {
  const asked = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
  const lastSaid = [...history].reverse().find((m) => m.role === "assistant")?.content;

  /**
   * The PDF's memory is the conversation's, not any one plan's: it is taken off the slots
   * before a brain sees them and written back onto whatever the brain returns, so a brain that
   * rebuilds its slots from scratch cannot drop it, and none has to know it exists.
   */
  const memory = cleanPdfMemory((stored as WithPdf<AnySlots> | null)?.pdf);
  const slots = stored && "pdf" in stored ? withoutPdf(stored as WithPdf<AnySlots>) : stored;

  /**
   * A request for the file, or a no to the offer of one, answered before anything else — once
   * there is a quote to answer it with. Before that it goes the usual way below, which ends in
   * the quote that offers the file.
   *
   * Ahead of the form on purpose: the quote that offered the file also invited the customer to
   * apply, and a bare "เอาครับ" after the offer is about the file. And ahead of the brains, which
   * have nothing to add — the file is the last quote's, and the conversation is carried through
   * untouched. A message that only sounds like it (group cover, joining the team, the form's own
   * conversation) is turned away inside `pdfTurn` and reaches its own path here.
   */
  /**
   * The Expat Pages take the same PDF turn and the same offer, in the conversation's language,
   * and their own door for everything else (./ihealthy-en/door).
   */
  if (isExpatPage(pageId)) {
    /**
     * A US customer, before the PDF: the package is not theirs to have, so neither is the file
     * of a quote sent before they said so, and the memory of it is left behind.
     */
    const us = usTurn(history, slots);
    if (us.answer) return us.answer;
    const lang = expatLanguage(asked, us.slots);
    const asks = pdfTurn(asked, lastSaid, memory, channel, lang);
    if (asks) {
      return { ...asks.reply, slots: { ...(us.slots ?? { product: "ihealthy", intent: "other" }), pdf: asks.memory } as WithPdf<AnySlots> };
    }
    return withPdfOffer(await answerExpat(history, us.slots), memory, lang);
  }

  /** English everywhere else, once the customer asks for it, until they ask for Thai (./ihealthy-en/switch). */
  if (inEnglish(slots)) return answerInEnglish(history, slots, lastSaid, memory, channel);
  if (asksForEnglish(asked)) return toEnglish(asked, slots, memory);

  const turn = pdfTurn(asked, lastSaid, memory, channel);
  if (turn) {
    return { ...turn.reply, slots: { ...(slots ?? { product: "undecided" }), pdf: turn.memory } as WithPdf<AnySlots> };
  }

  /**
   * A question the owner taught an answer for, answered with that answer as it was written.
   *
   * After the PDF, whose "ขอไฟล์" is about the quote just sent, and ahead of everything else —
   * the greeting included, since a taught question is the opposite of a message that says
   * nothing. The conversation is carried through untouched, so a quotation in progress picks
   * up again at the next message.
   */
  const lesson = lessons?.length ? matchLesson(asked, lessons, pageId) : undefined;
  if (lesson) {
    const kept = slots ?? { product: "undecided" as const };
    return {
      messages: [{ text: writtenFor(channel, lesson.answer) }],
      slots: (memory ? { ...kept, pdf: memory } : kept) as AnySlots,
      taught: lesson.id,
    };
  }

  /**
   * A Page that sells one plan greets a first message that says nothing with that plan, rather
   * than with the choice of three (page-welcome.ts). Only the first: a conversation already
   * under way, or one an advertisement already placed, is not greeted again.
   */
  const plan = welcome?.mode === "one_plan" ? welcome.product : undefined;
  if (plan && !slots && !cameFor && opensWithNothing(asked)) {
    return { messages: [{ text: welcome!.text, opening: true }], slots: { product: "undecided" } };
  }
  const answer = await routeAny(history, slots, channel, cameFor ?? plan);
  return withPdfOffer(welcome?.mode === "menu" ? inPageWords(answer, welcome.text, !slots) : answer, memory);
}

/**
 * The menu in the words the Page wrote for it, wherever it is shown; its buttons are the
 * built-in ones, which the dispatcher reads back. On the first message of a conversation it
 * is the Page's opening, and goes out with the Page's pictures.
 */
function inPageWords(answer: AnyAnswer, text: string, first: boolean): AnyAnswer {
  if (!answer.messages.some((m) => m.menu)) return answer;
  return {
    ...answer,
    messages: answer.messages.map((m) => (m.menu ? { ...m, text, ...(first ? { opening: true } : {}) } : m)),
  };
}

/** The slots as a brain knows them; a session with no PDF memory is passed on as it is. */
function withoutPdf(stored: WithPdf<AnySlots>): AnySlots {
  const slots = { ...stored };
  delete slots.pdf;
  return slots;
}

/**
 * Characters a customer's keyboard puts between words that nobody sees: the zero-width space
 * LINE adds when Thai is typed or pasted, the joiners, the word joiner and the byte-order mark.
 * Every reader below matches on neighbours — "ญ42", "เพศหญิงอายุ53" — and one of these between
 * them made the message read as nothing, or as the wrong sex (LINE, 2026-10-07 and 10-09).
 */
/** What was said to this plan so far, with this message: the plan's own name said again keeps it. */
function heldFor(stored: AnySlots | null, kind: NonNullable<Undecided["asking"]>["kind"], asked: string): string {
  const asking = stored?.product === "undecided" ? stored.asking : undefined;
  return asking?.kind === kind ? `${asking.text}\n${asked}`.slice(-600) : asked;
}

/**
 * The slots after a plan with no brain answered: a conversation that was settled stays as it
 * was; otherwise the plan's question, if it asked one, is held for the next message.
 */
function stillAsking(
  stored: AnySlots | null, priced: boolean, kind: NonNullable<Undecided["asking"]>["kind"], text: string,
  plan?: { code?: string; label?: string },
): AnySlots {
  if (stored && stored.product !== "undecided") return stored;
  const kept: Undecided = { ...(stored ?? {}), product: "undecided", ...personIn(stored) };
  delete kept.asking;
  if (!priced) kept.asking = { kind, ...(plan?.code ? { code: plan.code, label: plan.label } : {}), text };
  return kept;
}

export function withoutInvisible(text: string): string {
  return text.replace(/[\u200b-\u200d\u2060\ufeff]/g, "");
}

/** "ล้างข้อมูล", "เริ่มใหม่": the customer wants the conversation emptied, whichever plan it was on. */
const START_OVER = /ล้าง\s*(?:ข้อมูล|ค่า)|เริ่ม(?:ต้น)?\s*ใหม่|รีเซ็ต|\breset\b/i;

/** Every turn that is not about the PDF: which plan, and which brain answers it. */
async function routeAny(
  history: ChatMessage[], stored: AnySlots | null, channel: Channel, cameFor: Product | undefined,
): Promise<AnyAnswer> {
  const asked = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
  // typed three times in a row to a bot that only repeated its last quotation (LINE, 2026-10-09)
  if (START_OVER.test(asked)) {
    return { ...askWhich("ล้างข้อมูลให้แล้วครับ 🙏 เริ่มใหม่ได้เลย"), slots: { product: "undecided" } };
  }
  const now = settled(stored);
  const named = productNamedIn(asked);

  /**
   * A company asking about cover for its staff, answered before anything else happens.
   *
   * First, and ahead of a settled conversation, because this is the one subject that is not a
   * change of plan but a change of product: an employer who has been pricing their own life
   * cover and then asks about the payroll is asking a question none of the four brains below
   * can take. Answering it early costs the conversation nothing — the slots are carried
   * through untouched, so the quotation they were building is still there on the next turn.
   *
   * Three fixed bubbles, no model. The owner's decision is that group cover is sold by a
   * person, so the chat's whole job here is the link and the handover — and the version that
   * asked a model to do that was watched leaving the link out with the instruction in front
   * of it. There is nothing here for a model to get wrong because there is no model.
   *
   * `aboutAGroup` is deliberately narrow — "กลุ่มโรค" and "กลุ่มอาการ" are not this — and
   * every case it does and does not catch is written down in `group-knowledge.test.ts`.
   */
  if (aboutAGroup(asked)) {
    return { ...handOverGroup(), slots: stored ?? { product: "undecided", ...personIn(stored) } };
  }

  /**
   * Someone who wants to become an agent, from a หาทีม post. First of all, for the reason the
   * group question above is early: it is not a plan question, and any brain would answer it
   * with a plan. Fixed words, no model; the slots ride through untouched.
   */
  const joining = recruitReply(asked, [...history].reverse().find((m) => m.role === "assistant")?.content);
  if (joining) return { ...joining, slots: stored ?? { product: "undecided", ...personIn(stored) } };

  /**
   * The pension plan, priced whatever conversation it interrupts.
   *
   * Ahead of a settled conversation, unlike the plans below, because most of the inbox is
   * settled on Life Protect by the advertisement that brought it — and "บำนาญ ชาย 40 เดือนละ
   * 10,000" read by the life brain is a life quote for a sum nobody asked about. The name is
   * distinctive enough to act on, and the conversation's slots ride through untouched.
   */
  if (pensionNamedIn(asked) && asksPensionPrice(asked)) {
    const said = heldFor(stored, "pension", asked);
    const priced = pricePension(said);
    return {
      // the price, and under it the yearly table as a picture
      messages: [{ text: writtenFor(channel, priced.text), ...(priced.cards?.[0] ? { card: priced.cards[0] } : {}) }],
      priced: priced.priced,
      ...(priced.guide?.length ? { guide: priced.guide } : {}),
      slots: stillAsking(stored, priced.priced, "pension", said),
    };
  }

  /**
   * CI 123, priced the same way and for the same reason as the pension plan above: its name is
   * distinctive, a settled Life Protect or legacy conversation would read "CI123 ทุน 1 ล้าน"
   * as its own sum, and nothing about the conversation it interrupts has to change.
   */
  if (ci123NamedIn(asked) && asksCi123Price(asked)) {
    const said = heldFor(stored, "ci123", asked);
    const priced = priceCi123(said);
    // "CI123 ชาย 35 ทุน 1 ล้าน บริษัทอะไร" is two questions, and the second is not left unanswered
    const company = asksAboutCompany(asked) ? [{ text: writtenFor(channel, aboutCompany(asked)) }] : [];
    return {
      messages: [
        { text: writtenFor(channel, priced.text), ...(priced.cards?.[0] ? { card: priced.cards[0] } : {}) },
        ...company,
      ],
      priced: priced.priced,
      ...(priced.guide?.length ? { guide: priced.guide } : {}),
      slots: stillAsking(stored, priced.priced, "ci123", said),
    };
  }

  /**
   * The cancer set, by the owner's rule: "ประกันมะเร็ง" or "แพ็กเกจมะเร็ง" is the set on /cancer,
   * priced here for the same reason CI 123 is — a settled Life Protect conversation would read
   * "ประกันมะเร็ง ทุน 1 ล้าน" as its own sum. The /cancer page's own chat message lands here.
   */
  if (cancerNamedIn(asked) && asksCancerPrice(asked)) {
    const said = heldFor(stored, "cancer", asked);
    const priced = priceCancer(said);
    const company = asksAboutCompany(asked) ? [{ text: writtenFor(channel, aboutCompany(asked)) }] : [];
    return {
      messages: [
        { text: writtenFor(channel, priced.text), ...(priced.cards?.[0] ? { card: priced.cards[0] } : {}) },
        ...company,
      ],
      priced: priced.priced,
      ...(priced.guide?.length ? { guide: priced.guide } : {}),
      slots: stillAsking(stored, priced.priced, "cancer", said),
    };
  }

  /**
   * The answer to a plan's own question. "ขอเบี้ยประกันบำนาญชายอายุ 41 ปี" was asked for the
   * monthly pension, the age it starts and how it is paid; "เดือนละ 10,000 บาทจ่ายจนถึงอายุ 60
   * ปี" named no plan, and was met with the menu of three other plans (chat review
   * 2026-11-30). Read together with what came before it, it prices the plan or asks for what
   * is still missing. A plan or a subject named instead is a change of mind and goes its own
   * way; PA keeps its own memory (`lastWasPa`).
   */
  const asking = stored?.product === "undecided" ? stored.asking : undefined;
  // a subject word is no way out: "จ่าย 6 ปี" sounds like Life Protect and answers the pension's question
  if (asking && !productNamedIn(asked) && !planNamedIn(asked) && !pickedFromMenu(asked)
      && !pensionNamedIn(asked) && !ci123NamedIn(asked) && !cancerNamedIn(asked) && !paNamedIn(asked)) {
    const text = `${asking.text}\n${asked}`.slice(-600);
    if (asking.kind === "plan" && asking.code && asking.label) {
      const priced = priceNamedPlan(text, asking.code, asking.label);
      return { ...pricedAnswer(priced, channel), slots: stillAsking(stored, priced.priced, "plan", text, asking) };
    }
    const priced = asking.kind === "pension" ? pricePension(text) : asking.kind === "ci123" ? priceCi123(text) : priceCancer(text);
    return {
      messages: [{ text: writtenFor(channel, priced.text), ...(priced.cards?.[0] ? { card: priced.cards[0] } : {}) }],
      priced: priced.priced,
      ...(priced.guide?.length ? { guide: priced.guide } : {}),
      slots: stillAsking(stored, priced.priced, asking.kind, text),
    };
  }

  /**
   * PA, the accident cover (owner, 2026-11-14, ก ก ก on mockup 1ax81iJFMjK7tG4dAX95sk), answered
   * without a model whatever conversation it interrupts, like the cancer set above. Named, or a
   * follow-up ("32 ปี ทุน 1 ล้าน") to a PA answer. A rules question about it goes straight to the
   * library, which carries the PA section, rather than to whichever brain owns "อุบัติเหตุ".
   * Wanting to apply is left to the form below.
   */
  const paLast = [...history].reverse().find((m) => m.role === "assistant")?.content;
  if ((paNamedIn(asked) || (lastWasPa(paLast) && continuesPa(asked))) && !wantsToBuy(asked, false)) {
    const earlier = history.filter((m) => m.role === "user").map((m) => m.content).slice(0, -1);
    const pa = pricePa(asked, earlier);
    const kept = stored ?? { product: "undecided" as const, ...personIn(stored) };
    if (pa) {
      return {
        messages: [{ text: writtenFor(channel, pa.text) }],
        priced: pa.priced,
        ...(pa.guide?.length ? { guide: pa.guide } : {}),
        slots: kept,
      };
    }
    const answer = await answerFromLibrary(history, asked, channel);
    if (answer) return { messages: [{ text: answer }], slots: kept, fromLibrary: true };
  }

  /**
   * iSmart, Life Treasure and Easy Protect, named inside a Protection Life conversation, are
   * still priced on their own path below — not as the plan the conversation is on.
   */
  const otherPlan = planNamedIn(asked);
  const namesAnotherPlan = now === "plb" && otherPlan !== undefined && otherPlan.code !== "PLB" && otherPlan.code !== "ISHIELD";
  if (!namesAnotherPlan && (now === "lifeprotect" || now === "ihealthy" || now === "legacy" || now === "ishield" || now === "plb")) {
    // "ประกันชีวิต", "เบี้ยทิ้ง" and "ออม" are words several plans answer to, and Protection Life
    // is a life policy that pays nothing back: only a plan's own name takes a PLB conversation off it
    const moveTo = now === "plb" && named && !namedExplicitly(named, asked) ? undefined : named;
    // the customer has named the other plan: only the person travels, because the sum, the
    // plan, the territory and any offer on the table all belong to the contract being left
    if (moveTo && moveTo !== now) return run(moveTo, history, personIn(stored), true, channel);
    return run(now, history, stored, false, channel);
  }

  /**
   * A plan with no brain, named outright and asked about money.
   *
   * It lives here rather than in the page that first needed it, because the answer must not
   * depend on which door the customer came through: the same question about a PLB premium
   * gets the same figure from the website and from the page's inbox, drawn on the same card.
   * Checked before the topic, since "PLB ทุน 1 ล้าน" reads as a life-insurance subject and
   * would otherwise be quoted as the plan that owns that subject.
   */
  const other = planNamedIn(asked);
  /**
   * iShield is in that list of names and is not brainless: it has a brain of its own, which
   * takes a monthly saving and answers with the cover it buys. Caught here, it was answered
   * with the brainless path's apology — "this chat can't, use the other page" — which was
   * the most common unanswered question on the website (16 in a fortnight), from a button
   * the page itself offered. Named, it goes to its brain below.
   */
  if (other && other.code !== "ISHIELD" && other.code !== "PLB" && asksAboutMoney(asked)) {
    const priced = priceNamedPlan(asked, other.code, other.label);
    return {
      ...pricedAnswer(priced, channel),
      // a plan without a brain carries no conversation: only its unanswered question is held
      slots: { product: "undecided", ...personIn(stored), ...(priced.priced ? {} : { asking: { kind: "plan" as const, ...other, text: asked } }) },
    };
  }

  // nothing settled yet: the name first, then the subject, then the advertisement they came through
  const product = named ?? productByTopic(asked) ?? cameFor;
  if (product) return run(product, history, personIn(stored), true, channel);

  // the customer has not said, so the customer is asked — and what they did say is kept,
  // all of it: everyone they named, not only whoever they named first
  const here = peopleIn(asked);
  const carriedPerson = personIn(stored);
  // an age with no sex beside it is still an age: it decides which doors can be opened at all
  const alone = here.length ? undefined : ageIn(asked);
  const undecided: Undecided = {
    product: "undecided",
    ...(here.length
      ? { age: here[0].age, sex: here[0].sex, ...(here.length > 1 ? { people: here } : {}) }
      : { ...carriedPerson, ...(alone !== undefined ? { age: alone } : {}) }),
  };
  /**
   * A question the dispatcher cannot place, but the library can answer.
   *
   * "HIC ซื้อคู่กับ MEB ได้ไหม" names no plan and is about no one plan's subject, so this used
   * to be met with "สวัสดีครับ สนใจแบบไหนครับ" — a question answered with a question, in an
   * inbox paid for by advertising. The rules of all five plans are in the library, so it is
   * asked before the customer is.
   *
   * Only for something actually asked. "สนใจประกันชีวิต" is a lead, not a question, and the
   * two buttons are the right answer to it — which is why they are still attached below.
   */
  /**
   * Someone asking to apply, who was never placed on a plan.
   *
   * Both halves of this were the four buttons until now. "สนใจสมัคร" is the words the bot
   * itself hands out and the title of the button under every follow-up, and typed by a
   * customer with no plan on their session it was read as nothing at all; "สนใจ", from a
   * customer the bot had just invited to apply, was read as no better. Neither is a question
   * about which plan they came for, and both are the message this whole campaign is for.
   *
   * The form does not need a plan — it asks for what the agency needs and a person reads it —
   * and it says the premium is a message away, which is the invitation the menu was trying
   * to make.
   */
  const lastSaid = [...history].reverse().find((m) => m.role === "assistant")?.content;

  /**
   * "2", from a customer looking at a numbered list.
   *
   * Read only where the list was actually put up. The same two characters mean nothing on
   * their own, and a conversation that never saw the menu should not have a stray digit
   * turned into a plan — so the history is asked whether the question was ever put, rather
   * than the digit being trusted on its own.
   *
   * Not just the turn before: the bot answers a second silence with a person and leaves the
   * buttons up, and a customer who scrolls back and types the number then has still chosen.
   */
  const putUp = history.some((m) => m.role === "assistant" && m.content.includes(ASKED_WHICH));
  const picked = putUp ? pickedFromMenu(asked) : undefined;
  if (picked) return run(picked, history, personIn(stored), true, channel);

  if (wantsToBuy(asked, false) || tookUpTheOffer(asked, lastSaid)) {
    const form = handOverForm(false);
    return {
      ...form,
      messages: form.messages.map((m) => ({ ...m, text: writtenFor(channel, m.text) })),
      slots: { ...undecided, formSent: true },
    };
  }

  // a question they asked on the way in is answered before the question they are asked back
  const lead = asksAboutCompany(asked) ? aboutCompany(asked) : undefined;

  /**
   * Checked after the company's own answer, which is free and is the better one: "ของอะไร"
   * asks which insurer, and the library would spend a model call arriving somewhere worse.
   */
  /**
   * No plan buttons under a library answer, and "ขอรายละเอียดเพิ่มเติม" after one stays on it.
   *
   * A customer asking how a stomach-ache admission is claimed was answered, then shown Life
   * Protect, มรดก and iShield under the answer; asking for more detail, they were greeted
   * "สวัสดี" and shown the menu again (owner, 2026-10-21: the bot sells too much). A question
   * about a rule is not a lead, and the follow-up to an answer is a request for more of it.
   */
  const followsAnswer = stored?.product === "undecided" && stored.answered === true && FOLLOW_UP.test(asked);
  if (!lead && (ASKS_SOMETHING.test(asked) || followsAnswer)) {
    const answer = await answerFromLibrary(history, asked, channel);
    if (answer) {
      return {
        messages: [{ text: answer }],
        slots: { ...undecided, answered: true as const }, fromLibrary: true,
      };
    }
  }

  /**
   * The same menu twice is a dead end.
   *
   * A man of sixty-eight gave his age, was shown four arrangements, wrote "ขอดูทั้ง2แบบ", and
   * was shown the same four again — two of which no company would have issued him. The age
   * narrows the list below; a second pass at the same list does not need narrowing, it needs
   * a person, and the agency is watching this inbox.
   */
  if (!lead && lastSaid?.includes(ASKED_WHICH)) {
    return { ...askWhichAgain(), slots: undecided };
  }

  return { ...askWhich(lead), slots: undecided };
}

/**
 * Hand the turn to one brain.
 *
 * `fresh` says the slots being passed are a person and not a conversation — a switch of plan,
 * or a first turn — so the brain starts over with an age and a sex rather than inheriting
 * fields that were about something else.
 */
async function run(
  product: Product, history: ChatMessage[], carried: AnySlots | Person | null, fresh: boolean,
  channel: Channel = "web",
): Promise<AnyAnswer> {
  if (product === "plb") {
    const asked = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
    const { libraryQuestion, ...answer } = answerPlb(asked, fresh ? startPlb(carried as Person) : (carried as PlbSlots), channel);
    // a question about the plan that the brain has no sentence for is the library's, as it was
    // before PLB had a brain; the conversation stays on PLB either way
    if (libraryQuestion) {
      const text = await answerFromLibrary(history, asked, channel);
      if (text) return { messages: [{ text }], ...(answer.replies ? { replies: answer.replies } : {}), slots: answer.slots, fromLibrary: true };
    }
    return answer;
  }
  if (product === "legacy" || product === "ishield") {
    /**
     * The one brain that is given the message rather than the conversation.
     *
     * It reads two things — a person and a sum — and both are said in the turn being answered.
     * Handing it the history would be handing it turns it has no use for, and a shape it would
     * then have to be kept in step with.
     */
    const asked = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
    if (product === "ishield") {
      const previous = fresh ? startIShield(carried as Person) : (carried as IShieldSlots);
      return { ...answerIShield(asked, previous, channel), introFor: true };
    }
    const previous = fresh ? startLegacy(carried as Person) : (carried as LegacySlots);
    return answerLegacy(asked, previous, channel);
  }
  if (product === "ihealthy") {
    const previous = fresh
      ? startHealth(carried as Person)
      : (carried as HealthSlots);
    const answer = await answerHealth(history, previous);
    return { ...answer, slots: answer.slots };
  }
  const previous = fresh ? startLife(carried as Person) : (carried as Routed);
  const answer = await answerQuestion(history, previous, channel);
  return { ...answer, slots: { ...answer.slots, product: "lifeprotect" }, introFor: true };
}

/**
 * A legacy conversation begun from whatever the last one knew about the person.
 *
 * The tier is left behind with everything else, because a sum chosen on another contract is
 * not a sum chosen on this one: "ทุน 1 ล้าน" on the life plan is what the family receives,
 * and a million of this arrangement is a different arrangement entirely.
 */
function startLegacy({ age, sex }: Person): LegacySlots | null {
  if (age === undefined && sex === undefined) return null;
  return { product: "legacy", ...(age !== undefined ? { age } : {}), ...(sex ? { sex } : {}) };
}

/**
 * The same for iShield, and the sum is left behind for the same reason as the tier.
 *
 * A million of this contract is not a million of either other one — it is a paying term, a
 * maturity and a list of illnesses besides — so a sum decided elsewhere decides nothing here.
 */
function startIShield({ age, sex }: Person): IShieldSlots | null {
  if (age === undefined && sex === undefined) return null;
  return { product: "ishield", ...(age !== undefined ? { age } : {}), ...(sex ? { sex } : {}) };
}

/** The same for Protection Life: the person comes across, the sum and the term do not. */
function startPlb({ age, sex }: Person): PlbSlots | null {
  if (age === undefined && sex === undefined) return null;
  return { product: "plb", ...(age !== undefined ? { age } : {}), ...(sex ? { sex } : {}) };
}

/** A health conversation begun from whatever the last one knew about the person. */
function startHealth({ age, sex }: Person): HealthSlots | null {
  // the group is left behind on purpose: the health contract is priced one person at a time
  if (age === undefined && sex === undefined) return null;
  return { product: "ihealthy", intent: "quote", ...(age !== undefined ? { age } : {}), ...(sex ? { sex } : {}) };
}

/** The same, the other way round. */
function startLife(person: Person): Routed | null {
  if (person.age === undefined && person.sex === undefined) return null;
  return { intent: "quote", product: "lifeprotect", ...person };
}
