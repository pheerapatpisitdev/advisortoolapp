"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { PayMode, Sex } from "@/calc/types";
import { BrochureSheet } from "@/components/ihealthy/BrochureSheet";
import { PlanPicker } from "@/components/ihealthy/PlanPicker";
import { brochureSheet } from "@/lib/ihealthy-brochure";
import { compareSheetRows } from "@/lib/ihealthy-brochure-rows";
import { ONLY_WORDS, onlyPart } from "@/lib/ihealthy-only";
import { PdfButtons, useShortPrint } from "@/components/ihealthy/PdfButtons";
import { ScreenTable } from "@/components/ihealthy/ScreenTable";
import { riderRows, shortSheet } from "@/lib/ihealthy-short";
import { shortComparePath } from "@/lib/ihealthy-short-link";
import { SHORT_WORDS } from "@/lib/ihealthy-short-words";
import { RealRoomSwitch, useRealRoom } from "@/components/ihealthy/RealRoomSwitch";
import { REAL_ROOM_WORDS, ROOM_KEY } from "@/lib/ihealthy-real-room";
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

/**
 * The compare page's form and table. Only who is being quoted and how they pay are asked: the
 * arrangement under the prices is held at the page's opening one, the fifty-thousand package in
 * Thailand on full cover, which is what the page's own premiums are for.
 */
export function IHealthyCompare(
  { table, lines, plans: sheetFacts, participationNote, copayPercent, initial, lang, roomShown = true, sendOnly, short: shortAsked = false }: {
    table: IHealthyTable;
    lines: CompareLine[];
    plans: IHealthyFacts["plans"];
    participationNote: string;
    copayPercent: number;
    initial: IHealthyInitial;
    lang: Lang;
    /** false where the address said `room=0`: the PDF printer leaving the real-room line out */
    roomShown?: boolean;
    /** the plan the address asked for alone (`only=`): the PDF printer, for the plan picked to send */
    sendOnly?: string;
    /** true where the address said `short=1`: the PDF printer, for the one-page quote */
    short?: boolean;
  },
) {
  const w = WORDS[lang];
  const cw = COMPARE_WORDS[lang];
  /** the real-room line under the room row, and its switch (src/lib/ihealthy-real-room.ts) */
  const [realRoom, setRealRoom] = useRealRoom(roomShown);
  const roomOff = realRoom ? "" : `&${ROOM_KEY}=0`;
  const { short, printShort, printFull } = useShortPrint(shortAsked);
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
  const childMarks = shownLines.some((l) => l.kind === "row" && compareCells(l.entry, codes, age).some((c) => c.text.includes("*")));

  const note = cw.note(baseName, figure(sumAssured, lang), standardPlan !== null);
  /** the brochure's table of these plans (src/lib/ihealthy-brochure.ts): the printed page's, and the one on screen */
  const sourceOf = (sheetPlans: string[]) => ({
    lang, sex,
    insuredLine: `${w.baseWithSum(baseName, sumAssured)} ${w.baht} · ${w.territory[territory] ?? territory}`,
    insuredWho: `${w.sex[sex]} ${w.years(age)}`,
    columns: sheetPlans.map((code) => ({ name: planLabel(code) })),
    rows: compareSheetRows(sheetFacts, lines, sheetPlans, age, { lang, w, room: realRoom, dailyCash: standardPlan }),
    premiumRows: priced
      ? modes.map((m) => ({ label: w.mode[m], cells: sheetPlans.map((code) => ({ text: amount(code, m) })) }))
      : [],
  });
  const sheetPlans = only ? [only] : codes;
  const drawing = { keep: sheetPlans.map((_, i) => i), heading: `${w.premiumHeading} (${w.baht})` };
  const brochure = short
    ? shortSheet(sourceOf(sheetPlans), {
        ...drawing, w, table, before: [note], riders: riderRows(w, lang, standardPlan, undefined),
        about: {
          base: baseVariant, coverage, plans: sheetFacts.filter((p) => sheetPlans.includes(p.code)), death: [],
          participationNote, copayPercent,
        },
      })
    : brochureSheet(sourceOf(sheetPlans), { ...drawing, notes: [note, ...(childMarks ? [participationNote] : [])] });
  // the instalment picked over it is said once, under the ceilings
  const onScreen = brochureSheet({ ...sourceOf(codes), premiumRows: [] }, { keep: codes.map((_, i) => i), heading: "", notes: [] });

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
        <ScreenTable
          sheet={onScreen} labelNote={REAL_ROOM_WORDS[lang]}
          lead={priced ? { label: `${cw.premiumRow(w.mode[mode])} (${w.baht})`, cells: codes.map((code) => amount(code, mode)) } : undefined}
        />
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
          <PdfButtons
            path={`${comparePdfPath(table, drawn, lang)}${roomOff}${onlyPart(only)}`}
            filename={`iHealthy-Ultra-${only ? planLabel(only) : "compare"}-${sex}${age}`}
            lang={lang} printShort={printShort} printFull={printFull}
          />
          {/* วิดีโอเทียบ 4 แผน (owner chose ข, 2026-11-11): the Studio form open on this table, for a signed-in agent only */}
          <ContactButtons
            copyText={quoteText} cardPath={`${shortComparePath(table, drawn, lang)}${roomOff}${onlyPart(only)}`} cardLabel={SHORT_WORDS[lang].kit}
            tableCardPath={`${compareCardPath(table, drawn, lang)}${roomOff}${onlyPart(only)}`}
            tableLabel={only ? ONLY_WORDS[lang].table(planLabel(only)) : cw.picture} words={w.contact}
            videoHref={videoStartHref({ product: "IHEALTHY", sex, age, plan: drawn.plan, allPlans: mode, lang })} videoLabel={VIDEO_LABEL[lang]}
          />
        </div>
      )}
    </div>
  );
}
