import { withTurnDeadline } from "@/lib/ai/client";
import { paysNothing } from "@/lib/auth/access";
import { memberAccess, PASS_EXPIRED, passOpen } from "@/lib/members/access";
import type { ChatMessage } from "@/lib/ai/types";
import { asWho, currentWho, noteCharge } from "@/lib/ai/who";
import type { LineMessage } from "@/lib/line/client";
import { cancels, need as clipNeed, ORDER_STYLE, productIn, type ClipDraft } from "@/lib/line/clip-order";
import { confirmClip, dropClip } from "@/lib/line/clip-order-run";
import { quoteFiles, say } from "@/lib/line/premium-cards";
import { makeQuote, member, NO_ACCESS, priceQuote } from "@/lib/line/premium-chat";
import { readQuote, SAY } from "@/lib/line/premium-read";
import { pickOptions, readBrief, writeDraft, type Brief, type Picked } from "@/lib/line/prep-ai";
import {
  afterAgain, afterFirst, againCard, callName, draftCard, illnessReply, lessQuestion, pdfCard, picturesOf, plainDraft, plainWhy, prepQuestion, readyCard, tooLittle,
} from "@/lib/line/prep-cards";
import { cheapest, chosen, idOf, optionsIn, pieceName, priceOption, shortName, type Option, type Person, type Pick1, type Piece, type Pricer } from "@/lib/line/prep-plan";
import {
  aboutJob, alsoChanged, budgetOf, CLIP_BUTTON, clipAsked, firstBrief, onlyBudget, ownQuote, pressed, prepNeed, PREP_SAY, saidIll, saidWell, sendAsked, speaksKa, startsPrep, whenSaid,
  type PrepPress,
} from "@/lib/line/prep-read";
import { FREE_PREPS, keepJob, newJob, PREP_ROUNDS, prepsLeft, readJob, type PrepJob } from "@/lib/line/prep-store";
import { keepQuote, type Assisted } from "@/lib/line/quote-store";
import type { Till } from "@/lib/line/talk-bill";
import { payAndPen } from "@/lib/quote-video/check-input";

/**
 * เตรียมนัด: สั่งครั้งเดียว เตรียมให้ครบ (owner approved the mockup, 2026-12-25). An agent says who they are going to
 * meet; the assistant asks only what cannot be guessed, then sends one reply with up to three arrangements inside the
 * budget, their pictures, a message to confirm the meeting and what to ask there. The job is remembered seven days and
 * arranged again as the brief changes. A clip is made only once its price is confirmed, and nothing is ever sent
 * to the customer by itself.
 *
 * null = not about this: the assistant goes on as it does without it, which is also what happens when the AI cannot
 * read the brief. Everything goes out in the one reply, which costs none of the month's pushes.
 */

/** a reply token lives about a minute, and a Worker's tail thirty seconds, five of them spent on the burst */
const READ_MS = 6_500;
const PICK_MS = 9_000;
/** a question waits this long for its answer; past it "40" is not one */
const ASKED_MINUTES = 60;

const GONE = "งานนี้หมดเวลาแล้วครับ พิมพ์บอกใหม่ได้เลย เช่น \"พรุ่งนี้นัดคุณสมชาย อายุ 40 งบปีละ 30,000 เตรียมให้หน่อย\"";
const usedUp = `เดือนนี้ใช้เตรียมนัดฟรีครบ ${FREE_PREPS} ครั้งแล้วครับ ต้นเดือนหน้าใช้ได้ใหม่\nคิดเบี้ยทีละใบยังฟรีเหมือนเดิม`;

const why = (e: unknown) => (e instanceof Error ? e.message.split("\n")[0] : "unknown error");
const touched = (j: PrepJob): PrepJob => ({ ...j, at: new Date().toISOString() });
const personOf = (j: PrepJob): Person => ({ sex: j.sex!, age: j.age! });
const picksOf = (o: Option): Pick1[] => o.pieces.map((p) => p.pick);
const pricerOf = async (agentId: string): Promise<Pricer> => {
  const prefs = await payAndPen(agentId);
  return (d) => priceQuote(d, prefs);
};
/** "พรุ่งนี้" is only true on the day it was said */
const today = (now = new Date()) => new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
const whenStill = (j: PrepJob) => (j.saidOn === today() ? j.when : undefined);

