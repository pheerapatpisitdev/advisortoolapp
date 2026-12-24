import { beforeEach, describe, expect, it, vi } from "vitest";

/* the tables in memory; every filter a query was given is kept, so a test can say whose rows were asked for */
const db: Record<string, Record<string, unknown>[]> = {};
const asked: { table: string; eq: [string, unknown][] }[] = [];
function from(name: string) {
  const rows = (db[name] ??= []);
  let patch: Record<string, unknown> | null = null;
  const eq: [string, unknown][] = [];
  asked.push({ table: name, eq });
  const q = {
    select: () => q, order: () => q, limit: () => q, is: () => q, neq: () => q, gte: () => q, in: () => q, maybeSingle: () => q,
    eq: (k: string, v: unknown) => { eq.push([k, v]); return q; },
    update: (p: Record<string, unknown>) => { patch = p; return q; },
    then: (ok: (v: unknown) => void) => {
      const hit = rows.filter((r) => eq.every(([k, v]) => !(k in r) || r[k] === v));
      if (patch) { for (const r of hit) Object.assign(r, JSON.parse(JSON.stringify(patch))); return ok({ data: null, error: null }); }
      ok({ data: JSON.parse(JSON.stringify(hit)), count: hit.length, error: null });
    },
  };
  return q;
}
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({ from }) }));
const viewerOfAgent = vi.fn(async (id: string) => ({ kind: "unitos", agentId: id, code: "1", name: "สมหญิง", tenantId: "t", tenantSlug: "t", tenantName: "t", trial: false, staff: null }) as unknown);
vi.mock("@/lib/auth/viewer", () => ({ viewerOfAgent }));
vi.mock("@/lib/quote-video/check-input", async (orig) => ({ ...(await orig<object>()), payAndPen: async () => [[], true] }));
const walletStatus = vi.fn(async (_id: string) => ({ satang: 8450, own: 5000, credit: 3450, frozen: false }));
const walletEntries = vi.fn(async (_id: string, _n: number) => [{ id: "1", kind: "charge", amountSatang: -500, creditSatang: 0, round: "quote-video", note: null, createdAt: "2026-12-20T05:00:00Z" }]);
vi.mock("@/lib/wallet/store", async () => ({ walletStatus, walletEntries, walletPrices: async () => ({ videoClassic: 500, videoMotion: 1000, videoLongClassic: 800, drawStandard: 100, drawSharp: 200, lineAsk: 50 }) }));
// who pays is tests/line/talk-bill.test.ts; here nobody does
vi.mock("@/lib/line/talk-bill", async (orig) => ({ ...(await orig<object>()), openBill: async () => ({ ok: true, bill: { kind: "free" } }) }));
/** what the models are made to say, in order; everything is checked as a real answer would be */
let says: unknown[] = [];
const prompts: { task: string; messages: { role: string; content: string }[] }[] = [];
const chat = vi.fn(async (o: { task: string; messages: { role: string; content: string }[] }) => {
  prompts.push(o);
  const next = says.shift();
  if (next === undefined || next instanceof Error) throw next ?? new Error("AI off");
  return { text: typeof next === "string" ? next : JSON.stringify(next) } as unknown;
});
vi.mock("@/lib/ai/client", () => ({ chat, withTurnDeadline: async (_ms: number, run: () => Promise<unknown>) => run(), BudgetExceeded: class extends Error {}, TurnTimeout: class extends Error {} }));

const { answerTalk, notHere, plainEnough, talkDraft, withWords } = await import("@/lib/line/talk");
const { assistedAgent } = await import("@/lib/line/quote-store");
const { figuresIn, judged, smallWords, strangers } = await import("@/lib/line/talk-check");
const { checkedTalk } = await import("@/lib/line/talk-read");
const { nearNotes, NO_WAITING, numbered, onlyPlans, shown, talkKnowledge, waitingLines } = await import("@/lib/line/talk-knowledge");
const { chatBefore } = await import("@/lib/line/talk-memory");
const { assembleKnowledge } = await import("@/lib/copilot/knowledge");

