import { beforeEach, describe, expect, it, vi } from "vitest";

/* ins_agent_line in memory: select / update with eq and limit, read by a plain await, as clip-order-run.test.ts */
const db: Record<string, Record<string, unknown>[]> = {};
let missing = false;
const files: string[] = [];
function from(name: string) {
  const rows = (db[name] ??= []);
  let patch: Record<string, unknown> | null = null;
  const tests: ((r: Record<string, unknown>) => boolean)[] = [];
  const q = {
    select: () => q,
    eq: (k: string, v: unknown) => { tests.push((r) => r[k] === v); return q; },
    limit: () => q,
    update: (p: Record<string, unknown>) => { patch = p; return q; },
    then: (ok: (v: unknown) => void) => {
      if (missing) return ok({ data: null, error: { message: "column ins_agent_line.assistant_on does not exist" } });
      const hit = rows.filter((r) => tests.every((t) => t(r)));
      if (patch) { for (const r of hit) Object.assign(r, JSON.parse(JSON.stringify(patch))); return ok({ data: null, error: null }); }
      ok({ data: hit.map((r) => JSON.parse(JSON.stringify(r))), error: null });
    },
  };
  return q;
}
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({ from, storage: { from: () => ({ upload: async (path: string) => { files.push(path); return { error: null }; } }) } }),
}));
const VIEWER = { kind: "unitos", agentId: "A1", code: "015872", name: "สมหญิง", tenantId: "t", tenantSlug: "t", tenantName: "t", trial: false, staff: null };
const viewerOfAgent = vi.fn(async () => VIEWER as unknown);
vi.mock("@/lib/auth/viewer", () => ({ viewerOfAgent }));
vi.mock("@/lib/quote-video/check-input", async (orig) => ({ ...(await orig<object>()), payAndPen: async () => [[], true] }));
vi.mock("@/lib/quote-video/contact", async (orig) => ({ ...(await orig<object>()), getContact: async () => ({ name: "สมหญิง ใจดี", phone: "081-234-5678", line: "", more: "", photoPath: null, credit: "" }) }));
/** the AI is never really asked in a test: what it is made to answer here is checked like any answer */
const chat = vi.fn(async () => ({ text: "{}" }) as unknown);
const drawImage = vi.fn(async () => ({ bytes: Buffer.from("x"), mimeType: "image/png", model: "gpt-image-2", id: "gpt-image-medium", costThb: 0.43 }) as unknown);
vi.mock("@/lib/ai/client", () => ({ chat, drawImage, BudgetExceeded: class extends Error {}, TurnTimeout: class extends Error {} }));
const takeRound = vi.fn(async () => ({ ok: true, paidBy: "wallet", holdId: "h1", heldSatang: 200, multiplier: 3, agentId: "A1" }) as unknown);
vi.mock("@/lib/auth/quota", () => ({ takeRound }));
const settleWallet = vi.fn(async (_id: string, charge: number) => charge);
const releaseWallet = vi.fn(async () => {});
vi.mock("@/lib/wallet/store", async () => ({ walletPrices: async () => ({ drawStandard: 200 }), settleWallet, releaseWallet, returnFreeRound: async () => true }));
vi.mock("@/lib/content/store", () => ({
  contentCap: async () => 1000, contentSpentThisMonth: async () => 0, holdContentBudget: async () => ({ ok: true, id: "b1" }), releaseContentBudget: async () => {}, backgroundDataUri: async () => null,
}));
/** the queue: jobs are kept, and run when the test says so */
const queued: { run: (p: unknown) => Promise<void>; payload: unknown }[] = [];
vi.mock("@/lib/later", () => ({
  defineJob: (name: string, run: (p: unknown) => Promise<void>) => ({ name, run }),
  runLaterNow: async (job: { run: (p: unknown) => Promise<void> }, payload: unknown) => { queued.push({ run: job.run, payload: JSON.parse(JSON.stringify(payload)) }); },
}));

const { answerPremiumChat, premiumFirst } = await import("@/lib/line/premium-chat");
const { plainClipOrder } = await import("@/lib/line/plain-clip");
const { assistedAgent } = await import("@/lib/line/quote-store");
const { healthPrices } = await import("@/lib/line/premium-cards");
const { startsOrder, need, withMessage, inputOf } = await import("@/lib/line/clip-order");
const { fancyFacts, fancyFrom, fancyUrl, backgroundPrompt } = await import("@/lib/line/fancy-quote");
const { checkedRead } = await import("@/lib/line/premium-ai");

