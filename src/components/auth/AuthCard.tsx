/**
 * The frame of the doors in — sign-in and sign-up (owner, 2026-10-01).
 *
 * It wears the home page's palette: the band as the ground, the card on white with a faint
 * edge and the chat box's shadow, the mark at the top. The card used to take Tailwind's default
 * border, which is the text colour — a black box on grey that looked like another website.
 */
export function AuthCard({ title, subtitle, children, below, welcome = false }: {
  title: string; welcome?: boolean; subtitle?: string; children: React.ReactNode;
  /** under the card, on the same ground: the price list on the front page (owner, 2026-10-20) */
  below?: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-[var(--bot-band)] px-4 py-8 text-[var(--bot-ink)]">
      <div className={welcome ? "grid w-full max-w-md gap-4 md:max-w-4xl md:grid-cols-2" : "w-full max-w-sm"}>
        <div className={welcome ? "advisor-hero flex flex-col justify-center p-5 md:p-9" : "flex flex-col items-center pb-4 text-center"}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/mark.png" alt="" width={40} height={40} className="h-10 w-10" />
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-2 text-sm">{subtitle}</p>}
        </div>
        <div className="advisor-card min-w-0 p-4 sm:p-7">
          {welcome && <h2 className="text-xl font-semibold">เข้าสู่ระบบ</h2>}
          {children}
        </div>
      </div>
      {below}
    </main>
  );
}
