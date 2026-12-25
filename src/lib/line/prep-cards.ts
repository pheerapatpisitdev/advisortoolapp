import { CARD_GREY as GREY } from "@/lib/line/chat-looks";
import type { LineMessage } from "@/lib/line/client";
import { external, header, line, open, pair, personWords, press, quoteFiles, say, withButtons } from "@/lib/line/premium-cards";
import { bahtWords, has, nextYears, optionName, perWords, pieceName, pieceRows, rises, shortName, type Budget, type Focus, type Option, type Piece } from "@/lib/line/prep-plan";
import { CLIP_BUTTON, PREP_SAY } from "@/lib/line/prep-read";
import type { PrepJob, PrepNeed } from "@/lib/line/prep-store";
import { C } from "@/lib/line/rich-menu-image";

/** เตรียมนัดในแชท LINE: what the bot says, as on the mockup the owner approved (2026-12-25). Pure. */

const NAVY = C.ground;
export const callName = (j: Pick<PrepJob, "customer">): string => (j.customer ? `คุณ${j.customer}` : "ลูกค้า");
export const budgetWords = (b: Budget): string => `งบ${perWords(b.per)} ${bahtWords(b.baht)}`;
const unit = (b: Budget) => (b.per === "year" ? "บาทต่อปี" : "บาทต่อเดือน");
const FOCUS: Record<Focus, string> = { health: "เน้นสุขภาพ", family: "เน้นครอบครัว", illness: "เน้นโรคร้ายแรง" };
const UNWELL = "มีเรื่องสุขภาพ บริษัทเป็นผู้พิจารณา เบี้ยอาจต่างจากนี้";

/* ── asking ─────────────────────────────────────────────────────────────────────────── */

export function prepQuestion(need: PrepNeed, j: PrepJob): LineMessage {
  const who = callName(j);
  switch (need) {
    case "person": return say(`ได้ครับ ${who}เพศอะไร อายุเท่าไหร่ครับ\nพิมพ์สั้น ๆ ได้เลย เช่น "หญิง 42"`);
    case "sex": return say(`ได้ครับ ${who} อายุ ${j.age} เพศอะไรครับ`, [`ชาย ${j.age}`, `หญิง ${j.age}`]);
    case "age": return say(`ได้ครับ ${who}อายุเท่าไหร่ครับ\nพิมพ์แค่ตัวเลขก็ได้ เช่น "42"`);
    case "budget": return say(`ได้ครับ ${who}มีงบประมาณเท่าไหร่ครับ\nบอกเป็นต่อปีหรือต่อเดือนก็ได้`, ["เดือนละ 2,000", "เดือนละ 3,000", "ปีละ 30,000", "ปีละ 50,000"]);
    case "per": return say(`ได้ครับ ขอเช็กอย่างเดียว งบ ${bahtWords(j.bare ?? 0)} นี่ต่อปีใช่ไหมครับ`, [PREP_SAY.year, PREP_SAY.month]);
  }
}

/** a budget that buys nothing: what the least costs, and where to go from there */
export function tooLittle(j: PrepJob, least: Option | null): LineMessage {
  const b = j.budget!;
  if (!least) return say(`อายุ ${j.age} ผมยังคิดแบบให้ในแชทไม่ได้ครับ ลองเช็กอายุอีกครั้ง หรือดูแบบอื่นบนเว็บได้เลย`);
  const step = b.per === "year" ? 1_000 : 100;
  const enough = Math.ceil(least.total / step) * step;
  return say(
    `${budgetWords(b)} ยังไม่พอสำหรับแบบที่ผมคิดให้ได้ครับ เริ่มต้นที่ ${pieceName(least.pieces[0])} ${perWords(b.per)} ${bahtWords(least.total)}\nปรับงบแล้วผมจัดให้ใหม่ได้เลย`,
    [`${perWords(b.per)} ${bahtWords(enough)}`, PREP_SAY.end],
  );
}