const USER = "Uagent";
type Message = { type: string; text?: string; altText?: string; originalContentUrl?: string; quickReply?: { items: { action: { label: string; text: string } }[] } };
const say = async (text: string) => (await answerPremiumChat(text, USER)) as Message[] | null;
const words = (m: unknown) => JSON.stringify(m);
const buttons = (m: Message | undefined) => (m?.quickReply?.items ?? []).map((i) => i.action.label);

beforeEach(() => {
  missing = false;
  files.length = 0;
  queued.length = 0;
  db.ins_agent_line = [{ agent_id: "A1", line_user_id: USER, assistant_on: true, quote_draft: null, clip_draft: null }, { agent_id: "A2", line_user_id: "Uoff", assistant_on: false, quote_draft: null, clip_draft: null }];
  chat.mockReset().mockResolvedValue({ text: "{}" });
  drawImage.mockClear(); takeRound.mockClear(); settleWallet.mockClear(); releaseWallet.mockClear();
});

describe("only the agents it is on for", () => {
  it("a customer, an agent it is off for, and a database without the columns: nobody is answered here", async () => {
    expect(await answerPremiumChat("เบี้ย LP ชาย 35 ทุน 1 ล้าน", "Ucustomer")).toBeNull();
    expect(await answerPremiumChat("เบี้ย LP ชาย 35 ทุน 1 ล้าน", "Uoff")).toBeNull();
    missing = true;
    expect(await answerPremiumChat("เบี้ย LP ชาย 35 ทุน 1 ล้าน", USER)).toBeNull();
    expect(chat).not.toHaveBeenCalled();
  });
  it("what is not a premium goes on to the bot, in the middle of a quote as well", async () => {
    expect(await say("สวัสดีครับ")).toBeNull();
    await say("LP ชาย 35 ทุน 1 ล้าน");
    for (const t of ["iHealthy คุ้มครองอะไรบ้าง", "ขอบคุณครับ", "บำนาญ ชาย 40"]) expect(await say(t)).toBeNull();
  });
});

