import { viewerOfAgent } from "@/lib/auth/viewer";
import { clipCover, clipLength, clipPlay, HELP_CLIPS, type HelpClip } from "@/lib/help/clips";
import { CARD_GREY as GREY } from "@/lib/line/chat-looks";
import type { LineMessage } from "@/lib/line/client";
import { FETCH, productIn } from "@/lib/line/clip-order";
import { liffId, liffUrl } from "@/lib/line/liff";
import { header, line, open, pair, press, say, withButtons } from "@/lib/line/premium-cards";
import { answerPremiumChat } from "@/lib/line/premium-chat";
import { planKindIn } from "@/lib/line/premium-read";
import type { Assisted } from "@/lib/line/quote-store";
import { menuLink, PRESSED } from "@/lib/line/rich-menu";
import { C } from "@/lib/line/rich-menu-image";
import { answerAccount } from "@/lib/line/talk-account";
import { PA_CLASSES, PA_FAMILIES, paPremium } from "@/lib/pa-plans";
import { siteUrl } from "@/lib/site-url";
import { liveFor } from "@/lib/updates/store";
import { TOPUP_THB } from "@/lib/wallet/money";
import { priceBaht } from "@/lib/wallet/prices";
import { walletStatus } from "@/lib/wallet/store";

/**
 * What the menu under the chat answers (owner, 2026-12-25; mockup
 * https://claude.ai/artifact/UG9p4rEW7cL1E8m73owcKM). A press arrives as its words (rich-menu.ts PRESSED).
 * None of these answers asks an AI, so none costs the agent anything. ทำคลิป is not here: the clip chat
 * reads it as an order (clip-order.ts).
 */

const NAVY = C.ground;
const baht = (n: number) => n.toLocaleString("en-US");

type Box = Record<string, unknown>;
function card(title: string, altText: string, body: Box[], footer: Box[] = []): LineMessage {
  return {
    type: "flex", altText,
    contents: {
      type: "bubble", size: "mega", header: header(title),
      body: { type: "box", layout: "vertical", spacing: "sm", paddingAll: "16px", contents: body },
      ...(footer.length ? { footer: { type: "box", layout: "vertical", spacing: "sm", paddingAll: "12px", paddingTop: "0px", contents: footer } } : {}),
    },
  };
}
const small = (text: string) => line(text, { size: "xxs", color: GREY });
const strong = (text: string, more: Box = {}) => line(text, { weight: "bold", color: NAVY, ...more });

/* ── a LINE nobody has linked ─────────────────────────────────────────────────────────── */

/** the page inside LINE that asks for the six-digit code; the settings page where there is no such page yet */
function agentDoor(): string {
  const id = liffId();
  return id ? liffUrl(id) : menuLink("/studio/settings");
}

/** the only answer for a LINE not linked to an agent, whatever it writes: the account serves agents only */
export function verifyCard(): LineMessage {
  return card("ยืนยันว่าเป็นตัวแทนก่อนนะครับ", "ยืนยันว่าเป็นตัวแทนก่อนนะครับ", [
    line("ใช้รหัสตัวแทน 6 หลัก ยืนยันครั้งเดียว แล้วใช้เมนูนี้ได้ทุกปุ่ม"),
    small("เข้าระบบด้วย Google ให้เชื่อม LINE จากหน้าเว็บ"),
  ], [{ ...press("", "", true), action: { type: "uri", label: "ยืนยันรหัสตัวแทน", uri: agentDoor() } }]);
}

/* ── PA ───────────────────────────────────────────────────────────────────────────────── */

const PA_WORD = /(?<![a-z])pa(?![a-z])|อุบัติเหตุ/i;
const PA_CLASS = /(?:ขั้น|ชั้น)\s*(?:อาชีพ)?\s*(?:ที่)?\s*([1-4])(?!\d)/;
const classButton = (c: number) => ({ label: `ขั้น ${c}`, text: `PA ขั้นอาชีพ ${c}` });
/** what fits in one card of the seventeen plans: the first two of each family; the page has them all */
const PER_FAMILY = 2;
const sum = (n: number) => (n >= 1_000_000 ? `${n / 1_000_000} ล้าน` : `${n / 100_000} แสน`);

/** the class named in a message about PA; "ask" when it is about PA's premium and names none; null when it is neither */
export function paAsked(text: string): number | "ask" | null {
  if (text.length > 60 || /คลิป|วิดีโอ|วีดีโอ/.test(text)) return null;
  const said = PA_CLASS.exec(text);
  if (said && (PA_WORD.test(text) || said[0] === text)) return Number(said[1]);
  return PA_WORD.test(text) && /เบี้ย|ราคา|กี่บาท/.test(text) && !productIn(text) ? "ask" : null;
}