/** ลดงบลง: how far, in round figures */
export function lessQuestion(j: PrepJob): LineMessage {
  const b = j.budget!;
  const step = b.per === "year" ? 1_000 : 100;
  const to = [...new Set([0.8, 0.6].map((x) => Math.round((b.baht * x) / step) * step))].filter((n) => n > 0 && n < b.baht);
  return say(`ตอนนี้${budgetWords(b)} อยากให้เหลือเท่าไหร่ครับ`, to.map((n) => `งบ${perWords(b.per)} ${bahtWords(n)}`));
}

/* ── the arrangements ───────────────────────────────────────────────────────────────── */

const tag = (text: string) => ({
  type: "box", layout: "horizontal", contents: [
    { type: "box", layout: "vertical", backgroundColor: NAVY, cornerRadius: "4px", paddingStart: "8px", paddingEnd: "8px", paddingTop: "3px", paddingBottom: "3px", flex: 0,
      contents: [{ type: "text", text, size: "xxs", color: C.ink, weight: "bold" }] },
    { type: "filler" },
  ],
});
const total = (o: Option, b: Budget) => ({
  type: "box", layout: "baseline", spacing: "sm",
  contents: [
    { type: "text", text: bahtWords(o.total), size: "xxl", weight: "bold", color: NAVY, flex: 0 },
    { type: "text", text: unit(b), size: "sm", color: GREY, flex: 0 },
  ],
});
const rule = { type: "separator", margin: "md" };
const bubble = (title: string, altText: string, body: unknown[], footer: unknown[]): LineMessage => ({
  type: "flex", altText: Array.from(altText).slice(0, 380).join(""),
  contents: {
    type: "bubble", size: "mega", header: header(title),
    body: { type: "box", layout: "vertical", spacing: "sm", paddingAll: "16px", contents: body },
    footer: { type: "box", layout: "vertical", spacing: "sm", paddingAll: "12px", paddingTop: "0px", contents: footer },
  },
});

/** why the first is first, where the AI's own sentence did not pass */
export function plainWhy(j: PrepJob, lead: Option): string {
  const first = "เลือกแบบแรกขึ้นก่อน เพราะ";
  if (j.focus) return `${first}ตรงกับที่${callName(j)}ห่วงที่สุด`;
  if (lead.pieces.length > 1 && !j.hasHealth) return `${first}ยังไม่รู้ว่ามีประกันอะไรอยู่แล้ว แบบนี้ครอบคลุมทั้งค่ารักษาและครอบครัว`;
  return `${first}ใช้งบได้เต็มที่ที่สุดจากแบบที่มี`;
}

const FIRST_YEAR = "เป็นเบี้ยปีแรก ปีต่อไปปรับตามอายุ";

/** "เตรียมนัดคุณสมชายให้แล้ว": up to three arrangements, the first in full */
export function readyCard(j: PrepJob, options: Option[], why: string, opts: { unwell?: boolean } = {}): LineMessage {
  const b = j.budget!;
  const [lead, ...rest] = options;
  const pdf = lead.pieces.map((p) => ({ p, url: quoteFiles(p.input, j.customer).pdf })).find((x) => x.url);
  const body = [
    line(`${personWords(j)} · ${budgetWords(b)} · ได้ ${options.length} ทางเลือก`, { color: GREY, size: "xs" }),
    tag("เริ่มคุยจากแบบนี้"),
    line(`1. ${optionName(lead)}`, { weight: "bold", size: "md", color: NAVY }),
    total(lead, b),
    ...(lead.pieces.length > 1 ? lead.pieces.map((p) => pair(pieceName(p), bahtWords(p.price))) : []),
    ...lead.pieces.flatMap((p) => pieceRows(p).slice(0, lead.pieces.length > 1 && p.pick.product === "IHEALTHY" ? 1 : 2)).map(([a, v]) => pair(a, v)),
    ...rest.flatMap((o, i) => [
      rule,
      line(`${i + 2}. ${optionName(o)}`, { weight: "bold", color: NAVY }),
      pair(b.per === "year" ? "เบี้ยต่อปี" : "เบี้ยต่อเดือน", bahtWords(o.total)),
      ...o.pieces.flatMap((p) => (o.pieces.length > 1 ? pieceRows(p).slice(0, 1) : p.pick.product === "LEGACY" ? pieceRows(p, true).slice(0, 1) : pieceRows(p).slice(0, 2))).map(([a, v]) => pair(a, v)),
    ]),
    rule,
    line([why, ...(options.some(rises) ? [FIRST_YEAR] : [])].join(" "), { size: "xs", color: GREY }),
    ...(opts.unwell ? [line(UNWELL, { size: "xs", color: GREY })] : []),
  ];
  return bubble(`เตรียมนัด${callName(j)}ให้แล้ว`, `เตรียมนัด${callName(j)}ให้แล้ว · ${options.map((o) => `${optionName(o)} ${bahtWords(o.total)}`).join(" · ")}`, body, [
    press("ใช้แบบ 1", "ใช้แบบ 1", true),
    ...rest.map((_, i) => press(`ดูใบเสนอแบบ ${i + 2}`, `ดูใบเสนอแบบ ${i + 2}`)),
    ...(pdf ? [open(pdf.p.pick.product === "IHEALTHY" ? "เปิด PDF ใบสุขภาพ" : `เปิด PDF ${shortName(pdf.p)}`, external(pdf.url!))] : []),
  ]);
}

