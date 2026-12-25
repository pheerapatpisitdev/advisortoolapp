import { beforeEach, describe, expect, it, vi } from "vitest";

/* the tables in memory, as tests/line/talk.test.ts keeps them, with rows put in and counted */
const db: Record<string, Record<string, unknown>[]> = {};
let noColumn = false;
function from(name: string) {
  const rows = (db[name] ??= []);
  let patch: Record<string, unknown> | null = null;
  let cols = "";
  const eq: [string, unknown][] = [];
  const q = {
    select: (c: string) => { cols = c; return q; }, order: () => q, limit: () => q, is: () => q, gte: () => q, in: () => q, lt: () => q,
    eq: (k: string, v: unknown) => { eq.push([k, v]); return q; },
    update: (p: Record<string, unknown>) => { patch = p; return q; },
    insert: async (r: Record<string, unknown>) => { rows.push(r); return { error: null }; },
    then: (ok: (v: unknown) => void) => {
      if (noColumn && (cols.includes("prep_draft") || (patch && "prep_draft" in patch))) return ok({ data: null, error: { message: "column prep_draft does not exist" } });
      const hit = rows.filter((r) => eq.every(([k, v]) => !(k in r) || r[k] === v));
      if (patch) { for (const r of hit) Object.assign(r, JSON.parse(JSON.stringify(patch))); return ok({ data: null, error: null }); }
      ok({ data: JSON.parse(JSON.stringify(hit)), count: hit.length, error: null });
    },
  };
  return q;
}
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({ from }) }));
const person = { kind: "unitos", agentId: "A1", code: "1", name: "ตัวแทน", tenantId: "t", tenantSlug: "t", tenantName: "t", trial: false, staff: null };
const viewerOfAgent = vi.fn(async () => person as unknown);
vi.mock("@/lib/auth/viewer", () => ({ viewerOfAgent }));
vi.mock("@/lib/members/access", () => ({ memberAccess: async () => ({}), passOpen: () => true, PASS_EXPIRED: "หมดอายุ" }));
vi.mock("@/lib/quote-video/check-input", async (orig) => ({ ...(await orig<object>()), payAndPen: async () => [[], true] }));
const costView = vi.fn(async () => ({ kind: "wallet", satang: 8450 }) as unknown);
vi.mock("@/lib/quote-video/make", () => ({ costView, videoPrice: () => 500, clipEstimates: async () => ({}) }));
const startQuoteClip = vi.fn(async () => ({ ok: true, id: "v" }));
vi.mock("@/lib/quote-video/start", () => ({ startQuoteClip, NOT_PRICED: "x" }));
vi.mock("@/lib/quote-video/fail-alert", () => ({ clipWhat: () => "", lineVideo: async () => null, pushesNearFull: async () => false }));
let says: unknown[] = [];
const prompts: { task: string; messages: { role: string; content: string }[] }[] = [];
const chat = vi.fn(async (o: { task: string; messages: { role: string; content: string }[] }) => {
  prompts.push(o);
  const next = says.shift();
  if (next === undefined || next instanceof Error) throw next ?? new Error("AI off");
  return { text: JSON.stringify(next) } as unknown;
});
vi.mock("@/lib/ai/client", () => ({ chat, withTurnDeadline: async (_ms: number, run: () => Promise<unknown>) => run(), BudgetExceeded: class extends Error {}, TurnTimeout: class extends Error {} }));

const { answerPrep } = await import("@/lib/line/prep");
const { assistedAgent } = await import("@/lib/line/quote-store");
const { closeTill } = await import("@/lib/line/talk-bill");
const { answerClipChat } = await import("@/lib/line/clip-order-run");
const { FREE_PREPS, PREP, PREP_DAYS, freshJob, monthStart } = await import("@/lib/line/prep-store");
const { budgetOf, pressed, saidIll, startsPrep } = await import("@/lib/line/prep-read");
const { checkedBrief, checkedDraft, checkedWhy } = await import("@/lib/line/prep-ai");
const { chosen, optionsIn } = await import("@/lib/line/prep-plan");
const { priceQuote } = await import("@/lib/line/premium-chat");

