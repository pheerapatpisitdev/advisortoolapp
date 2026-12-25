import { cardPath as planCardPath } from "@/lib/card-link";
import { initialFrom, queryFrom } from "@/lib/ihealthy-link";
import { chatCardPath, chatTableQuery } from "@/lib/ihealthy-short-link";
import { fullCardPath } from "@/lib/ihealthy-full-link";
import { iHealthyCard } from "@/lib/ihealthy-card";
import { iHealthyTable } from "@/lib/ihealthy-table";
import { withCustomerName } from "@/lib/customer-name";
import { CARD_GREY as GREY } from "@/lib/line/chat-looks";
import { NO_DAILY_CASH, NO_DAILY_CASH_SETUP } from "@/lib/daily-cash-said";
import type { LineMessage } from "@/lib/line/client";
import { PLAN_NAMES, type OrderProduct } from "@/lib/line/clip-order";
import { healthPlans, SAY, type QuoteDraft, type QuoteNeed } from "@/lib/line/premium-read";
import { C } from "@/lib/line/rich-menu-image";
import { LEGACY_BUNDLE } from "@/lib/assistant/legacy/answer";
import { EXTERNAL_BROWSER, planQueryFor, quotePdfPath } from "@/lib/quote-pdf/link";
import { PLAN_PAGES } from "@/lib/quote-pdf/pages";
import { setupQuery } from "@/lib/quote-video/ihealthy-setup";
import { iHealthyPlanCodes, type QuoteVideoFacts, type VideoInput } from "@/lib/quote-video/script";
import { siteUrl } from "@/lib/site-url";

/**
 * คิดเบี้ยในแชท LINE: what the bot says (owner, 2026-12-24). The answer is one card (owner chose ก คำตอบเดียว);
 * the pictures and the PDF are the ones the sales pages and the customers' bot already send. Pure.
 */

const NAVY = C.ground;
/** LINE's own green, as the clip order's card (clip-order.ts) */
const GREEN = "#06C755";
const baht = (n: number) => n.toLocaleString("en-US");

type Button = string | { label: string; text: string };
/** LINE cuts a label at twenty characters; the words it sends are whole */
export function withButtons(message: LineMessage, buttons: Button[]): LineMessage {
  return {
    ...message,
    quickReply: {
      items: buttons.slice(0, 13).map((b) => {
        const { label, text } = typeof b === "string" ? { label: b, text: b } : b;
        return { type: "action" as const, action: { type: "message" as const, label: Array.from(label).slice(0, 20).join(""), text } };
      }),
    },
  };
}
export const say = (text: string, buttons: Button[] = []): LineMessage =>
  buttons.length ? withButtons({ type: "text", text }, buttons) : { type: "text", text };

const SEX = { M: "ชาย", F: "หญิง" } as const;
export const personWords = (p: { sex?: "M" | "F"; age?: number }) =>
  [p.sex ? SEX[p.sex] : "", p.age !== undefined ? String(p.age) : ""].filter(Boolean).join(" ");
const budgetWords = (b: NonNullable<QuoteDraft["budget"]>) => `งบ${b.per === "month" ? "เดือนละ" : "ปีละ"} ${baht(b.baht)}`;
const planWords = (p: { no: number; name: string }) => `แผน ${p.no} ${p.name}`;

/* ── asking back ─────────────────────────────────────────────────────────────────────── */

/** the health question (owner, 2026-12-24): which plan, or all of them side by side — as many as this age can buy */
function healthQuestion(d: QuoteDraft): LineMessage {
  const plans = healthPlans(d.age);
  const all = plans.length > 1 ? [`เทียบทั้ง ${plans.length} แผน`] : [];
  return say(
    `เอาแผนสุขภาพแผนไหนครับ${all.length ? ` หรือให้เทียบทั้ง ${plans.length} แผน` : ""}\nบอกเป็นงบก็ได้ เช่น "งบ 3,000"`,
    [...all, ...plans.map(planWords)],
  );
}

