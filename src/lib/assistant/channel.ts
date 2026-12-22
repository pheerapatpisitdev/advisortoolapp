import { siteOrigin, siteUrl } from "@/lib/site-url";
import { isCalcPath } from "@/lib/auth/calc-paths";
import { APPLICATION_FORM, FORM_NEXT } from "./common";

/**
 * Where the customer is standing when they ask.
 *
 * The answer is the same answer — the same rules, the same premium, the same card — but it is
 * not written the same way twice. The website renders markdown and can follow a path of its
 * own; a page's inbox renders nothing and has no idea what "/lifeprotect" would mean. Sharing
 * the wording between the two without saying which is which is how a customer who arrived
 * through an advertisement came to be shown "**iSmart 80/6**" and a link they could not press.
 */
export type Channel = "web" | "facebook" | "line";

/** `[คำ](/path)` and `**คำ**`, the two pieces of markdown this system actually writes. */
const LINK = /\[([^\]]+)\]\((\/[^)]*)\)/g;
const BOLD = /\*\*([^*]+)\*\*/g;

/**
 * One answer, written for an inbox that shows text and nothing else.
 *
 * A relative path becomes the whole address, because a customer reading it in Messenger has
 * no page to resolve it against — and it is given after the words rather than instead of
 * them, so the sentence still reads if the link is never pressed.
 */
export function forMessenger(text: string): string {
  return withoutCalcLinks(text)
    .replace(LINK, (_, label: string, path: string) => `${label} ${siteUrl(path)}`)
    .replace(BOLD, "$1")
    .replace(/^\s*-\s+/gm, "• ");
}

/**
 * The calculators are for members only since 2026-10-20 (owner chose ก: the bots stop sending
 * their links), so a customer in the inbox would only meet the sign-in page. A model may still
 * write one, from the knowledge or from habit: a markdown link keeps its words and loses the
 * address, and a bare address to one is dropped with the space before it.
 */
export function withoutCalcLinks(text: string): string {
  const ours = `(?:${escaped(siteOrigin())}|https?://(?:www\\.)?advisortool\\.app)`;
  const local = (href: string) => href.replace(new RegExp(`^${ours}`), "");
  return text
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (whole, label: string, href: string) => (isCalcPath(local(href)) ? label : whole))
    .replace(new RegExp(`[ \\t]*${ours}(/[^\\s)\\]]*)`, "g"), (whole, path: string) => (isCalcPath(path) ? "" : whole));
}

/**
 * The ways the inbox says a person will come, and what the website says instead.
 *
 * The inbox is read by the agency: "เดี๋ยวมีคนมาตอบในแชทนี้" is a promise somebody keeps. The
 * website's chat is read by nobody — it is not saved anywhere a person looks — so the same
 * sentence there is a promise nobody keeps, made to a customer who then waits. The one way a
 * visitor to the website reaches a person is the form, so that is what they are handed.
 *
 * Phrases rather than whole messages, because a model writes some of them (the health brain
 * is told to say an agent will answer "ในแชทนี้") and will not use the same words twice.
 */
