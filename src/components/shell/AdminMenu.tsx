import Link from "next/link";
import { useRef, useState } from "react";
import { isCurrent, type MenuGroup, type MenuIcon } from "@/lib/shell/menu";

export function filterAdminMenu(groups: MenuGroup[], query: string) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  const filter = (includeHeading: boolean) => groups.map((group) => ({
    ...group,
    links: group.links.filter((link) => {
      const words = [includeHeading ? group.title : "", link.label, link.keywords, link.href.slice("/admin/".length)].join(" ").toLowerCase();
      return terms.every((term) => words.includes(term));
    }),
  })).filter((group) => group.links.length);
  // A page name like โฆษณา also occurs in a heading. Enter should open the page itself.
  const direct = filter(false);
  return direct.length ? direct : filter(true);
}

/** Keyed by path so following a link elsewhere always reveals its group and clears the search. */
export function AdminMenu({ groups, path, Icon, close, fresh }: {
  groups: MenuGroup[];
  path: string;
  Icon: React.ComponentType<{ name: MenuIcon }>;
  close: () => void;
  fresh: Set<string>;
}) {
  const current = groups.find((g) => g.links.some((l) => isCurrent(l.href, path)));
  const [expanded, setExpanded] = useState(current?.title ?? groups.find((g) => g.title)?.title);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const searching = !!query.trim();
  const visible = searching ? filterAdminMenu(groups, query) : groups;

  return (
    <>
      <div className="mb-5 flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-[var(--shell-line)] bg-[var(--admin-ground)] px-3 text-[var(--shell-mute)] focus-within:border-[var(--shell-active)] lg:min-h-10 rail:hidden">
        <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></svg>
        <input ref={input} aria-label="ค้นหาเมนู" placeholder="ค้นหาเมนู" value={query}
          className="min-w-0 flex-1 bg-transparent text-base text-[var(--shell-ink)] outline-none placeholder:text-[var(--shell-mute)] lg:text-sm"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" && query) {
              e.stopPropagation();
              setQuery("");
            }
            if (e.key === "Enter" && searching) results.current?.querySelector("a")?.click();
          }}
        />
        {query && <button type="button" aria-label="ล้างคำค้น" className="p-1" onClick={() => { setQuery(""); input.current?.focus(); }}>✕</button>}
      </div>
      <div ref={results} className="mb-5 space-y-1">
        {visible.length === 0 && <p role="status" className="px-3 text-sm text-[var(--shell-mute)]">ไม่พบเมนู ลองใช้คำอื่น</p>}
        {visible.map(({ title, links, icon }) => {
          const active = links.some((l) => isCurrent(l.href, path));
          const open = searching || !title || expanded === title;
          return (
            <div key={title ?? "home"}>
              {title && (searching ? (
                <p className="px-3 pt-3 pb-1 text-xs text-[var(--shell-mute)]">{title}</p>
              ) : (
                <button type="button" aria-expanded={open} onClick={() => setExpanded(open ? undefined : title)}
                  className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm hover:bg-[var(--admin-ground)] rail:hidden ${active || open ? "font-semibold text-[var(--shell-active)]" : ""}`}>
                  <span className="shrink-0 [&>svg]:size-5"><Icon name={icon ?? "grid"} /></span>
                  {title}
                  <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={`ml-auto size-4 shrink-0 text-[var(--shell-mute)] motion-safe:transition-transform ${open ? "rotate-180" : ""}`}><path d="m5 8 5 5 5-5"/></svg>
                </button>
              ))}
              {/* In the icon rail each page is one tap away, even if its category was closed. */}
              <ul className={`${open ? "" : "hidden rail:block"} ${title && !searching ? "ml-[21px] space-y-0.5 border-l border-[var(--shell-line)] pl-2 rail:ml-0 rail:border-0 rail:pl-0" : ""}`}>
                {links.map((link) => {
                  const here = isCurrent(link.href, path);
                  return (
                    <li key={link.href}>
                      <Link href={link.href} aria-current={here ? "page" : undefined} title={link.label}
                        onClick={() => { setQuery(""); close(); }}
                        className={`flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm no-underline rail:justify-center rail:px-0 ${title ? "lg:min-h-10" : ""} ${here ? "bg-[var(--shell-active)] font-semibold text-white" : "hover:bg-[var(--admin-ground)]"}`}>
                        <span className={`shrink-0 [&>svg]:size-5 ${title && !searching ? "hidden rail:block" : ""}`}><Icon name={link.icon} /></span>
                        <span className="rail:sr-only">{link.label}</span>
                        {fresh.has(link.href) && <span className="shell-new ml-auto rail:hidden">New</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </>
  );
}
