import { chat } from "@/lib/ai/client";
import { parseJsonReply } from "@/lib/ai/json-reply";
import {
  audienceOf, fallbackLines, HEADLINE_MAX, HOOKS, sceneOf, WRITTEN_HOOKS, writtenProblems, type VideoBrief,
  type WhyField, type WrittenLines, type WrittenNeed, type WrittenProblems,
} from "./brief";
import { unsupported } from "./fact-check";
import {
  AUTO_STORY, avoidFor, cleanOrder, factsFor, MIDS, reasonsFor, rulePlan, stageBrief, stageOf,
  type LifeStage, type Mid, type StoryPlan,
} from "./life-stage";
import { quoteVideoScript, type QuoteVideoFacts, type VideoLength } from "./script";
import { factLines, readWritten, tidy, voiceRules, writeLines, WRITER_TASK, type Written } from "./writer";

/**
 * The team that writes a staged plan's clip (owner, 2026-12-20, choice ข, mockup
 * https://claude.ai/artifact/14t7eJq3e117tUQU5X1Lcd: "วางแผนให้ทำเป็น AI Agent หลายตัวเข้ามาช่วยในการสร้างวิดีโอแต่ละคลิป เช่น
 * ต้องวางโครงเรื่องใหม่ให้เข้ากับอายุและเพศ"). Four roles, in turn:
 *
 *   1. อ่านลูกค้า    rules (life-stage.ts): the life stage, who the clip speaks to, what may and may not be told
 *   2. วางโครงเรื่อง  a small model: the main reason, the scenes' order, how the clip opens — inside the stage's list
 *   3. เขียนบท       a small model: the opening, the closing and the reason said before every scene's figures
 *   4. ตรวจ          rules (brief.ts), then a small model reading the lines as this customer would
 *
 * What the checks refuse is sent back to the writer once with the reasons; what is refused again is the stage's own
 * fixed line (life-stage-lines.ts). So the clip is always told, the model down or not, and a child's clip never tells
 * a breadwinner's story. The figures are never written here: every scene's own sentence is the code's (script.ts).
 * Never Claude (owner, 2026-10-11): the small tier only.
 */

export const PLAN_TASK = "quote-video-plan";
export const REVIEW_TASK = "quote-video-review";
const PLAN_TIMEOUT_MS = 8_000;
const WRITE_TIMEOUT_MS = 20_000;
const REVIEW_TIMEOUT_MS = 12_000;

/** the lines a clip is told to its brief with: a staged plan's by the team, any other by the one writer */
export async function writeStory(quote: QuoteVideoFacts, b: VideoBrief, length: VideoLength, seed = 0): Promise<Written> {
  const f = factsFor(quote, b.audience);
  const stage = stageOf(f);
  return stage ? writeStaged(f, stage, b, length, seed) : writeLines(f, b, length, seed);
}

// ── 2. วางโครงเรื่อง ────────────────────────────────────────────────────────

const MID_WORD: Record<Mid, string> = { price: "ยอดออม", cover: "ความคุ้มครอง", value: "มูลค่าของเงินที่ออม", index: "โบนัสตามดัชนี อยู่ท้ายเสมอ" };
/** what goes into a health plan is never called ออม (life-stage.ts HEALTH_NEVER) */
const midWord = (f: QuoteVideoFacts, k: Mid) => (f.product === "IHEALTHY" && k === "price" ? "ค่าใช้จ่าย" : f.product === "GSAVING" && k === "cover" ? "เงินก้อนตอนครบสัญญา" : MID_WORD[k]);
const hookName = (k: string) => HOOKS.find((h) => h.kind === k)?.name ?? k;

function customerLines(f: QuoteVideoFacts, stage: LifeStage, b: VideoBrief): string[] {
  const aud = audienceOf(b.audience);
  return [
    ...stageBrief(f, stage).map((l) => `- ${l}`),
    ...(aud ? [`- ตัวแทนบอกว่าลูกค้าเป็น: ${aud.name} (${sceneOf(f, aud)})`] : []),
    ...(b.note ? [`- ตัวแทนอยากเน้น: ${b.note}`] : []),
  ];
}

