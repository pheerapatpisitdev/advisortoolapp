import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const owner = vi.hoisted(() => ({ linkTelegramFrom: vi.fn(), ownerTelegramChat: vi.fn() }));
vi.mock("@/lib/line/owner-alert", () => owner);
const tg = vi.hoisted(() => ({ sendTelegram: vi.fn(), answerButton: vi.fn(), setOwnerMenu: vi.fn(), webhookUrl: vi.fn(), ownerCommands: vi.fn() }));
vi.mock("@/lib/telegram/client", async (orig) => ({ ...(await orig<typeof import("@/lib/telegram/client")>()), ...tg }));
const reports = vi.hoisted(() => ({
  todayReport: vi.fn(async () => "TODAY"), aiReport: vi.fn(async () => "AI"), topUpReport: vi.fn(async () => "TOPUP"),
  whoReport: vi.fn(async () => "WHO"), membersReport: vi.fn(async () => "MEMBERS"), statusReport: vi.fn(async () => "STATUS"),
  weekReport: vi.fn(async () => "WEEK"),
}));
vi.mock("@/lib/telegram/dashboard", () => reports);

const { askedFor, chatOf, COMMANDS, ensureOwnerMenu, handleUpdate, menuButtons, MENU } = await import("@/lib/telegram/menu-bot");

const msg = (text: string, id = 111, type = "private") => ({ update_id: 1, message: { text, chat: { id, type } } });
const press = (data: string, id = 111) => ({ update_id: 2, callback_query: { id: "cb1", data, message: { chat: { id, type: "private" } } } });

describe("what the owner asks the bot", () => {
  it("reads a command, with or without the bot's name, and a button press", () => {
    expect(askedFor(msg("/ai"))).toBe("ai");
    expect(askedFor(msg("/who@AdvisorBot"))).toBe("who");
    expect(askedFor(msg("/WEEK"))).toBe("week");
    expect(askedFor(press("m:topup"))).toBe("topup");
  });
  it("opens the list for /start, /menu and plain words, and ignores a stray button", () => {
    expect(askedFor(msg("/start"))).toBe("menu");
    expect(askedFor(msg("/menu"))).toBe("menu");
    expect(askedFor(msg("สวัสดี"))).toBe("menu");
    expect(askedFor(press("m:delete-all"))).toBeNull();
    expect(askedFor({ update_id: 3 })).toBeNull();
  });
  it("lists the Studio page and all seven menus, as commands and as buttons two to a row", () => {
    expect(MENU.map((m) => m.key)).toEqual(["today", "ai", "topup", "who", "members", "status", "week"]);
    expect(COMMANDS.map((c) => c.command)).toEqual(["menu", "studio", "today", "ai", "topup", "who", "members", "status", "week"]);
    for (const c of COMMANDS) expect(c.command).toMatch(/^[a-z0-9_]{1,32}$/);
    const rows = menuButtons();
    expect(rows.flat()).toHaveLength(8);
    expect(rows.every((r) => r.length <= 2)).toBe(true);
    expect(rows[0]).toEqual([{ text: expect.stringContaining("สตูดิโอ"), web_app: { url: expect.stringMatching(/^https:.*\/telegram\/studio$/) } }]);
    expect(askedFor(msg("/studio"))).toBe("studio");
  });
  it("takes private chats only", () => {
    expect(chatOf(msg("/ai"))).toBe("111");
    expect(chatOf(msg("/ai", -5, "group"))).toBeNull();
  });
});

