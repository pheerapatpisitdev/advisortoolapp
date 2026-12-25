import { createHash } from "node:crypto";
import { resolve4, resolve6 } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { cut, TITLE_MAX, oneLine, URL_MAX } from "./item";
import { pageText } from "./page-text";

/**
 * Reads one public web page. The address is typed by the Super Admin, but the page behind it, and wherever it
 * sends us on to, is a stranger's: every hop is checked again, and only addresses on the open internet are
 * asked. In production Cloudflare refuses the rest too (global_fetch_strictly_public, wrangler.jsonc).
 */

/** the page cannot be read: the owner is offered to paste its words instead */
export class Unreadable extends Error {}

const HOPS = 5;
const BYTES_MAX = 3_000_000;
const TIMEOUT_MS = 20_000;
/** what the AI is shown, and what a change is looked for in */
const TEXT_MAX = 20_000;
/** a page with less than this drew itself in the browser, or is a door */
const TEXT_MIN = 80;

const closed = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) closed.addSubnet(net, bits, "ipv4");
const open6 = new BlockList();
open6.addSubnet("2000::", 3, "ipv6");
/** of the open range: documentation, and the two that carry an IPv4 address inside */
const closed6 = new BlockList();
for (const [net, bits] of [["2001:db8::", 32], ["2001::", 32], ["2002::", 16]] as const) closed6.addSubnet(net, bits, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return !closed.check(ip, "ipv4");
  if (kind === 6) return open6.check(ip, "ipv6") && !closed6.check(ip, "ipv6");
  return false;
}

/** the address as it will be asked, or null when it is not a web page's; https is assumed where none was typed */
export function cleanUrl(raw: unknown): string | null {
  const typed = typeof raw === "string" ? raw.trim() : "";
  if (!typed || typed.length > URL_MAX || /\s/.test(typed)) return null;
  let url: URL;
  try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(typed) && !/^[^/]+\.[^/]+:\d/.test(typed) ? typed : `https://${typed}`); } catch { return null; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (isIP(host) ? !isPublicAddress(host) : !host.includes(".") || /\.(?:local|localhost|internal|lan|home|arpa|test|invalid)$/i.test(host)) return null;
  url.hash = "";
  return url.toString();
}

async function mustBePublic(url: string): Promise<void> {
  const host = new URL(url).hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return; // cleanUrl looked at it
  // Cloudflare answers with the names on the way as well ("a.cdn.example.", then its addresses); Node with addresses only
  const found = (await Promise.allSettled([resolve4(host), resolve6(host)])).flatMap((r) => (r.status === "fulfilled" ? r.value : [])).filter((a) => isIP(a));
  if (!found.length || !found.every(isPublicAddress)) throw new Unreadable(`no public address for ${host}`);
}

async function bodyOf(res: Response): Promise<Uint8Array> {
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > BYTES_MAX) { await reader.cancel().catch(() => undefined); throw new Unreadable("page too big"); }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}

/** older Thai sites are in windows-874 (tis-620), said in the header or in the page's first lines */
export function decodeBody(bytes: Uint8Array, contentType: string): string {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2048));
  const said = (/charset\s*=\s*["']?([\w-]+)/i.exec(contentType) ?? /charset\s*=\s*["']?([\w-]+)/i.exec(head))?.[1] ?? "utf-8";
  try { return new TextDecoder(said).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}

export interface WebPage { /** where it was found in the end */ url: string; title: string; text: string; /** of its words: the same hash, the same page */ hash: string }

const DOOR = /(?:^|[/._-])(?:log-?in|sign-?in|auth|sso)(?:[/._-]|$)/i;

export async function readPage(raw: string): Promise<WebPage> {
  const first = cleanUrl(raw);
  if (!first) throw new Unreadable("not a public web address");
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = first;
  try {
    for (let hop = 0; hop <= HOPS; hop++) {
      await mustBePublic(url);
      const res = await fetch(url, {
        redirect: "manual", signal, cache: "no-store",
        headers: { "user-agent": "Mozilla/5.0 (compatible; AdvisorTool)", accept: "text/html,application/xhtml+xml,text/plain;q=0.8", "accept-language": "th,en;q=0.8" },
      });
      if (res.status >= 300 && res.status < 400) {
        await res.body?.cancel().catch(() => undefined);
        const to = res.headers.get("location");
        const next = to ? cleanUrl(new URL(to, url).toString()) : null;
        if (!next) throw new Unreadable("sent on to nowhere public");
        if (DOOR.test(new URL(next).pathname) && !DOOR.test(new URL(first).pathname)) throw new Unreadable("sent on to a sign-in page");
        url = next;
        continue;
      }
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || !/text\/html|application\/xhtml|text\/plain/i.test(type)) {
        await res.body?.cancel().catch(() => undefined);
        throw new Unreadable(`answered ${res.status} ${type}`);
      }
      const body = decodeBody(await bodyOf(res), type);
      const page = /text\/plain/i.test(type) ? { title: "", text: body.trim(), asksPassword: false } : pageText(body);
      if (page.text.length < TEXT_MIN || (page.asksPassword && page.text.length < 1500)) throw new Unreadable("no words to read, or a sign-in page");
      return { url, title: cut(oneLine(page.title), TITLE_MAX), text: page.text.slice(0, TEXT_MAX), hash: createHash("sha256").update(page.text).digest("hex") };
    }
  } catch (e) {
    if (e instanceof Unreadable) throw e;
    throw new Unreadable(e instanceof Error ? e.message : String(e));
  }
  throw new Unreadable("sent on too many times");
}
