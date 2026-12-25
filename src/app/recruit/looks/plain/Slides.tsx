"use client";
import type { Speaker } from "@/lib/recruit/gate";
import { baht, LIMITS, type IncomeView } from "@/lib/recruit/income";
import type { SlideId } from "@/lib/recruit/deck";
import { Icon, type IconName } from "../../ui/icons";
import { Stepper } from "../../ui/Stepper";
import type { Income } from "../../ui/use-income";
import { Fine } from "./IncomeCard";

export interface SlideProps { slide: { id: SlideId; title: string; points: string[] }; speaker: Speaker; income: Income | null }

const DAY: IconName[] = ["ear", "shield", "doc", "heart", "check"];
const TEAM: IconName[] = ["book", "users", "calc", "check", "check"];

/** Look ก on the big screen, one page at a time. The words come from the deck, the figures from the calculator. */
export function SlideBody({ slide, speaker, income }: SlideProps) {
  switch (slide.id) {
    case "cover": return <Cover title={slide.title} speaker={speaker} />;
    case "day": return (
      <ol className="rs-day">{slide.points.map((p, i) => <li key={p}><span className="rs-tile"><Icon name={DAY[i] ?? "check"} size="1.7em" /></span><strong>{p}</strong></li>)}</ol>
    );
    case "why": return (
      <ul className="rs-why">{slide.points.map((p) => <li key={p}><span className="rs-dot"><Icon name="check" size="1.2em" /></span>{p}</li>)}</ul>
    );
    case "income": return income ? <Sources view={income.view} stale={income.stale} /> : <Closed />;
    case "yours": return income ? <Yours income={income} /> : <Closed />;
    case "path": return <Path />;
    case "team": return (
      <ul className="rs-team">{slide.points.map((p, i) => <li key={p}><span className="rs-tile"><Icon name={TEAM[i] ?? "check"} size="1.7em" /></span><strong>{p}</strong></li>)}</ul>
    );
    case "license": return <License />;
    case "next": return <Next points={slide.points} speaker={speaker} />;
  }
}

function Cover({ title, speaker }: { title: string; speaker: Speaker }) {
  return (
    <div className="rs-cover">
      <div>
        <h1>{title}</h1>
        <p className="rs-cover-sub">ชวนรู้จักอาชีพตัวแทนประกันชีวิต</p>
        <p className="rs-cover-who"><strong>{speaker.name}</strong>{speaker.team && <span>{speaker.team}</span>}</p>
      </div>
      {/* four steps going up: the path the talk is about */}
      <div className="rs-stairs" aria-hidden="true"><i /><i /><i /><i /></div>
    </div>
  );
}

const PARTS = [
  { key: "commission", label: "ค่าคอมปีแรก", from: "จากเบี้ยที่ขายได้", icon: "briefcase", tone: "blue" },
  { key: "quarterly", label: "โบนัสไตรมาส", from: "ดูยอดทุก 3 เดือน", icon: "calendar", tone: "sand" },
  { key: "yearEnd", label: "โบนัสสิ้นปี", from: "ดูยอดทั้งปี", icon: "trophy", tone: "green" },
] as const;

/** a slower month, this one and a busier one, always the three together */
function Three({ view }: { view: IncomeView }) {
  return (
    <dl className="rs-three">
      {[view.low, view.now, view.high].map((m, i) => (
        <div key={i} data-now={i === 1 || undefined}><dt>{m.cases} เคส</dt><dd>{baht(m.total)} บาท</dd></div>
      ))}
    </dl>
  );
}

function Sources({ view, stale }: { view: IncomeView; stale: boolean }) {
  return (
    <div className="rs-money rc-money" data-stale={stale || undefined}>
      <p className="rs-sub">ตัวอย่าง ขายเดือนละ {view.input.cases} เคส เฉลี่ยต่อเดือนในปีแรก</p>
      <ul className="rs-parts">
        {PARTS.map((p) => (
          <li key={p.key} data-tone={p.tone}><span className="rs-tile"><Icon name={p.icon} size="1.5em" /></span><p>{p.label}</p><strong>{baht(view.now[p.key])}</strong><small>{p.from}</small></li>
        ))}
      </ul>
      <Three view={view} />
      <Fine view={view} />
    </div>
  );
}

