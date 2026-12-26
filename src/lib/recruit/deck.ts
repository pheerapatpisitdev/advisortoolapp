import { cleanInput, DEFAULT_INPUT, type IncomeInput } from "./income";
import { nameOf, type Brief } from "./ticks";

/**
 * A presentation: nine pages, the same nine for everybody, and what one agent changed in them.
 *
 * The words are the ones the owner already uses to recruit (src/lib/content/recruit.ts, 2026-09-26): no
 * promise of income, nothing about who may apply beyond what the law asks. Only the pages with an income on
 * them read the figures, and what they say beside it cannot be edited.
 *
 * No candidate's full name is ever written down here: their list is UnitOS's (owner, 2026-12-25). A ticked
 * presentation (./ticks.ts) keeps a nickname and what was ticked, and is made of those instead of the nine pages.
 */

export type Audience = "zero" | "salary" | "business";

export const AUDIENCES: readonly { id: Audience; label: string; note: string; why: string[] }[] = [
  {
    id: "zero", label: "เริ่มจากศูนย์", note: "ไม่เคยขายประกันมาก่อน",
    why: ["เริ่มได้โดยไม่ต้องมีประสบการณ์ขายมาก่อน", "ทีมสอนตั้งแต่ความรู้แบบประกันจนถึงการดูแลลูกค้า", "เติบโตตามผลงานและฐานลูกค้าที่สร้างเอง"],
  },
  {
    id: "salary", label: "มนุษย์เงินเดือน", note: "มีงานประจำ อยากมีรายได้อีกทาง",
    why: ["เริ่มแบบงานเสริมได้ ควบคู่กับงานประจำ", "ใช้เวลาว่างหลังเลิกงานหรือวันหยุด", "รายได้มาจากค่าคอม จึงขึ้นกับผลงานของแต่ละคน"],
  },
  {
    id: "business", label: "เจ้าของกิจการ", note: "มีลูกค้าและคนรู้จักอยู่แล้ว",
    why: ["รู้จักคนเยอะอยู่แล้ว ทั้งลูกค้า คู่ค้า และพนักงาน", "ดูแลเรื่องประกันของคนรอบตัวได้ด้วยตัวเอง", "เป็นอีกช่องทางรายได้ที่ไม่ต้องลงทุนเปิดร้าน"],
  },
];

export type SlideId = "cover" | "day" | "why" | "income" | "yours" | "path" | "team" | "license" | "next";

interface SlideKind { id: SlideId; title: string; /** the lines an agent may rewrite; none on a page whose words are fixed */ points: string[] | null; money?: true }

/** in the order the blueprint puts them */
export const SLIDES: readonly SlideKind[] = [
  { id: "cover", title: "อาชีพที่โตไปกับคุณ", points: null },
  { id: "day", title: "หนึ่งวันของตัวแทน", points: ["ฟังว่าลูกค้ากังวลเรื่องอะไร", "ช่วยเลือกความคุ้มครองที่เหมาะ", "ช่วยเรื่องเอกสาร", "ดูแลตอนเคลม"] },
  { id: "why", title: "ทำไมคนเลือกอาชีพนี้", points: [] },
  { id: "income", title: "รายได้มาจากไหน", points: null, money: true },
  { id: "yours", title: "ลองคิดตัวเลขของคุณ", points: null, money: true },
  { id: "path", title: "เส้นทางเติบโต", points: null },
  { id: "team", title: "ทีมช่วยอะไรคุณตอนเริ่มต้น", points: ["สอนตั้งแต่ศูนย์", "มีพี่เลี้ยงดูแล", "มีเครื่องคิดเบี้ยและระบบช่วยทำคอนเทนต์ให้ใช้"] },
  { id: "license", title: "ใบอนุญาต และเรื่องที่ควรรู้ก่อนตัดสินใจ", points: null },
  { id: "next", title: "ก้าวต่อไป", points: ["ถามเรื่องที่ยังสงสัยให้ครบ", "เตรียมตัวอบรมและสอบใบอนุญาต", "เริ่มเรียนรู้งานกับทีม"] },
];

export const kindOf = (id: SlideId): SlideKind => SLIDES.find((s) => s.id === id)!;