export function quoteQuestion(need: QuoteNeed, d: QuoteDraft): LineMessage {
  switch (need) {
    case "product":
      return say(`${personWords(d) ? `${personWords(d)} ` : ""}คิดเบี้ยแบบไหนครับ`, [
        { label: "สุขภาพ", text: "สุขภาพ iHealthy" }, { label: "ชีวิต", text: "ชีวิต Life Protect" },
        { label: "โรคร้ายแรง", text: "โรคร้ายแรง iShield" }, { label: "มรดก", text: "มรดก" },
      ]);
    case "plan":
      return healthQuestion(d);
    case "person":
      return say(`ลูกค้าเพศอะไร อายุเท่าไหร่ครับ\nพิมพ์สั้น ๆ ได้เลย เช่น "หญิง 42"`);
    case "sex":
      return say(`ลูกค้าอายุ ${d.age} เพศอะไรครับ`, [`ชาย ${d.age}`, `หญิง ${d.age}`]);
    case "age":
      return say(`ลูกค้า${SEX[d.sex!]}อายุเท่าไหร่ครับ\nพิมพ์แค่ตัวเลขก็ได้ เช่น "42"`);
    case "sum":
      return say(`ทุนประกัน ${PLAN_NAMES[d.product!]} เท่าไหร่ครับ หรือบอกเป็นงบก็ได้`, ["5 แสน", "1 ล้าน", "2 ล้าน", "งบเดือนละ 2,000", "งบเดือนละ 3,000"]);
    case "tier":
      return say("อยากให้ครอบครัวได้รับกี่ล้านครับ หรือบอกเป็นงบก็ได้", ["1 ล้าน", "3 ล้าน", "5 ล้าน", "10 ล้าน", "งบเดือนละ 2,000"]);
  }
}

/* ── the answer: one card (ก) ─────────────────────────────────────────────────────────── */

export const line = (text: string, more: Record<string, unknown> = {}) => ({ type: "text", text, size: "sm", wrap: true, ...more });
export const pair = (label: string, value: string) => ({
  type: "box", layout: "horizontal", spacing: "md",
  contents: [
    { type: "text", text: label, size: "xs", flex: 5, wrap: true, color: GREY },
    { type: "text", text: value, size: "sm", flex: 5, wrap: true, align: "end", color: NAVY, weight: "bold" },
  ],
});
export const header = (text: string) => ({
  type: "box", layout: "vertical", backgroundColor: NAVY, paddingAll: "12px",
  contents: [{ type: "text", text, color: C.ink, weight: "bold", size: "sm" }],
});
export const press = (label: string, text: string, main = false) => ({
  type: "button", height: "sm", ...(main ? { style: "primary", color: GREEN } : { style: "link" }),
  action: { type: "message", label, text },
});
export const open = (label: string, uri: string) => ({ type: "button", height: "sm", style: "link", action: { type: "uri", label, uri } });

/** the premium the card is about: the instalment the budget was named in, else the month's; the year's where a month's is not sold or hidden */
export function mainPrice(facts: QuoteVideoFacts, budget?: QuoteDraft["budget"]): { per: string; amount: string } {
  const at = (label: string) => facts.prices.find((p) => p.label === label && /\d/.test(p.amount));
  const month = at("รายเดือน");
  const year = at("รายปี");
  if (budget?.per === "year" && year) return { per: "ปีละ", amount: year.amount };
  if (month) return { per: "เดือนละ", amount: month.amount };
  if (year) return { per: "ปีละ", amount: year.amount };
  const p = facts.prices.find((x) => x.main) ?? facts.prices[0];
  return { per: p.label, amount: p.amount };
}

/** the figures under the premium: at most four, each as the calculators' own facts state it */
export function answerRows(facts: QuoteVideoFacts, input: VideoInput): [string, string][] {
  const money = (amount: string) => (/บาท|ต่อ/.test(amount) ? amount : `${amount} บาท`);
  const main = mainPrice(facts);
  const other = facts.prices.find((p) => p.label === (main.per === "เดือนละ" ? "รายปี" : "รายเดือน") && /\d/.test(p.amount));
  const price: [string, string][] = other ? [[other.label === "รายปี" ? "หรือปีละ" : "หรือเดือนละ", `${other.amount} บาท`]] : [];
  if (facts.product === "IHEALTHY") {
    return [[facts.lead.label, money(facts.lead.amount)], ...facts.cover.slice(0, 1).map((c): [string, string] => [c.label, money(c.amount)]), ...price];
  }
  const sum: [string, string][] = "sumAssured" in input && input.sumAssured ? [["ทุนประกัน", `${baht(input.sumAssured)} บาท`]] : [];
  return [...sum, ...facts.cover.slice(0, 3).map((c): [string, string] => [c.label, money(c.amount)]), ...price];
}