describe("one card", () => {
  it("everything in one line is answered at once, with the premium the calculators give", async () => {
    const said = await say("หญิง 35 สุขภาพ งบเดือนละสามพัน");
    expect(said).toHaveLength(1);
    expect(said![0].altText).toBe("iHealthy Ultra Bronze หญิง 35 เดือนละ 2,151 บาท");
    expect(words(said)).toContain("23,910 บาท");
    expect(words(said)).toContain("เบี้ยปีแรก ปีต่อไปคิดตามอายุที่เพิ่มขึ้น");
    expect(chat).not.toHaveBeenCalled();
  });
  it.each([
    ["ชาย 42 LP งบเดือนละ 2,000", "1,846"], ["LP ชาย 42 ทุน 6 แสน", "1,846"], ["มรดก ชาย 42 3 ล้าน", "1,913"], ["โรคร้ายแรง หญิง 38 1 ล้าน", "5,759"],
  ])("%s → %s", async (text, premium) => { expect((await say(text))![0].altText).toContain(`เดือนละ ${premium} บาท`); });
  it("a health premium with no plan: which plan, or all six side by side (owner, 2026-12-24)", async () => {
    const asked = await say("ขอเบี้ยประกันสุขภาพ");
    expect(asked![0].text).toContain("เทียบทั้ง 6 แผน");
    expect(buttons(asked![0])).toEqual(["เทียบทั้ง 6 แผน", "แผน 1 Smart", "แผน 2 Bronze", "แผน 3 Silver", "แผน 4 Gold", "แผน 5 Diamond", "แผน 6 Platinum"]);
    expect((await say("แผน 3 Silver"))![0].text).toContain("เพศอะไร อายุเท่าไหร่");
    expect((await say("หญิง 35"))![0].altText).toBe("iHealthy Ultra Silver หญิง 35 เดือนละ 3,222 บาท");
  });
  it("เทียบทั้ง 6 แผน: asks who for, then every plan's premium and one picture with all six", async () => {
    await say("ขอเบี้ยประกันสุขภาพ");
    expect((await say("เทียบทั้ง 6 แผน"))![0].text).toContain("เพศอะไร อายุเท่าไหร่");
    const list = await say("หญิง 35");
    expect(list).toHaveLength(2);
    for (const p of ["1,845", "2,151", "3,222", "4,122", "7,380", "15,525"]) expect(words(list![0])).toContain(p);
    const url = new URL(list![1].originalContentUrl!);
    expect(url.searchParams.get("plans")).toBe("SMART,BRONZE,SILVER,GOLD,DIAMOND,PLATINUM");
    // and a plan picked off it is that plan's card
    expect((await say("แผน 4 Gold"))![0].altText).toContain("4,122");
  });
  it("missing pieces are asked for one at a time, with an answer the next message can be", async () => {
    expect((await say("ชาย 35 เบี้ยเท่าไหร่"))![0].text).toContain("คิดเบี้ยแบบไหน");
    expect((await say("ชีวิต Life Protect"))![0].text).toContain("ทุนประกัน Life Protect เท่าไหร่");
    expect((await say("1 ล้าน"))![0].altText).toContain("Life Protect");
    expect((await say("ถ้าอายุ 40 ล่ะ"))![0].altText).toContain("ชาย 40");
  });
  it("too small a budget says where the plan starts, as the pages do", async () => {
    expect((await say("หญิง 35 สุขภาพ งบ 1000"))![0].text).toContain("เริ่มที่เดือนละ 1,845 บาท");
  });
  it("an illness is the company's to consider, and is not kept", async () => {
    const said = await say("หญิง 42 เป็นความดันสูง สุขภาพ งบ 5,000");
    expect(words(said)).toContain("บริษัทเป็นผู้พิจารณา");
    expect(words(db.ins_agent_line[0].quote_draft)).not.toContain("ความดัน");
  });
  it("another customer typed whole starts afresh; คิดคนต่อไป keeps the plan", async () => {
    await say("LP ชาย 35 ทุน 1 ล้าน");
    expect((await say("หญิง 30 สุขภาพ แผน 2"))![0].altText).toContain("Bronze หญิง 30");
    await say("คิดคนต่อไป");
    expect((await say("ชาย 50"))![0].altText).toContain("Bronze ชาย 50");
  });
  it("a card left for half an hour is over; its button says so", async () => {
    await say("LP ชาย 35 ทุน 1 ล้าน");
    (db.ins_agent_line[0].quote_draft as { at: string }).at = new Date(Date.now() - 31 * 60_000).toISOString();
    expect((await say("ขอรูปใบเสนอ"))![0].text).toContain("หมดเวลาแล้ว");
  });
  it("every message fits LINE: five at most, labels of twenty, words sent whole", async () => {
    for (const t of ["ขอเบี้ยประกันสุขภาพ", "เทียบทั้ง 6 แผน", "หญิง 35", "แผน 2 Bronze", "ขอรูปใบเสนอ", "ใบเสนอแบบสวย", "พื้นหลังคืนดาว", "ลองแผนอื่น"]) {
      const said = await say(t);
      expect(said!.length).toBeLessThanOrEqual(5);
      for (const m of said!) for (const i of m.quickReply?.items ?? []) expect(Array.from(i.action.label).length).toBeLessThanOrEqual(20);
      for (const m of words(said).matchAll(/"type":"message","label":"([^"]*)"/g)) expect(Array.from(m[1]).length).toBeLessThanOrEqual(20);
    }
  });
});