export interface DeckSlide { id: SlideId; hidden?: true; title?: string; points?: string[] }

export interface Deck {
  id: string;
  name: string;
  audience: Audience;
  slides: DeckSlide[];
  income: IncomeInput;
  /** the figures' year it was last worked out with: another year's deck is worked out again before it is shown */
  year: number;
  updatedAt: string;
  /** what was ticked: with it the pages are ./ticks.ts's, and `slides` and `audience` are not looked at */
  brief?: Brief;
}

export const NAME_MAX = 40;
export const TITLE_MAX = 50;
export const POINT_MAX = 80;
export const POINTS_MAX = 5;

const line = (v: unknown, max: number) => (typeof v === "string" ? [...v.replace(/[\p{Cc}\s]+/gu, " ").trim()].slice(0, max).join("") : "");

export const isAudience = (v: unknown): v is Audience => AUDIENCES.some((a) => a.id === v);

/** what the page says before anybody edits it */
export function ownPoints(id: SlideId, audience: Audience): string[] | null {
  return id === "why" ? AUDIENCES.find((a) => a.id === audience)!.why : kindOf(id).points;
}

/** a page as it is shown: the agent's words where they wrote some, the template's where they did not */
export function shownSlide(slide: DeckSlide, audience: Audience): { id: SlideId; title: string; points: string[] } {
  return { id: slide.id, title: slide.title || kindOf(slide.id).title, points: slide.points ?? ownPoints(slide.id, audience) ?? [] };
}

/** the pages that go up on the screen, in the deck's own order */
export const visibleSlides = (deck: Pick<Deck, "slides">) => deck.slides.filter((s) => !s.hidden);

/** all nine, each once, in the order given; words kept only where the page's words may be edited */
export function cleanSlides(raw: unknown, audience: Audience): DeckSlide[] {
  const out: DeckSlide[] = [];
  for (const s of Array.isArray(raw) ? (raw as DeckSlide[]) : []) {
    const kind = SLIDES.find((k) => k.id === s?.id);
    if (!kind || out.some((o) => o.id === kind.id)) continue;
    const own = ownPoints(kind.id, audience);
    const title = kind.money || kind.id === "license" ? "" : line(s.title, TITLE_MAX);
    const points = own && Array.isArray(s.points) ? s.points.map((p) => line(p, POINT_MAX)).filter(Boolean).slice(0, POINTS_MAX) : null;
    out.push({
      id: kind.id,
      ...(s.hidden ? { hidden: true as const } : {}),
      ...(title && title !== kind.title ? { title } : {}),
      ...(points && points.length && points.join("\n") !== own!.join("\n") ? { points } : {}),
    });
  }
  for (const k of SLIDES) if (!out.some((o) => o.id === k.id)) out.push({ id: k.id });
  // a presentation with nothing in it cannot be opened: the first page comes back
  if (out.every((s) => s.hidden)) delete out[0].hidden;
  return out;
}

export type DeckDraft = Omit<Deck, "id" | "updatedAt">;

export function newDeck(audience: Audience, year: number, income: IncomeInput = DEFAULT_INPUT): DeckDraft {
  return { name: AUDIENCES.find((a) => a.id === audience)!.label, audience, slides: SLIDES.map((s) => ({ id: s.id })), income, year };
}

/** made from what was ticked; its income is the one the page with a goal on it is worked out from */
export function tickedDeck(brief: Brief, year: number, income: IncomeInput = DEFAULT_INPUT): DeckDraft {
  return { ...newDeck("zero", year, income), name: nameOf(brief), brief };
}

/** a change from the browser laid over the deck as it is kept */
export function applyPatch(deck: Deck, patch: Partial<Pick<Deck, "name" | "slides" | "income" | "year">>): DeckDraft {
  return {
    name: patch.name === undefined ? deck.name : line(patch.name, NAME_MAX) || deck.name,
    audience: deck.audience,
    slides: patch.slides === undefined ? deck.slides : cleanSlides(patch.slides, deck.audience),
    income: patch.income === undefined ? deck.income : cleanInput(patch.income),
    year: patch.year ?? deck.year,
    ...(deck.brief ? { brief: deck.brief } : {}),
  };
}