function planPrompt(f: QuoteVideoFacts, stage: LifeStage, b: VideoBrief, start: StoryPlan, picked: { story: boolean; hook: boolean }): string {
  const offered = reasonsFor(f, stage, b.audience);
  return [
    "คุณเป็นคนวางโครงเรื่องคลิปนำเสนอประกันให้ตัวแทน วางโครงให้เข้ากับลูกค้าคนนี้ ยังไม่ต้องเขียนบท",
    "",
    "ลูกค้าของคลิปนี้:",
    ...customerLines(f, stage, b),
    "",
    "ข้อมูลของแผน:",
    ...factLines(f).map((l) => `- ${l}`),
    "",
    ...(picked.story
      ? [`เหตุผลหลักของเรื่อง ตัวแทนเลือกไว้แล้ว ห้ามเปลี่ยน: ${start.reason.key} (${start.reason.name})`]
      : ["เหตุผลหลักของเรื่อง เลือกได้ 1 ข้อจากรายการนี้เท่านั้น ตอบเป็น key:", ...offered.map((r) => `- ${r.key}: ${r.name} — ${r.about}`)]),
    "",
    "สิ่งที่ห้ามเล่ากับลูกค้าคนนี้:",
    ...avoidFor(stage, b.audience).map((a) => `- ${a}`),
    "",
    picked.hook
      ? `เทคนิคเปิดคลิป ตัวแทนเลือกไว้แล้ว ห้ามเปลี่ยน: ${start.kind} (${hookName(start.kind)})`
      : `เทคนิคเปิดคลิป เลือก 1 อย่าง ตอบเป็น key: ${WRITTEN_HOOKS.map((k) => `${k} (${hookName(k)})`).join(" · ")}`,
    `ฉากกลางเรื่องมี ${MIDS.filter((k) => stage.order.includes(k)).map((k) => `${k} (${midWord(f, k)})`).join(" · ")} เรียงลำดับให้ฉากที่ตอบเหตุผลหลักมาก่อน`,
    "",
    `ข้อเสนอของรอบนี้: เหตุผลหลัก ${start.reason.key} · เปิดด้วย ${start.kind} · ลำดับ ${start.order.join(", ")}`,
    "ยึดข้อเสนอนี้เป็นหลัก เปลี่ยนได้เฉพาะเมื่อข้อเสนอขัดกับข้อมูลของแผนหรือไม่เข้ากับลูกค้าคนนี้",
    "",
    `ตอบเป็น JSON object เดียว: {"reason": "key", "hook": "key", "order": ${JSON.stringify(MIDS.filter((k) => stage.order.includes(k))).replace(/,/g, ", ")}, "angle": "มุมเปิดเรื่อง 1 ประโยคสั้นๆ ว่าคลิปจะเปิดด้วยภาพหรือความคิดอะไร ไม่มีตัวเลข"}`,
  ].join("\n");
}

/** The story's plan: the planner's where it stays inside the stage's list, the rules' own otherwise. */
async function planStory(f: QuoteVideoFacts, stage: LifeStage, b: VideoBrief, seed: number): Promise<{ plan: StoryPlan; model?: string }> {
  const start = rulePlan(f, stage, b, seed);
  const picked = {
    story: Boolean(b.story && b.story !== AUTO_STORY && reasonsFor(f, stage, b.audience).some((r) => r.key === b.story)),
    hook: b.hook !== "auto" && b.hook !== "plain",
  };
  try {
    const r = await chat({
      tier: "small", task: PLAN_TASK, json: true, maxTokens: 300, timeoutMs: PLAN_TIMEOUT_MS,
      messages: [{ role: "user", content: planPrompt(f, stage, b, start, picked) }],
    });
    const j = parseJsonReply<Record<string, unknown>>(r.text) ?? {};
    const reason = picked.story ? start.reason : reasonsFor(f, stage, b.audience).find((x) => x.key === j.reason) ?? start.reason;
    const kind = picked.hook ? start.kind : WRITTEN_HOOKS.find((k) => k === j.hook) ?? start.kind;
    const angle = tidy(j.angle, 160);
    return {
      plan: { reason, kind, order: cleanOrder(j.order, stage.order) ?? start.order, ...(angle && !/\d/.test(angle) ? { angle } : {}) },
      model: r.model,
    };
  } catch (e) {
    console.error("quote video story not planned:", e instanceof Error ? e.message : "unknown error");
    return { plan: start };
  }
}