/** what a premium is not: a first year's where it rises, and the company's to accept */
export function answerNotes(facts: QuoteVideoFacts, unwell: boolean): string[] {
  const notes: string[] = [];
  // said whenever it is not on the quote: taken off, or an age it is not sold at
  if (facts.product === "IHEALTHY" && facts.includes && !facts.includes.includes("ค่าชดเชยรายวัน")) notes.push(NO_DAILY_CASH);
  if (facts.product === "IHEALTHY") notes.push(facts.priceNotes.at(-1) ?? "");
  if (facts.product === "LEGACY") notes.push("เบี้ยปีแรก ส่วนโรคร้ายแรงปรับตามอายุในปีถัดไป");
  if (unwell) notes.push("มีโรคประจำตัว บริษัทเป็นผู้พิจารณา เบี้ยอาจต่างจากนี้");
  return notes.filter(Boolean);
}

export const answerTitle = (facts: QuoteVideoFacts): string => facts.planLine.replace(/^iShield · /, "");

export function answerCard(d: QuoteDraft, input: VideoInput, facts: QuoteVideoFacts, opts: { unwell?: boolean; others?: { sex: "M" | "F"; age: number }[] } = {}): LineMessage {
  const main = mainPrice(facts, d.budget);
  const title = answerTitle(facts);
  const who = `${d.customer ? `คุณ${d.customer} ` : ""}${personWords(d)}${d.budget ? ` · ${budgetWords(d.budget)}` : ""}`;
  const notes = answerNotes(facts, Boolean(opts.unwell));
  const card: LineMessage = {
    type: "flex",
    altText: `${title} ${personWords(d)} ${main.per} ${main.amount} บาท`,
    contents: {
      type: "bubble", size: "mega",
      header: header("คิดเบี้ยให้แล้ว"),
      body: {
        type: "box", layout: "vertical", spacing: "sm", paddingAll: "16px",
        contents: [
          line(who, { color: GREY, size: "xs" }),
          line(title, { weight: "bold", size: "md", color: NAVY }),
          {
            type: "box", layout: "baseline", spacing: "sm", margin: "md",
            contents: [
              { type: "text", text: main.per, size: "sm", color: GREY, flex: 0 },
              { type: "text", text: main.amount, size: "3xl", weight: "bold", color: NAVY, flex: 0 },
              { type: "text", text: "บาท", size: "sm", color: GREY, flex: 0 },
            ],
          },
          { type: "separator", margin: "md" },
          ...answerRows(facts, input).map(([a, b]) => pair(a, b)),
          ...notes.map((n) => line(n, { size: "xxs", color: GREY })),
        ],
      },
      footer: {
        type: "box", layout: "vertical", spacing: "sm", paddingAll: "12px", paddingTop: "0px",
        contents: [press(SAY.picture, SAY.picture, true), press(SAY.otherPlan, SAY.otherPlan), open("ปรับรายละเอียดบนเว็บ", pageOf(input))],
      },
    },
  };
  return withButtons(card, [
    ...(opts.others ?? []).map((p) => ({ label: `คิด ${personWords(p)}`, text: personWords(p) })),
    SAY.next,
  ]);
}

/* ── every health plan side by side ───────────────────────────────────────────────────── */

export interface PlanPrice { code: string; no: number; name: string; ceiling: string; month?: string; year?: string }

/** what each plan this age can buy costs, by the page's own card */
export function healthPrices(age: number, sex: "M" | "F", today: Date = new Date(), setup?: string): PlanPrice[] {
  const card = iHealthyCard(setupQuery({ age, sex, setup }), today);
  const codes = iHealthyPlanCodes();
  const cell = (label: string, i: number) => {
    const t = card.premiumRows.find((r) => r.label === label)?.cells[i]?.text;
    return t && /\d/.test(t) ? t : undefined;
  };
  return card.columns.flatMap((c, i) => {
    const year = cell("รายปี", i);
    const month = cell("รายเดือน", i);
    return c.sold && (year || month) ? [{ code: codes[i], no: i + 1, name: c.name, ceiling: c.ceiling, month, year }] : [];
  });
}