const FORM_LINK = `[ฟอร์มนี้](${APPLICATION_FORM})`;
const PERSON_IN_THIS_CHAT: [RegExp, string][] = [
  [new RegExp(escaped(FORM_NEXT), "g"),
    "กรอกเสร็จแล้ว เดี๋ยวติดต่อกลับตามข้อมูลในฟอร์ม เพื่อดูแลขั้นตอนต่อให้ครับ"],
  [/แจ้งจำนวนพนักงานกับลักษณะธุรกิจไว้ในแชทนี้ได้เลย เดี๋ยวแอดมินเช็กให้แล้วติดต่อกลับไปครับ/g,
    `ถ้าอยากให้ติดต่อกลับ กรอก${FORM_LINK}ไว้ได้เลยครับ`],
  [/ติดต่อกลับในแชทนี้/g, "ติดต่อกลับตามข้อมูลที่กรอกไว้"],
  // the buying steps' QR code: there is no agent in the website's chat to send it
  [/เดี๋ยวแอดมินส่งให้ในแชทนี้/g, "เดี๋ยวส่งให้ตามข้อมูลที่กรอกไว้"],
  // "I'll check and get back to you here" — a promise only the inbox can keep
  [/(?:เดี๋ยว)?(?:แอดมิน|ผม|เรา)?(?:เช็ก|ดู)ให้(?:ก่อน)?(?:นะครับ)?\s*(?:แล้ว)?(?:จะ)?กลับมาตอบ(?:ให้)?ในแชทนี้/g,
    `กรอก${FORM_LINK}ไว้ เดี๋ยวติดต่อกลับไป`],
  [/(?:เดี๋ยว)?(?:แอดมิน)?(?:แล้ว)?(?:จะ)?กลับมาตอบ(?:ให้)?ในแชทนี้/g, `กรอก${FORM_LINK}ไว้ เดี๋ยวติดต่อกลับไป`],
  [/(?:เดี๋ยว)?(?:ตัวแทน|มีคน)(?:จะ)?มา(?:ตอบ|คุยต่อ)(?:ให้)?ในแชทนี้/g,
    `กรอก${FORM_LINK}ไว้ เดี๋ยวติดต่อกลับไป`],
];

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * One answer, written for the website's chat.
 *
 * Besides the promises above, the two addresses the inbox sends on a line of their own become
 * something to press: the form, named for what it is, and a page of this site, as a path so
 * it opens in the same tab. The page draws the rest of a bare address as a link itself.
 */
export function forTheWebsite(text: string): string {
  const own = new RegExp(`^${escaped(siteOrigin())}(/\\S*)$`, "gm");
  let out = text
    .replace(new RegExp(`^${escaped(APPLICATION_FORM)}$`, "gm"), `[📝 เปิดฟอร์มสมัคร](${APPLICATION_FORM})`)
    .replace(own, (_, path: string) => `[👉 เปิดหน้านี้](${path})`);
  for (const [said, instead] of PERSON_IN_THIS_CHAT) out = out.replace(said, instead);
  return out;
}

/** The same answer, written for whichever side asked for it. */
export function writtenFor(channel: Channel, text: string): string {
  // LINE draws no markdown either, and resolves no path of ours
  return channel === "web" ? text : forMessenger(text);
}

/**
 * What a model is told about where its words will land.
 *
 * Only for the inbox: on the website the markdown is rendered, and telling a model not to use
 * it there would make the answers plainer for no reason.
 */
export function formattingRule(channel: Channel): string {
  if (channel === "web") return "";
  return (channel === "line"
    ? "\n\nช่องทางนี้เป็นแชท LINE ซึ่งแสดงข้อความล้วน:"
    : "\n\nช่องทางนี้เป็นกล่องข้อความของเพจ ซึ่งแสดงข้อความล้วน:")
      + " ห้ามใช้มาร์กดาวน์ (ห้ามใช้ ** หรือ [ข้อความ](ลิงก์))"
      // the calculators are members-only since 2026-10-20 (owner): a customer cannot open them
      + " ห้ามส่งลิงก์หน้าคิดเบี้ยของเว็บ เพราะลูกค้าเปิดไม่ได้ (ใช้ได้เฉพาะสมาชิก)"
      + " ถ้าลูกค้าอยากเห็นตัวเลข ให้ถามอายุกับเพศเพื่อคิดเบี้ยให้ในแชทนี้"
      // no form in LINE (owner, 2026-12-08): the admin gets in touch instead (src/lib/line/no-form.ts)
      + (channel === "line"
        ? " ช่องทางนี้ไม่มีฟอร์มใบสมัคร ห้ามพูดถึงฟอร์มหรือลิงก์สมัคร ถ้าลูกค้าจะสมัคร ให้ชวนพิมพ์ว่า \"สนใจสมัคร\" แล้วแอดมินจะติดต่อกลับในแชทนี้"
        : "");
}