function Yours({ income }: { income: Income }) {
  const { input, view, stale, set } = income;
  return (
    <div className="rs-yours">
      <div className="rs-yours-in">
        <Stepper label="เคสต่อเดือน" value={input.cases} limits={LIMITS.cases} onChange={(cases) => set({ cases })} />
        <Stepper label="เบี้ยเฉลี่ยต่อเคส" value={input.premium} limits={LIMITS.premium} onChange={(premium) => set({ premium })} />
      </div>
      <div className="rs-money rs-yours-out rc-money" data-stale={stale || undefined} aria-live="polite">
        <p>เฉลี่ยต่อเดือน ในปีแรก</p>
        <p className="rs-big">{baht(view.now.total)} <small>บาท</small></p>
        <Three view={view} />
        <Fine view={view} />
      </div>
    </div>
  );
}

/** the income pages while the year has no figures: said out loud rather than left blank */
function Closed() {
  return <p className="rs-closed"><Icon name="alert" size="1.4em" />ยังไม่มีอัตราของปีนี้ จึงยังไม่แสดงตัวเลขรายได้</p>;
}

/** what a candidate is shown of the path: what counts at each step, never the company's own thresholds */
const STEPS: { icon: IconName; title: string; what: string[] }[] = [
  { icon: "badge", title: "เริ่มต้น", what: ["อบรมและสอบใบอนุญาต", "เรียนรู้แบบประกันและการดูแลลูกค้า"] },
  { icon: "briefcase", title: "ตัวแทน", what: ["ดูแลลูกค้าของตัวเอง", "สร้างผลงานและความยั่งยืนของกรมธรรม์"] },
  { icon: "users", title: "ผู้จัดการตัวแทน", what: ["มีผลงานของตัวเองและของทีม", "มีตัวแทนในทีมตามเกณฑ์", "อบรมหลักสูตรผู้จัดการครบ"] },
];

function Path() {
  return (
    <>
      <ol className="rs-path">
        {STEPS.map((s) => <li key={s.title}><span className="rs-tile"><Icon name={s.icon} size="1.5em" /></span><strong>{s.title}</strong><ul>{s.what.map((w) => <li key={w}>{w}</li>)}</ul></li>)}
      </ol>
      <p className="rs-foot">เลื่อนขั้นตามผลงานและเกณฑ์ของบริษัทในแต่ละปี</p>
    </>
  );
}

function License() {
  return (
    <div className="rs-license">
      <section>
        <h2>ก่อนเริ่มขาย</h2>
        <ol>
          <li><Icon name="book" size="1.4em" />อบรมตามเกณฑ์ของ คปภ.</li>
          <li><Icon name="pen" size="1.4em" />สอบใบอนุญาตตัวแทนประกันชีวิต</li>
          <li><Icon name="badge" size="1.4em" />ได้ใบอนุญาตแล้ว จึงเริ่มขายได้</li>
        </ol>
      </section>
      <section>
        <h2>ควรรู้ก่อนตัดสินใจ</h2>
        <ul>
          <li>รายได้ขึ้นกับผลงานของแต่ละคน</li>
          <li>ผู้สมัครต้องบรรลุนิติภาวะและมีภูมิลำเนาในไทย</li>
          <li>ถามเงื่อนไขและค่าใช้จ่ายให้ครบก่อนสมัคร</li>
        </ul>
      </section>
    </div>
  );
}

function Next({ points, speaker }: { points: string[]; speaker: Speaker }) {
  return (
    <div className="rs-next">
      <ol>{points.map((p, i) => <li key={p}><span>{i + 1}</span>{p}</li>)}</ol>
      <address>
        <p>คุยต่อกับ</p>
        <strong>{speaker.name}</strong>
        {speaker.phone && <p><Icon name="phone" size="1.2em" />{speaker.phone}</p>}
        {speaker.line && <p><Icon name="chat" size="1.2em" />LINE {speaker.line}</p>}
      </address>
    </div>
  );
}