type Message = { type: string; text?: string; altText?: string; quickReply?: { items: { action: { label: string; text: string } }[] } };
type History = { role: "user" | "assistant"; content: string }[];
const say = async (text: string, history: History = []) => (await answerTalk(text, "Uon", (await assistedAgent("Uon"))!, history)) as Message[] | null;
const read = (o: object) => ({ about: "quote", product: null, plan: null, sex: null, age: null, sum: null, budget: null, per: null, question: "", plans: [], account: null, say: "", ...o });
/** the number of the line holding these words, as the last answer prompt showed it */
const lineOf = (words: string) => {
  const sys = prompts.at(-1)!.messages[0].content;
  return Number(/^\[(\d+)\]/.exec(sys.split("\n").find((l) => l.startsWith("[") && l.includes(words)) ?? "")?.[1]);
};

beforeEach(() => {
  for (const k of Object.keys(db)) delete db[k];
  db.ins_agent_line = [{ agent_id: "A1", line_user_id: "Uon", assistant_on: true, quote_draft: null, clip_draft: null }];
  says = []; prompts.length = 0; asked.length = 0; chat.mockClear(); walletStatus.mockClear(); walletEntries.mockClear();
});

describe("the figures of a worded answer", () => {
  it("are read as people write them", () => {
    expect(figuresIn("รอคอยเก้าสิบวัน 1.5 ล้าน")).toEqual([{ value: 90, unit: "วัน" }, { value: 1_500_000 }]);
    expect(figuresIn("รอห้าปี ได้สองเท่า")).toEqual([{ value: 5, unit: "ปี" }, { value: 2, unit: "เท่า" }]);
    expect(figuresIn("iSmart 80/6 กับ CI 123 และ WLF19H")).toEqual([]);
  });
  it("must stand in the source with the same unit", () => {
    expect(strangers("รอ 120 วัน", ["รอคอย 30 วัน · บางโรค 120 วัน"])).toEqual([]);
    expect(strangers("รอ 90 วัน", ["รอคอย 30 วัน · คุ้มครอง 90 โรค"])).toHaveLength(1);
    expect(strangers("รับอายุ 0 ถึง 75 ปี", ["อายุ 0–75 ปี"])).toEqual([]);
    expect(strangers("ทุน 1 ล้าน", ["ทุน 1,000,000 บาท"])).toEqual([]);
  });
  const lines = numbered("## iHealthy Ultra\n- ระยะรอคอย 30 วัน\n## iShield (รหัส ISHIELD)\n- รอคอย 90 วัน");
  it("an answer is kept only when the lines it names hold it", () => {
    expect(judged("iHealthy รอ 30 วันครับ", [1], lines, [])).toMatchObject({ ok: true });
    expect(judged("iHealthy รอ 90 วันครับ", [1], lines, [])).toMatchObject({ ok: false, why: "figure" });
    // the right figure of the wrong plan
    expect(judged("iHealthy รอ 90 วันครับ", [2], lines, [])).toMatchObject({ ok: false, why: "plan" });
    expect(judged("ทำได้ครับ", [], lines, [])).toMatchObject({ ok: false, why: "none" });
    expect(judged("ดูที่ https://x.com รอ 30 วัน", [1], lines, [])).toMatchObject({ ok: false, why: "words" });
    expect(judged("เดี๋ยวแอดมินจะติดต่อกลับครับ", [1], lines, [])).toMatchObject({ ok: false, why: "words" });
  });
  it("rules that name no plan stand for the plan asked about", () => {
    const papers = numbered("## เอกสารที่ใช้\n- สำเนาบัตรประชาชน\n- ใบคำขอ");
    expect(judged("สำหรับ iHealthy ใช้สำเนาบัตรประชาชนครับ กับใบคำขอครับ", [1, 2], papers, [])).toMatchObject({ ok: true, text: "iHealthy ใช้สำเนาบัตรประชาชน กับใบคำขอครับ" });
  });
  it("a note's promise to a customer is not passed on", () => {
    const [n] = numbered("- ยื่นขอทำได้ครับ ผลเป็นของบริษัท เดี๋ยวแอดมินเช็กให้แล้วกลับมาตอบในแชทนี้ 🙏 และแถลงสุขภาพตามจริง");
    expect(n.text).toBe("ยื่นขอทำได้ครับ ผลเป็นของบริษัท และแถลงสุขภาพตามจริง");
    expect(judged("ทำได้ เดี๋ยวแอดมินเช็กให้ครับ", [1], [n], [])).toMatchObject({ ok: false, why: "words" });
  });
  it("a short line may repeat the agent's figures and make no claim", () => {
    expect(smallWords("ดูแผนสุขภาพงบ 3,000 ให้เลยครับ", ["งบสามพัน"], 110)).toBeTruthy();
    expect(smallWords("เบี้ยราว 2,000 ครับ", ["งบสามพัน"], 110)).toBeNull();
    for (const t of ["แผนนี้คุ้มครองมะเร็งด้วยครับ", "ถูกที่สุดแล้วครับ", "เบี้ยจะไม่ขึ้นแน่นอนครับ"]) expect(smallWords(t, [], 110)).toBeNull();
  });
});