/** the arrangement every iHealthy link of this chat is of: the page's own defaults for this person */
const healthInitial = (v: { age: number; sex: "M" | "F"; plan?: string; setup?: string }) => {
  const table = iHealthyTable();
  return { table, v: initialFrom(table, Object.fromEntries(setupQuery(v))) };
};

/** เทียบทั้ง 6 แผน: the plans as a list to pick from, then the comparison picture the customers' bot sends, with every plan in it */
export function compareMessages(d: QuoteDraft & { age: number; sex: "M" | "F" }): LineMessage[] | string {
  const setup = d.noDailyCash ? NO_DAILY_CASH_SETUP : undefined;
  const plans = healthPrices(d.age, d.sex, new Date(), setup);
  if (!plans.length) return `iHealthy Ultra ยังคิดเบี้ยอายุ ${d.age} ไม่ได้ครับ ลองแบบอื่นได้เลย`;
  const monthly = plans.every((p) => p.month);
  const { table, v } = healthInitial({ age: d.age, sex: d.sex, plan: plans[0].code, setup });
  const all = healthPlans().length;
  const picture = siteUrl(`/api/ihealthy-card/table?${chatTableQuery(table, v)}&fit=phone&${new URLSearchParams({ plans: plans.map((p) => p.code).join(",") })}`);
  const list: LineMessage = {
    type: "flex",
    altText: `เบี้ยสุขภาพ ${personWords(d)} เทียบ ${plans.length} แผน`,
    contents: {
      type: "bubble", size: "mega",
      header: header(`เบี้ยสุขภาพ ${plans.length} แผน · ${personWords(d)}`),
      body: {
        type: "box", layout: "vertical", spacing: "none", paddingAll: "12px",
        contents: [
          { type: "box", layout: "horizontal", contents: [
            { type: "text", text: "แผน", size: "xxs", color: GREY, flex: 4 },
            { type: "text", text: "วงเงินต่อปี", size: "xxs", color: GREY, flex: 4, align: "end" },
            { type: "text", text: monthly ? "เดือนละ" : "ปีละ", size: "xxs", color: GREY, flex: 4, align: "end" },
          ] },
          ...plans.flatMap((p) => [
            { type: "separator", margin: "sm" },
            {
              type: "box", layout: "horizontal", paddingTop: "10px", paddingBottom: "4px", alignItems: "center",
              action: { type: "message", label: planWords(p).slice(0, 20), text: planWords(p) },
              contents: [
                { type: "text", text: p.name, size: "sm", weight: "bold", color: NAVY, flex: 4 },
                { type: "text", text: p.ceiling, size: "sm", flex: 4, align: "end" },
                { type: "text", text: (monthly ? p.month : p.year) ?? "-", size: "sm", weight: "bold", color: NAVY, flex: 4, align: "end" },
              ],
            },
          ]),
          line(`${plans.length < all ? `อายุนี้ซื้อได้ ${plans.length} จาก ${all} แผน · ` : ""}${setup ? `${NO_DAILY_CASH} · ` : ""}เบี้ยปีแรก ปีต่อไปคิดตามอายุ · แตะแผนเพื่อดูรายละเอียด`, { size: "xxs", color: GREY, margin: "md" }),
        ],
      },
      footer: {
        type: "box", layout: "vertical", paddingAll: "12px", paddingTop: "0px",
        contents: [open("ตารางเต็มทุกความคุ้มครอง", external(siteUrl(fullCardPath(table, v))))],
      },
    },
  };
  return [list, withButtons({ type: "image", originalContentUrl: picture, previewImageUrl: picture }, plans.map(planWords))];
}

/* ── the pictures, the PDF and the page ───────────────────────────────────────────────── */

export const external = (url: string) => {
  const u = new URL(url);
  u.searchParams.set(EXTERNAL_BROWSER, "1");
  return u.toString();
};

type Priced = Extract<VideoInput, { product?: "LIFEPROTECT" | "ISHIELD" | "IHEALTHY" | "LEGACY" }>;
const kindOf = (v: VideoInput): OrderProduct => (v.product ?? "LIFEPROTECT") as OrderProduct;

