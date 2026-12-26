import Link from "next/link";
import type { DeckLine } from "../../ui/DeckRows";
import { DeckRows } from "../../ui/DeckRows";
import { Icon } from "../../ui/icons";

/** Look ก's front page: everything there is to open, on one page. */
export function Home({ decks }: { decks: DeckLine[] }) {
  return (
    <>
      <h2 className="rc-hello">วันนี้จะคุยกับใคร</h2>
      <div className="rc-home">
        <div className="rc-home-do">
          <Link href="/recruit/new" className="rc-hero">
            <span className="rc-hero-mark"><Icon name="users" size={104} /></span>
            <Icon name="board" size={40} />
            <strong>พรีเซนต์ใหม่</strong>
            <span>ติ๊กโจทย์ แล้วเปิดเต็มจอ</span>
            <span className="rc-hero-go">เริ่มเลย</span>
          </Link>
          <div className="rc-two">
            <Link href="/recruit/income" className="rc-card rc-door"><span className="rc-tile"><Icon name="calc" /></span><strong>เครื่องคิดรายได้</strong><span>ขายเท่านี้ ได้เท่าไร</span></Link>
            <Link href="/recruit/growth" className="rc-card rc-door"><span className="rc-tile"><Icon name="trend" /></span><strong>เส้นทางเติบโต</strong><span>ขั้นถัดไปต้องมีอะไร</span></Link>
          </div>
        </div>
        <section>
          {decks.length > 0 ? (
            <>
              <div className="rc-section"><h3>ชุดของฉัน</h3>{decks.length > 3 && <Link href="/recruit/decks">ดูทั้งหมด</Link>}</div>
              <DeckRows decks={decks.slice(0, 3)} />
            </>
          ) : (
            <>
              <div className="rc-section"><h3>ชุดของฉัน</h3></div>
              <p className="rc-note tk-none">ยังไม่มีชุด ทำแล้วจะเก็บไว้ที่นี่</p>
            </>
          )}
        </section>
      </div>
    </>
  );
}