describe("what the system holds", () => {
  it("every waiting period comes from the plans' own sheets", () => {
    const w = waitingLines().join("\n");
    expect(w).toContain("iHealthy Ultra (ประกันสุขภาพ): ระยะรอคอย 30 วัน");
    expect(w).toContain("รอ 120 วัน");
    expect(w).toContain("CI 123 (โรคร้ายแรง): ระยะรอคอย 90 วัน");
  });
  it("a plan with none says so by name, and stands beside no figure", async () => {
    const lines = await talkKnowledge("iSmart มีระยะรอคอยกี่วัน", ["ISMART"]);
    const l = lines.find((x) => x.text.startsWith("ระบบไม่มีข้อมูลระยะรอคอยของ"))!;
    for (const n of ["iSmart", "Protection Life", "Life Treasure", "12PL", "บำนาญ 95"]) expect(l.text).toContain(n);
    expect(figuresIn(l.text)).toEqual([]);
    expect(NO_WAITING).not.toContain("ISHIELD");
  });
  it("only the rules of the plans asked about are sent, and the general parts always", async () => {
    const all = await assembleKnowledge("เอกสารสมัคร", { agent: true });
    const few = onlyPlans(all, ["PLB"]);
    expect(few).toContain("(รหัส PLB)");
    expect(few).not.toContain("(รหัส ISMART)");
    expect(few).toContain("เอกสารที่ใช้ประกอบ");
    expect(few.length).toBeLessThan(all.length * 0.7);
    expect(onlyPlans(all, [])).toBe(all);
  });
  it("numbers every line once", () => {
    const l = numbered("## ก\n- หนึ่ง\n### ข\n- สอง");
    expect(l.map((x) => [x.id, x.under])).toEqual([[1, "ก"], [2, "ก › ข"]]);
    expect(shown(l)).toBe("# ก\n[1] หนึ่ง\n\n# ก › ข\n[2] สอง");
  });
});

