"use client";
import { useState } from "react";
import type { Speaker } from "@/lib/recruit/gate";
import type { GoalTable } from "@/lib/recruit/goals";
import { baht, NOT_A_PROMISE } from "@/lib/recruit/income";
import {
  CLAIM, CLAIM_FOOT, CREW, FIRM, GAINED, GOALS, hasStory, HELP, HELP_FOOT, KNOW_FIRST, LANDS, nextSteps, pagesOf, RANKS, startGoal, STORY_PARTS, toldOf, VERSUS, WORK, youOf,
  type Brief, type PageKey, type Story,
} from "@/lib/recruit/ticks";
import type { CardArt } from "@/lib/recruit/art";
import { Card, Homes, Scene } from "./Art";
import { Icon } from "./icons";
import { Stage } from "./Stage";

interface Props { id: string; brief: Brief; story: Story; speaker: Speaker; goals: GoalTable | null; start: number }

/** A ticked presentation on the big screen. A goal moved while talking is for this talk only. */
export function TickedShow({ id, brief, story, speaker, goals, start }: Props) {
  const pages = pagesOf(brief, { story: hasStory(story), money: !!goals });
  const [goal, setGoal] = useState(startGoal(brief));
  const step = goals?.steps.find((s) => s.goal === goal) ?? null;

  const page = (key: PageKey, title: string): React.ReactNode => {
    switch (key) {
      case "cover": return (
        <div className="rs-cover">
          <div>
            {brief.nick && <p className="tk-for">สำหรับ{youOf(brief)}</p>}
            {/* each half of the line keeps together when it wraps */}
            <h1>{title.split(" ").map((w, i) => <span key={i}>{w}{" "}</span>)}</h1>
            <p className="rs-cover-sub">อาชีพที่ร่วมสร้างคุณภาพชีวิตที่ดีกว่า ให้คนไทย</p>
            <p className="rs-cover-who"><strong>{speaker.name}</strong>{speaker.team && <span>{speaker.team}</span>}</p>
          </div>
          <Scene art={brief.a.job[0] as "salary"} className="tk-hero" />
        </div>
      );
      case "story": return (
        <div className="tk-side">
          <Scene art="story" />
          <dl className="tk-tale">{STORY_PARTS.filter((p) => story[p.key]).map((p) => <div key={p.key}><dt>{p.label}</dt><dd>{story[p.key]}</dd></div>)}</dl>
        </div>
      );
      case "help": return <div><Told items={HELP} four /><p className="rs-foot">{HELP_FOOT}</p></div>;
      case "claim": return <div><Told items={CLAIM} /><p className="rs-foot">{CLAIM_FOOT}</p></div>;
      case "crew": return <Told items={CREW} />;
      case "good": case "want": return <Told items={toldOf(brief, key)} />;
      case "fear": return (
        <ul className="tk-fear">{toldOf(brief, "fear").map((t) => <li key={t.title}><Card art={t.art} /><div><p>{t.title}</p><strong>{t.text}</strong></div></li>)}</ul>
      );
      case "mind": return <Lands />;
      case "work": return (
        <ol className="tk-work">{WORK.map((w, i) => <li key={w.text}><Card art={w.art} /><strong><span>{i + 1}</span>{w.text}</strong></li>)}</ol>
      );
      case "goal": return step && goals && (
        <div className="rs-yours">
          <div className="rs-yours-in">
            <Scene art="coins" />
            <div className="rc-stepper" role="group" aria-label="อยากมีเพิ่มเดือนละ">
              <span className="rc-stepper-label">อยากมีเพิ่มเดือนละ</span>
              <button type="button" aria-label="ลดเป้า" disabled={goal <= GOALS.min} onClick={() => setGoal(goal - GOALS.step)}><Icon name="minus" /></button>
              <output>{baht(goal)}</output>
              <button type="button" aria-label="เพิ่มเป้า" disabled={goal >= GOALS.max} onClick={() => setGoal(goal + GOALS.step)}><Icon name="plus" /></button>
            </div>
          </div>
          <div className="rs-money rs-yours-out rc-money" aria-live="polite">
            <p>{step.cases === null ? "ยังไปไม่ถึงเป้า แม้ขาย" : "ต้องขายประมาณ"}</p>
            <p className="rs-big">{step.three[1].cases} <small>เคสต่อเดือน</small></p>
            <dl className="rs-three">{step.three.map((m, i) => <div key={i} data-now={i === 1 || undefined}><dt>{m.cases} เคส</dt><dd>{baht(m.total)} บาท</dd></div>)}</dl>
            <div className="rc-fine"><strong>{NOT_A_PROMISE}</strong><span>{goals.notes.join(" · ")}</span></div>
          </div>
        </div>
      );
      // one family a month stands in while there is no goal to count from
      case "homes": return <Families cases={step?.three[1].cases ?? 1} />;
      case "versus": return (
        <table className="tk-versus">
          <thead><tr><td /><th scope="col">ธุรกิจทั่วไป</th><th scope="col">ตัวแทนประกันชีวิต</th></tr></thead>
          <tbody>{VERSUS.map(([what, shop, agent]) => <tr key={what}><th scope="row">{what}</th><td>{shop}</td><td>{agent}</td></tr>)}</tbody>
        </table>
      );
      case "path": return (
        <div className="tk-path">
          <Scene art="climb" />
          <ol className="tk-climb">{RANKS.map((r, i) => <li key={r}><span>{i + 1}</span><strong>{r}</strong></li>)}</ol>
          <p className="rs-foot">เลื่อนขั้นตามผลงานและเกณฑ์ของบริษัทในแต่ละปี</p>
        </div>
      );
      case "firm": return (
        <div className="tk-firm">
          <div className="tk-intro"><Scene art="team" /><p>{FIRM.about}</p></div>
          <dl>{FIRM.size.map(([n, what]) => <div key={n}><dt>{what}</dt><dd>{n}</dd></div>)}</dl>
          <h2>เครื่องมือที่ตัวแทนได้ใช้</h2>
          <ul>{FIRM.tools.map(([name, what]) => <li key={name}><strong>{name}</strong>{what}</li>)}</ul>
        </div>
      );
      case "license": return (
        <div className="rs-license">
          <section>
            <Scene art="study" />
            <h2>ขั้นตอนเป็นตัวแทน</h2>
            <ol>
              <li><Icon name="doc" size="1.4em" />กรอกแบบฟอร์มผู้สมัคร</li>
              <li><Icon name="book" size="1.4em" />สอบและอบรมหลักสูตร ขรช.</li>
              <li><Icon name="pen" size="1.4em" />ขอใบอนุญาตจาก คปภ.</li>
              <li><Icon name="badge" size="1.4em" />ได้รหัสตัวแทน เริ่มขายได้</li>
            </ol>
          </section>
          <section><h2>ควรรู้ก่อนตัดสินใจ</h2><ul>{KNOW_FIRST.map((t) => <li key={t}>{t}</li>)}</ul></section>
        </div>
      );
      case "next": return (
        <div className="rs-next">
          <ol>{nextSteps(brief).map((t, i) => <li key={t}><span>{i + 1}</span>{t}</li>)}</ol>
          <address>
            <Scene art="bye" />
            <p>คุยต่อกับ</p>
            <strong>{speaker.name}</strong>
            {speaker.phone && <p><Icon name="phone" size="1.2em" />{speaker.phone}</p>}
            {speaker.line && <p><Icon name="chat" size="1.2em" />LINE {speaker.line}</p>}
          </address>
        </div>
      );
    }
  };

  return <Stage deckId={id} pages={pages} start={start} className="tk">{(at) => page(pages[at].key, pages[at].title)}</Stage>;
}

