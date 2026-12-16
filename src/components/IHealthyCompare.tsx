"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { PayMode, Sex } from "@/calc/types";
import { cellRuns } from "@/components/ihealthy/BenefitTable";
import { BrochureSheet } from "@/components/ihealthy/BrochureSheet";
import { PlanPicker } from "@/components/ihealthy/PlanPicker";
import { brochureSheet } from "@/lib/ihealthy-brochure";
import { compareSheetRows } from "@/lib/ihealthy-brochure-rows";
import { ONLY_WORDS, onlyPart } from "@/lib/ihealthy-only";
import { PdfButton } from "@/components/ihealthy/PdfButton";
import { RealRoomSwitch, useRealRoom } from "@/components/ihealthy/RealRoomSwitch";
import { REAL_ROOM_WORDS, realRoomText, ROOM_KEY } from "@/lib/ihealthy-real-room";
import { ContactButtons } from "@/components/sales/ContactButtons";
import { VIDEO_LABEL } from "@/components/sales/video-label";
import { IHEALTHY_OPENING, resolveArrangement, type IHealthyInitial } from "@/lib/ihealthy-choice";
import {
  compareCells, comparePlans, compareText, visibleLines, type CompareLine, type ComparePlanFacts,
} from "@/lib/ihealthy-compare";
import { compareCardPath, comparePdfPath } from "@/lib/ihealthy-compare-link";
import { compareDailyCash, comparePremium } from "@/lib/ihealthy-compare-premiums";
import { COMPARE_WORDS } from "@/lib/ihealthy-compare-words";
import { planLabel, type IHealthyFacts } from "@/lib/ihealthy-facts";
import { figure, type Lang } from "@/lib/ihealthy-lang";
import { queryFrom } from "@/lib/ihealthy-link";
import { MODES, plansFor } from "@/lib/ihealthy-quote";
import { SEND_WORDS } from "@/lib/ihealthy-send-words";
import type { IHealthyTable } from "@/lib/ihealthy-table";
import { baseWords, WORDS } from "@/lib/ihealthy-words";
import { markPdfReady, registerPrepare } from "@/lib/quote-pdf/prepare";
import { shows } from "@/lib/pay-prefs";
import { videoStartHref } from "@/lib/quote-video/link";

const label = "block text-sm text-[var(--lg-mute)]";
const chip = (on: boolean) =>
  `rounded-sm border px-1 py-2.5 text-center text-sm transition-colors ${
    on ? "lg-metal-face border-[var(--lg-gold)] font-medium" : "border-[var(--lg-panel-line)] text-[var(--lg-mute)]"
  }`;

/** The company's colour for a plan, from the sheet (theme.css `--ihu-*`). */
const planHue = (code: string) => `var(--ihu-${code.toLowerCase()})`;
const planWash = (code: string) => `var(--ihu-${code.toLowerCase()}-wash)`;

/**
 * The compare page's form and table. Only who is being quoted and how they pay are asked: the
 * arrangement under the prices is held at the page's opening one, the fifty-thousand package in
 * Thailand on full cover, which is what the page's own premiums are for.
 */