/** the premium hangs on the occupation class, which is never guessed: asked for first */
const paQuestion = () => say("ลูกค้าอยู่ขั้นอาชีพไหนครับ", PA_CLASSES.map(classButton));

export function paCard(cls: number): LineMessage {
  const others = PA_CLASSES.filter((c) => c !== cls).map(classButton);
  const families = PA_FAMILIES.map((f) => ({ ...f, plans: f.plans.filter((p) => paPremium(p, cls) !== null) })).filter((f) => f.plans.length);
  if (!families.length) return say(`ขั้นอาชีพ ${cls} ยังไม่มีแผน PA ที่รับครับ`, others);
  const ages = new Map<string, string[]>();
  for (const f of families) {
    const range = `อายุ ${f.ageMin}–${f.ageMax} ปี`;
    ages.set(range, [...(ages.get(range) ?? []), f.name.replace(/^PA /, "")]);
  }
  const notes = [...[...ages].map(([range, names]) => `${names.join(" และ ")} ${range}`), ...(families.some((f) => f.id === "max") ? ["Max ไม่มีค่ารักษาพยาบาล"] : [])];
  return withButtons(card(`เบี้ย PA · ขั้นอาชีพ ${cls}`, `เบี้ย PA ขั้นอาชีพ ${cls}`, [
    small("ทุนเสียชีวิตจากอุบัติเหตุ · ปีละ (บาท)"),
    ...families.flatMap((f) => f.plans.slice(0, PER_FAMILY).map((p) => pair(`${p.name} · ${sum(p.death)}`, baht(paPremium(p, cls)!)))),
    small(notes.join(" · ")),
  ], [open("ดูครบทุกแผนบนเว็บ", menuLink("/pa"))]), others);
}

/* ── the rest of the menu ─────────────────────────────────────────────────────────────── */

const CHAT_PLANS: [string, string][] = [
  ["Life Protect", PRESSED.life], ["iHealthy Ultra", PRESSED.health], ["iShield", PRESSED.ishield],
  ["มรดกเพื่อครอบครัว", PRESSED.legacy], ["PA อุบัติเหตุ", PRESSED.pa],
];

function plansCard(): LineMessage {
  return card("เลือกแบบประกัน", "เลือกแบบประกันที่จะคิดเบี้ย", [
    strong("คิดเบี้ยในแชตได้เลย"),
    ...CHAT_PLANS.flatMap(([name, text]) => [
      { type: "separator" },
      { type: "box", layout: "vertical", paddingTop: "8px", paddingBottom: "8px", action: { type: "message", label: name, text }, contents: [line(name)] },
    ]),
    small("แตะชื่อแบบเพื่อเริ่มคิดเบี้ย"),
  ], [open("แบบอื่น ๆ เปิดบนเว็บ", menuLink("/home"))]);
}

const storyCard = () => withButtons(card("คลิปเล่าเรื่อง", "คลิปเล่าเรื่อง ทำใน Studio", [
  line(`เลือกเรื่องและแบบภาพใน Studio เสร็จแล้วกลับมากด "${FETCH}" ในแชตนี้ได้`),
], [open("เริ่มทำใน Studio", menuLink("/studio/story-clip"))]), [FETCH, { label: "วิดีโอนำเสนอ", text: PRESSED.clip }]);

const askInvite = () => say(
  "ถามเรื่องแบบประกันได้เลยครับ คำตอบแรกฟรี ครั้งต่อไปหักจากกระเป๋าเงิน และจะบอกราคาก่อน",
  [{ label: "ระยะรอคอย iHealthy", text: "iHealthy มีระยะรอคอยกี่วัน" }, { label: "iShield คุ้มครองอะไร", text: "iShield คุ้มครองอะไรบ้าง" }],
);

/** the latest three of มีอะไรใหม่, the ones told to everybody */
async function newsCard(): Promise<LineMessage> {
  const rows = (await liveFor(false)).slice(0, 3);
  if (!rows.length) return say("ช่วงนี้ยังไม่มีอัปเดตใหม่ครับ");
  return card("อัปเดตล่าสุด", `อัปเดตล่าสุด: ${rows[0].title}`, rows.flatMap((r) => [
    strong(r.title, { margin: "md" }),
    ...(r.body.trim() ? [line(r.body.trim(), { size: "xs", color: GREY, maxLines: 3 })] : []),
  ]), [open("ดูทั้งหมด", menuLink("/whats-new"))]);
}

