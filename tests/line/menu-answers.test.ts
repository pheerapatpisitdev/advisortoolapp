import { existsSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** What each of the menu's twelve buttons is answered with (owner approved the mockup, 2026-12-25), and that no AI is asked. */
let viewer: unknown = null;
let wallet = { satang: 8_500, own: 8_500, credit: 0, frozen: false };
let news: { title: string; body: string }[] = [];
const chat = vi.fn();
vi.mock("@/lib/ai/client", async (orig) => ({ ...(await orig<object>()), chat }));
vi.mock("@/lib/auth/viewer", () => ({ viewerOfAgent: async () => viewer }));
vi.mock("@/lib/updates/store", () => ({ liveFor: async (owner: boolean) => { expect(owner).toBe(false); return news; } }));
vi.mock("@/lib/wallet/store", () => ({ walletStatus: async () => wallet, walletEntries: async () => [], walletPrices: async () => ({}) }));
const q = { update: () => q, eq: () => q, then: (ok: (v: unknown) => void) => ok({ data: null, error: null }) };
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({ from: () => q }) }));

const { answerMenu, isPressed, notInChat, paAsked, paCard, verifyCard } = await import("@/lib/line/menu-answers");
const { startsOrder } = await import("@/lib/line/clip-order");
const { PRESSED } = await import("@/lib/line/rich-menu");
const { HELP_CLIPS } = await import("@/lib/help/clips");
const { PA_CLASSES } = await import("@/lib/pa-plans");

type Action = { type: string; label: string; text?: string; uri?: string };
type M = { type: string; text?: string; altText?: string; contents?: unknown; originalContentUrl?: string; previewImageUrl?: string; quickReply?: { items: { action: Action }[] } };
const press = async (text: string) => (await answerMenu(text, "U", { agentId: "A1", quote: null, clip: null })) as M[] | null;
const json = (m: unknown) => JSON.stringify(m);
const quick = (m: M) => (m.quickReply?.items ?? []).map((i) => i.action);
/** every action anywhere in a message */
function actions(v: unknown): Action[] {
  if (Array.isArray(v)) return v.flatMap(actions);
  if (!v || typeof v !== "object") return [];
  return Object.entries(v).flatMap(([k, x]) => (k === "action" ? [x as Action] : actions(x)));
}

beforeEach(() => {
  viewer = { kind: "unitos", agentId: "A1" };
  wallet = { satang: 8_500, own: 8_500, credit: 0, frozen: false };
  news = [1, 2, 3, 4].map((i) => ({ title: `เรื่อง ${i}`, body: i === 2 ? "" : `รายละเอียด ${i}` }));
  chat.mockReset();
});

describe("the twelve buttons", () => {
  it("are each answered in the chat, and none asks an AI", async () => {
    for (const text of Object.values(PRESSED)) {
      expect(isPressed(text), text).toBe(true);
      if (text === PRESSED.clip) expect(startsOrder(text)).toBe(true);
      else expect((await press(text))?.length, text).toBeGreaterThan(0);
    }
    expect(chat).not.toHaveBeenCalled();
  });

  it.each([[PRESSED.life, "ลูกค้าเพศอะไร"], [PRESSED.health, "เอาแผนสุขภาพแผนไหน"], [PRESSED.ishield, "ลูกค้าเพศอะไร"], [PRESSED.legacy, "ลูกค้าเพศอะไร"]])(
    "%s asks the first thing it needs", async (text, asks) => { expect((await press(text))![0].text).toContain(asks); });

  it("ทุกแบบประกัน offers the five plans the chat prices, each a press of its own button", async () => {
    const [m] = (await press(PRESSED.plans))!;
    expect(actions(m).filter((a) => a.type === "message").map((a) => a.text)).toEqual(
      [PRESSED.life, PRESSED.health, PRESSED.ishield, PRESSED.legacy, PRESSED.pa]);
  });

  it("มีอะไรใหม่ tells the latest three, and says so when there is none", async () => {
    const [m] = (await press(PRESSED.news))!;
    expect(json(m)).toContain("เรื่อง 3");
    expect(json(m)).not.toContain("เรื่อง 4");
    // LINE refuses a card with an empty line in it
    expect(json(m)).not.toContain('"text":""');
    news = [];
    expect((await press(PRESSED.news))![0].type).toBe("text");
  });

  it("วิธีใช้งาน offers every clip, and each plays in the chat from a file that is there", async () => {
    const offered = quick((await press(PRESSED.help))![0]).map((a) => a.text!);
    expect(offered).toEqual(HELP_CLIPS.map((c) => c.title));
    for (const [i, title] of offered.entries()) {
      const video = (await press(title))!.find((m) => m.type === "video")!;
      expect(video.originalContentUrl).toMatch(new RegExp(`^https://.+/help/clip/${HELP_CLIPS[i].id}$`));
      expect(existsSync(join(process.cwd(), "public/help", `${HELP_CLIPS[i].id}.jpg`))).toBe(true);
      expect(existsSync(join(process.cwd(), "public/help", `${HELP_CLIPS[i].id}.mp4`))).toBe(true);
    }
  });

  it("เติมเงิน shows what is left and the amounts on offer", async () => {
    const [m] = (await press(PRESSED.topUp))!;
    expect(json(m)).toContain('"85');
    expect(json(m)).toContain("50, 100, 150, 200 หรือ 500 บาท");
    expect(quick(m).map((a) => a.text)).toEqual(["ดูรายการล่าสุด", "ราคาทำคลิป"]);
  });

  it("เติมเงิน offers no top-up to a frozen wallet or an account with none", async () => {
    wallet.frozen = true;
    expect((await press(PRESSED.topUp))![0].text).toContain("ถูกพักการใช้งาน");
    viewer = null;
    expect((await press(PRESSED.topUp))![0].text).toContain("ยังใช้ส่วนนี้ไม่ได้");
  });
});