// ── 3. เขียนบท ─────────────────────────────────────────────────────────────

/** a written field as the checks name it; the hook and its headline are one */
type Field = "hook" | "headline" | "close" | "loopClose" | "story" | "points" | WhyField;

interface Job {
  f: QuoteVideoFacts;
  stage: LifeStage;
  b: VideoBrief;
  plan: StoryPlan;
  need: WrittenNeed;
  /** each middle scene's own sentence, with its figures: what the reason written for it is followed by */
  figures: Partial<Record<Mid, string>>;
  /** the stage's own lines: how short and how spoken a line is, shown to the writer as a sample */
  sample: WrittenLines;
}

/** the JSON fields asked for: all the clip speaks, or only those sent back */
function fieldLines(job: Job, only?: Set<Field>): string[] {
  const { plan, need } = job;
  const want = (k: Field) => !only || only.has(k);
  const hook = HOOKS.find((h) => h.kind === plan.kind);
  const out: string[] = [];
  if (want("hook") || want("headline")) {
    out.push(
      `- hook: ประโยคเปิดคลิป 1 ประโยค (เทคนิคเล่าเรื่องใช้ 2 ประโยคสั้นได้) รวมไม่เกิน 100 ตัวอักษร จบประโยคให้สมบูรณ์ เทคนิค "${hook?.name}" (${hook?.hint})${plan.angle ? ` มุมเปิดเรื่อง: ${plan.angle}` : ""}`,
      `- headline: ข้อความบนจอของประโยคเปิด เป็น array 1–2 บรรทัด บรรทัดละไม่เกิน ${HEADLINE_MAX} ตัวอักษร ไม่ลงท้าย ค่ะ`,
    );
  }
  if (need.loop ? want("loopClose") : want("close")) {
    out.push(need.loop
      ? "- loopClose: ประโยคปิดที่พูดค้างไว้ไม่จบ ไม่เกิน 70 ตัวอักษร ไม่ลงท้าย ค่ะ พอคลิปวนกลับไปต้นคลิป ต้องอ่านต่อกับ hook ได้เป็นประโยคเดียว"
      : "- close: ประโยคปิด 1 ประโยค ไม่เกิน 60 ตัวอักษร คลิปพูดว่า \"สนใจ ทักมาคุยกันได้เลยนะคะ\" ก่อนประโยคนี้อยู่แล้ว จึงห้ามชวนทัก ชวนสอบถาม หรือชวนติดต่ออีก ให้บอกว่ายินดีช่วยเรื่องอะไร");
  }
  const whys = (need.why ?? []).filter((k) => want(`why.${k}`));
  if (whys.length) {
    out.push(
      `- why: object มีช่อง ${whys.join(", ")} ช่องละ 1 ประโยคสั้น ไม่เกิน 70 ตัวอักษร ลงท้าย ค่ะ บอกว่าทำไมฉากนั้นสำคัญกับลูกค้าคนนี้ ห้ามมีตัวเลข ห้ามชวนทัก`,
      "  เป็นภาษาพูดเหมือนเล่าให้เพื่อนฟัง ห้ามขึ้นต้นด้วย การ หรือ ความ ห้ามใช้ภาษาโฆษณาหรือภาษาทางการ เช่น จัดสรร บริหารจัดการ ออกแบบแผน ถ้ายาวเกินให้ตัดเหลือใจความเดียว",
      "  คลิปจะพูดประโยคตัวเลขของฉากต่อจากประโยคนี้เอง จึงต้องอ่านต่อกันได้ และห้ามพูดซ้ำสิ่งที่ประโยคตัวเลขบอกแล้ว:",
      ...whys.map((k) => `  · ${k} (${midWord(job.f, k)}) ตามด้วย: ${job.figures[k] ?? ""}${job.sample.why?.[k] ? `\n    ตัวอย่างความยาวและน้ำเสียง (เขียนใหม่ด้วยคำของตัวเอง ห้ามลอก): ${job.sample.why[k]}` : ""}`),
    );
  }
  if (need.story && (want("story") || want("points"))) {
    out.push(
      `- story: เรื่องสมมติของลูกค้าแบบนี้ 2–3 ประโยค ไม่เกิน 260 ตัวอักษร จบด้วยว่าแผนนี้ช่วยยังไง ${job.stage.noFigures ? "ห้ามมีตัวเลข" : "ห้ามมีตัวเลขที่ไม่อยู่ในข้อมูลของแผน"} ห้ามเอ่ยชื่อแผน ห้ามอ้างว่ามีคนอื่นเลือกแผนนี้`,
      `- points: ข้อความบนจอของ story เป็น array 2–3 ข้อ ข้อละไม่เกิน 24 ตัวอักษร${job.stage.noFigures ? " ห้ามมีตัวเลข" : ""}`,
    );
  }
  return out;
}