/** whether the chat is on this job, or has moved on to a premium or a clip of somebody else's */
function inFront(job: PrepJob, who: Assisted): boolean {
  if (who.clip && clipNeed(who.clip) && Date.parse(who.clip.at) > Date.parse(job.at)) return false;
  const q = who.quote;
  return !q || Date.parse(q.at) <= Date.parse(job.at) || (q.sex === job.sex && q.age === job.age);
}

interface Turn { agentId: string; text: string; history: ChatMessage[]; till: Till; busy: () => void; ka: boolean }

/** the AI's part of a turn put down against its job, for closeTill to write once the reply is out */
function bill(t: Turn, job: PrepJob, first: boolean): void {
  const costThb = currentWho()?.spentThb ?? 0;
  if (first || costThb > 0) t.till.prep = { agentId: t.agentId, job: job.id, first, costThb };
  noteCharge(0, "free-tool");
}

/** the brief as the AI reads it; null when it cannot, and the chat is answered as it is without this */
async function read(t: Turn, job: PrepJob | null): Promise<Brief | null> {
  try {
    return await withTurnDeadline(READ_MS, () => readBrief(t.text, t.history, job));
  } catch (e) {
    console.warn("[line] prep brief not read by AI:", why(e));
    return null;
  }
}

/* ── the first set ──────────────────────────────────────────────────────────────────── */

/** the next question, or everything at once */
async function go(t: Turn, job: PrepJob, unwell: boolean): Promise<LineMessage[]> {
  const need = prepNeed(job, job.bare);
  if (need) {
    await keepJob(t.agentId, touched({ ...job, asked: need }));
    bill(t, job, false);
    return [prepQuestion(need, job)];
  }
  const { asked: _a, bare: _b, ...ready } = job;
  void _a; void _b;
  return ready.sent ? again(t, ready, unwell) : deliver(t, ready, unwell);
}

/** what the budget buys; a month's budget that buys nothing by the month is tried as a year's, and the card says so */
function buys(price: Pricer, job: PrepJob): { job: PrepJob; all: Option[] } {
  const all = optionsIn(price, personOf(job), job.budget!, job.hasHealth);
  if (all.length || job.budget!.per === "year") return { job, all };
  const yearly: PrepJob = { ...job, budget: { baht: job.budget!.baht * 12, per: "year" } };
  const more = optionsIn(price, personOf(job), yearly.budget!, job.hasHealth);
  return more.length ? { job: yearly, all: more } : { job, all };
}

async function short(t: Turn, price: Pricer, job: PrepJob): Promise<LineMessage[]> {
  await keepJob(t.agentId, touched({ ...job, asked: "budget" }));
  bill(t, job, false);
  return [tooLittle(job, cheapest(price, personOf(job), job.budget!.per, job.hasHealth))];
}

async function deliver(t: Turn, asked: PrepJob, unwell: boolean): Promise<LineMessage[]> {
  const price = await pricerOf(t.agentId);
  const { job, all } = buys(price, asked);
  if (!all.length) return short(t, price, job);
  t.busy();
  const when = whenStill(job);
  let picked: Picked | null = null;
  try {
    const said = t.history.filter((m) => m.role === "user").slice(-2).map((m) => m.content);
    picked = await withTurnDeadline(PICK_MS, () => pickOptions(all, job, [...said, t.text].join("\n"), when, t.ka));
  } catch (e) {
    console.warn("[line] prep not chosen by AI, by rule instead:", why(e));
  }
  const byAi = Boolean(picked?.options.length);
  const options = byAi ? picked!.options : chosen(all, job.focus, 3);
  const [lead] = options;
  const numbered = options.map(picksOf);
  await keepJob(t.agentId, touched({ ...job, numbered, shown: numbered, using: undefined, sent: true }));
  bill(t, job, true);
  return [
    readyCard(job, options, (byAi && picked!.why) || plainWhy(job, lead), { unwell }),
    ...picturesOf(lead.pieces.slice(0, 2), job.customer),
    draftCard(picked?.draft ?? plainDraft(job, when, t.ka)),
    afterFirst(job, unwell, when),
  ];
}