type Msg = { type: string; text?: string; altText?: string; contents?: unknown; quickReply?: { items: { action: { label: string; text: string } }[] } };
type Hist = { role: "user" | "assistant"; content: string }[];
let sent = true;
const say = async (text: string, history: Hist = []) => {
  const till = {};
  const m = (await answerPrep(text, (await assistedAgent("U"))!, history, till)) as Msg[] | null;
  await closeTill(till, sent);
  return m;
};
const row = () => db.ins_agent_line[0] as { prep_draft: Record<string, unknown> | null; quote_draft: Record<string, unknown> | null; clip_draft: Record<string, unknown> | null };
const all = (m: Msg[] | null) => JSON.stringify(m);
const buttons = (m: Msg) => (m.quickReply?.items ?? []).map((i) => i.action.text);
const brief = (o: object = {}) => ({ about: "brief", customer: null, sex: null, age: null, budget: null, per: null, focus: null, hasHealth: null, family: null, ...o });
const ORDER = "พรุ่งนี้นัดคุณสมชาย อายุ 40 งบ 3 หมื่น เตรียมให้หน่อย";
const FIRST = brief({ customer: "สมชาย", sex: "M", age: 40, budget: 30000 });
const DRAFT = "สวัสดีครับคุณสมชาย พรุ่งนี้เจอกันนะครับ ผมเตรียมทางเลือกไว้ให้ดูแล้วครับ";
const price = (d: Parameters<typeof priceQuote>[0]) => priceQuote(d, [[], true]);
const m40 = { sex: "M" as const, age: 40 };

/** the job as it stands after the whole first set */
async function ready() {
  says = [FIRST];
  await say(ORDER);
  says = [];
  return say("ต่อปี");
}

beforeEach(() => {
  for (const k of Object.keys(db)) delete db[k];
  db.ins_agent_line = [{ agent_id: "A1", line_user_id: "U", assistant_on: true, quote_draft: null, clip_draft: null, prep_draft: null }];
  says = []; prompts.length = 0; noColumn = false; sent = true;
  chat.mockClear(); startQuoteClip.mockClear(); viewerOfAgent.mockResolvedValue(person);
});

describe("what starts a job", () => {
  it.each([ORDER, "พรุ่งนี้นัดลูกค้า หญิง 35 งบเดือนละ 3,000", "ช่วยจัดแผนให้ลูกค้าหน่อย ชาย 45 งบปีละ 5 หมื่น", "เตรียมข้อมูลไปคุยกับคุณมานะ อายุ 50 ให้หน่อย", "เตรียมนัดคุณนภา ให้หน่อย", "มะรืนนี้นัดคุณวิชัย เจ้าของร้านอาหาร มีลูก 8 ขวบ กับ 12 ขวบ ผ่อนบ้านอยู่ ตัวเขา 47 งบปีละ 6 หมื่น จัดให้หน่อย"])("%s", (t) => expect(startsPrep(t)).toBe(true));
  it.each(["ชาย 40 งบ 3,000", "LP ชาย 35 ทุน 1 ล้าน", "เตรียมเอกสารอะไรบ้าง", "ช่วยจัดให้หน่อย iHealthy หญิง 35 แผน 2", "พรุ่งนี้นัดลูกค้า", "ทำคลิปให้ลูกค้าหน่อย", "คุณสมชาย อายุ 40 อยากได้บำนาญ งบ 3 หมื่น เตรียมให้หน่อย"])("not %s", (t) => expect(startsPrep(t)).toBe(false));
  it("a budget's period is asked only where it could be either", () => {
    expect(budgetOf("งบ 3 หมื่น")).toEqual({ baht: 30000 });
    expect(budgetOf("งบ 3,000")).toEqual({ baht: 3000, per: "month" });
    expect(budgetOf("งบปีละ 3 หมื่น")).toEqual({ baht: 30000, per: "year" });
    expect(budgetOf("งบ 2 แสน")).toEqual({ baht: 200000, per: "year" });
  });
});