/** what one arrangement has over the other, by its own figures */
function strongPoint(o: Option, other: Option | undefined): string {
  if (o.pieces.length > 1) return "ได้ทั้งสองทาง";
  const p = o.pieces[0];
  const q = other?.pieces.length === 1 ? other.pieces[0] : undefined;
  if (q && p.pick.product !== "IHEALTHY" && q.pick.product !== "IHEALTHY" && p.facts.lead.baht > q.facts.lead.baht) return "วงเงินสูงกว่า";
  if (nextYears(p.pick.product) === "เท่าเดิม") return "เบี้ยคงที่";
  if (q && q.pick.product === p.pick.product) return p.price < q.price ? "เบี้ยเบากว่า" : "วงเงินสูงกว่า";
  return p.pick.product === "IHEALTHY" ? "ดูแลค่ารักษา" : "เงินก้อนให้ครอบครัว";
}

/** what the "ใช้" button of an arrangement says, and sends */
export const useWords = (o: Option): string => (o.pieces.length > 1 ? `ใช้${optionName(o)}` : `ใช้${o.pieces[0].pick.product === "LEGACY" ? "" : " "}${shortName(o.pieces[0])}`);

/** "จัดใหม่ให้แล้ว": two arrangements set against each other, every figure of both */
export function againCard(j: PrepJob, options: Option[], opts: { unwell?: boolean } = {}): LineMessage {
  const b = j.budget!;
  const about = j.focus ? FOCUS[j.focus] : budgetWords(b);
  const body = [
    line(`${j.customer ? `${callName(j)} ` : ""}${personWords(j)} · ${budgetWords(b)}`, { color: GREY, size: "xs" }),
    ...options.flatMap((o, i) => [
      ...(i ? [rule] : []),
      ...(options.length > 1 ? [tag(strongPoint(o, options[1 - i]))] : []),
      line(o.pieces.map(pieceName).join(" + "), { weight: "bold", size: "md", color: NAVY }),
      total(o, b),
      ...(o.pieces.length > 1 ? o.pieces.map((p) => pair(pieceName(p), bahtWords(p.price))) : []),
      ...o.pieces.flatMap((p) => pieceRows(p, o.pieces.length === 1)).map(([a, v]) => pair(a, v)),
      ...(o.pieces.length === 1 ? [pair("เบี้ยปีต่อไป", nextYears(o.pieces[0].pick.product))] : rises(o) ? [line(FIRST_YEAR, { size: "xs", color: GREY })] : []),
    ]),
    ...(opts.unwell ? [rule, line(UNWELL, { size: "xs", color: GREY })] : []),
  ];
  return bubble(`จัดใหม่ให้แล้ว · ${about}`, `จัดใหม่ให้แล้ว · ${about} · ${options.map((o) => `${o.pieces.map(shortName).join(" + ")} ${bahtWords(o.total)}`).join(" · ")}`, body,
    options.map((o, i) => press(useWords(o), useWords(o), i === 0)));
}

