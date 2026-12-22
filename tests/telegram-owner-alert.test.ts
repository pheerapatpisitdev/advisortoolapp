import { beforeEach, describe, expect, it, vi } from "vitest";
import { chatWithCode, fitText, MAX_TEXT } from "@/lib/telegram/client";

const line = vi.hoisted(() => ({ push: vi.fn(), reply: vi.fn() }));
vi.mock("@/lib/line/client", () => line);
const tg = vi.hoisted(() => ({ sendTelegram: vi.fn() }));
vi.mock("@/lib/telegram/client", async (orig) => ({ ...(await orig<typeof import("@/lib/telegram/client")>()), sendTelegram: tg.sendTelegram }));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({}) }));
vi.mock("@/lib/line/agent-line", () => ({ tryAgentLink: vi.fn() }));

const { deliver } = await import("@/lib/line/owner-alert");

type Row = Parameters<typeof deliver>[0];
const row = (r: Partial<Row>): Row => ({
  owner_line_user_id: null, owner_line_linked_at: null, owner_line_link_code: null, owner_line_link_expires: null,
  notify_new_member: true, notify_ai_down: true, notify_clip_failed: true, notify_signin_down: true,
  owner_telegram_chat_id: null, owner_telegram_linked_at: null, owner_telegram_link_code: null, owner_telegram_link_expires: null,
  ...r,
});

describe("the code the owner sends the Telegram bot", () => {
  const msg = (update_id: number, text: string, id = 111, type = "private") => ({ update_id, message: { text, chat: { id, type } } });

  it("is read from the t.me link's /start and from ผูก typed by hand", () => {
    expect(chatWithCode([msg(1, "/start 048213")], "048213")).toBe("111");
    expect(chatWithCode([msg(1, "ผูก 048213", 222)], "048213")).toBe("222");
    expect(chatWithCode([msg(1, "ผูก​048213 ", 333)], "048213")).toBe("333");
  });

  it("takes the newest chat with the right code, and nothing else", () => {
    expect(chatWithCode([msg(1, "/start 048213", 1), msg(2, "/start 048213", 2)], "048213")).toBe("2");
    expect(chatWithCode([msg(1, "/start 999999"), msg(2, "/start"), msg(3, "hello")], "048213")).toBeNull();
    expect(chatWithCode([msg(1, "/start 048213", -100, "group")], "048213")).toBeNull();
    expect(chatWithCode([{ update_id: 1 }], "048213")).toBeNull();
  });
});

describe("a long alert", () => {
  it("is cut at Telegram's ceiling", () => {
    expect(fitText("สั้น")).toBe("สั้น");
    const cut = fitText("ก".repeat(MAX_TEXT + 10));
    expect(Array.from(cut)).toHaveLength(MAX_TEXT);
    expect(cut.endsWith("…")).toBe(true);
  });
});

describe("where an owner alert goes", () => {
  beforeEach(() => {
    line.push.mockReset().mockResolvedValue(undefined);
    tg.sendTelegram.mockReset().mockResolvedValue(undefined);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc");
  });

  it("goes to Telegram once it is linked, and not to LINE", async () => {
    expect(await deliver(row({ owner_telegram_chat_id: "111", owner_line_user_id: "U1" }), "🆕 สมาชิกใหม่")).toBe(true);
    expect(tg.sendTelegram).toHaveBeenCalledWith("111", "🆕 สมาชิกใหม่");
    expect(line.push).not.toHaveBeenCalled();
  });

  it("stays on LINE while Telegram is not linked, as before", async () => {
    expect(await deliver(row({ owner_line_user_id: "U1" }), "x")).toBe(true);
    expect(line.push).toHaveBeenCalledWith("U1", [{ type: "text", text: "x" }]);
    expect(tg.sendTelegram).not.toHaveBeenCalled();
  });

  it("stays on LINE when the bot's token is not set, even with a chat kept", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    expect(await deliver(row({ owner_telegram_chat_id: "111", owner_line_user_id: "U1" }), "x")).toBe(true);
    expect(tg.sendTelegram).not.toHaveBeenCalled();
    expect(line.push).toHaveBeenCalled();
  });

  it("falls back to LINE when Telegram refuses it", async () => {
    tg.sendTelegram.mockRejectedValue(new Error("Telegram sendMessage: Forbidden: bot was blocked by the user"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await deliver(row({ owner_telegram_chat_id: "111", owner_line_user_id: "U1" }), "x")).toBe(true);
    expect(line.push).toHaveBeenCalledWith("U1", [{ type: "text", text: "x" }]);
  });

  it("throws when Telegram refuses it and there is no LINE to fall back on", async () => {
    tg.sendTelegram.mockRejectedValue(new Error("Telegram sendMessage: Bad Request: chat not found"));
    await expect(deliver(row({ owner_telegram_chat_id: "111" }), "x")).rejects.toThrow(/chat not found/);
  });

  it("sends nothing when neither is linked", async () => {
    expect(await deliver(row({}), "x")).toBe(false);
    expect(line.push).not.toHaveBeenCalled();
    expect(tg.sendTelegram).not.toHaveBeenCalled();
  });
});