describe("who the bot answers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    owner.linkTelegramFrom.mockResolvedValue(null);
    owner.ownerTelegramChat.mockResolvedValue("111");
  });

  it("answers the owner's chat with the figure and the buttons", async () => {
    expect(await handleUpdate(msg("/ai"))).toBe("answered");
    expect(tg.sendTelegram).toHaveBeenCalledWith("111", "AI", menuButtons());
  });

  it("answers a button press and stops its spinner", async () => {
    expect(await handleUpdate(press("m:status"))).toBe("answered");
    expect(tg.answerButton).toHaveBeenCalledWith("cb1");
    expect(tg.sendTelegram).toHaveBeenCalledWith("111", "STATUS", menuButtons());
  });

  it("says nothing at all to anyone else, nor to groups", async () => {
    expect(await handleUpdate(msg("/ai", 999))).toBe("ignored");
    expect(await handleUpdate(press("m:ai", 999))).toBe("ignored");
    expect(await handleUpdate(msg("/ai", 111, "group"))).toBe("ignored");
    expect(tg.sendTelegram).not.toHaveBeenCalled();
    expect(reports.aiReport).not.toHaveBeenCalled();
  });

  it("says nothing when no chat is linked", async () => {
    owner.ownerTelegramChat.mockResolvedValue(null);
    expect(await handleUpdate(msg("/ai"))).toBe("ignored");
    expect(tg.sendTelegram).not.toHaveBeenCalled();
  });

  it("links a chat that sends the live code, and stops there", async () => {
    owner.linkTelegramFrom.mockResolvedValue("555");
    expect(await handleUpdate(msg("/start 048213", 555))).toBe("linked");
    expect(tg.sendTelegram).not.toHaveBeenCalled();
  });

  it("tells the owner when a figure could not be read, and never throws", async () => {
    reports.weekReport.mockRejectedValueOnce(new Error("db down"));
    expect(await handleUpdate(msg("/week"))).toBe("answered");
    expect(tg.sendTelegram.mock.calls[0][1]).toContain("อ่านข้อมูลไม่สำเร็จ");
    tg.sendTelegram.mockRejectedValueOnce(new Error("telegram down"));
    expect(await handleUpdate(msg("/ai"))).toBe("ignored");
  });
});

describe("the menu set up by itself", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.TELEGRAM_BOT_TOKEN = "123:abc";
    owner.ownerTelegramChat.mockResolvedValue("111");
  });
  afterEach(() => { delete process.env.TELEGRAM_BOT_TOKEN; });

  it("sets the menu up and sends it once, when Telegram is not yet sending here", async () => {
    tg.webhookUrl.mockResolvedValue("");
    expect(await ensureOwnerMenu()).toBe("set-up");
    expect(tg.setOwnerMenu).toHaveBeenCalledTimes(1);
    expect(tg.setOwnerMenu.mock.calls[0][0]).toMatch(/\/api\/telegram$/);
    expect(tg.sendTelegram).toHaveBeenCalledTimes(1);
  });

  it("does nothing when it is set up already, or no chat is linked", async () => {
    const { siteUrl } = await import("@/lib/site-url");
    tg.webhookUrl.mockResolvedValue(siteUrl("/api/telegram"));
    tg.ownerCommands.mockResolvedValue(COMMANDS);
    expect(await ensureOwnerMenu()).toBe("already");
    owner.ownerTelegramChat.mockResolvedValue(null);
    expect(await ensureOwnerMenu()).toBe("not-linked");
    expect(tg.setOwnerMenu).not.toHaveBeenCalled();
    expect(tg.sendTelegram).not.toHaveBeenCalled();
  });

  it("sets it up again when the menu has changed since", async () => {
    const { siteUrl } = await import("@/lib/site-url");
    tg.webhookUrl.mockResolvedValue(siteUrl("/api/telegram"));
    tg.ownerCommands.mockResolvedValue(COMMANDS.filter((c) => c.command !== "studio"));
    expect(await ensureOwnerMenu()).toBe("set-up");
    expect(tg.setOwnerMenu).toHaveBeenCalledTimes(1);
  });

  it("never throws", async () => {
    tg.webhookUrl.mockRejectedValue(new Error("telegram down"));
    expect(await ensureOwnerMenu()).toBe("failed");
  });
});

describe("the webhook header", () => {
  it("is made from the token and checked exactly", async () => {
    const real = await vi.importActual<typeof import("@/lib/telegram/client")>("@/lib/telegram/client");
    const before = process.env.TELEGRAM_BOT_TOKEN;
    process.env.TELEGRAM_BOT_TOKEN = "123:abc";
    try {
      const s = real.webhookSecret();
      expect(s).toMatch(/^[a-f0-9]{64}$/);
      expect(real.isWebhookSecret(s)).toBe(true);
      expect(real.isWebhookSecret(s.slice(0, -1) + (s.endsWith("0") ? "1" : "0"))).toBe(false);
      expect(real.isWebhookSecret(null)).toBe(false);
      expect(real.isWebhookSecret("short")).toBe(false);
      process.env.TELEGRAM_BOT_TOKEN = "456:def";
      expect(real.isWebhookSecret(s)).toBe(false);
    } finally {
      if (before === undefined) delete process.env.TELEGRAM_BOT_TOKEN; else process.env.TELEGRAM_BOT_TOKEN = before;
    }
  });
});