describe("PA", () => {
  it("asks the occupation class and never guesses it", async () => {
    const [m] = (await press(PRESSED.pa))!;
    expect(m.text).toBe("ลูกค้าอยู่ขั้นอาชีพไหนครับ");
    expect(quick(m).map((a) => a.text)).toEqual(PA_CLASSES.map((c) => `PA ขั้นอาชีพ ${c}`));
    expect((await press("PA ขั้นอาชีพ 1"))![0].altText).toBe("เบี้ย PA ขั้นอาชีพ 1");
  });

  it("prices each class from the brochure's table", () => {
    expect(json(paCard(1))).toMatch(/Classic A · 7 แสน.*"3,500".*Classic B · 1 ล้าน.*"4,500".*Platinum 02 · 2 ล้าน.*"8,000".*Max 02 · 2 ล้าน.*"4,500"/);
    expect(json(paCard(2))).toContain('"4,300"');
    const three = json(paCard(3));
    expect(three).toContain('"5,150"');
    expect(three).toContain("Classic อายุ 0–64 ปี");
    expect(three).not.toMatch(/Classic B|Platinum|Max/);
    expect((paCard(4) as M).text).toContain("ยังไม่มีแผน PA ที่รับ");
  });

  it("reads the class however it is typed, and leaves everything else alone", () => {
    for (const t of ["ขั้น 2", "ชั้นอาชีพ 2", "เบี้ย PA ขั้น 2", "ประกันอุบัติเหตุ ขั้นอาชีพ 2"]) expect(paAsked(t), t).toBe(2);
    expect(paAsked("เบี้ยประกันอุบัติเหตุเท่าไหร่")).toBe("ask");
    for (const t of ["PA คุ้มครองมอเตอร์ไซค์ไหม", "คลิป PA ขั้น 1", "เบี้ย iHealthy รวมอุบัติเหตุไหม", "ขั้นอาชีพ 3 มีอาชีพอะไรบ้าง", "company เบี้ยเท่าไหร่", "หญิง 42"]) expect(paAsked(t), t).toBeNull();
  });
});

describe("LINE's own limits, on every card", () => {
  it("labels within twenty characters, links https and to pages that exist", async () => {
    const all: M[] = [verifyCard() as M, ...PA_CLASSES.map((c) => paCard(c) as M), ...(notInChat("คิดเบี้ย บำนาญ") as M[]), ...(notInChat("x") as M[])];
    for (const t of Object.values(PRESSED)) all.push(...((await press(t)) ?? []));
    for (const a of all.flatMap(actions)) {
      expect(a.label.length, a.label).toBeGreaterThan(0);
      expect(Array.from(a.label).length, a.label).toBeLessThanOrEqual(20);
      if (a.type !== "uri") { expect(a.text).toBeTruthy(); continue; }
      const url = new URL(a.uri!);
      expect(url.protocol).toBe("https:");
      if (url.host !== "liff.line.me") expect(existsSync(join(process.cwd(), "src/app", url.pathname, "page.tsx")), a.uri).toBe(true);
    }
  });
});