/** the brief has changed: two arrangements against each other, by rule */
async function again(t: Turn, changed: PrepJob, unwell = false): Promise<LineMessage[]> {
  const price = await pricerOf(t.agentId);
  const { job, all } = buys(price, changed);
  if (!all.length) return short(t, price, job);
  const options = chosen(all, job.focus, 2);
  await keepJob(t.agentId, touched({ ...job, asked: undefined, shown: options.map(picksOf), using: undefined }));
  bill(t, job, false);
  // both pictures where each is one policy; else those of the first
  const pieces = options.every((o) => o.pieces.length === 1) ? options.flatMap((o) => o.pieces) : options[0].pieces;
  return [againCard(job, options, { unwell }), ...picturesOf(pieces.slice(0, 2), job.customer), afterAgain(job, options)];
}

/* ── the brief ──────────────────────────────────────────────────────────────────────── */

/** the AI's reading over the rules': it tells the customer's age from a child's */
function merged(job: PrepJob, text: string, brief: Brief, first: boolean): PrepJob {
  const r = first ? firstBrief(text) : {};
  const out: PrepJob = { ...job };
  const customer = brief.customer ?? r.customer;
  if (customer) out.customer = customer;
  const sex = brief.sex ?? r.sex;
  if (sex) out.sex = sex;
  const age = brief.age ?? r.age;
  if (age !== undefined) out.age = age;
  const baht = budgetOf(text)?.baht ?? brief.budget;
  if (baht) {
    // a period the agent did not say is asked for, not taken from the model
    const per = budgetOf(text)?.per ?? (first ? undefined : job.budget?.per);
    if (per) { out.budget = { baht, per }; delete out.bare; }
    else { out.bare = baht; delete out.budget; }
  }
  if (brief.focus) out.focus = brief.focus;
  if (brief.hasHealth !== undefined) out.hasHealth = brief.hasHealth;
  if (brief.family) out.asksDone = [...new Set([...(out.asksDone ?? []), "family" as const])];
  const when = whenSaid(text);
  if (when) { out.when = when; out.saidOn = today(); }
  return out;
}

/** the AI is down or slow: today's questions one at a time, with no second wait for it */
async function byHand(t: Turn): Promise<LineMessage[]> {
  const got = readQuote({ at: new Date().toISOString() }, t.text, null);
  // a budget whose period was not said is asked for again, not taken for a month's
  const { budget, ...rest } = got.draft;
  return makeQuote(t.agentId, { ...got, draft: budget && budgetOf(t.text)?.per ? { ...rest, budget } : rest });
}

async function begin(t: Turn): Promise<LineMessage[] | null> {
  const viewer = await member(t.agentId);
  if (!viewer) return [say(NO_ACCESS)];
  if (!paysNothing(viewer) && !passOpen(await memberAccess(viewer))) return [say(PASS_EXPIRED)];
  if ((await prepsLeft(viewer)) <= 0) return [say(usedUp, [SAY.begin])];
  t.busy();
  const brief = await read(t, null);
  if (!brief) return byHand(t);
  const said = firstBrief(t.text);
  if (brief.about === "other" && !said.customer && said.age === undefined) return null;
  return go(t, merged({ ...newJob(), rounds: 1 }, t.text, brief, true), saidIll(t.text));
}

/** what changes the arrangements */
const matter = (j: PrepJob) => JSON.stringify([j.sex, j.age, j.budget, j.focus, j.hasHealth]);

