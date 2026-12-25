import { assumptions, baht, NOT_A_PROMISE, type IncomeView } from "@/lib/recruit/income";

const PARTS = [
  { key: "commission", label: "ค่าคอมปีแรก", tone: "blue" },
  { key: "quarterly", label: "โบนัสไตรมาส", tone: "sand" },
  { key: "yearEnd", label: "โบนัสสิ้นปี", tone: "white" },
] as const;

/** the warning and what the figure rests on: in the figure's own frame, on every page that has one */
export function Fine({ view }: { view: IncomeView }) {
  return (
    <div className="rc-fine">
      <strong>{NOT_A_PROMISE}</strong>
      <span>{assumptions(view.input, view.figures).join(" · ")}</span>
    </div>
  );
}

/** Look ก's income: the month's figure, what it is made of, and a slower and a busier month beside it. */
export function IncomeCard({ view, stale }: { view: IncomeView; stale?: boolean }) {
  const { now, low, high } = view;
  return (
    <section className="rc-income rc-money" data-stale={stale || undefined} aria-live="polite" aria-busy={stale}>
      <p className="rc-income-label">เฉลี่ยต่อเดือน ในปีแรก</p>
      <p className="rc-income-total">{baht(now.total)} <small>บาท</small></p>
      <div className="rc-bar" aria-hidden="true">
        {PARTS.map((p) => now[p.key] > 0 && <i key={p.key} data-tone={p.tone} style={{ flexGrow: now[p.key] }} />)}
      </div>
      <dl className="rc-parts">
        {PARTS.map((p) => (
          <div key={p.key}><dt><i data-tone={p.tone} />{p.label}</dt><dd>{baht(now[p.key])}</dd></div>
        ))}
      </dl>
      <dl className="rc-beside">
        {[low, high].map((m) => <div key={m.cases}><dt>ถ้าขาย {m.cases} เคส</dt><dd>{baht(m.total)} บาท</dd></div>)}
      </dl>
      <Fine view={view} />
    </section>
  );
}