export const picturesOf = (pieces: Piece[], customer?: string): LineMessage[] => pieces.map((p) => {
  const { picture } = quoteFiles(p.input, customer);
  return { type: "image" as const, originalContentUrl: picture, previewImageUrl: picture };
});

/* ── the words around them ──────────────────────────────────────────────────────────── */

/** the message to the customer, where the AI's own did not pass; `ka`: the agent types ค่ะ */
export function plainDraft(j: PrepJob, when: string | undefined, ka: boolean): string {
  const [end, na, me] = ka ? ["ค่ะ", "นะคะ", ""] : ["ครับ", "นะครับ", "ผม"];
  return `สวัสดี${end}${j.customer ? `คุณ${j.customer}` : ""} ${when ? `${when}เจอกันตามนัด` : "แล้วเจอกันตามนัด"}${na} ${me}เตรียมทางเลือกไว้ให้ดู อยู่ในงบที่คุยกัน${end}`
    + (j.hasHealth === false ? "" : `\nถ้ามีกรมธรรม์เดิมอยู่ รบกวนถ่ายรูปหน้าแรกมาด้วย จะได้ดูให้ว่ามีอะไรครบแล้วบ้าง${end}`);
}

/** the draft with a button that copies it (LINE's clipboard action) */
export const draftCard = (draft: string, title = "ร่างข้อความยืนยันนัด"): LineMessage => ({
  type: "flex", altText: title,
  contents: {
    type: "bubble", size: "mega", header: header(title),
    body: { type: "box", layout: "vertical", paddingAll: "16px", contents: [line(draft)] },
    footer: { type: "box", layout: "vertical", paddingAll: "12px", paddingTop: "0px", contents: [
      { type: "button", height: "sm", style: "link", action: { type: "clipboard", label: "คัดลอกข้อความ", clipboardText: draft } },
    ] },
  },
});

/** three things worth asking, leaving out what the agent has told already */
export function askList(j: PrepJob, unwell: boolean): string[] {
  const who = callName(j);
  return [
    ...(j.hasHealth === undefined ? ["มีประกันสุขภาพหรือประกันกลุ่มอยู่ไหม"] : j.hasHealth ? ["ประกันที่มีอยู่ ออกจากงานแล้วยังใช้ได้ไหม"] : []),
    ...(j.asksDone?.includes("family") ? [] : [`ใครพึ่งรายได้ของ${who}บ้าง`]),
    ...(unwell ? ["เรื่องสุขภาพที่บอกมา เป็นมานานแค่ไหน รักษาอยู่ที่ไหน"] : ["มีโรคประจำตัวหรือกินยาอะไรอยู่ไหม"]),
    ...(j.focus ? [] : ["ถ้าเลือกได้เรื่องเดียว ห่วงเรื่องไหนที่สุด"]),
    "อยากจ่ายเบี้ยไปถึงอายุเท่าไร",
    "เคยดูแบบของที่อื่นไว้บ้างไหม",
  ].slice(0, 3);
}

export const afterFirst = (j: PrepJob, unwell: boolean, when?: string): LineMessage => withButtons(
  { type: "text", text: `3 เรื่องที่ควรถาม${when === "พรุ่งนี้" ? "พรุ่งนี้" : "วันนัด"}ครับ\n${askList(j, unwell).map((q, i) => `${i + 1}. ${q}`).join("\n")}\n\nได้คำตอบแล้วพิมพ์บอกผม เดี๋ยวจัดใหม่ให้` },
  [PREP_SAY.less, PREP_SAY.health, PREP_SAY.family, CLIP_BUTTON],
);

