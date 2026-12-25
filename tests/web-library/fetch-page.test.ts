import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dns = vi.hoisted(() => ({ a: vi.fn(), aaaa: vi.fn() }));
vi.mock("node:dns/promises", () => ({ resolve4: dns.a, resolve6: dns.aaaa, default: { resolve4: dns.a, resolve6: dns.aaaa } }));
const { cleanUrl, decodeBody, isPublicAddress, readPage, Unreadable } = await import("@/lib/web-library/fetch-page");
const { pageText } = await import("@/lib/web-library/page-text");

const WORDS = "อบรมให้ครบตามหลักสูตรก่อนสมัครสอบ แล้วเตรียมเอกสารไปในวันสมัคร จากนั้นรอผลสอบและยื่นขอใบอนุญาต";
const html = (body: string, init: ResponseInit = {}) => new Response(`<html><head><title>ขั้นตอน</title></head><body>${body}</body></html>`, { headers: { "content-type": "text/html; charset=utf-8" }, ...init });
const to = (location: string) => new Response(null, { status: 302, headers: { location } });
const get = vi.fn<(url: string) => Promise<Response>>();

beforeEach(() => {
  dns.a.mockReset().mockResolvedValue(["93.184.216.34"]);
  dns.aaaa.mockReset().mockRejectedValue(new Error("none"));
  get.mockReset().mockImplementation(async () => html(`<p>${WORDS}</p>`));
  vi.stubGlobal("fetch", get);
});
afterEach(() => vi.unstubAllGlobals());

describe("only pages on the open internet are asked for", () => {
  it.each(["http://localhost/a", "http://127.0.0.1", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://[::ffff:10.0.0.1]/", "http://169.254.169.254/latest", "https://10.1.2.3", "https://box.internal/", "https://printer.local", "https://a.com:8080/", "https://me:pw@a.com/", "ftp://a.com/x", "file:///etc/passwd", "javascript:alert(1)", "", "two words"])("refuses %s", (u) => {
    expect(cleanUrl(u)).toBeNull();
  });
  it("takes a plain address, with https when none was typed", () => {
    expect(cleanUrl(" www.oic.or.th/th#top ")).toBe("https://www.oic.or.th/th");
    expect(cleanUrl("http://a.co/x?y=1")).toBe("http://a.co/x?y=1");
  });
  it("knows an open address from a closed one", () => {
    for (const ip of ["8.8.8.8", "2606:4700::1111"]) expect(isPublicAddress(ip), ip).toBe(true);
    for (const ip of ["172.20.0.1", "100.64.0.1", "0.0.0.0", "224.0.0.1", "fd00::1", "fe80::1", "::ffff:8.8.8.8", "2002:7f00:1::", "x"]) expect(isPublicAddress(ip), ip).toBe(false);
  });
  it("refuses a name that leads inside, even beside an open address", async () => {
    dns.a.mockResolvedValue(["93.184.216.34", "10.0.0.5"]);
    await expect(readPage("https://sly.com")).rejects.toBeInstanceOf(Unreadable);
    expect(get).not.toHaveBeenCalled();
  });
  it("reads past the names Cloudflare puts before the addresses, and needs an address all the same", async () => {
    dns.a.mockResolvedValue(["a.com.cdn.example.", "93.184.216.34"]);
    dns.aaaa.mockResolvedValue(["a.com.cdn.example."]);
    expect((await readPage("https://a.com")).text).toBe(WORDS);
    dns.a.mockResolvedValue(["a.com.cdn.example.", "10.0.0.5"]);
    await expect(readPage("https://a.com")).rejects.toBeInstanceOf(Unreadable);
    dns.a.mockResolvedValue(["a.com.cdn.example."]);
    await expect(readPage("https://a.com")).rejects.toBeInstanceOf(Unreadable);
  });
  it("looks again at every place it is sent on to", async () => {
    get.mockResolvedValueOnce(to("http://169.254.169.254/"));
    await expect(readPage("https://a.com")).rejects.toBeInstanceOf(Unreadable);
    expect(get).toHaveBeenCalledTimes(1);
    get.mockClear().mockImplementation(async () => to("/round"));
    await expect(readPage("https://a.com")).rejects.toBeInstanceOf(Unreadable);
    expect(get.mock.calls.length).toBeLessThanOrEqual(6);
  });
});

describe("a page that can be read", () => {
  it("gives its title, its words and where it was found", async () => {
    get.mockResolvedValueOnce(to("/new"));
    const page = await readPage("a.com/old");
    expect(page).toMatchObject({ url: "https://a.com/new", title: "ขั้นตอน", text: WORDS });
    expect((await readPage("https://a.com/new")).hash).toBe(page.hash);
  });
  it("reads the old Thai alphabet", () => {
    expect(decodeBody(new Uint8Array([0xa1, 0xd2]), "text/html; charset=tis-620")).toBe("กา");
    expect(decodeBody(new TextEncoder().encode("กา"), "text/html; charset=nonsense")).toBe("กา");
  });
});

describe("a page that cannot", () => {
  it.each([
    ["is missing", () => html(WORDS, { status: 404 })],
    ["is a picture", () => new Response("x", { headers: { "content-type": "image/png" } })],
    ["draws itself in the browser", () => html('<div id="root"></div><script>app()</script>')],
    ["asks for a password", () => html(`<p>${WORDS}</p><input type="password">`)],
    ["sends us to sign in", () => to("/login?next=/a")],
    ["has no end", () => html("ก".repeat(3_100_000))],
  ])("%s", async (_, answer) => {
    get.mockImplementation(async () => answer());
    await expect(readPage("https://a.com/a")).rejects.toBeInstanceOf(Unreadable);
  });
  it("is down", async () => {
    get.mockRejectedValue(new TypeError("fetch failed"));
    await expect(readPage("https://a.com")).rejects.toBeInstanceOf(Unreadable);
  });
});

describe("a page's words", () => {
  it("leave out menus, scripts, styles and comments", () => {
    const p = pageText(`<title>ก &amp; ข</title><style>p{}</style><nav><a>เมนู</a></nav><!-- ลับ --><p>หนึ่ง<b>สอง</b></p><script>var a="<p>ไม่ใช่</p>"</script><ul><li>สาม</li><li>สี่ &#3585;</li></ul><footer>ท้าย</footer>`);
    expect(p).toEqual({ title: "ก & ข", text: "หนึ่งสอง\nสาม\nสี่ ก", asksPassword: false });
  });
  it("are the article's where there is one", () => {
    expect(pageText(`<div>ข้างๆ</div><article>${"เนื้อหา ".repeat(40)}</article><div>แนะนำ</div>`).text).not.toMatch(/ข้างๆ|แนะนำ/);
  });
  it("come back quickly from a page made to be slow", () => {
    const t = Date.now();
    for (const bad of ["<script", "<script>", "<", "<!--", "<a ", "&", "<nav>", '<meta property="'] ) pageText(bad.repeat(150_000));
    expect(Date.now() - t).toBeLessThan(4000);
  });
});