describe("the arrangements", () => {
  const list = optionsIn(price, m40, { baht: 30_000, per: "year" });
  it("are all inside the budget, and each total is the sum of its parts", () => {
    expect(list.length).toBeGreaterThan(4);
    for (const o of list) {
      expect(o.total).toBeLessThanOrEqual(30_000);
      expect(o.total).toBe(o.pieces.reduce((s, p) => s + p.price, 0));
    }
  });
  it("by rule are the mockup's three", () => {
    expect(chosen(list, undefined, 3).map((o) => o.total)).toEqual([27_772, 23_320, 29_832]);
    expect(chosen(list, "family", 2).map((o) => o.total)).toEqual([29_832, 29_160]);
  });
  it("leave health out for a customer who has it", () => {
    expect(optionsIn(price, m40, { baht: 30_000, per: "year" }, true).every((o) => o.pieces.every((p) => p.pick.product !== "IHEALTHY"))).toBe(true);
  });
  it.each([[5, 40_000], [19, 20_000], [30, 60_000], [55, 60_000], [65, 90_000], [70, 120_000]])("hold at age %i", (age, baht) => {
    for (const sex of ["M", "F"] as const) for (const per of ["year", "month"] as const) {
      const b = { baht: per === "year" ? baht : Math.round(baht / 12), per };
      for (const o of optionsIn(price, { sex, age }, b)) expect(o.total).toBeLessThanOrEqual(b.baht);
    }
  });
});

describe("the first set", () => {
  it("asks the one thing that cannot be guessed, then sends five messages at once", async () => {
    says = [FIRST];
    const q = (await say(ORDER))!;
    expect(q).toHaveLength(1);
    expect(q[0].text).toBe("ได้ครับ ขอเช็กอย่างเดียว งบ 30,000 นี่ต่อปีใช่ไหมครับ");
    expect(buttons(q[0])).toEqual(["ต่อปี", "ต่อเดือน"]);
    says = [{ pick: ["A"], why: "", draft: "" }];
    const m = (await say("ต่อปี"))!;
    expect(m.map((x) => x.type)).toEqual(["flex", "image", "image", "flex", "text"]);
    const card = all([m[0]]);
    for (const w of ["เตรียมนัดคุณสมชายให้แล้ว", "ชาย 40 · งบปีละ 30,000 · ได้ 3 ทางเลือก", "27,772", "20,020", "7,752", "3,000,000", "850,000", "1,150,000", "23,320", "10,000,000", "29,832", "5,150,000", "เปิด PDF ใบสุขภาพ"]) expect(card).toContain(w);
    expect(all([m[3]])).toContain('"type":"clipboard"');
    expect(all([m[3]])).toContain("สวัสดีครับคุณสมชาย พรุ่งนี้เจอกันตามนัดนะครับ");
    expect(m[4].text).toContain("3. มีโรคประจำตัว");
    expect(buttons(m[4])).toEqual(["ลดงบลง", "เน้นสุขภาพ", "เน้นครอบครัว", "ทำคลิปให้ลูกค้าคนนี้"]);
  });
  it("the AI's choice is taken from the list, its words only when they pass", async () => {
    says = [brief({ ...FIRST, per: "year" })];
    await say("พรุ่งนี้นัดคุณสมชาย อายุ 40 งบปีละ 3 หมื่น เตรียมให้หน่อย");
    const sentList = JSON.parse(prompts.at(-1)!.messages[1].content).รายการ as { แบบ: string; แนว: string }[];
    const lp = sentList.find((x) => x.แนว.includes("Life Protect"))!.แบบ;
    const h = sentList.find((x) => x.แนว.startsWith("เน้นสุขภาพ"))!.แบบ;
    says = [FIRST, { pick: [lp, "Z", lp, h], why: "เลือกแบบแรกขึ้นก่อน เพราะเบี้ยถูกที่สุด 99 บาท", draft: DRAFT }];
    const m = (await say("พรุ่งนี้นัดคุณสมชาย อายุ 40 งบปีละ 3 หมื่น เตรียมให้หน่อย"))!;
    expect(all([m[0]])).toContain("1. เน้นครอบครัว · Life Protect");
    expect(all(m)).not.toContain("99 บาท");
    expect(all(m)).toContain(DRAFT);
  });
  it("a child's age is not the customer's", async () => {
    says = [brief({ customer: "สมชาย", sex: "M", age: 40, budget: 30000, per: "year", family: true })];
    await say("นัดคุณสมชาย มีลูก 8 ขวบ ตัวเขาอายุ 40 งบปีละ 3 หมื่น เตรียมให้หน่อย");
    expect(row().prep_draft).toMatchObject({ age: 40, sex: "M", budget: { baht: 30000, per: "year" } });
  });
  it("a budget too small says what the least costs", async () => {
    says = [brief({ customer: "สมชาย", sex: "M", age: 40, budget: 6000, per: "year" })];
    const m = (await say("นัดคุณสมชาย อายุ 40 งบปีละ 6,000 เตรียมให้หน่อย"))!;
    expect(m[0].text).toContain("7,752");
    expect((await say("ปีละ 8,000"))![0].altText).toContain("7,752");
  });
  it("with the AI off it is today's question, and nothing is kept", async () => {
    const m = (await say(ORDER))!;
    expect(m[0].text).toBe("ชาย 40 คิดเบี้ยแบบไหนครับ");
    expect(row().prep_draft).toBeNull();
    expect(chat).toHaveBeenCalledTimes(1);
  });
  it("before its column is there nothing of this happens", async () => {
    noColumn = true;
    expect(await say(ORDER)).toBeNull();
    expect(chat).not.toHaveBeenCalled();
  });
  it("speaks ค่ะ for an agent who does", async () => {
    says = [brief({ ...FIRST, per: "year" })];
    const m = (await say("พรุ่งนี้นัดคุณสมชาย อายุ 40 งบปีละ 3 หมื่น เตรียมให้หน่อยค่ะ"))!;
    expect(all([m[3]])).toContain("สวัสดีค่ะคุณสมชาย");
    expect(all([m[3]])).not.toMatch(/ครับ|ผม/);
  });
});