/** the quote's own picture and PDF, the ones the sales page of this plan sends */
export function quoteFiles(input: VideoInput, customer?: string): { picture: string; pdf?: string } {
  const v = input as Priced;
  const named = (path: string) => siteUrl(withCustomerName(path, customer));
  if (v.product === "IHEALTHY") {
    const h = healthInitial(v);
    return { picture: named(`${chatCardPath(h.table, h.v)}&fit=phone`), pdf: siteUrl(quotePdfPath({ kind: "ihealthy", query: queryFrom(h.table, h.v) })!) };
  }
  if (v.product === "LEGACY") {
    return { picture: named(planCardPath({ kind: "bundle", bundleCode: LEGACY_BUNDLE, tier: v.tier, age: v.age, sex: v.sex, mode: "annual" })) };
  }
  const plan = { kind: "plan" as const, planCode: kindOf(v), variant: v.variant, age: v.age, sex: v.sex, sumAssured: v.sumAssured };
  const pdf = quotePdfPath(plan);
  return { picture: named(planCardPath(plan)), ...(pdf ? { pdf: siteUrl(pdf) } : {}) };
}

/** the calculator page opened on this quote, in the phone's own browser */
export function pageOf(input: VideoInput): string {
  const v = input as Priced;
  if (v.product === "IHEALTHY") {
    const h = healthInitial(v);
    return external(siteUrl(`/ihealthy-ultra?${queryFrom(h.table, h.v)}`));
  }
  if (v.product === "LEGACY") return external(siteUrl("/legacy"));
  const page = v.product === "ISHIELD" ? PLAN_PAGES.ishield : PLAN_PAGES.lifeprotect;
  return external(siteUrl(`${page.path}?${planQueryFor({ age: v.age, sex: v.sex, sumAssured: v.sumAssured, variant: v.variant })}`));
}

/** the whole quote as the words that order its clip (clip-order.ts reads them, and asks before it makes one) */
export function clipWords(input: VideoInput, customer?: string): string {
  const v = input as Priced;
  // the person first: in "แผน 3 หญิง 35" the plan's number stands beside the sex and reads as an age
  const who = `${SEX[v.sex]} ${v.age}${customer ? ` คุณ${customer}` : ""}`;
  if (v.product === "IHEALTHY") return `คลิป iHealthy ${who} แผน ${iHealthyPlanCodes().indexOf(v.plan) + 1}${v.setup === NO_DAILY_CASH_SETUP ? " ไม่เอาค่าชดเชย" : ""}`;
  if (v.product === "LEGACY") return `คลิป มรดก ${who} ${v.tier} ล้าน`;
  const years = Number(/\d+/.exec(v.variant)?.[0]);
  return `คลิป ${PLAN_NAMES[kindOf(v)]} ${who} ทุน ${baht(v.sumAssured)} จ่าย ${years} ปี`;
}

/** ขอรูปใบเสนอ: the picture to forward, and under it the PDF, the prettier picture and the next customer */
export function pictureMessages(d: QuoteDraft, input: VideoInput, facts: QuoteVideoFacts): LineMessage[] {
  const files = quoteFiles(input, d.customer);
  const picture: LineMessage = { type: "image", originalContentUrl: files.picture, previewImageUrl: files.picture };
  const more: LineMessage = {
    type: "flex", altText: "ใบเสนอพร้อมส่งต่อให้ลูกค้า",
    contents: {
      type: "bubble", size: "kilo",
      body: { type: "box", layout: "vertical", paddingAll: "14px", contents: [
        line("กดค้างที่รูปเพื่อส่งต่อให้ลูกค้าได้เลย", { weight: "bold", color: NAVY }),
        line(`${answerTitle(facts)} · ${personWords(d)}`, { size: "xs", color: GREY }),
      ] },
      footer: { type: "box", layout: "vertical", spacing: "sm", paddingAll: "12px", paddingTop: "0px", contents: [
        ...(files.pdf ? [open("เปิดไฟล์ PDF", external(files.pdf))] : []),
        press(SAY.fancy, SAY.fancy), press("ทำคลิปจากใบเสนอนี้", clipWords(input, d.customer)),
      ] },
    },
  };
  return [picture, withButtons(more, [SAY.next, SAY.otherPlan])];
}