async function change(t: Turn, job: PrepJob): Promise<LineMessage[] | null> {
  if ((job.rounds ?? 0) >= PREP_ROUNDS) return null;
  t.busy();
  const brief = await read(t, job);
  if (!brief) return [say(`ตอนนี้ผมอ่านโจทย์ใหม่ไม่ทันครับ งาน${callName(job)}ยังอยู่ กดเลือกทางที่อยากเน้นได้เลย`, [PREP_SAY.family, PREP_SAY.health, PREP_SAY.less])];
  if (brief.about === "other") return null;
  // somebody else's name: not this customer
  if (brief.customer && job.customer && brief.customer !== job.customer) return null;
  const next = { ...merged(job, t.text, brief, false), rounds: (job.rounds ?? 0) + 1 };
  if (matter(next) !== matter(job)) return go(t, next, saidIll(t.text));
  if (!brief.family) return null;
  await keepJob(t.agentId, touched(next));
  bill(t, next, false);
  return [say("รับทราบครับ อยากให้จัดใหม่โดยเน้นทางไหนดีครับ", [PREP_SAY.family, PREP_SAY.health])];
}

/** the answer to what was just asked, put into the job; null when the words are not one */
function answered(job: PrepJob, text: string): PrepJob | null {
  if (Date.now() - Date.parse(job.at) > ASKED_MINUTES * 60_000 || Array.from(text).length > 60) return null;
  const next: PrepJob = { ...job };
  const need = job.asked!;
  if (need === "person" || need === "sex" || need === "age") {
    const d = readQuote({ at: "", sex: job.sex, age: job.age }, text, need).draft;
    if (d.sex) next.sex = d.sex;
    if (d.age !== undefined) next.age = d.age;
  }
  if (need === "per") {
    const per = /เดือน/.test(text) ? "month" as const : /ปี|^\s*(?:ใช่|ถูก)/.test(text) ? "year" as const : /^\s*ไม่/.test(text) ? "month" as const : undefined;
    if (per && job.bare) { next.budget = { baht: budgetOf(text)?.baht ?? job.bare, per }; delete next.bare; }
  } else {
    const b = budgetOf(text, need === "budget");
    if (b) {
      const per = b.per ?? job.budget?.per;
      if (per) { next.budget = { baht: b.baht, per }; delete next.bare; } else { next.bare = b.baht; delete next.budget; }
    }
  }
  return JSON.stringify(next) === JSON.stringify(job) ? null : next;
}

/* ── what comes after ───────────────────────────────────────────────────────────────── */

const quoteFrom = (job: PrepJob, p: Pick1, at: string) => ({ at, ...p, sex: job.sex, age: job.age, ...(job.customer ? { customer: job.customer } : {}) });

async function priceKept(agentId: string, job: PrepJob, picks: Pick1[] | undefined): Promise<Option | null> {
  return picks && job.budget ? priceOption(await pricerOf(agentId), personOf(job), picks, job.budget.per) : null;
}

async function show(t: Turn, job: PrepJob, picks: Pick1[] | undefined, no: number | undefined, use: boolean): Promise<LineMessage[]> {
  const o = await priceKept(t.agentId, job, picks);
  if (!o) return [say("ไม่มีแบบนี้ในงานที่คุยอยู่ครับ เลือกจากการ์ดล่าสุดได้เลย")];
  const next = touched(use ? { ...job, using: picksOf(o) } : job);
  await keepJob(t.agentId, next);
  // the quote the rest of the assistant talks about from here: its pictures, its clip, a question on it
  await keepQuote(t.agentId, quoteFrom(job, o.pieces[0].pick, next.at));
  const name = o.pieces.map(shortName).join(" + ");
  return [
    ...picturesOf(o.pieces, job.customer),
    use ? say(`ใช้ ${name} นะครับ กดค้างที่รูปเพื่อส่งต่อให้${callName(job)}ได้เลย`, [CLIP_BUTTON, PREP_SAY.pdf, PREP_SAY.redraft])
      : say(`ใบเสนอ ${name} ครับ`, [...(no ? [`ใช้แบบ ${no}`] : []), CLIP_BUTTON, PREP_SAY.pdf]),
  ];
}