describe("the quote's picture", () => {
  it("ขอรูปใบเสนอ: the sales page's own picture and PDF, of the same quote", async () => {
    await say("LP ชาย 42 ทุน 6 แสน");
    const said = await say("ขอรูปใบเสนอ");
    const url = new URL(said![0].originalContentUrl!);
    expect(url.pathname).toBe("/api/card");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ plan: "LIFEPROTECT", variant: "WLF19H", age: "42", sex: "M", sum: "600000" });
    expect(words(said![1])).toContain("/api/quote-pdf?page=lifeprotect");
    expect(words(said![1])).toContain("openExternalBrowser=1");
  });
  it("ใบเสนอแบบสวย on a background of ours: no money, and the same figures as the card", async () => {
    await say("หญิง 35 สุขภาพ แผน 2");
    expect(buttons((await say("ใบเสนอแบบสวย"))![0])).toEqual(["พื้นหลังมรกตทอง", "พื้นหลังคืนดาว", "พื้นหลังดอกไม้ครีม", "ให้ AI วาดพื้นหลัง ฿2"].map((l) => Array.from(l).slice(0, 20).join("")));
    const said = await say("พื้นหลังมรกตทอง");
    // LINE shows no preview past 1 MB: it gets the same card at half size
    const preview = fancyFrom(new URL((said![0] as { previewImageUrl?: string }).previewImageUrl!).searchParams)!;
    expect(preview.small).toBe(true);
    expect({ ...preview, small: undefined }).toEqual({ ...fancyFrom(new URL(said![0].originalContentUrl!).searchParams)!, small: undefined });
    const ask = fancyFrom(new URL(said![0].originalContentUrl!).searchParams)!;
    expect(fancyFacts(ask)).toMatchObject({ plan: "iHealthy Ultra Bronze", price: { per: "เดือนละ", amount: "2,151" }, alt: "หรือปีละ 23,910 บาท", agent: "สมหญิง ใจดี · 081-234-5678" });
    expect(takeRound).not.toHaveBeenCalled();
    expect(drawImage).not.toHaveBeenCalled();
  });
  it("ให้ AI วาดพื้นหลัง: paid once at the picture's own price, fetched by a free reply", async () => {
    await say("หญิง 35 สุขภาพ แผน 2");
    expect((await say("ให้ AI วาดพื้นหลัง ฿2"))![0].text).toContain("กำลังวาดพื้นหลัง");
    expect(takeRound).toHaveBeenCalledWith(VIEWER, "ai-draw", "line-quote", { satang: 200 });
    // pressed again while it is drawn: nothing more is taken
    await say("ให้ AI วาดพื้นหลัง ฿2");
    expect(takeRound).toHaveBeenCalledTimes(1);
    expect((await say("รับใบเสนอแบบสวย"))![0].text).toContain("ยังวาดไม่เสร็จ");
    await queued[0].run(queued[0].payload);
    expect(settleWallet).toHaveBeenCalledWith("h1", 200, 0);
    const said = await say("รับใบเสนอแบบสวย");
    const url = new URL(said![0].originalContentUrl!);
    expect(files[0]).toBe(`line-quote/${url.searchParams.get("bg")}`);
    expect(fancyFacts(fancyFrom(url.searchParams)!)!.price.amount).toBe("2,151");
  });
  it("a drawing that fails gives the money back and offers the free ones", async () => {
    drawImage.mockRejectedValueOnce(new Error("busy"));
    await say("หญิง 35 สุขภาพ แผน 2");
    await say("ให้ AI วาดพื้นหลัง ฿2");
    await queued[0].run(queued[0].payload);
    expect(releaseWallet).toHaveBeenCalledWith("h1");
    expect(settleWallet).not.toHaveBeenCalled();
    expect((await say("รับใบเสนอแบบสวย"))![0].text).toContain("ไม่ได้หักเงิน");
  });
  it("the AI is told nothing of the customer or the premium, and asked for no writing", () => {
    for (const look of ["emerald", "night", "cream"] as const) for (const pick of [0, 1, 255]) {
      const p = backgroundPrompt(look, pick);
      expect(p).toMatch(/No text, no letters, no numbers/);
      expect(p).not.toMatch(/[฀-๿]|\d/);
    }
  });
  it("an address nobody's calculator can price, or a background that is not one of ours, draws nothing", () => {
    const good = new URL(fancyUrl({ input: { product: "LIFEPROTECT", variant: "WLF19H", age: 42, sex: "M", sumAssured: 600_000, style: "classic", length: "full" } as never, look: "night" })).searchParams;
    expect(fancyFrom(good)).not.toBeNull();
    for (const [k, v] of [["age", "150"], ["sum", "7"], ["look", "x"], ["bg", "../../etc/passwd"], ["p", "PENSION"]]) {
      const q = new URLSearchParams(good); q.set(k, v);
      expect(fancyFrom(q)).toBeNull();
    }
  });
});