export function IHealthyCompare(
  { table, lines, plans: sheetFacts, participationNote, initial, lang, roomShown = true, sendOnly }: {
    table: IHealthyTable;
    lines: CompareLine[];
    plans: IHealthyFacts["plans"];
    participationNote: string;
    initial: IHealthyInitial;
    lang: Lang;
    /** false where the address said `room=0`: the PDF printer leaving the real-room line out */
    roomShown?: boolean;
    /** the plan the address asked for alone (`only=`): the PDF printer, for the plan picked to send */
    sendOnly?: string;
  },
) {
  const w = WORDS[lang];
  const cw = COMPARE_WORDS[lang];
  /** the real-room line under the room row, and its switch (src/lib/ihealthy-real-room.ts) */
  const [realRoom, setRealRoom] = useRealRoom(roomShown);
  const roomOff = realRoom ? "" : `&${ROOM_KEY}=0`;
  const ages = useMemo(
    () => Array.from({ length: table.ageMax - table.ageMin + 1 }, (_, i) => table.ageMin + i),
    [table.ageMin, table.ageMax],
  );
  const [age, setAge] = useState(initial.age);
  const [sex, setSex] = useState<Sex>(initial.sex);
  const [mode, setMode] = useState<PayMode>(initial.mode);
  /** the instalments left after the agent's ตั้งค่าส่วนตัว (src/lib/pay-prefs.ts); the year always */
  const hide = initial.hide;
  const modes = MODES.filter((m) => shows(hide ?? [], m));

  const { base: baseVariant, sumAssured, territory, coverage } = IHEALTHY_OPENING;
  const codes = comparePlans(plansFor(table, age).map((p) => p.code));
  const shownLines = visibleLines(lines, codes, age);
  /** the one plan the agent sends, or every plan; an age that cannot buy it goes back to every plan */
  const [picked, setPicked] = useState(sendOnly);
  const only = picked && codes.includes(picked) ? picked : undefined;
  const priced = !table.expired;
  const amount = (code: string, m: PayMode) => {
    const premium = comparePremium(code, sex, age, m);
    return premium === null || premium === undefined ? "-" : figure(premium, lang);
  };

  const standardPlan = compareDailyCash(table.standard.plan[age - table.ageMin], age, table.juvenileBelowAge);
  const big = (baht: number) => {
    const b = w.big(baht);
    return `${b.num} ${b.unit}`;
  };
  const facts: ComparePlanFacts[] = codes.map((code) => ({
    code,
    name: planLabel(code),
    ceiling: big(sheetFacts.find((p) => p.code === code)?.annualMax ?? 0),
    premiums: modes.map((m) => ({ label: w.mode[m], amount: amount(code, m) })),
  }));
  const quoteText = priced
    ? compareText({
        age, sex, plans: only ? facts.filter((p) => p.code === only) : facts, lines: shownLines, lifeSum: sumAssured,
        ...(standardPlan !== null ? { dailyCash: w.dailyCash(standardPlan) } : {}),
      }, w, only ? { ...cw, lifeAll: ONLY_WORDS[lang].life } : cw)
    : undefined;

  // what the picture, the PDF and the address name; the plan is only somewhere for the link to
  // stand, since none of the three is about one plan
  const { plan } = resolveArrangement(table, age, { plan: IHEALTHY_OPENING.plan, territory, coverage });
  const drawn: IHealthyInitial = {
    age, sex, base: baseVariant, sumAssured, mode, plan: plan?.code ?? codes[0], territory, coverage,
    ...(hide ? { hide } : {}),
  };
  const link = queryFrom(table, drawn);
  useEffect(() => {
    if (window.location.search.replace(/^\?/, "") !== link) {
      window.history.replaceState(null, "", `?${link}${window.location.hash}`);
    }
  }, [link]);

  // the figures are worked out here in the browser, so the server's Chrome may print at once
  useEffect(() => {
    registerPrepare(() => window.dispatchEvent(new Event("beforeprint")));
    markPdfReady();
  }, []);

  const baseRow = table.bases.find((b) => b.variant === baseVariant);
  const baseName = baseRow ? baseWords(w, baseRow.variant, baseRow).label : baseVariant;
  const firstRow = shownLines.findIndex((l) => l.kind === "row");
  const childMarks = shownLines.some((l) => l.kind === "row" && compareCells(l.entry, codes, age).some((c) => c.text.includes("*")));

  /** the printed page: the brochure's table of these plans, or of the one sent alone */
  const sheetPlans = only ? [only] : codes;
  const note = cw.note(baseName, figure(sumAssured, lang), standardPlan !== null);
  const brochure = brochureSheet({
    lang, sex,
    insuredLine: `${w.baseWithSum(baseName, sumAssured)} ${w.baht} · ${w.territory[territory] ?? territory}`,
    insuredWho: `${w.sex[sex]} ${w.years(age)}`,
    columns: sheetPlans.map((code) => ({ name: planLabel(code) })),
    rows: compareSheetRows(sheetFacts, lines, sheetPlans, age, { lang, w, room: realRoom, dailyCash: standardPlan }),
    premiumRows: priced
      ? modes.map((m) => ({ label: w.mode[m], cells: sheetPlans.map((code) => ({ text: amount(code, m) })) }))
      : [],
  }, {
    keep: sheetPlans.map((_, i) => i),
    heading: `${w.premiumHeading} (${w.baht})`,
    notes: [note, ...(childMarks ? [participationNote] : [])],
  });

  return (
    <div className="space-y-5">
      <BrochureSheet sheet={brochure} printedAt={w.printedAt} />

      <div className="grid grid-cols-2 gap-3 print:hidden sm:grid-cols-[1fr_1fr_1.6fr]">
        <div>
          <span className={label}>{w.sexLabel}</span>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {(["M", "F"] as const).map((s) => (
              <button key={s} type="button" aria-pressed={s === sex} onClick={() => setSex(s)} className={chip(s === sex)}>
                {w.sex[s]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="ihc-age" className={label}>{w.age}</label>
          <select
            id="ihc-age" value={age} onChange={(e) => setAge(Number(e.target.value))}
            className="mt-1.5 w-full appearance-none rounded-sm border border-[var(--lg-panel-line)] bg-[var(--lg-raise)] px-3 py-2.5 text-sm text-[var(--lg-white)]"
          >
            {ages.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <span className={label}>{cw.paymentLabel}</span>
          <div className="mt-1.5 grid gap-2" style={{ gridTemplateColumns: `repeat(${modes.length}, minmax(0, 1fr))` }}>
            {modes.map((m) => (
              <button key={m} type="button" aria-pressed={m === mode} onClick={() => setMode(m)} className={chip(m === mode)}>
                {w.mode[m]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="print:hidden">
        <p className="ihc-who">
          {`${w.sex[sex]} ${w.years(age)} · ${w.mode[mode]}`}
          {codes.length < 4 && <small>{cw.agePlans(codes.length)}</small>}
        </p>
        <RealRoomSwitch on={realRoom} onChange={setRealRoom} label={REAL_ROOM_WORDS[lang].toggle} />
        <table className={`ihc-table ${codes.length <= 2 ? "ihc-two" : ""}`}>
          <colgroup>
            <col className="ihc-col-name" />
            {codes.map((code) => <col key={code} />)}
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="ihc-name">{w.benefitColumn}</th>
              {codes.map((code) => <th key={code} scope="col" style={{ background: planHue(code) }}>{planLabel(code)}</th>)}
            </tr>
          </thead>
          <tbody>
            {priced && (
              <tr className="ihc-premium">
                <th scope="row" className="ihc-name">{cw.premiumRow(w.mode[mode])}</th>
                {codes.map((code) => <td key={code}>{amount(code, mode)}</td>)}
              </tr>
            )}
            <tr className="ihc-ceiling">
              <th scope="row" className="ihc-name">{w.annualLimit}</th>
              {facts.map((p) => <td key={p.code}>{p.ceiling}</td>)}
            </tr>
            {shownLines.map((line, i) => {
              if (line.kind === "group") {
                return <tr key={line.label} className="ihc-group"><td colSpan={codes.length + 1}>{line.label}</td></tr>;
              }
              const cells = compareCells(line.entry, codes, age);
              const dashed = (text: string) => (text === "-" ? "ihc-dash" : undefined);
              const roomRow = realRoom && "no" in line.entry && line.entry.no === 1;
              return [
                <tr key={`${line.label}-${i}`}>
                  <th scope="row" className="ihc-name">{line.pair ? line.pair.lines.join(" · ") : line.label}</th>
                  {line.pair
                    ? cells.map((c, n) => (
                        <td key={codes[n]} className={dashed(c.text)}>
                          {c.text}
                          {c.text !== "-" && <small>{line.pair!.note}</small>}
                        </td>
                      ))
                    : cellRuns(cells, codes).map((run) => {
                        const one = run.plans.length === 1 && run.cell.text !== "-";
                        return (
                          <td
                            key={run.plans[0]} colSpan={run.plans.length} className={dashed(run.cell.text)}
                            // the first row is the one a reader compares across, so each plan keeps its colour
                            style={one && i === firstRow ? { background: planWash(run.plans[0]) } : undefined}
                          >
                            {run.cell.text}
                          </td>
                        );
                      })}
                </tr>,
                ...(roomRow
                  ? [
                      <tr key="real-room" className="ihc-room">
                        <th scope="row" className="ihc-name">
                          {REAL_ROOM_WORDS[lang].label}
                          <small>{REAL_ROOM_WORDS[lang].note}</small>
                        </th>
                        {codes.map((code) => (
                          <td key={code} style={{ background: planWash(code) }}>
                            <strong>{realRoomText(code, lang)}</strong>
                          </td>
                        ))}
                      </tr>,
                    ]
                  : []),
              ];
            })}
            {standardPlan !== null && (
              <tr>
                <th scope="row" className="ihc-name">{w.dailyCashRow}</th>
                <td colSpan={codes.length}>{`${figure(standardPlan, lang)} ${w.perDay} · ${w.samePlans}`}</td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="mt-2 text-xs leading-relaxed text-[var(--lg-mute)]">
          {note}
        </p>
        {childMarks && <p className="mt-1 text-xs leading-relaxed text-[var(--lg-mute)]">{participationNote}</p>}
      </div>

      <p className="text-sm print:hidden">
        <Link href={`/ihealthy-ultra?${link}`} className="text-[var(--lg-gold)] underline underline-offset-2">{cw.morePlans}</Link>
      </p>

      {priced && (
        <div className="space-y-5 print:hidden">
          <PlanPicker codes={codes} only={only} onPick={setPicked} perRow={4} lang={lang} />
          <PdfButton
            path={`${comparePdfPath(table, drawn, lang)}${roomOff}${onlyPart(only)}`}
            filename={`iHealthy-Ultra-${only ? planLabel(only) : "compare"}-${sex}${age}.pdf`}
            className="w-full rounded-sm border border-[var(--lg-panel-line)] px-3 py-3 text-center text-sm text-[var(--lg-mute)]"
            words={{ idle: w.printOrPdf, making: SEND_WORDS[lang].pdfMaking, ready: SEND_WORDS[lang].pdfReady, failed: SEND_WORDS[lang].pdfFailed }}
          />
          {/* วิดีโอเทียบ 4 แผน (owner chose ข, 2026-11-11): the Studio form open on this table, for a signed-in agent only */}
          <ContactButtons
            copyText={quoteText} tableCardPath={`${compareCardPath(table, drawn, lang)}${roomOff}${onlyPart(only)}`}
            tableLabel={only ? ONLY_WORDS[lang].table(planLabel(only)) : cw.picture} words={w.contact}
            videoHref={videoStartHref({ product: "IHEALTHY", sex, age, plan: drawn.plan, allPlans: mode, lang })} videoLabel={VIDEO_LABEL[lang]}
          />
        </div>
      )}
    </div>
  );
}