const inJob = (job: PrepJob): Pick1[][] => [...(job.using ? [job.using] : []), ...(job.shown ?? []), ...(job.numbered ?? [])];
/** the policy these words name: with its own figure, or as one of the job's */
function namedPick(job: PrepJob, text: string): Pick1 | null | undefined {
  const product = productIn(text);
  if (!product || product === "other") return undefined;
  const { draft: d } = readQuote({ at: "" }, text, null);
  if (d.product === "LEGACY" && d.tier) return { product, tier: d.tier };
  if (d.product === "IHEALTHY" && d.plan) return { product, plan: d.plan };
  return inJob(job).flat().find((p) => p.product === product && (!d.sum || p.sum === d.sum)) ?? null;
}

async function clip(t: Turn, job: PrepJob): Promise<LineMessage[] | null> {
  const named = namedPick(job, t.text);
  if (named === null) return null;
  const picks = named ? [named] : job.using ?? job.shown?.[0];
  const o = await priceKept(t.agentId, job, picks);
  if (!o) return null;
  if (o.pieces.length > 1) return [say("ทำคลิปจากใบไหนครับ คลิปหนึ่งใช้ได้หนึ่งแบบ", o.pieces.map((p) => ({ label: shortName(p), text: `ทำคลิป ${shortName(p)}` })))];
  const p = o.pieces[0].pick;
  await keepJob(t.agentId, touched({ ...job, using: named ? [p] : job.using }));
  const draft: ClipDraft = {
    ...p, sex: job.sex, age: job.age, ...(job.customer ? { customer: job.customer } : {}), style: ORDER_STYLE, at: new Date().toISOString(),
  };
  return [
    ...(await confirmClip(t.agentId, draft, PREP_SAY.notNow)),
    ...(sendAsked(t.text) ? [say(`ส่วนการส่งหาลูกค้า ผมส่งแทนไม่ได้ครับ คลิปเสร็จแล้วกดค้างที่คลิป เพื่อส่งต่อให้${callName(job)}ได้เลย`)] : []),
  ];
}

async function pdf(t: Turn, job: PrepJob): Promise<LineMessage[]> {
  const lists = job.using ? [job.using] : job.shown ?? [];
  const price = await pricerOf(t.agentId);
  const pieces: Piece[] = lists.flatMap((l) => priceOption(price, personOf(job), l, job.budget!.per)?.pieces ?? []);
  const seen = pieces.filter((p, i) => pieces.findIndex((x) => idOf([x.pick]) === idOf([p.pick])) === i);
  const files = seen.map((p) => ({ name: shortName(p), url: quoteFiles(p.input, job.customer).pdf }));
  await keepJob(t.agentId, touched(job));
  return [pdfCard(files.filter((f): f is { name: string; url: string } => Boolean(f.url)).slice(0, 4), seen.filter((_, i) => !files[i].url).map(pieceName))];
}

async function redraft(t: Turn, job: PrepJob): Promise<LineMessage[]> {
  const when = whenStill(job);
  let draft: string | null = null;
  if ((job.rounds ?? 0) < PREP_ROUNDS) {
    t.busy();
    draft = await withTurnDeadline(PICK_MS, () => writeDraft(job, when, t.ka)).catch((e) => { console.warn("[line] draft not written by AI:", why(e)); return null; });
  }
  await keepJob(t.agentId, touched({ ...job, rounds: (job.rounds ?? 0) + 1 }));
  bill(t, job, false);
  return [draftCard(draft ?? plainDraft(job, when, t.ka), "ร่างข้อความใหม่")];
}