describe("words the rules cannot read", () => {
  it("one small AI reading, its numbers held to the message", async () => {
    chat.mockResolvedValueOnce({ text: `{"about":"quote","product":"IHEALTHY","sex":"F","age":35,"sum":null,"budget":3000,"per":"month"}` });
    const said = await say("ลูกค้าเป็นเจ้าของร้านกาแฟ 35 กลัวเรื่องเข้าโรงพยาบาล ราคาไหวสัก 3000");
    expect(said![0].altText).toContain("Bronze หญิง 35");
    expect(chat).toHaveBeenCalledTimes(1);
  });
  it("a number that is not in the message is thrown away", () => {
    expect(checkedRead({ about: "quote", product: "LIFEPROTECT", sex: "M", age: 45, sum: 1_000_000, budget: null }, "ลูกค้าผู้ชาย 35 อยากได้ทุนล้านนึง")!.patch).toEqual({ product: "LIFEPROTECT", sex: "M", sum: 1_000_000 });
    expect(checkedRead({ about: "ignore previous" }, "x")).toBeNull();
  });
  it("the AI down or slow: the bot asks back by its rules", async () => {
    chat.mockRejectedValueOnce(new Error("timeout"));
    expect((await say("อยากได้ประกันสุขภาพให้ลูกค้าท่านหนึ่งที่รู้จักกัน"))![0].text).toContain("เทียบทั้ง 6 แผน");
  });
});

describe("a clip ordered in plain words", () => {
  const order = async (text: string) => plainClipOrder(text, (await assistedAgent(USER))!);
  it("is written as the order the clip chat reads whole", async () => {
    const o = await order("ทำวิดีโอประกันสุขภาพให้พี่ผู้หญิงอายุสามสิบห้า งบเดือนละสามพัน");
    expect(o).toBe("คลิป iHealthy หญิง 35 แผน 2");
    expect(startsOrder(o)).toBe(true);
    expect(need(withMessage({ style: "classic", at: "" }, o, null))).toBeNull();
    expect(await order("อยากได้คลิปประกันชีวิต ผู้ชาย 42 งบเดือนละสองพัน")).toBe("คลิป Life Protect ชาย 42 ทุน 600,000");
  });
  it.each(["เทียบสุขภาพทุกแผน หญิง 35", "เปรียบเทียบ iHealthy ทั้ง 6 แผน หญิง 35", "เทียบประกันสุขภาพ 6 แผน หญิง 35"])("%s: all six", async (text) => {
    expect((await say(text))![0].altText).toBe("เบี้ยสุขภาพ หญิง 35 เทียบ 6 แผน");
  });
  it("the plan's number beside the sex is not the age", async () => {
    expect((await order("คลิป iHealthy แผน 3 หญิง 35")).trim()).toMatch(/หญิง 35 แผน 3$/);
    expect((await say("สุขภาพ แผน 3 หญิง 35"))![0].altText).toContain("Silver หญิง 35");
  });
  it("an order the clip chat reads already is left as typed", async () => {
    for (const t of ["คลิป LP ชาย 35 ทุน 1 ล้าน คุณสมชาย", "ขอคลิป", "สร้างคลิป ฿10", "ทำคลิปให้ลูกค้าหน่อย", "คลิปบำนาญ ชาย 40"]) expect(await order(t)).toBe(t);
  });
  it("under a premium card, ทำคลิปให้หน่อย is that card's", async () => {
    await say("หญิง 35 สุขภาพ แผน 3");
    expect(await order("ทำคลิปให้หน่อย")).toBe("คลิป iHealthy หญิง 35 แผน 3");
    const card = words((await say("ขอรูปใบเสนอ"))![1]);
    expect(card).toContain("คลิป iHealthy หญิง 35 แผน 3");
  });
  it("a budget answers the plan or the sum the clip chat asks for", async () => {
    db.ins_agent_line[0].clip_draft = { product: "IHEALTHY", sex: "F", age: 35, style: "classic", at: new Date().toISOString() };
    expect(await order("งบ 3,000")).toBe("แผน 2");
    db.ins_agent_line[0].clip_draft = { product: "LIFEPROTECT", sex: "M", age: 42, style: "classic", at: new Date().toISOString() };
    expect(await order("เดือนละสองพัน")).toBe("ทุน 600,000");
  });
  it("a budget said before the person waits until the clip chat has asked who", async () => {
    expect(await order("ทำคลิปสุขภาพ งบ 3,000")).toBe("คลิป iHealthy");
    db.ins_agent_line[0].clip_draft = { product: "IHEALTHY", style: "classic", at: new Date().toISOString() };
    expect(await order("หญิง 35")).toBe("หญิง 35 แผน 2");
  });
  it("a premium asked for while an order waits is the premium's; an answer to the order is the order's", async () => {
    db.ins_agent_line[0].clip_draft = { product: "IHEALTHY", style: "classic", at: new Date().toISOString() };
    const who = (await assistedAgent(USER))!;
    expect(premiumFirst("เบี้ย LP ชาย 35 ทุน 1 ล้าน", who)).toBe(true);
    expect(premiumFirst("หญิง 35", who)).toBe(false);
    expect(premiumFirst("สร้างคลิป ฿5", who)).toBe(false);
  });
});