/** the one question that settles which of the two it is */
export function decider(j: PrepJob, options: Option[]): string {
  const ask = `ลองถาม${callName(j)}ว่า `;
  const [a, b] = options;
  const both = (x: "IHEALTHY" | "LEGACY" | "LIFEPROTECT" | "ISHIELD", y: typeof x) => a && b && a.pieces.length === 1 && b.pieces.length === 1 && ((has(a, x) && has(b, y)) || (has(a, y) && has(b, x)));
  if (!b) return "ลองดูก่อนครับ ถ้าอยากปรับตรงไหนพิมพ์บอกได้เลย";
  if (both("LEGACY", "LIFEPROTECT")) return `${ask}อยากได้วงเงินสูงช่วงลูกยังเล็ก หรืออยากได้เบี้ยคงที่และจ่ายจบครับ`.replace("ช่วงลูกยังเล็ก", j.asksDone?.includes("family") ? "ช่วงลูกยังเล็ก" : "ช่วงที่ยังทำงาน");
  if (both("IHEALTHY", "IHEALTHY")) return `${ask}อยากได้วงเงินกับค่าห้องสูงกว่า หรืออยากให้เบี้ยเบากว่าครับ`;
  if (a.pieces.length !== b.pieces.length) return `${ask}อยากดูแลทั้งสองเรื่องพร้อมกัน หรือทุ่มไปเรื่องเดียวก่อนครับ`;
  if (has(a, "ISHIELD") || has(b, "ISHIELD")) return `${ask}ห่วงตอนตัวเองเจ็บป่วยมากกว่า หรือห่วงคนข้างหลังมากกว่าครับ`;
  return `${ask}ระหว่างค่ารักษากับเงินให้ครอบครัว ห่วงเรื่องไหนมากกว่าครับ`;
}
export const afterAgain = (j: PrepJob, options: Option[]): LineMessage => say(decider(j, options), [CLIP_BUTTON, PREP_SAY.pdf, PREP_SAY.redraft]);

export function pdfCard(files: { name: string; url: string }[], none: string[]): LineMessage {
  if (!files.length) return say(`${none.join(" และ ")} ยังไม่มีไฟล์ PDF ครับ กดค้างที่รูปใบเสนอแล้วส่งต่อแทนได้เลย`, [CLIP_BUTTON, PREP_SAY.redraft]);
  return withButtons({
    type: "flex", altText: "ไฟล์ PDF ใบเสนอ",
    contents: {
      type: "bubble", size: "kilo",
      body: { type: "box", layout: "vertical", spacing: "sm", paddingAll: "14px", contents: [
        line("ไฟล์ PDF ใบเสนอ", { weight: "bold", color: NAVY }),
        ...(none.length ? [line(`${none.join(" และ ")} ยังไม่มีไฟล์ PDF ใช้รูปใบเสนอแทนได้`, { size: "xs", color: GREY })] : []),
      ] },
      footer: { type: "box", layout: "vertical", spacing: "sm", paddingAll: "12px", paddingTop: "0px", contents: files.map((f) => open(`เปิด ${f.name}`, external(f.url))) },
    },
  }, [CLIP_BUTTON, PREP_SAY.redraft]);
}

/* ── an illness ─────────────────────────────────────────────────────────────────────── */

const ILL: [RegExp, string][] = [
  [/เบาหวาน|น้ำตาล/, "ผลน้ำตาลครั้งล่าสุดเท่าไร"],
  [/ความดัน/, "ค่าความดันครั้งล่าสุดเท่าไร"],
  [/ไขมัน|คอเลสเตอรอล/, "ผลไขมันครั้งล่าสุดเท่าไร"],
];
/** the company decides, and what it will want to know; never a yes or a no */
export function illnessReply(text: string, j: PrepJob): LineMessage {
  const own = ILL.filter(([re]) => re.test(text)).map(([, q]) => q);
  const ask = ["เป็นมากี่ปีแล้ว", ...(own.length ? own : ["ผลตรวจครั้งล่าสุดเป็นอย่างไร"]), "กินยาหรือฉีดยาอะไรอยู่", "มีโรคอื่นร่วมไหม"];
  return say(
    `อันนี้บริษัทเป็นคนพิจารณาครับ ผมรับรองแทนไม่ได้ และเบี้ยอาจต่างจากใบเสนอ\n\nถาม${callName(j)}เพิ่มไว้ก่อนได้ครับ\n${ask.map((q) => `• ${q}`).join("\n")}`,
    ["คิดคนต่อไป", PREP_SAY.end],
  );
}