async function onPress(t: Turn, job: PrepJob, p: PrepPress): Promise<LineMessage[] | null> {
  switch (p.kind) {
    case "less":
      await keepJob(t.agentId, touched({ ...job, asked: "budget" }));
      return [lessQuestion(job)];
    // asked for health by name: a cover already there no longer keeps it out
    case "focus": return again(t, { ...job, focus: p.focus, ...(p.focus === "health" ? { hasHealth: undefined } : {}) });
    case "use": case "see":
      if (p.no) return show(t, job, job.numbered?.[p.no - 1], p.no, p.kind === "use");
      return show(t, job, inJob(job).find((l) => l.length === 1 && l[0].product === p.product), undefined, true);
    case "clip": return clip(t, job);
    case "pdf": return pdf(t, job);
    case "redraft": return redraft(t, job);
    case "notNow":
      await dropClip(t.agentId);
      return [say("ได้ครับ ยังไม่ทำคลิป ไม่มีการหักเงิน", [PREP_SAY.pdf, PREP_SAY.redraft, PREP_SAY.end])];
    case "end":
      await keepJob(t.agentId, null);
      await keepQuote(t.agentId, null);
      return [say(`จบงาน${callName(job)}แล้วครับ ข้อมูลที่จำไว้ลบให้แล้ว`)];
  }
}

/** the words only this chat's buttons say: a premium in front does not take them */
const OURS = new Set<PrepPress["kind"]>(["less", "focus", "redraft", "end", "see"]);

/** One message, when it is about a customer being got ready for. `busy` shows LINE's dots again before the AI is asked. */
export async function answerPrep(asked: string, who: Assisted, history: ChatMessage[], till: Till = {}, busy: () => void = () => {}): Promise<LineMessage[] | null> {
  const text = asked.trim();
  if (!text || text.length > 600) return null;
  const kept = await readJob(who.agentId);
  if (kept.off) return null;
  const { job } = kept;
  const ka = speaksKa([text, ...history.filter((m) => m.role === "user").map((m) => m.content)]);
  const t: Turn = { agentId: who.agentId, text, history, till, busy, ka };
  const front = job !== null && inFront(job, who);

  return asWho(who.agentId, async () => {
    const press = pressed(text);
    if (press && job?.sent && (front || OURS.has(press.kind))) return onPress(t, job, press);
    if (press && !job && (OURS.has(press.kind) || (press.kind === "use" && press.no))) return [say(GONE)];

    if (startsPrep(text)) {
      const said = firstBrief(text);
      // "จัดให้ใหม่ งบ 2 หมื่น" names nobody: the customer already there
      if (job?.sent && front && !said.customer && !said.sex && said.age === undefined) return change(t, job);
      return begin(t);
    }
    if (!job || !front) return null;

    if (job.asked && !ownQuote(text)) {
      if (cancels(text)) {
        await keepJob(who.agentId, job.sent ? touched({ ...job, asked: undefined }) : null);
        return [say("ยกเลิกแล้วครับ")];
      }
      const next = answered(job, text);
      if (next) return go(t, next, false);
    }
    if (!job.sent) return null;
    if (text === SAY.next) return [say("คนต่อไปบอกได้เลยครับ เช่น \"นัดคุณสมหญิง หญิง 35 งบปีละ 20,000 เตรียมให้หน่อย\"\nหรือคิดเบี้ยทีละใบ พิมพ์ \"สุขภาพ หญิง 35\"")];
    if (clipAsked(text) && !ownQuote(text)) return clip(t, job);
    if (ownQuote(text)) return null;

    const budget = onlyBudget(text, job);
    if (budget) return again(t, { ...job, budget });
    if (!aboutJob(text, job)) return null;
    if (saidWell(text) && !alsoChanged(text)) return [say("ดีเลยครับ ใช้ใบเสนอเดิมได้ แต่ตอนสมัครให้แถลงสุขภาพตามจริงทุกข้อนะครับ", [CLIP_BUTTON, PREP_SAY.pdf])];
    if (saidIll(text) && !alsoChanged(text) && !productIn(text)) return [illnessReply(text, job)];
    return change(t, job);
  });
}