describe("the brief changes", () => {
  it("a day later, with the quote long forgotten: two arrangements against each other", async () => {
    await ready();
    row().prep_draft!.at = new Date(Date.now() - 26 * 3_600_000).toISOString();
    says = [brief({ focus: "family", hasHealth: true, family: true })];
    const m = (await say("เขามีประกันกลุ่มที่ทำงานแล้ว มีลูก 2 คน ห่วงลูกมากกว่า"))!;
    expect(m.map((x) => x.type)).toEqual(["flex", "image", "image", "text"]);
    const card = all([m[0]]);
    for (const w of ["จัดใหม่ให้แล้ว · เน้นครอบครัว", "วงเงินสูงกว่า", "29,832", "5,150,000", "5,000,000", "150,000", "เบี้ยคงที่", "29,160", "1,800,000", "900,000", "เท่าเดิม", "ใช้มรดก 5 ล้าน", "ใช้ Life Protect"]) expect(card).toContain(w);
    expect(card).not.toContain("iHealthy");
    expect(m[3].text).toBe("ลองถามคุณสมชายว่า อยากได้วงเงินสูงช่วงลูกยังเล็ก หรืออยากได้เบี้ยคงที่และจ่ายจบครับ");
    expect(buttons(m[3])).toEqual(["ทำคลิปให้ลูกค้าคนนี้", "ขอ PDF", "ร่างข้อความใหม่"]);
  });
  it("buttons and a new budget need no AI", async () => {
    await ready();
    chat.mockClear();
    expect((await say("เน้นสุขภาพ"))![0].altText).toContain("จัดใหม่ให้แล้ว · เน้นสุขภาพ");
    expect(buttons((await say("ลดงบลง"))![0])).toEqual(["งบปีละ 24,000", "งบปีละ 18,000"]);
    expect(all(await say("งบปีละ 24,000"))).toContain("งบปีละ 24,000");
    expect(row().prep_draft).toMatchObject({ budget: { baht: 24000, per: "year" }, focus: "health" });
    expect(chat).not.toHaveBeenCalled();
  });
  it("ใช้แบบ 1 puts the quote on the table for the rest of the assistant", async () => {
    await ready();
    const m = (await say("ใช้แบบ 1"))!;
    expect(m.map((x) => x.type)).toEqual(["image", "image", "text"]);
    expect(row().quote_draft).toMatchObject({ product: "IHEALTHY", plan: "SMART", sex: "M", age: 40, customer: "สมชาย" });
    expect((await say("ดูใบเสนอแบบ 3"))![1].text).toContain("มรดก 5 ล้าน");
  });
  it("another customer, a plan by name and a question of the contract are not this job's", async () => {
    await ready();
    chat.mockClear();
    for (const t of ["สุขภาพ หญิง 35 งบ 3,000", "LP ชาย 35 ทุน 1 ล้าน", "iHealthy รอคอยกี่วัน", "ยอดเงินในกระเป๋า", "ขอคลิป"]) expect(await say(t)).toBeNull();
    expect(chat).not.toHaveBeenCalled();
    says = [brief({ about: "other" })];
    expect(await say("ลูกค้าถามว่าเคลมยังไง")).toBeNull();
  });
  it("with the AI off the job stays, and the buttons still work", async () => {
    await ready();
    const m = (await say("เขาห่วงลูกมากกว่า"))!;
    expect(buttons(m[0])).toEqual(["เน้นครอบครัว", "เน้นสุขภาพ", "ลดงบลง"]);
    expect(row().prep_draft).toMatchObject({ sent: true });
  });
});