/** a button's own words for each clip, where its title is too long for one */
const HELP_LABELS: Record<string, string> = {
  topup: "เติมเงิน", tax: "คำนวณภาษี 2569", "share-text": "ข้อความส่งลูกค้า", shortcut: "เพิ่มทางลัด", "quote-video": "ทำวิดีโอนำเสนอ",
};
const helpQuestion = () => say("อยากดูเรื่องไหนครับ", HELP_CLIPS.map((c) => ({ label: HELP_LABELS[c.id] ?? c.title, text: c.title })));

function helpMessages(c: HelpClip): LineMessage[] {
  return [
    say(`${c.title}\n${c.about}\nวิดีโอ ${clipLength(c.seconds)} นาที กดเล่นในแชตได้เลยครับ`),
    withButtons({ type: "video", originalContentUrl: siteUrl(clipPlay(c.id)), previewImageUrl: siteUrl(clipCover(c.id)) }, [{ label: "ดูเรื่องอื่น", text: PRESSED.help }]),
  ];
}

/** the wallet as it stands and the way to the top-up page; a refusal is worded where the account's other answers are */
async function walletCard(agentId: string): Promise<LineMessage[]> {
  const viewer = await viewerOfAgent(agentId);
  const w = viewer && viewer.kind !== "demo" && viewer.kind !== "super" ? await walletStatus(agentId) : null;
  if (!w || w.frozen) return answerAccount(agentId, "wallet");
  const amounts = `${TOPUP_THB.slice(0, -1).join(", ")} หรือ ${TOPUP_THB.at(-1)}`;
  return [withButtons(card("กระเป๋าเงิน", `กระเป๋าเงินเหลือ ${priceBaht(w.satang)} บาท`, [
    small("ยอดคงเหลือ"),
    { type: "box", layout: "baseline", spacing: "sm", contents: [
      { type: "text", text: priceBaht(w.satang), size: "3xl", weight: "bold", color: NAVY, flex: 0 },
      { type: "text", text: "บาท", size: "sm", color: GREY, flex: 0 },
    ] },
    small(`เติมได้ ${amounts} บาท ด้วยพร้อมเพย์`),
  ], [open("ไปหน้าเติมเงิน", menuLink("/studio/wallet"))]), [HISTORY, PRICES])];
}
const HISTORY = "ดูรายการล่าสุด";
const PRICES = "ราคาทำคลิป";

const QUOTES: readonly string[] = [PRESSED.life, PRESSED.health, PRESSED.ishield, PRESSED.legacy];
const WHOLE: readonly string[] = [...Object.values(PRESSED), HISTORY, PRICES, ...HELP_CLIPS.map((c) => c.title), ...PA_CLASSES.map((c) => classButton(c).text)];

/** words that came from a button, whole as they stand: answered at once, with no wait for a next message */
export const isPressed = (text: string): boolean => WHOLE.includes(text);

/** The answer to a button of the menu or of these cards, or null: the message is the assistant's to answer. */
export async function answerMenu(text: string, lineUserId: string, who: Assisted): Promise<LineMessage[] | null> {
  // the rules alone read these: a press must not cost an AI reading, or be read with the last customer in mind
  if (QUOTES.includes(text)) return answerPremiumChat(text, lineUserId, who);
  switch (text) {
    case PRESSED.plans: return [plansCard()];
    case PRESSED.story: return [storyCard()];
    case PRESSED.ask: return [askInvite()];
    case PRESSED.news: return [await newsCard()];
    case PRESSED.help: return [helpQuestion()];
    case PRESSED.topUp: return walletCard(who.agentId);
    case HISTORY: return answerAccount(who.agentId, "history");
    case PRICES: return answerAccount(who.agentId, "prices");
  }
  const clip = HELP_CLIPS.find((c) => c.title === text);
  if (clip) return helpMessages(clip);
  const pa = paAsked(text);
  return pa === null ? null : [pa === "ask" ? paQuestion() : paCard(pa)];
}

/** what an agent hears when nothing in the chat could answer: never the customers' bot */
export function notInChat(asked: string): LineMessage[] {
  if (planKindIn(asked) === "other") return [say("แบบนี้ยังคิดเบี้ยในแชตไม่ได้ครับ เลือกแบบด้านล่าง หรือเปิดบนเว็บได้เลย"), plansCard()];
  return [say("เรื่องนี้ยังตอบในแชตไม่ได้ครับ ลองพิมพ์อีกแบบ หรือเลือกจากปุ่มด้านล่าง", [PRESSED.plans, PRESSED.ask, PRESSED.help])];
}