function writePrompt(job: Job, fix?: WrittenProblems): string {
  const { f, stage, b, plan } = job;
  const only = fix ? new Set(Object.keys(fix) as Field[]) : undefined;
  return [
    "เขียนบทพากย์ภาษาไทยสำหรับคลิปนำเสนอประกันของตัวแทน พูดแบบสบายๆ เป็นกันเอง ผู้หญิงพูด ลงท้าย ค่ะ หรือ คะ (คำถาม)",
    "ประโยคสั้น พูดออกเสียงแล้วลื่น ไม่ใช้ภาษาโฆษณา",
    "",
    "ลูกค้าของคลิปนี้:",
    ...customerLines(f, stage, b),
    "",
    !stage.noFigures ? "ข้อมูลของแผน (ใช้ได้เฉพาะตัวเลขในนี้ เขียนเป็นตัวเลขอารบิก เช่น 79 หรือ 2 ล้าน):"
      : plan.kind === "shock" ? "ข้อมูลของแผน (ใช้ตัวเลขจากในนี้ได้เฉพาะช่อง hook และ headline ช่องอื่นห้ามมีจำนวนปี อายุ หรือจำนวนเงิน):"
      : "ข้อมูลของแผน (อ่านเพื่อเข้าใจแผน ห้ามเขียนจำนวนปี อายุ หรือจำนวนเงินในทุกช่อง เพราะคลิปพูดตัวเลขเองอยู่แล้ว ใช้คำว่า ไม่กี่ปี หรือ ตอนครบสัญญา แทน):",
    ...factLines(f).map((l) => `- ${l}`),
    "",
    `เหตุผลหลักของเรื่อง: ${plan.reason.name} — ${plan.reason.about}`,
    "ทุกประโยคต้องเล่าไปทางเดียวกับเหตุผลหลักนี้",
    "",
    "กฎ:",
    ...voiceRules(f),
    ...avoidFor(stage, b.audience).map((a) => `- ${a}`),
    ...(fix ? ["", "รอบก่อนใช้ไม่ได้ เขียนใหม่เฉพาะช่องเหล่านี้ และแก้ตามเหตุผล:", ...Object.entries(fix).map(([k, why]) => `- ${k}: ${why}`)] : []),
    "",
    "ตอบเป็น JSON object เดียว มีช่อง:",
    ...fieldLines(job, only),
  ].join("\n");
}

// ── 4. ตรวจ ───────────────────────────────────────────────────────────────

interface Read { id: string; text: string; field: Field }

/** the written lines the reviewer reads, each under the field it would send back */
function readable(w: Partial<WrittenLines>, need: WrittenNeed, skip: WrittenProblems, only?: Set<Field>): Read[] {
  const out: Read[] = [];
  const add = (id: string, text: string | undefined, field: Field) => {
    if (text && !(field in skip) && (!only || only.has(field))) out.push({ id, text, field });
  };
  add("hook", w.hook, "hook");
  if (!("hook" in skip)) (w.headline ?? []).forEach((h, i) => add(`headline${i}`, h, "headline"));
  if (need.loop) add("loopClose", w.loopClose, "loopClose"); else add("close", w.close, "close");
  for (const k of need.why ?? []) add(`why:${k}`, w.why?.[k], `why.${k}`);
  if (need.story) {
    add("story", w.story, "story");
    (w.points ?? []).forEach((p, i) => add(`point${i}`, p, "points"));
  }
  return out;
}