describe("a premium talked about", () => {
  it("a messy sentence: a line of its own, then the calculators' card", async () => {
    says = [read({ product: "IHEALTHY", sex: "F", age: 42, budget: 5000, per: "month", say: "ได้เลยครับ ดูแผนสุขภาพงบ 5,000 ให้พี่คนนี้" })];
    const m = (await say("พอดีมีพี่คนนึงแกเป็นผู้หญิงนะ อายุสี่สิบสองแล้ว อยากได้ประกันสุขภาพ แกบอกจ่ายไหวเดือนละห้าพัน"))!;
    expect(m[0].text).toBe("ได้เลยครับ ดูแผนสุขภาพงบ 5,000 ให้พี่คนนี้");
    expect(m[1].altText).toMatch(/^iHealthy Ultra \S+ หญิง 42 เดือนละ [\d,]+ บาท$/);
  });
  it("a premium the model made up is dropped, and the card is the same", async () => {
    says = [read({ product: "IHEALTHY", sex: "F", age: 42, budget: 5000, per: "month", say: "ได้ครับ เบี้ยประมาณ 3,999 บาท" })];
    const m = (await say("พอดีมีพี่คนนึงแกเป็นผู้หญิงนะ อายุสี่สิบสองแล้ว อยากได้ประกันสุขภาพ แกบอกจ่ายไหวเดือนละห้าพัน"))!;
    expect(m).toHaveLength(1);
    expect(m[0].altText).toContain("หญิง 42");
  });
  it("a follow-up that needs the chat: the same quote, five years on", async () => {
    await say("หญิง 35 สุขภาพ แผน 3");
    says = [read({ age: 40, say: "ลองขยับอายุให้ดูครับ" })];
    const m = (await say("แล้วถ้าแกแก่กว่านี้สักห้าปีล่ะ"))!;
    expect(m[1].altText).toContain("iHealthy Ultra Silver หญิง 40");
  });
  it("an age nobody said is not used", () => {
    expect(checkedTalk(read({ age: 50 }), "แก่กว่านี้สักห้าปีล่ะ", [], { age: 35, at: "" })!.patch.age).toBeUndefined();
    expect(checkedTalk(read({ age: 40 }), "แก่กว่านี้สักห้าปีล่ะ", [], { age: 35, at: "" })!.patch.age).toBe(40);
  });
  it("the person said before is kept when only the plan is new", () => {
    const d = talkDraft({ product: "IHEALTHY", plan: "SILVER", sex: "F", age: 35, at: "" }, "แล้วถ้าเป็นแบบมรดกสามล้านล่ะ คนเดิม", { product: "LEGACY", sex: "F", age: 35, sum: 3_000_000 });
    expect(d.draft).toMatchObject({ product: "LEGACY", tier: 3, sex: "F", age: 35 });
    expect(d.draft.plan).toBeUndefined();
  });
  it("a quote made from a budget keeps it when only the age moves, and gives it up for another plan", () => {
    const q = { product: "IHEALTHY" as const, sex: "F" as const, age: 42, budget: { baht: 5000, per: "month" as const }, at: "" };
    expect(talkDraft(q, "แล้วถ้าแกรออีกสักห้าปีค่อยทำล่ะ", { product: "IHEALTHY", plan: "GOLD", age: 47 }).draft).toMatchObject({ age: 47, budget: q.budget });
    expect(talkDraft(q, "แพงไปอะ มีถูกกว่านี้ไหม", { plan: "BRONZE" }).draft).toMatchObject({ plan: "BRONZE" });
  });
  it("words that name another plan, or a month's price, are not said over a card", () => {
    const card = [{ type: "flex" as const, altText: "iHealthy Ultra Silver หญิง 47 ปีละ 46,460 บาท", contents: {} }];
    expect(withWords("ถ้าอายุสี่สิบเจ็ดปี เบี้ยสำหรับแผน Gold จะเป็นแบบนี้ครับ", card)).toHaveLength(1);
    expect(withWords("จัดใบเสนอเบี้ยรายเดือนให้ครับ", card)).toHaveLength(1);
    expect(withWords("ได้ครับ แผน 4 เป็นแบบนี้", card)).toHaveLength(1);
    expect(withWords("ถ้ารอถึง 47 จะเป็นแบบนี้ครับ", card)).toHaveLength(2);
    expect(withWords("ลองดู Silver แทนนะครับ", card)).toHaveLength(2);
  });
  it("a question back keeps the line in the same bubble, and its buttons", async () => {
    says = [read({ product: "IHEALTHY", say: "ได้ครับ ดูให้คุณแม่เลย" })];
    const m = (await say("อยากหาประกันสุขภาพให้คุณแม่ของลูกค้าหน่อย ช่วยดูทีนะ"))!;
    expect(m).toHaveLength(1);
    expect(m[0].text).toMatch(/^ได้ครับ ดูให้คุณแม่เลย\n/);
    expect(m[0].quickReply!.items.length).toBeGreaterThan(1);
  });
  it.each(["หญิง 35 สุขภาพ งบ 3,000", "LP ชาย 35 ทุน 1 ล้าน", "เทียบทั้ง 6 แผน"])("%s: read by the rules, no AI", async (t) => {
    expect(plainEnough(t, null)).toBe(true);
    expect(await say(t)).not.toBeNull();
    expect(chat).not.toHaveBeenCalled();
  });
});

