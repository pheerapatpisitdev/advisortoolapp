"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { Icon, type IconName } from "./icons";

const MENU: { href: string; label: string; icon: IconName }[] = [
  { href: "/recruit", label: "หน้าแรก", icon: "home" },
  { href: "/recruit/new", label: "พรีเซนต์ใหม่", icon: "board" },
  { href: "/recruit/income", label: "เครื่องคิดรายได้", icon: "calc" },
  { href: "/recruit/growth", label: "เส้นทางเติบโต", icon: "trend" },
  { href: "/recruit/decks", label: "ชุดของฉัน", icon: "folder" },
  { href: "/recruit/look", label: "หน้าตา", icon: "look" },
];

function Menu({ onGo }: { onGo?: () => void }) {
  const path = usePathname() || "/recruit";
  const here = (href: string) => (href === "/recruit" ? path === href : path === href || path.startsWith(`${href}/`));
  return (
    <nav className="rc-menu" aria-label="เมนู Advisor Recruit">
      {MENU.map((m) => (
        <Link key={m.href} href={m.href} onClick={onGo} aria-current={here(m.href) ? "page" : undefined}>
          <Icon name={m.icon} size={20} />{m.label}
        </Link>
      ))}
      {/* Advisor Tool itself: the same sign-in, another place */}
      <a href="/home" className="rc-menu-out"><Icon name="out" size={20} />ไป Advisor Tool</a>
    </nav>
  );
}

function Brand() {
  // eslint-disable-next-line @next/next/no-img-element -- a small drawing, nothing to resize
  return <p className="rc-brand"><img src="/recruit-mark.svg" alt="" width={34} height={34} />Advisor Recruit</p>;
}

/** Every page but the presentation: Advisor Recruit's own menu, down the side on a wide screen and behind a button on a phone. */
export function Frame({ title, back, onBack, children }: { title: string; back?: string; /** a step back inside the page, in place of `back` */ onBack?: () => void; children: React.ReactNode }) {
  const drawer = useRef<HTMLDialogElement>(null);
  const shut = () => drawer.current?.close();
  return (
    <div className="rc-frame">
      <aside className="rc-side"><Brand /><Menu /></aside>
      <div className="rc-main">
        <header className="rc-top">
          {onBack ? <button type="button" className="rc-round" aria-label="ย้อนกลับ" onClick={onBack}><Icon name="back" /></button> : back
            ? <Link href={back} className="rc-round" aria-label="ย้อนกลับ"><Icon name="back" /></Link>
            : <button type="button" className="rc-round rc-only-phone" aria-label="เปิดเมนู" onClick={() => drawer.current?.showModal()}><Icon name="menu" /></button>}
          <h1>{title}</h1>
        </header>
        <main className="rc-body">{children}</main>
      </div>
      <dialog ref={drawer} className="rc-drawer" aria-label="เมนู" onClick={(e) => { if (e.target === drawer.current) shut(); }}>
        <div className="rc-drawer-in">
          <div className="rc-drawer-top"><Brand /><button type="button" className="rc-round" aria-label="ปิดเมนู" onClick={shut}><Icon name="close" /></button></div>
          <Menu onGo={shut} />
        </div>
      </dialog>
    </div>
  );
}