function reviewPrompt(job: Job, lines: Read[]): string {
  const { f, stage, b, plan } = job;
  return [
    "คุณเป็นผู้ตรวจบทคลิปนำเสนอประกันก่อนสร้างวิดีโอ อ่านบทในฐานะลูกค้าคนนี้",
    "",
    "ลูกค้าของคลิปนี้:",
    ...customerLines(f, stage, b),
    `- เรื่องที่คลิปเล่า: ${plan.reason.name}`,
    "",
    "สิ่งที่ห้ามเล่ากับลูกค้าคนนี้:",
    ...avoidFor(stage, b.audience).map((a) => `- ${a}`),
    "",
    "ข้อมูลของแผนนี้ (ความจริงทั้งหมดที่มี สิ่งที่ไม่อยู่ในนี้ถือว่าแผนนี้ไม่มี):",
    ...factLines(f).map((l) => `- ${l}`),
    "",
    "บทที่เขียน (id: ข้อความ):",
    ...lines.map((l) => `${l.id}: ${l.text}`),
    "",
    "หาบรรทัดที่ผิดข้อใดข้อหนึ่ง:",
    "1. ไม่เข้ากับลูกค้าคนนี้: เล่าเหตุผลของคนวัยอื่น พูดกับผิดคน เดาเรื่องครอบครัวที่ไม่มีใครบอก หรือเข้าข่ายสิ่งที่ห้ามเล่า",
    "2. บอกความคุ้มครอง สิทธิ์ เงื่อนไข หรือตัวเลข ที่ข้อมูลของแผนไม่ได้บอก หรือขัดกับข้อมูลของแผน",
    `3. ${stage.review ?? "พูดเงินคุ้มครองชีวิต (เงินที่ครอบครัวได้เมื่อผู้เอาประกันจากไป) เหมือนเป็นเงินออมที่โตขึ้น หรือเงินที่ลูกค้าได้ใช้เอง"}`,
    "ผู้พากย์เป็นผู้หญิง การลงท้าย ค่ะ/คะ ถูกต้องแล้ว ไม่ต้องจับเรื่องคำลงท้าย สำนวน หรือความไพเราะ ถ้าไม่แน่ใจให้ถือว่าผ่าน",
    "",
    'ตอบเป็น JSON object เดียว: {"bad": [{"id": "...", "why": "เหตุผลสั้นๆ"}]} ถ้าไม่มีบรรทัดผิด ให้ "bad": []',
  ].join("\n");
}

/**
 * The lines read as the customer would: the plan's own rules (fact-check.ts) and then the reviewing model. `ran`
 * is whether the model read them; its failure refuses nothing.
 */
async function review(job: Job, lines: Read[]): Promise<{ problems: WrittenProblems; ran: boolean }> {
  const problems: WrittenProblems = {};
  for (const l of lines) {
    const why = unsupported(l.text, job.f);
    if (why && !(l.field in problems)) problems[l.field] = why;
  }
  if (!lines.length) return { problems, ran: true };
  try {
    const r = await chat({
      tier: "small", task: REVIEW_TASK, json: true, maxTokens: 500, timeoutMs: REVIEW_TIMEOUT_MS,
      messages: [{ role: "user", content: reviewPrompt(job, lines) }],
    });
    const j = parseJsonReply<{ bad?: { id?: unknown; why?: unknown }[] }>(r.text);
    for (const x of Array.isArray(j?.bad) ? j!.bad : []) {
      const l = lines.find((y) => y.id === x.id);
      if (job.stage.sureOnly && typeof x.why === "string" && /อาจ/.test(x.why)) continue;
      if (l && !(l.field in problems)) problems[l.field] = typeof x.why === "string" && x.why.trim() ? x.why.trim().slice(0, 160) : "ไม่เข้ากับลูกค้าคนนี้";
    }
    return { problems, ran: true };
  } catch (e) {
    console.error("quote video lines not reviewed:", e instanceof Error ? e.message : "unknown error");
    return { problems, ran: false };
  }
}