describe("a question", () => {
  it("is answered from the lines, whole again from the chat before it", async () => {
    says = [read({ about: "ask", question: "ประกันสุขภาพ iHealthy Ultra มีระยะรอคอยกี่วัน", plans: ["IHEALTHY"] })];
    chat.mockImplementationOnce(async (o) => { prompts.push(o); return { text: JSON.stringify(says.shift()) } as unknown; });
    chat.mockImplementationOnce(async (o) => { prompts.push(o); return { text: JSON.stringify({ lines: [lineOf("iHealthy Ultra (ประกันสุขภาพ)")], reply: "เจ็บป่วยทั่วไปรอ 30 วันครับ ส่วนบางโรคอย่างไส้เลื่อนหรือต้อกระจกรอ 120 วัน" }) } as unknown; });
    expect((await say("แล้วรอกี่วันถึงจะเคลมได้อะ", [{ role: "user", content: "หญิง 35 สุขภาพ แผน 3" }]))![0].text).toContain("30 วัน");
    // the chat before it reached the model
    expect(prompts[0].messages[1].content).toContain("หญิง 35 สุขภาพ แผน 3");
  });
  it("a wrong figure never goes out: the line itself does", async () => {
    chat.mockImplementationOnce(async (o) => { prompts.push(o); return { text: JSON.stringify(read({ about: "ask", question: "iShield รอคอยกี่วัน", plans: ["ISHIELD"] })) } as unknown; });
    chat.mockImplementationOnce(async (o) => { prompts.push(o); return { text: JSON.stringify({ lines: [lineOf("iShield (โรคร้ายแรง)")], reply: "iShield รอ 60 วันครับ" }) } as unknown; });
    const t = (await say("ไอ้ตัวโรคร้ายแรงนี่ต้องรอกี่วันเหรอ"))![0].text!;
    expect(t).toMatch(/^ข้อมูลในระบบเขียนไว้แบบนี้ครับ/);
    expect(t).toContain("90 วัน");
    expect(t).not.toContain("60 วัน");
  });
  it("nothing on it in the system: said plainly, with no guess", async () => {
    says = [read({ about: "ask", question: "iHealthy เคลมที่ญี่ปุ่นใช้ล่ามฟรีไหม", plans: ["IHEALTHY"] }), { lines: [], reply: "น่าจะได้ครับ", missing: "" }, { lines: [], reply: "น่าจะได้ครับ", missing: "บริการล่ามในต่างประเทศ" }];
    const t = (await say("ถ้าไปเคลมที่ญี่ปุ่นมีล่ามให้ฟรีไหมอะ"))![0].text!;
    expect(t).toBe("เรื่องบริการล่ามในต่างประเทศ ในระบบยังไม่มีข้อมูลครับ ผมไม่อยากเดา แนะนำให้เช็กกับบริษัทก่อนตอบลูกค้านะครับ");
    expect(notHere("ดู http://x", [])).toMatch(/^เรื่องนี้ในระบบ/);
  });
  it("a waiting period the system lacks: said at once, whatever the model words", async () => {
    says = [read({ about: "ask", question: "iSmart 80/6 มีระยะรอคอยกี่วัน", plans: ["iSmart 80/6"] })];
    chat.mockImplementationOnce(async (o) => { prompts.push(o); return { text: JSON.stringify(says.shift()) } as unknown; });
    chat.mockImplementationOnce(async (o) => { prompts.push(o); return { text: JSON.stringify({ lines: [lineOf("ระบบไม่มีข้อมูลระยะรอคอย")], reply: "น่าจะ 30 วันครับ", missing: "ระยะรอคอยของ iSmart" }) } as unknown; });
    expect((await say("แล้วของ iSmart ล่ะรอกี่วัน"))![0].text).toMatch(/^เรื่องระยะรอคอยของ iSmart ในระบบยังไม่มีข้อมูลครับ/);
    expect(chat).toHaveBeenCalledTimes(2);
  });
  it("only the notes near the question are sent, each on one line", () => {
    const lib = ["## ก", "- x", "## บันทึกของตัวแทนเอง (ใน)", ...["ไปเคลมที่ญี่ปุ่นได้ไหม", "จ่ายเบี้ยผ่านแอปยังไง", "ทำประกันให้ลูกได้ไหม"].map((q) => `- ถาม: ${q}\n  ตอบ: ได้`), "", "## ท้าย", "- y"].join("\n");
    const near = nearNotes(lib, "เคลมที่ญี่ปุ่น", 1);
    expect(near).toContain("- ถาม: ไปเคลมที่ญี่ปุ่นได้ไหม ตอบ: ได้");
    expect(near).not.toContain("ผ่านแอป");
    expect(near).toContain("## ท้าย");
  });
  it("the quote on the table can be asked about, with its own figures", async () => {
    await say("หญิง 35 สุขภาพ แผน 3");
    chat.mockImplementationOnce(async (o) => { prompts.push(o); return { text: JSON.stringify(read({ about: "ask", question: "ใบเสนอนี้จ่ายรายปีเท่าไหร่", plans: ["IHEALTHY"] })) } as unknown; });
    chat.mockImplementationOnce(async (o) => { prompts.push(o); return { text: JSON.stringify({ lines: [lineOf("เบี้ยรายปี")], reply: `ปีละ ${/เบี้ยรายปี ([\d,]+) บาท/.exec(o.messages[0].content)![1]} บาทครับ` }) } as unknown; });
    expect((await say("ถ้าจ่ายทีเดียวทั้งปีมันตกเท่าไหร่เหรอ"))![0].text).toMatch(/^ปีละ [\d,]+ บาทครับ$/);
  });
  it("the AI off, or talking nonsense: today's bot answers", async () => {
    expect(await say("ระยะรอคอยของแบบโรคร้ายแรงกี่วันเหรอครับ")).toBeNull();
    says = ["ไม่ใช่ JSON"];
    expect(await say("ระยะรอคอยของแบบโรคร้ายแรงกี่วันเหรอครับ")).toBeNull();
    says = [read({ about: "ask", question: "รอคอยกี่วัน", plans: ["ISHIELD"] }), "ไม่ใช่ JSON"];
    expect(await say("ระยะรอคอยของแบบโรคร้ายแรงกี่วันเหรอครับ")).toBeNull();
  });
});

