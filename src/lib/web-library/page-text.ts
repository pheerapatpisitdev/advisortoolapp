/**
 * A web page's words, with its menus, scripts and footers left out. One pass over the text and no pattern that
 * can run away: the page is a stranger's, and up to a few megabytes of whatever they put in it.
 */

/** everything up to the closing tag is not words */
const RAW = new Set(["script", "style", "noscript", "svg", "template", "iframe", "textarea", "select"]);
/** on the page, but not what the page is about */
const ASIDE = new Set(["nav", "footer", "aside", "button"]);
const BODY = new Set(["main", "article"]);
const INLINE = new Set(["a", "abbr", "b", "bdi", "bdo", "big", "cite", "code", "em", "font", "i", "ins", "del", "kbd", "label", "mark", "q", "s", "small", "span", "strong", "sub", "sup", "time", "u", "var", "wbr", "img"]);

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", middot: "·", copy: "©", reg: "®", trade: "™", zwnj: "", zwj: "", shy: "" };

export function decodeEntities(s: string): string {
  return s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi, (all, dec, hex, name) => {
    if (name) return NAMED[String(name).toLowerCase()] ?? all;
    const code = dec ? Number(dec) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "";
  });
}

const tidy = (s: string) => decodeEntities(s).split("\n").map((l) => l.replace(/[\p{Cc}\s]+/gu, " ").trim()).filter(Boolean).join("\n");

function attribute(tag: string, name: string): string {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag.slice(0, 4000));
  return m ? decodeEntities(m[1] ?? m[2] ?? m[3] ?? "").trim() : "";
}

export interface PageText { title: string; text: string; /** a page that asks for a password is a door, not an article */ asksPassword: boolean }

export function pageText(html: string): PageText {
  const lower = html.toLowerCase();
  const all: string[] = [];
  const body: string[] = [];
  let title = "";
  let shared = "";
  let asksPassword = false;
  let aside = 0;
  let inBody = 0;
  let at = 0;
  const say = (s: string) => {
    if (aside || !s) return;
    all.push(s);
    if (inBody) body.push(s);
  };
  while (at < html.length) {
    const open = html.indexOf("<", at);
    if (open < 0) { say(html.slice(at)); break; }
    say(html.slice(at, open));
    if (html.startsWith("<!--", open)) {
      const end = html.indexOf("-->", open + 4);
      if (end < 0) break;
      at = end + 3;
      continue;
    }
    if (!/[a-z/!?]/i.test(html[open + 1] ?? "")) { say("<"); at = open + 1; continue; }
    const close = html.indexOf(">", open);
    if (close < 0) break;
    const tag = html.slice(open, close + 1);
    const name = /^<\/?([a-z][a-z0-9-]*)/i.exec(tag)?.[1].toLowerCase() ?? "";
    const ending = tag[1] === "/";
    at = close + 1;
    if (!ending && (RAW.has(name) || name === "title")) {
      const end = lower.indexOf(`</${name}`, at);
      if (name === "title" && !title && end >= 0) title = tidy(html.slice(at, end)).replace(/\n/g, " ");
      // never closed: the rest of the page is inside it
      if (end < 0) break;
      const after = html.indexOf(">", end);
      if (after < 0) break;
      at = after + 1;
      continue;
    }
    if (name === "meta" && /^og:title$/i.test(attribute(tag, "property"))) shared ||= attribute(tag, "content");
    if (name === "input" && /^password$/i.test(attribute(tag, "type"))) asksPassword = true;
    if (ASIDE.has(name)) aside = Math.max(0, aside + (ending ? -1 : 1));
    if (BODY.has(name)) inBody = Math.max(0, inBody + (ending ? -1 : 1));
    if (!INLINE.has(name)) say("\n");
  }
  const main = tidy(body.join(""));
  return { title: shared || title, text: main.length >= 200 ? main : tidy(all.join("")), asksPassword };
}