function Told({ items, four }: { items: readonly { art: CardArt; title: string; text: string }[]; four?: boolean }) {
  return (
    <ul className={`rs-team tk-told ${four ? "tk-four" : ""}`}>
      {items.map((t) => <li key={t.title}><Card art={t.art} /><div><strong>{t.title}</strong><p>{t.text}</p></div></li>)}
    </ul>
  );
}

function Lands() {
  const most = Math.max(...LANDS.map((l) => l.policies));
  return (
    <div className="tk-with">
      <Scene art="point" />
      <div>
        <p className="rs-sub">คนทุก 100 คน มีกรมธรรม์ประกันชีวิตกี่ฉบับ</p>
        <dl className="tk-lands">
          {LANDS.map((l, i) => <div key={l.name} data-now={i === 0 || undefined}><dt>{l.name}</dt><dd><i style={{ width: `${(l.policies / most) * 100}%` }} /><b>{l.policies}</b></dd></div>)}
        </dl>
        <p className="rs-foot">ที่มา: สำนักงานสถิติแห่งชาติ</p>
      </div>
    </div>
  );
}

function Families({ cases }: { cases: number }) {
  return (
    <div className="tk-side tk-homes">
      <div>
        <Homes n={cases * 12} />
        <p className="rs-big">{baht(cases * 12)} <small>ครอบครัวในหนึ่งปี</small></p>
        <p className="rs-foot">ถ้าดูแลได้เดือนละ {cases} เคส เคสละครอบครัว</p>
      </div>
      <div>
        <h2>สิ่งที่ได้กลับมา นอกจากรายได้</h2>
        <ul className="rs-why">{GAINED.map((t) => <li key={t}><span className="rs-dot"><Icon name="heart" size="1.2em" /></span>{t}</li>)}</ul>
      </div>
    </div>
  );
}