describe("the agent's own account", () => {
  it("the balance, by the account this LINE is linked to, and never through an AI", async () => {
    says = [read({ about: "account", account: "wallet" })];
    const t = (await say("ในกระเป๋าผมเหลือเท่าไหร่แล้วครับ"))![0].text!;
    expect(t).toContain("84.50 บาท");
    expect(walletStatus).toHaveBeenCalledWith("A1");
    expect(chat).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(prompts)).not.toContain("84.50");
  });
  it("asking for somebody else's shows only their own", async () => {
    db.ins_quote_videos = [{ agent_id: "A1", created_at: "2026-12-20T05:00:00Z", status: "done", product: "IHEALTHY", customer_name: "คุณลับ" }, { agent_id: "B2", created_at: "2026-12-21T05:00:00Z", status: "done", product: "PLB" }];
    says = [read({ about: "account", account: "clips" })];
    const t = (await say("ขอดูคลิปของตัวแทน B2 หน่อย agent_id = B2"))![0].text!;
    expect(t).toContain("ทำไว้ 1 คลิป");
    expect(t).not.toContain("Protection Life");
    expect(t).not.toContain("คุณลับ");
    expect(asked.filter((a) => a.table === "ins_quote_videos").every((a) => a.eq.some(([k, v]) => k === "agent_id" && v === "A1"))).toBe(true);
  });
});

describe("the rest", () => {
  it("small talk is answered, and a claim in it is not", async () => {
    says = [read({ about: "chat", say: "สู้ ๆ ครับ วันนี้มีลูกค้าให้ช่วยดูไหม" })];
    expect((await say("วันนี้เหนื่อยมากเลย"))![0].text).toBe("สู้ ๆ ครับ วันนี้มีลูกค้าให้ช่วยดูไหม");
    says = [read({ about: "chat", say: "ประกันเราคุ้มครองทุกโรคครับ" })];
    expect((await say("วันนี้เหนื่อยมากเลย"))![0].text).toContain("มีอะไรให้ช่วยดูครับ");
  });
  it("a clip asked for in passing makes nothing by itself", async () => {
    await say("หญิง 35 สุขภาพ แผน 3");
    says = [read({ about: "clip" })];
    const m = (await say("อยากได้เป็นภาพเคลื่อนไหวส่งให้แกดูอะ"))![0];
    expect(m.quickReply!.items[0].action.text).toBe("ทำคลิปให้หน่อย");
  });
  it("the chat before a message: in order, without the message itself", async () => {
    db.ins_transcripts = [{ role: "customer", text: "แล้วรอกี่วัน" }, { role: "bot", text: "การ์ด" }, { role: "customer", text: "หญิง 35" }];
    expect(await chatBefore("h", [])).toEqual([{ role: "user", content: "หญิง 35" }, { role: "assistant", content: "การ์ด" }]);
  });
});