describe("an illness", () => {
  it("is the company's to decide, and is never written down", async () => {
    await ready();
    chat.mockClear();
    const m = (await say("ลืมบอก เขาเป็นเบาหวาน ทำได้ไหม"))!;
    expect(m[0].text).toContain("บริษัทเป็นคนพิจารณา");
    expect(m[0].text).toContain("ผลน้ำตาลครั้งล่าสุดเท่าไร");
    expect(buttons(m[0])).toEqual(["คิดคนต่อไป", "จบงานนี้"]);
    expect(JSON.stringify(row())).not.toContain("เบาหวาน");
    expect(chat).not.toHaveBeenCalled();
  });
});

describe("whose illness", () => {
  it.each(["พ่อเขาเพิ่งเป็นมะเร็ง เลยกลัวโรคร้ายแรงมาก", "แม่ป่วยเป็นเบาหวาน", "เขาไม่มีโรคประจำตัว", "เขากลัวเป็นมะเร็ง"])("not the customer's: %s", (t) => expect(saidIll(t)).toBe(false));
  it.each(["เขาเป็นเบาหวาน", "ลูกค้าเป็นมะเร็ง", "พี่เขาเป็นความดัน", "พ่อเป็นมะเร็ง ตัวเขาเป็นเบาหวาน"])("the customer's: %s", (t) => expect(saidIll(t)).toBe(true));
  it("a parent's cancer turns the job to serious illness", async () => {
    await ready();
    says = [brief({ focus: "illness" })];
    expect((await say("พ่อเขาเพิ่งเป็นมะเร็ง เลยกลัวโรคร้ายแรงมาก"))![0].altText).toContain("เน้นโรคร้ายแรง");
  });
});

describe("the clip", () => {
  it("waits on its price, and is not sent to the customer", async () => {
    await ready();
    const m = (await say("เอามรดก 5 ล้าน ทำคลิปให้ด้วย แล้วส่งให้ลูกค้าเลย"))!;
    const card = all([m[0]]);
    for (const w of ["ยืนยันก่อนทำคลิป", "ยืนยันทำคลิป 5 บาท", "ยังไม่ทำ", "29,832", "คุณสมชาย · ชาย 40"]) expect(card).toContain(w);
    expect(m[1].text).toContain("ผมส่งแทนไม่ได้");
    expect(startQuoteClip).not.toHaveBeenCalled();
    expect(await say("ยืนยันทำคลิป 5 บาท")).toBeNull();
    await answerClipChat("ยืนยันทำคลิป 5 บาท", "U", null, "A1");
    expect(startQuoteClip).toHaveBeenCalledTimes(1);
  });
  it("the menu's own ทำคลิป is not about this customer", async () => {
    await ready();
    expect(await say("ทำคลิป")).toBeNull();
  });
  it("of two policies asks which; ยังไม่ทำ takes nothing", async () => {
    await ready();
    expect(buttons((await say("ทำคลิปให้ลูกค้าคนนี้"))![0])).toEqual(["ทำคลิป iHealthy Smart", "ทำคลิป มรดก 1 ล้าน"]);
    expect(all(await say("ทำคลิป มรดก 1 ล้าน"))).toContain("ยืนยันทำคลิป 5 บาท");
    expect((await say("ยังไม่ทำ"))![0].text).toContain("ไม่มีการหักเงิน");
    expect(row().clip_draft).toBeNull();
    expect(startQuoteClip).not.toHaveBeenCalled();
  });
});