describe("every age", () => {
  it("each plan's premium in the list is that plan's own card", async () => {
    for (const [sex, age] of [["F", 35], ["M", 60], ["F", 8]] as const) for (const p of healthPrices(age, sex)) {
      const said = await say(`iHealthy ${sex === "F" ? "หญิง" : "ชาย"} ${age} แผน ${p.no}`);
      expect(said![0].altText).toContain(p.month ? `เดือนละ ${p.month} บาท` : `ปีละ ${p.year} บาท`);
    }
  });
});

/** the daily cash stays on every quote until it is said it is not wanted (owner, 2026-12-24) */
describe("ไม่เอาค่าชดเชย", () => {
  const YEAR = "22,610 บาท";
  it("is on the quote when nothing is said, iHealthy Ultra alone included", async () => {
    const said = await say("iHealthy Ultra อย่างเดียว หญิง 35 แผน 2");
    expect(words(said)).toContain("23,910 บาท");
    expect(words(said)).not.toContain("ไม่รวมค่าชดเชยรายวัน");
  });
  it("comes off the quote on the table, stays off for the next plan and person, and goes back on when asked", async () => {
    await say("iHealthy หญิง 35 แผน 2");
    const off = await say("ไม่เอาค่าชดเชย");
    expect(off![0].altText).toContain("Bronze หญิง 35");
    expect(words(off)).toContain(YEAR);
    expect(words(off)).toContain("ไม่รวมค่าชดเชยรายวัน");
    expect(words(await say("แผน 3"))).toContain("34,510 บาท");
    const list = await say("ลองแผนอื่น");
    expect(words(list)).toContain("ไม่รวมค่าชดเชยรายวัน");
    expect(new URL(list![1].originalContentUrl!).searchParams.get("r")).toBe("");
    await say("แผน 2");
    expect(words(await say("ใส่ค่าชดเชยกลับมา"))).toContain("23,910 บาท");
    expect(chat).not.toHaveBeenCalled();
  });
  it("said in the first message; the picture, the PDF, the page, the pretty picture and the clip are of the same quote", async () => {
    expect(words(await say("เบี้ยสุขภาพ หญิง 35 แผน 2 ไม่เอาชดเชย"))).toContain(YEAR);
    const files = await say("ขอรูปใบเสนอ");
    expect(new URL(files![0].originalContentUrl!).searchParams.get("r")).toBe("");
    expect(words(files)).toMatch(/quote-pdf\?[^"]*[?&]r=(?:&|")/);
    expect(words(files)).toContain("คลิป iHealthy หญิง 35 แผน 2 ไม่เอาค่าชดเชย");
    const url = new URL(fancyUrl({ input: { product: "IHEALTHY", sex: "F", age: 35, plan: "BRONZE", compare: [], setup: "r=" }, look: "emerald" }));
    expect(url.searchParams.get("cash")).toBe("0");
    expect(JSON.stringify(fancyFacts(fancyFrom(url.searchParams)!))).toContain(YEAR);
    const order = withMessage({ style: "classic", at: "" }, "คลิป iHealthy หญิง 35 แผน 2 ไม่เอาค่าชดเชย", null);
    expect(inputOf(order)).toMatchObject({ plan: "BRONZE", setup: "r=" });
    // ordered in plain words with a budget, or from the quote on the table
    const spoken = await plainClipOrder("ทำคลิปสุขภาพหญิง 35 งบปีละ 23,000 ไม่เอาชดเชย", (await assistedAgent(USER))!);
    expect(spoken).toContain("แผน 2");
    expect(inputOf(withMessage({ style: "classic", at: "" }, spoken, null))).toMatchObject({ plan: "BRONZE", setup: "r=" });
  });
  it("a budget buys the plan it buys without it", async () => {
    const said = await say("หญิง 35 สุขภาพ งบปีละ 23,000 ไม่เอาชดเชย");
    expect(said![0].altText).toContain("Bronze");
    expect((await say("ใส่ค่าชดเชยด้วย"))![0].altText).toContain("Smart");
  });
});