// ── the team ───────────────────────────────────────────────────────────────

/** the hook and its headline stand or fall together, so the screen says what the voice does */
function paired(p: WrittenProblems): WrittenProblems {
  if ("hook" in p && !("headline" in p)) return { ...p, headline: "เขียนใหม่ให้ตรงกับ hook" };
  if ("headline" in p && !("hook" in p)) return { ...p, hook: "เขียนใหม่พร้อม headline" };
  return p;
}

/**
 * This round's lines over the last round's, field by field (a `why` scene by scene). `unanswered` are the fields
 * sent back that the writer did not send again: their refused line is not kept.
 */
function merged(old: Partial<WrittenLines>, fresh: Partial<WrittenLines>, redo: WrittenProblems): { lines: Partial<WrittenLines>; unanswered: WrittenProblems } {
  const lines: Partial<WrittenLines> = { ...old, why: { ...old.why } };
  const unanswered: WrittenProblems = {};
  for (const k of ["hook", "headline", "close", "loopClose", "story", "points"] as const) {
    if (!(k in redo)) continue;
    if (fresh[k] === undefined || (Array.isArray(fresh[k]) && !fresh[k]!.length)) unanswered[k] = redo[k];
    else (lines as Record<string, unknown>)[k] = fresh[k];
  }
  for (const k of MIDS) {
    if (!(`why.${k}` in redo)) continue;
    if (fresh.why?.[k]) lines.why![k] = fresh.why[k];
    else unanswered[`why.${k}`] = redo[`why.${k}`];
  }
  return { lines, unanswered };
}

/**
 * A stage that writes no figure (Global Savings; owner, 2026-12-20: "ตัวเลขใดๆ ในประโยคที่ AI เขียน" is never told): the
 * quote's own sentences carry them all. Only a ตัวเลขช็อก opening is made of one; and what the agent types is theirs.
 */
function figureProblems(w: Partial<WrittenLines>, stage: LifeStage, kind: StoryPlan["kind"], note = ""): WrittenProblems {
  if (!stage.noFigures) return {};
  // "3 อย่างที่คนชอบ" counts points, no money and no years
  const has = (t?: string) => (t?.replace(/\d+ ?(อย่าง|ข้อ|เรื่อง|เหตุผล)/g, "").replace(/(หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|ยี่|สิบ)+(ปี|ขวบ)/g, " 0 ").replace(/อายุ ?(หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|ยี่|สิบ)+/g, " 0 ").match(/\d[\d,.]*/g) ?? []).some((n) => !note.includes(n));
  const why = "มีตัวเลข (ประโยคตัวเลขของใบเสนอจะพูดต่อเอง)";
  // said before the certain money, the bonus would sound as certain (a real reply, 2026-12-20)
  const misplaced = /โบนัส|ดัชนี/;
  const out: WrittenProblems = {};
  if (kind !== "shock" && (has(w.hook) || w.headline?.some(has))) out.hook = why;
  for (const k of ["close", "loopClose", "story"] as const) if (has(w[k])) out[k] = why;
  if (w.points?.some(has)) out.points = why;
  for (const k of ["price", "cover"] as const) if (misplaced.test(w.why?.[k] ?? "")) out[`why.${k}`] = "พูดเรื่องโบนัสผิดฉาก (เก็บไว้ในช่อง index)";
  return out;
}