describe("free, counted and measured", () => {
  it("one use a job, written once the reply is out, with its cost beside it", async () => {
    await ready();
    const uses = () => db.ins_audit.filter((r) => r.action === PREP);
    expect(uses()).toHaveLength(1);
    expect(uses()[0]).toMatchObject({ agent_id: "A1", target: row().prep_draft!.id, detail: { costThb: 0 } });
    await say("เน้นครอบครัว");
    expect(uses()).toHaveLength(1);
  });
  it("a reply LINE did not take is not counted", async () => {
    sent = false;
    await ready();
    expect(db.ins_audit ?? []).toHaveLength(0);
  });
  it("past the month's count it says so, before any AI is asked", async () => {
    db.ins_audit = Array.from({ length: FREE_PREPS }, () => ({ agent_id: "A1", action: PREP }));
    expect((await say(ORDER))![0].text).toContain(`ครบ ${FREE_PREPS} ครั้ง`);
    expect(chat).not.toHaveBeenCalled();
  });
  it("the month is Thailand's", () => {
    expect(monthStart(new Date("2026-12-31T18:00:00Z")).toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });
});

describe("the end of a job", () => {
  it("จบงานนี้ deletes it, and so do seven days", async () => {
    await ready();
    await say("จบงานนี้");
    expect(row().prep_draft).toBeNull();
    expect((await say("ใช้แบบ 1"))![0].text).toContain("หมดเวลา");
    const at = (days: number) => ({ id: "x", at: new Date(Date.now() - days * 86_400_000).toISOString() });
    expect(freshJob(at(PREP_DAYS - 0.1))).toBeTruthy();
    expect(freshJob(at(PREP_DAYS + 0.1))).toBeNull();
  });
});

describe("what the AI writes", () => {
  it("a brief holds only what was said", () => {
    expect(checkedBrief(brief({ customer: "สมหญิง", age: 41, budget: 50000 }), ORDER)).toEqual({ about: "brief" });
    expect(checkedBrief({ about: "x" }, ORDER)).toBeNull();
  });
  it("a draft with a figure, a plan, an illness or the wrong name or voice is not sent", () => {
    const job = { id: "x", at: "", customer: "สมชาย" };
    expect(checkedDraft(DRAFT, job, false)).toBe(DRAFT);
    for (const t of [`${DRAFT} เบี้ย 20,000`, `${DRAFT} iHealthy`, `${DRAFT} เรื่องเบาหวานด้วย`, DRAFT.replace("สมชาย", "สมหญิง")]) expect(checkedDraft(t, job, false)).toBeNull();
    expect(checkedDraft(DRAFT, job, true)).toBeNull();
    expect(checkedWhy("เลือกแบบแรกขึ้นก่อน เพราะดีที่สุด")).toBeNull();
  });
  it("the customer is never made the writer", () => {
    expect(checkedDraft("สวัสดีค่ะคุณแพรว แพรวเตรียมข้อมูลไว้ให้แล้วนะคะ", { id: "x", at: "", customer: "แพรว" }, true)).toBeNull();
  });
  it("buttons are read as they are sent", () => {
    expect(pressed("ใช้มรดก 5 ล้าน")).toMatchObject({ kind: "use", product: "LEGACY" });
    expect(pressed("ใช้ Life Protect")).toMatchObject({ kind: "use", product: "LIFEPROTECT" });
    expect(pressed("ดูใบเสนอแบบ 2")).toMatchObject({ kind: "see", no: 2 });
    expect(pressed("ใช้เวลากี่วัน")).toBeNull();
  });
});