async function writeStaged(f: QuoteVideoFacts, stage: LifeStage, b: VideoBrief, length: VideoLength, seed: number): Promise<Written> {
  const short = length === "short";
  // the short clip is its three fixed lines under a written opening: nothing to order, no reason to say
  const { plan, model: planner } = short ? { plan: rulePlan(f, stage, b, seed), model: undefined } : await planStory(f, stage, b, seed);
  const fixed: WrittenLines = { ...fallbackLines(f, { ...b, hook: plan.kind, story: plan.reason.key }, seed), order: plan.order, reason: plan.reason.key };
  const plain = quoteVideoScript(f, undefined, "F", "full", {});
  const figures = Object.fromEntries(MIDS.flatMap((k) => {
    const s = plain.find((x) => x.key === k);
    return s ? [[k, s.voice.replace(/^ที่ชอบที่สุดคือ (เงินที่ออมไปไม่หายไปไหน )?/, "")]] : [];
  })) as Partial<Record<Mid, string>>;
  const need: WrittenNeed = {
    loop: Boolean(b.loop), story: length === "long" || length === "max", note: b.note ?? "",
    ...(b.audience ? { audience: b.audience } : {}),
    why: short ? [] : MIDS.filter((k) => figures[k]),
  };
  const job: Job = { f, stage, b, plan, need, figures, sample: fixed };
  // what the checks refused and why, for the server's log: the one place a weak line can be traced from
  const log = (round: number, p: WrittenProblems) => {
    if (Object.keys(p).length) console.info(`[quote-video team] round ${round} refused: ${Object.entries(p).map(([k, why]) => `${k} (${why})`).join("; ")}`);
  };
  const ask = async (fix?: WrittenProblems) => {
    const r = await chat({
      tier: "small", task: WRITER_TASK, json: true, maxTokens: 1100, timeoutMs: WRITE_TIMEOUT_MS,
      messages: [{ role: "user", content: writePrompt(job, fix) }],
    });
    return { lines: readWritten(r.text), model: r.model };
  };

  let got: Partial<WrittenLines> = {};
  let model = planner;
  let problems: WrittenProblems = { hook: "unwritten", headline: "", close: "", loopClose: "", story: "", points: "", "why.price": "", "why.cover": "", "why.value": "", "why.index": "" };
  let reviewed = false;
  try {
    const first = await ask();
    got = first.lines;
    model = first.model;
    problems = { ...figureProblems(got, stage, plan.kind, b.note), ...writtenProblems({ ...got, kind: plan.kind }, f, need) };
    const r1 = await review(job, readable(got, need, problems));
    problems = paired({ ...r1.problems, ...problems });
    reviewed = r1.ran;
    log(1, problems);
    if (Object.keys(problems).length) {
      // sent back once, with the reasons; what comes back is checked the same way
      const redo = problems;
      const second = await ask(redo);
      const m = merged(got, second.lines, redo);
      got = m.lines;
      const rules: WrittenProblems = { ...figureProblems(got, stage, plan.kind, b.note), ...writtenProblems({ ...got, kind: plan.kind }, f, need), ...m.unanswered };
      const again = new Set(Object.keys(redo) as Field[]);
      const r2 = await review(job, readable(got, need, rules, again));
      problems = paired({ ...r2.problems, ...rules });
      reviewed = reviewed && r2.ran;
      log(2, problems);
    }
  } catch (e) {
    console.error("quote video lines not written:", e instanceof Error ? e.message : "unknown error");
    // a second round that failed leaves the first round's problems standing
    reviewed = false;
  }

  const ok = (k: Field) => !(k in problems);
  const hookOk = ok("hook") && ok("headline") && Boolean(got.hook && got.headline?.length);
  const lines: WrittenLines = {
    ...fixed,
    hook: hookOk ? got.hook! : fixed.hook,
    headline: hookOk ? got.headline! : fixed.headline,
    close: ok("close") && got.close ? got.close : fixed.close,
    loopClose: ok("loopClose") && got.loopClose ? got.loopClose : fixed.loopClose,
    story: need.story && ok("story") && got.story ? got.story : fixed.story,
    points: need.story && ok("story") && ok("points") && got.points?.length ? got.points : fixed.points,
    why: Object.fromEntries(MIDS.flatMap((k) => {
      const mine = need.why?.includes(k) && ok(`why.${k}`) ? got.why?.[k] : undefined;
      const line = mine ?? fixed.why?.[k];
      return line ? [[k, line]] : [];
    })) as Partial<Record<Mid, string>>,
  };
  const written = lines.hook !== fixed.hook || lines.close !== fixed.close || lines.loopClose !== fixed.loopClose
    || lines.story !== fixed.story || MIDS.some((k) => lines.why?.[k] !== fixed.why?.[k]);
  return { lines, written, ...(model ? { model } : {}), ...(reviewed && written ? { reviewed: true } : {}) };
}
