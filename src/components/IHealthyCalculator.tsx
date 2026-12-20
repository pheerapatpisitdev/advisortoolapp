"use client";
import { SHARE_PLANS, iHealthySlots } from "@/lib/share-text/plans";
import { shareText } from "@/lib/share-text/template";
import { useEffect, useMemo, useState } from "react";
import type { PayMode, Sex } from "@/calc/types";
import type { IHealthyTable } from "@/lib/ihealthy-table";
import type { BenefitTableData } from "@/components/ihealthy/BenefitTable";
import { planLabel } from "@/lib/ihealthy-facts";
import { RiderPanel } from "@/components/ihealthy/RiderPanel";
import {
  MODES, deathBenefitOf, iHealthyPricing, shownAt,
  type IHealthyShown,
} from "@/lib/ihealthy-quote";

/** Re-exported where it has always been named from, so its readers need no edit. */
export type { IHealthyShown };
import {
  TYPED_SUM_MAX, baseFor, resolveArrangement, sumFor, sumNoteFor, sumsFor, type IHealthyInitial,
} from "@/lib/ihealthy-choice";
import { queryFrom } from "@/lib/ihealthy-link";
import { shortCardPath } from "@/lib/ihealthy-short-link";
import { riderRows, shortSheet } from "@/lib/ihealthy-short";
import { SHORT_WORDS } from "@/lib/ihealthy-short-words";
import { phoneColumns } from "@/lib/ihealthy-phone";
import { fullCardPath } from "@/lib/ihealthy-full-link";
import { PlanPicker } from "@/components/ihealthy/PlanPicker";
import { BrochureSheet } from "@/components/ihealthy/BrochureSheet";
import { ScreenTable } from "@/components/ihealthy/ScreenTable";
import { brochureSheet, missingCategories } from "@/lib/ihealthy-brochure";
import { billLines, calculatorNotes, fullSheetRows, riderParts, type SheetNames } from "@/lib/ihealthy-brochure-rows";
import { ONLY_WORDS, onlyPart } from "@/lib/ihealthy-only";
import { PdfButtons, useShortPrint } from "@/components/ihealthy/PdfButtons";
import { RealRoomSwitch, useRealRoom } from "@/components/ihealthy/RealRoomSwitch";
import { REAL_ROOM_WORDS, ROOM_KEY } from "@/lib/ihealthy-real-room";
import { shows } from "@/lib/pay-prefs";
import { SEND_WORDS } from "@/lib/ihealthy-send-words";
import { arrangementKey } from "@/components/ihealthy/rider-request";
import { deathBenefitRows } from "@/lib/death-benefit";
import type { AttachedRider } from "@/lib/ihealthy-rider-quote";
import type { Attached } from "@/components/ihealthy/RiderPanel";
import { ContactButtons } from "@/components/sales/ContactButtons";
import { VIDEO_LABEL } from "@/components/sales/video-label";
import { videoStartHref } from "@/lib/quote-video/link";
import { iHealthyQuoteText, type IHealthyCtaFacts } from "@/lib/ihealthy-cta";
import { shareBenefits, type ShareRows } from "@/lib/ihealthy-share-lines";
import { figure, type Lang } from "@/lib/ihealthy-lang";
import { WORDS, baseWords } from "@/lib/ihealthy-words";
import { riderLines } from "@/lib/ihealthy-rider-lines";
import { Highlighted } from "@/components/Highlighted";
import { markPdfReady, registerPrepare } from "@/lib/quote-pdf/prepare";
import { CashValueTable } from "@/components/lifeprotect/CashValueTable";
import { cashProjection } from "@/lib/cash-projection";
import type { IHealthySchedule, IHealthyScheduleInput } from "@/lib/ihealthy-schedule";
import { healthSchedule } from "@/app/ihealthy-ultra/actions";

export interface IHealthyCalculatorProps {
  table: IHealthyTable;
  /** only the benefit rows the browser draws; the contract's prose stays on the server */
  data: BenefitTableData;
  /** the one sentence from `terms` the table itself prints under its own scroll hint */
  sharedLimit: string;
  /** the company's explanation of the "*" the table's own cells carry */
  participationNote: string;
  initial: IHealthyInitial;
  /**
   * The fold's riders already priced on the server, for a link that arrived carrying some.
   *
   * Without it the first paint of such a link quotes the agency's standard rider instead —
   * the server renders the HTML before any browser has asked the fold anything — so a shared
   * link showed one price for the half-second before its own riders landed, and showed it for
   * ever if that request failed.
   */
  initialAttached?: Attached;
  /** pin a copy of the contact buttons to the bottom of a phone screen */
  sticky?: boolean;
  /** the language the reader chose; `data` and the strings below arrive already in it */
  lang?: Lang;
  /** the rows the copied quote reads the plan's room rate and OPD limit off */
  shareRows?: ShareRows;
  /** the short row names the printed sheet is written in (src/lib/ihealthy-brochure-names.ts) */
  sheetNames: SheetNames;
  /** ข้อความส่งให้ลูกค้า: this member's own template for the plan (src/lib/share-text) */
  shareTemplate?: string;
  /** the thirty-one illnesses DCI names, in the reader's language */
  dciDiseases: string[];
  /** false where the address said `room=0`: the PDF printer's way of leaving the real-room line out */
  roomShown?: boolean;
  /** true where the address named its plan in `only=`: the PDF printer, for a plan sent alone */
  sendAlone?: boolean;
  /** true where the address said `short=1`: the PDF printer, for the one-page quote */
  short?: boolean;
}

/**
 * The customer's own quote for the health rider and the plan it rides on.
 *
 * State holds what was asked for; every render resolves that to what the company sells at
 * the age on screen, so the panel is never showing a price for one arrangement while the
 * pickers show another.
 */
export function IHealthyCalculator(
  {
    table, data, sharedLimit, participationNote, initial, initialAttached, sticky = false,
    lang = "th", dciDiseases, shareRows, sheetNames, shareTemplate, roomShown = true, sendAlone = false, short: shortAsked = false,
  }: IHealthyCalculatorProps,
) {
  const w = WORDS[lang];
  /** the real-room line under หมวด 1, and the switch that hides it (src/lib/ihealthy-real-room.ts) */
  const [realRoom, setRealRoom] = useRealRoom(roomShown);
  const roomOff = realRoom ? "" : `&${ROOM_KEY}=0`;
  const { short, printShort, printFull } = useShortPrint(shortAsked);
  /** a figure, and a premium held in satang, grouped as the reader's language groups digits */
  const fig = (x: number) => figure(x, lang);
  const bahtOf = (satang: number) => fig(Math.floor(satang / 100));
  const AGES = useMemo(
    () => Array.from({ length: table.ageMax - table.ageMin + 1 }, (_, i) => table.ageMin + i),
    [table.ageMin, table.ageMax],
  );
  const [age, setAge] = useState(initial.age);
  const [sex, setSex] = useState<Sex>(initial.sex);
  const [wantBase, setWantBase] = useState(initial.base);
  const [wantSum, setWantSum] = useState(initial.sumAssured);
  const [wantPlan, setWantPlan] = useState(initial.plan);
  // Held but never set: the form does not ask for a territory, and an arrangement that
  // arrived by link carrying เอเชีย or ทั่วโลก keeps it rather than being quietly re-priced
  // for Thailand.
  const [wantTerritory] = useState(initial.territory);
  const [wantCoverage, setWantCoverage] = useState(initial.coverage);
  // Likewise: the card headlines the yearly instalment and prints the other two beneath it,
  // so there is nothing for a picker to choose that the card is not already showing.
  const [mode] = useState<PayMode>(initial.mode);
  /** the instalments the agent switched off (src/lib/pay-prefs.ts); the page never offers them */
  const hide = initial.hide ?? [];
  /** carried on the picture, the PDF and the whole table, which are drawn with nobody signed in */
  const hideField = hide.length ? { hide } : {};

  const base = baseFor(table, wantBase);
  const sumOptions = sumsFor(base);
  const sumAssured = sumFor(base, wantSum);
  /** the sum as it is being typed; null once it has landed */
  const [sumTyped, setSumTyped] = useState<string | null>(null);
  /** why a typed figure was moved, said under the field until the next change: a new base or new typing clears it */
  const [sumNote, setSumNote] = useState<"raised" | "capped" | "rounded" | null>(null);
  const settleSum = () => {
    const digits = sumTyped?.replace(/\D/g, "") ?? "";
    if (digits !== "") {
      const typed = Number(digits);
      setWantSum(sumFor(base, typed));
      setSumNote(sumNoteFor(base, typed));
    }
    setSumTyped(null);
  };
  const pickBase = (variant: string) => { setWantBase(variant); setSumNote(null); };
  const { plan, plans, territory, coverage, coverages } = resolveArrangement(
    table, age, { plan: wantPlan, territory: wantTerritory, coverage: wantCoverage },
  );

  /**
   * Whether the plan being priced is sent alone. Not a plan of its own: what goes out is always
   * the plan on the card, so a plan picked over the send buttons moves the page to it.
   */
  const [alone, setAlone] = useState(sendAlone);
  const only = alone && plans.length > 1 ? plan?.code : undefined;

  /**
   * What the agent has attached in the fold, once the fold has said. Until then the card and
   * the table price the standard rider on their own, which is what the fold will open with —
   * so the two never disagree, and a customer who never opens it is quoted the same
   * arrangement either way.
   */
  const [attached, setAttached] = useState<Attached | undefined>(initialAttached);
  /**
   * What is ticked right now, which the fold reports without waiting for a price. The link is
   * written from this where there is no priced answer yet for the arrangement on screen —
   * otherwise the address spends every round trip saying the fold had never spoken, and an
   * agent copying it in that window hands over a different quote from the one they can see.
   */
  const [picked, setPicked] = useState<AttachedRider[] | undefined>(initial.riders);
  /**
   * The fold's answer is used only while it is still an answer about what is on screen.
   *
   * It is priced across a wire, so there is always a moment — the settle, the round trip, a
   * request that fails — when the arrangement has moved on and the answer has not. Untagged,
   * that moment charged the customer for a rider at an age the company would not write it
   * at, and a failed request left the wrong total up for as long as the page was open.
   */
  const foldRequest = plan && territory && coverage
    ? { base: base.variant, age, sex, sumAssured, mode, plan: plan.code, territory, coverage }
    : undefined;
  const answered = foldRequest && attached?.at === arrangementKey(foldRequest) ? attached : undefined;
  const extras = answered && {
    // Each rider by name with what was picked for it, the daily cash from the plan actually
    // attached and never the agency's own: the agent may pick five thousand a day, and the
    // card used to charge for that under the word "1,000".
    label: riderLines(WORDS.th, answered.riders, answered.codes).join(" · "),
    premiums: answered.premiums,
  };

  /**
   * What the whole arrangement costs a year under each of the six plans, so the benefit
   * table carries the figure every one of its rows is being weighed against. Everything but
   * the health plan is held still, which is what makes the six comparable: the same person,
   * the same base plan and sum, the same kind of cover.
   *
   * Undefined, not a row of dashes, when no price may be shown — a lapsed rate table has
   * nothing to say about price and the table still has plenty to say about cover.
   */
  const premiums = table.expired
    ? undefined
    : (() => {
        const priced = new Map(table.plans.map((p) => [
          p.code,
          territory && coverage
            ? iHealthyPricing(table, {
                base: base.variant, sex, age, sumAssured, plan: p.code, territory, coverage,
              }, extras)
            : undefined,
        ]));
        return MODES.filter((m) => shows(hide, m)).map((m) => ({
          mode: m,
          label: w.mode[m],
          byPlan: Object.fromEntries(table.plans.map((p) => {
            // Null, which the table prints as a dash: the company refuses a monthly
            // instalment under its own floor, and a column that printed the figure anyway
            // would be quoting a way of paying that cannot be bought.
            const total = priced.get(p.code)?.total.find((x) => x.mode === m);
            return [p.code, total === undefined || total.belowMinimum ? null : total.total];
          })),
        }));
      })();


  /** The rider the fold opens with ticked, so its total agrees with the card above it. */
  const standardPlan = table.standard.plan[age - table.ageMin];
  const standardPick = standardPlan === null
    ? undefined
    : { code: table.standard.code, plan: standardPlan };

  /**
   * The address bar follows the card, so the link an agent copies opens on the arrangement
   * the agent is looking at. It is written from what was resolved and not from what was
   * asked for — ask for ซิลเวอร์ at eight and the address ends up saying สมาร์ท, which is the
   * plan on screen — and the three `??` are only for the age no rate table sells anything at,
   * where the card says so and the link may as well say what the form is still holding.
   */
  const link = queryFrom(table, {
    age, sex, base: base.variant, sumAssured, mode,
    plan: plan?.code ?? wantPlan,
    territory: territory ?? wantTerritory,
    coverage: coverage ?? wantCoverage,
    // The fold travels with the arrangement, or the link an agent copies would reopen on a
    // different quote from the one they are looking at — putting back the agency's standard
    // rider they had taken off, or dropping the cover they had added. The priced answer where
    // there is one for what is on screen, the bare ticks while it is still being priced.
    riders: answered?.riders ?? picked,
  });
  useEffect(() => {
    // `replaceState` rather than `push`: a Back button that had to walk out through every
    // dropdown the reader touched would never reach the page they came from. And only when
    // the address would really change, so that a customer opening a link the page itself
    // wrote is not handed a rewritten one on first paint — the hash survives with it, since
    // this replaces the whole address and not only its query.
    if (window.location.search.replace(/^\?/, "") !== link) {
      window.history.replaceState(null, "", `?${link}${window.location.hash}`);
    }
  }, [link]);

  // The server's headless Chrome prints once the fold has priced the arrangement, and asks
  // for the date the same way the browser's own print does.
  const isAnswered = !!answered;
  useEffect(() => {
    if (!isAnswered) return;
    registerPrepare(() => window.dispatchEvent(new Event("beforeprint")));
    markPdfReady();
  }, [isAnswered]);

  const priced = plan && territory && coverage
    ? iHealthyPricing(table, {
        base: base.variant, sex, age, sumAssured, plan: plan.code, territory, coverage,
      }, extras)
    : undefined;
  /** An expired rate set prices, but not at a figure anyone may be quoted. */
  const shown = table.expired ? undefined : shownAt(priced, mode, hide);
  // The base plan's own answer until the fold has one: a rider that pays on death adds its
  // sum to what the family receives, and the card was charging for DCI while printing a
  // figure worked out as though nothing were attached.
  const death = answered?.deathBenefit ?? deathBenefitOf(table, base.variant, age, sumAssured);

  /**
   * The value table under the card (owner chose ข, 2026-11-16): the life page's table, with the
   * health premium in a column of its own. Its two lists come from the server, because the
   * health cover renews to 98 and the rates this page carries stop at the last issue age.
   *
   * The daily cash is the one on the quote: the fold's once it has answered (null where the
   * agent took it off), the agency's standard until then.
   */
  const scheduleAsk: IHealthyScheduleInput | undefined = lang === "th" && shown && plan && territory && coverage
    ? {
        base: base.variant, sex, age, plan: plan.code, territory, coverage,
        dailyCash: answered ? answered.dailyCash : standardPlan,
      }
    : undefined;
  const scheduleKey = scheduleAsk ? JSON.stringify(scheduleAsk) : undefined;
  const [schedule, setSchedule] = useState<{ key: string; value: IHealthySchedule | null }>();
  useEffect(() => {
    if (!scheduleKey) return;
    let live = true;
    healthSchedule(JSON.parse(scheduleKey) as IHealthyScheduleInput)
      .then((value) => { if (live) setSchedule({ key: scheduleKey, value }); })
      .catch(() => { if (live) setSchedule({ key: scheduleKey, value: null }); });
    return () => { live = false; };
  }, [scheduleKey]);
  const scheduled = schedule && schedule.key === scheduleKey ? schedule.value : null;
  const baseAnnual = priced?.base.find((m) => m.mode === "annual")?.total;
  const projection = scheduled && baseAnnual !== undefined
    ? cashProjection({
        factors: scheduled.factors, age, sumAssured, annualSatang: baseAnnual,
        payYears: base.payYears ?? Math.max(0, (base.payToAge ?? 99) - age),
        death: deathBenefitOf(table, base.variant, age, sumAssured), topUp: scheduled.topUp,
        riderDue: scheduled.healthDue,
      })
    : undefined;

  /**
   * Where the same arrangement is drawn as one picture — the card and the benefit table in a
   * file a customer can keep, and forward to whoever else in the house has to agree to it.
   *
   * The riders travel as the fold's own codes and only once the fold has answered: silence
   * there means the page is quoting the agency's standard daily cash, which is what the
   * route prices when no rider is named. An empty answer is not silence, and the link says
   * so — otherwise the picture would put back the rider the agent had just taken off.
   *
   * Held back with the price, on the same test the card is: nothing is drawn from a lapsed
   * rate table or an age the company sells nothing at.
   */
  const drawn: IHealthyInitial | undefined = shown && plan
    ? {
        age, sex, base: base.variant, sumAssured, mode,
        plan: plan.code,
        territory: territory ?? wantTerritory,
        coverage: coverage ?? wantCoverage,
        riders: answered?.riders ?? picked,
        ...hideField,
      }
    : undefined;
  /** the short quote (owner, 2026-12-17), the first picture the agent sends */
  const picture = drawn ? `${shortCardPath(table, drawn, lang)}${roomOff}${onlyPart(only)}` : undefined;
  /** the same arrangement as the whole table, every category (owner, 2026-10-25) */
  const fullPicture = drawn ? `${fullCardPath(table, drawn, lang)}${roomOff}${onlyPart(only)}` : undefined;
  const fullLabel = only ? ONLY_WORDS[lang].table(planLabel(only)) : SEND_WORDS[lang].fullTableKit(data.plans.length);
  /**
   * The phone's PDF, made by our server from this arrangement (src/components/ihealthy/PdfButton.tsx).
   * No `v`: the route sends any other to the current one, which is the address it caches.
   */
  const pdfPath = drawn
    ? `/api/quote-pdf?page=ihealthy-ultra&${queryFrom(table, drawn)}${lang === "th" ? "" : `&l=${lang}`}${roomOff}${onlyPart(only)}`
    : undefined;

  /**
   * The same arrangement for วิดีโอนำเสนอ (owner, 2026-10-14): the clip prices what this page
   * prices — the base, its sum, the territory, the coverage and the fold — rather than the
   * opening's defaults. Age, sex and plan travel on their own; the Studio form owns those.
   */
  const videoSetup = plan
    ? queryFrom(table, {
        age, sex, base: base.variant, sumAssured, mode,
        plan: plan.code,
        territory: territory ?? wantTerritory,
        coverage: coverage ?? wantCoverage,
        riders: answered?.riders ?? picked,
      })
    : undefined;

  /**
   * The quote the page hands over is the whole arrangement on screen: the base plan, the
   * health rider, and whatever the fold has attached — the same three the card totals. The
   * fold's own riders are named as one line rather than listed, because a summary that
   * itemised them would be the panel written out twice.
   */
  const cta: IHealthyCtaFacts = {
    arrangement: plan && territory && coverage
      ? {
          planName: planLabel(plan.code), annualMax: plan.annualMax, deductible: plan.deductible,
          territory, coverage,
        }
      : undefined,
    copayPercent: data.copayPercent,
    age,
    sex,
    baseLabel: base.label,
    sumAssured,
    death,
    mode,
    minMonthly: table.minMonthly,
    shown,
    ...(plan && shareRows ? { benefits: shareBenefits(shareRows, plan.code, age) } : {}),
  };
  /**
   * What the card calls the attached riders, a line each in the reader's language — the same
   * lines the card picture draws, from the same `riderLines`. `extras.label` is the Thai the
   * table keeps for itself.
   */
  const standardLines = answered
    ? riderLines(w, answered.riders, answered.codes)
    : standardPlan !== null ? [w.dailyCash(standardPlan)] : undefined;
  const bases = (b: (typeof table.bases)[number]) => baseWords(w, b.variant, b);
  /** one button per group, each the base its group is named after */
  const groups = table.bases.filter((b) => b.variant === b.group);
  /** the terms the base on screen is sold over: fixed years first, shortest first, then to an age */
  const terms = table.bases
    .filter((b) => b.group === base.group)
    .sort((a, b) => (a.payYears ?? Infinity) - (b.payYears ?? Infinity));
  const termName = (b: (typeof table.bases)[number]) =>
    b.payYears !== undefined ? w.payFor(b.payYears) : w.payTo(b.payToAge ?? 99);
  /** the base premium a year on this term, everything else as on screen */
  const termYearly = (variant: string) => {
    if (table.expired || !plan || !territory || !coverage) return undefined;
    const p = iHealthyPricing(table, {
      base: variant, sex, age, sumAssured, plan: plan.code, territory, coverage,
    });
    return p?.base.find((m) => m.mode === "annual")?.total;
  };
  // In the language the page is read in: the text goes to the customer the page is shown to.
  const quoteFacts = { ...cta, baseLabel: bases(base).label, standardLabel: standardLines };
  const standardText = iHealthyQuoteText(quoteFacts, w);
  // the member's own wording where they saved one (ตั้งค่าส่วนตัว) — written in Thai, so only the
  // Thai page sends it; a translated page keeps the system's text in its language
  const quoteText = standardText && lang === "th"
    ? shareText(shareTemplate, standardText, iHealthySlots(quoteFacts), SHARE_PLANS.ihealthy.blocks)
    : standardText;
  const territoryName = (t: string) => w.territory[t] ?? t;
  // Show the list from the moment DCI is ticked, not only after its premium round trip has
  // returned. `answered` keeps the card's price honest; `picked` keeps this explanation in
  // step with the choice the agent can already see.
  const dciRider = (answered?.riders ?? picked ?? []).find((r) => r.code === "DCI");
  const hasDci = Boolean(dciRider);
  /** The DCI illnesses, on the card on screen and after the benefit table on paper. */
  const dciList = (
    <section className="mt-4 border-t border-[var(--lg-panel-line)] pt-4">
      <h3 className="font-medium text-[var(--lg-white)]">
        {w.dciTitle((dciRider?.sumAssured === undefined ? undefined : fig(dciRider.sumAssured)) ?? "")}
      </h3>
      <p className="mt-1 text-xs leading-relaxed">
        {w.dciNote}
      </p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed">
        {dciDiseases.map((disease) => <li key={disease}>{disease}</li>)}
      </ol>
    </section>
  );

  const label = "block text-sm text-[var(--lg-mute)]";
  const field =
    "mt-1.5 w-full appearance-none rounded-sm border border-[var(--lg-panel-line)] bg-[var(--lg-raise)] px-3 py-2.5 text-base text-[var(--lg-white)]";
  const hint = "mt-1 text-xs leading-relaxed text-[var(--lg-mute)]";
  const tool =
    "rounded-sm border border-[var(--lg-panel-line)] px-3 py-3 text-center text-sm text-[var(--lg-mute)]";
  const chip = (on: boolean) =>
    `rounded-sm border px-2 py-2.5 text-center text-sm transition-colors ${
      on ? "lg-metal-face border-[var(--lg-gold)] font-medium" : "border-[var(--lg-panel-line)] text-[var(--lg-mute)]"
    }`;

  // `??` would be wrong here: null is the fold saying the agent took it off, not the fold saying
  // nothing yet, and falling through to the standard would put a figure back in a row the agent
  // has just emptied. An answer about another arrangement is silence, which is why this reads
  // `answered` and not `attached`.
  const dailyCash = standardPick === undefined ? undefined
    : answered === undefined ? standardPick.plan
    : answered.dailyCash;
  const standardCost = priced?.standard?.premiums.find((m) => m.mode === "annual")?.total ?? 0;
  const parts = answered ? riderParts(w, answered.riders, answered.costs)
    : standardPlan !== null && standardCost > 0 ? [{ label: w.dailyCash(standardPlan), annual: standardCost }] : [];
  /**
   * The brochure's table of these plans with the year's bill at its foot
   * (src/lib/ihealthy-brochure.ts): the printed page's, and the one on screen.
   */
  const sheetOf = (codes: string[], brief = false) => {
    if (!territory || !coverage || codes.length === 0) return undefined;
    const source = {
      lang, sex,
      insuredLine: [
        `${w.baseWithSum(bases(base).label, sumAssured)} ${w.baht}`, territoryName(territory),
        ...(coverage === "Full Coverage" ? [] : [w.coverage[coverage] ?? coverage]),
      ].join(" · "),
      insuredWho: `${w.sex[sex]} ${w.years(age)}`,
      columns: codes.map((code) => ({ name: planLabel(code) })),
      rows: fullSheetRows(data, sheetNames, codes, age, { lang, w, room: realRoom, dailyCash }),
      premiumRows: (premiums ?? []).map((m) => ({
        label: m.label,
        cells: codes.map((code) => {
          const satang = m.byPlan[code];
          return { text: satang === null ? "-" : bahtOf(satang) };
        }),
      })),
    };
    const about = {
      base: base.variant, coverage, plans: data.plans.filter((p) => codes.includes(p.code)),
      death: base.variant === "WLF99HX" ? [] : deathBenefitRows(death, w.death),
      participationNote, copayPercent: data.copayPercent,
    };
    const drawing = {
      keep: codes.map((_, i) => i),
      heading: `${w.premiumHeading} (${w.baht})`,
      split: premiums
        ? billLines(
            table, { base: base.variant, sex, age, sumAssured, territory, coverage }, codes,
            w.baseWithSum(bases(base).label, sumAssured), parts, lang,
          )
        : [],
    };
    if (brief) {
      return shortSheet(source, { ...drawing, w, table, about, riders: riderRows(w, lang, dailyCash, dciRider?.sumAssured) });
    }
    return brochureSheet(source, {
      ...drawing,
      notes: [
        ...calculatorNotes(table, {
          ...about, w, lang, priced: premiums !== undefined,
          monthlyRefused: premiums?.some((m) => m.mode === "monthly" && codes.some((p) => m.byPlan[p] === null)) ?? false,
        }),
        ...(w.translationNote ? [w.translationNote] : []),
      ],
    });
  };
  const sold = plans.map((p) => p.code);
  const brochure = sheetOf(only ? [only] : sold, short);
  const onScreen = sheetOf(sold);
  /** a phone holds the plans asked about most, and the one being priced */
  const phonePlans = phoneColumns(data.plans.map((p) => p.code), sold, plan?.code);
  const onPhone = sheetOf(phonePlans);
  const unseen = onScreen && onPhone ? missingCategories(onScreen, onPhone) : undefined;

  return (
    <div className="space-y-6">
      {brochure && <BrochureSheet sheet={brochure} printedAt={w.printedAt} more={!short} />}

      <div className="space-y-5 rounded-sm border border-[var(--lg-hair)] bg-[var(--lg-panel)] p-5 print:hidden">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="ihu-age" className={label}>{w.age}</label>
            {/* Seventy-five options, and still a picker rather than a number field, for the
                reason its sibling on /lifeprotect gives: a phone opens the wheel instead of
                the keypad, and one flick covers a decade. The list is the company's own
                issue-age range for this rider, so an age it will not cover cannot be reached
                and then have to be explained away — which is worth more here than on the
                base plan, because half the arrangement changes with the age. */}
            <select id="ihu-age" className={field} value={age} onChange={(e) => setAge(Number(e.target.value))}>
              {AGES.map((a) => <option key={a} value={a}>{w.years(a)}</option>)}
            </select>
          </div>
          <div>
            <span className={label}>{w.sexLabel}</span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {(["M", "F"] as Sex[]).map((s) => (
                <button key={s} type="button" aria-pressed={sex === s} onClick={() => setSex(s)} className={chip(sex === s)}>
                  {w.sex[s]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <span className={label}>{w.base}</span>
          {/* One column per base the page sells, so dropping one closes the gap it left.
              Written out rather than composed: Tailwind reads these names out of the source
              and would not generate a class it never sees spelled. */}
          <div className={`mt-1.5 grid gap-2 ${groups.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
            {groups.map((b) => (
              <button
                key={b.variant} type="button" aria-pressed={b.group === base.group}
                onClick={() => { if (b.group !== base.group) pickBase(b.variant); }}
                className={chip(b.group === base.group)}
              >
                <span className="block">{bases(b).short}</span>
                {/* the package carries no note: its subtitle is its pinned sum, read from
                    the field itself so the two can never disagree */}
                <span className="mt-0.5 block text-xs opacity-80">
                  {bases(b).note ?? w.sumOf(b.fixedSum ?? 0)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* How long the base is paid for (owner, 2026-11-16), asked only where the base on
            screen is sold over more than one term. Under each term its own base premium a
            year: the health cover is paid yearly whichever is chosen, so this is the only
            part of the bill the choice moves. */}
        {terms.length > 1 && (
          <div>
            <span className={label}>{w.payTerm}</span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {terms.map((t) => {
                const yearly = termYearly(t.variant);
                return (
                  <button
                    key={t.variant} type="button" aria-pressed={t.variant === base.variant}
                    onClick={() => pickBase(t.variant)} className={chip(t.variant === base.variant)}
                  >
                    <span className="block">{termName(t)}</span>
                    {yearly !== undefined && (
                      <span className="mt-0.5 block text-xs tabular-nums opacity-80">{w.perYear(bahtOf(yearly))}</span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className={hint}>{w.payTermHint}</p>
          </div>
        )}

        <div>
          {/* The heading branches with the field under it. `htmlFor` would point at nothing
              once the select is gone — a paragraph is not labelable, so it cannot take the
              id and be named by it — and the pinned figure would be read out unnamed. */}
          {base.fixedSum !== undefined ? (
            <>
              <span id="ihu-sum-label" className={label}>{w.baseSum}</span>
              <p
                aria-labelledby="ihu-sum-label"
                className="mt-1.5 rounded-sm border border-[var(--lg-panel-line)] bg-[var(--lg-raise)] px-3 py-2.5 text-base tabular-nums text-[var(--lg-mute)]"
              >
                {w.fixedSum(base.fixedSum)}
              </p>
            </>
          ) : (
            <>
              <label htmlFor="ihu-sum" className={label}>{w.baseSum}</label>
              {/* any sum can be typed; the buttons under it are the usual ones, one tap each */}
              <div className="mt-1.5 flex items-center gap-2 rounded-sm border border-[var(--lg-panel-line)] bg-[var(--lg-raise)] px-3 focus-within:border-[var(--lg-gold)]">
                <input
                  id="ihu-sum" type="text" inputMode="numeric" autoComplete="off"
                  value={sumTyped ?? fig(sumAssured)}
                  // a tap starts a fresh number (a click's mouseup undoes select(), so typing would
                  // land after the old digits); leaving it empty puts the old sum back
                  placeholder={fig(sumAssured)}
                  onFocus={() => { setSumTyped(""); setSumNote(null); }}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 9);
                    setSumTyped(digits === "" ? "" : fig(Number(digits)));
                  }}
                  onBlur={settleSum}
                  onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                  className="min-w-0 flex-1 bg-transparent py-2.5 text-lg tabular-nums text-[var(--lg-white)] outline-none"
                />
                <span className="text-sm text-[var(--lg-mute)]">{w.baht}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {sumOptions.map((s) => {
                  const on = s === sumAssured;
                  const big = s >= 1_000_000 ? w.big(s) : undefined;
                  return (
                    <button
                      key={s} type="button" aria-pressed={on}
                      onClick={() => { setWantSum(s); setSumNote(null); }}
                      className={`rounded-full border px-3 py-1 text-xs tabular-nums transition-colors ${
                        on ? "lg-metal-face border-[var(--lg-gold)] font-medium" : "border-[var(--lg-panel-line)] text-[var(--lg-mute)]"
                      }`}
                    >
                      {big ? `${big.num} ${big.unit}` : fig(s)}
                    </button>
                  );
                })}
              </div>
              {sumNote && (
                <p className={hint} role="status">
                  {sumNote === "raised" ? w.sumRaised(base.saMin) : sumNote === "capped" ? w.sumCapped(TYPED_SUM_MAX) : w.sumRounded(sumAssured)}
                </p>
              )}
              <p className={hint}>{w.sumTypedHint(base.saMin, TYPED_SUM_MAX)}</p>
            </>
          )}
        </div>

        <div>
          <span className={label}>{w.healthPlan}</span>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {plans.map((p) => (
              <button
                key={p.code} type="button" aria-pressed={p.code === plan?.code}
                onClick={() => setWantPlan(p.code)}
                className={chip(p.code === plan?.code)}
              >
                <span className="block">{planLabel(p.code)}</span>
                <span className="mt-0.5 block text-xs tabular-nums opacity-80">
                  {w.big(p.annualMax).num} {w.big(p.annualMax).unit}
                </span>
              </button>
            ))}
          </div>
          {/* Which plans are short is the rate table's answer; why they are short is not, and
              a revision that withdrew a plan at 76 would have this blaming a 76-year-old for
              being a child. It names the age on screen and leaves the reason unsaid. */}
          {plans.length < table.plans.length && (
            <p className={hint}>
              {w.onlyPlans(age, plans.map((p) => planLabel(p.code)))}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="ihu-cover" className={label}>{w.coverageLabel}</label>
          <select id="ihu-cover" className={field} value={coverage ?? ""} onChange={(e) => setWantCoverage(e.target.value)}>
            {coverages.map((c) => <option key={c} value={c}>{w.coverage[c] ?? c}</option>)}
          </select>
          {/* The territory is not asked for: this page sells cover in Thailand, which is the
              only territory five of the six plans are written for anyway. It stays in the
              state and in the link, so an arrangement written for เอเชีย or ทั่วโลก still
              prices if one arrives — there is simply no way to ask for one from here. */}
          {coverages.length === 1 && coverage && territory && (
            <p className={hint}>
              {w.territoryOnly(territoryName(territory), w.coverage[coverage] ?? coverage)}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-sm border border-[var(--lg-hair)] bg-[var(--lg-raise)] p-5 print:hidden">
        {plan === undefined || priced === undefined ? (
          // Nothing the pickers can reach lands here; a rate revision that took a rate away
          // from either half would, and the half it came from is not worth guessing at — so
          // the card names no ceiling and sends the reader back to the form rather than to
          // the health plan in particular.
          <p className="text-sm font-medium text-[var(--lg-gold)]">
            {w.notSoldAtAge(age)}
          </p>
        ) : (
          <>
            {shown ? (
              <>
                {/* What the total is made of, named and not priced.
                    Each line used to carry its own premium on the right, which on this
                    arrangement set 710 beside 43,800 and invited the reader to spend the
                    conversation on the larger half instead of on the cover. The total under
                    the rule is the price; these lines say what the price is for. */}
                <ul className="space-y-2 text-sm text-[var(--lg-mute)]">
                  <li>{w.baseWithSum(bases(base).label, sumAssured)}</li>
                  <li>iHealthy Ultra {planLabel(plan.code)}</li>
                  {/* The agency sells the daily cash with the health cover rather than beside
                      it, so it is priced into the figure the customer is quoted instead of
                      being added on afterwards. The fold below opens with it ticked, and its
                      premium is now read only to know whether it is on at all. */}
                  {shown.standard && shown.standard.total > 0
                    && (standardLines ?? [shown.standard.label]).map((l) => <li key={l}>{l}</li>)}
                </ul>
                <div className="border-t border-[var(--lg-panel-line)] pt-4">
                  <div className="text-sm text-[var(--lg-mute)]">{w.totalPremium(w.mode[mode])}</div>
                  <div className="lg-figure mt-1 text-[2.4rem] leading-none tabular-nums">
                    <span className="lg-metal-text">{bahtOf(shown.total)}</span>
                    <span className="ml-2 text-base text-[var(--lg-mute)]">{w.baht}</span>
                  </div>
                  {shown.belowMinimum && (
                    <p className="mt-2 text-xs text-[var(--lg-gold)]">
                      {w.belowMinimum(table.minMonthly)}
                    </p>
                  )}
                  {/* A limited-pay base stops costing anything after its term, and the total
                      above would otherwise read as the price for life. */}
                  {base.payYears !== undefined && (
                    <dl className="mt-2 space-y-0.5 text-xs text-[var(--lg-mute)]">
                      <div className="flex flex-wrap justify-between gap-x-3">
                        <dt>{w.payingYears(base.payYears)}</dt>
                        <dd className="tabular-nums">{w.payingSplit(bahtOf(shown.base), bahtOf(shown.total - shown.base))}</dd>
                      </div>
                      <div className="flex flex-wrap justify-between gap-x-3">
                        <dt>{w.afterYears(base.payYears)}</dt>
                        <dd>{w.afterSplit}</dd>
                      </div>
                    </dl>
                  )}
                  {/* One instalment to a line, and laid out the way the two contract lines
                      above are: an agent reading a figure off the screen to a customer
                      should find it in the same place every time, not somewhere along a
                      sentence. */}
                  <dl className="mt-3 space-y-1.5 text-sm">
                    {/* the other instalments, marked as every quote card marks its price lines */}
                    {shown.others.map((m) => (
                      <div key={m.mode} className="flex items-baseline justify-between gap-3">
                        <dt className="text-[var(--lg-mute)]"><Highlighted>{w.mode[m.mode]}</Highlighted></dt>
                        <dd className="lg-figure tabular-nums text-[var(--lg-white)]">
                          <Highlighted>{bahtOf(m.total)} {w.baht}</Highlighted>
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {shown.refused.length > 0 && (
                    <p className="mt-2 text-xs text-[var(--lg-gold)]">
                      {w.refused(shown.refused.map((m) => w.mode[m]), table.minMonthly)}
                    </p>
                  )}
                </div>
              </>
            ) : (
              // The rate set below this page has lapsed. What the contract pays is still
              // true; what it costs is not ours to say any more.
              <p className="text-sm font-medium text-[var(--lg-gold)]">
                {w.expiredCard}
              </p>
            )}
            <div className="border-t border-[var(--lg-panel-line)] pt-4 text-sm text-[var(--lg-mute)]">
              <p>
                {/* the yearly ceiling is what a health plan is chosen by; marked as on the card */}
                <Highlighted>
                  {w.annualLimit}{" "}
                  <span className="lg-figure tabular-nums">
                    {fig(plan.annualMax)}
                  </span>{" "}
                  {w.baht}
                </Highlighted>
                {coverage === "Deductible" && ` · ${w.deductible(plan.deductible)}`}
                {coverage === "Co-Payment" && ` · ${w.copay(data.copayPercent)}`}
              </p>
              {/* The rider covers the illness; this is the one thing the base plan is for.
                  Read as bands rather than written out here, because a rider attached in the
                  fold can pay on death too and can stop paying before the base does — the
                  hand-written version said "ตั้งแต่อายุ 60 คุ้มครองเท่าทุน" over a figure
                  half again the sum assured, and never mentioned the age it falls back at.
                  The same helper writes the copied quote, so the two cannot drift. */}
              {base.variant !== "WLF99HX" && deathBenefitRows(death, w.death).map((row) => (
                <p key={row.label} className="mt-1">
                  {row.label}{" "}
                  <span className="lg-figure tabular-nums text-[var(--lg-white)]">
                    {fig(row.amount)}
                  </span>{" "}
                  {w.baht}
                </p>
              ))}
              {shown && (
                <p className="mt-1 opacity-80">{w.firstYearOnly}</p>
              )}
              {hasDci && dciList}
            </div>
          </>
        )}
      </div>

      {/* The agent's own half, under the customer's, and on exactly the condition the card
          above prices one: `shown` is the whole test — a current rate table, and a price for
          all three of base, rider and instalment. Anything weaker and the fold would go on
          quoting from a table the card has just called lapsed, or offer riders to attach to
          a base the company does not cover at this age. */}
      {shown && plan && territory && coverage && (
        <RiderPanel
          request={{
            base: base.variant, age, sex, sumAssured, mode,
            plan: plan.code, territory, coverage,
          }}
          standard={standardPick}
          initialRiders={initial.riders}
          onAttached={setAttached}
          onPicked={setPicked}
          w={w}
          lang={lang}
        />
      )}

      {/* every year of the contract, the health premium beside the base's (Thai page only for now) */}
      {projection && plan && (
        <CashValueTable
          projection={projection}
          sheet={false}
          watermark={false}
          riderHead="เบี้ยประกันสุขภาพ"
          caption={`ทุนประกัน ${fig(sumAssured)} บาท · ${w.sex[sex]} ${age} ปี · ${bases(base).label}`
            + ` · iHealthy Ultra ${planLabel(plan.code)} · เบี้ยประกันสุขภาพตามอัตราปัจจุบันของแต่ละอายุ บริษัทอาจปรับเมื่อต่ออายุ`}
        />
      )}

      {/* On a wide screen the table steps out of the page's reading measure and takes a sheet
          of A4 held upright, or what the menu has left of a narrower window: all six plans fit
          there, and scrolling sideways would be a cost with nothing to buy. The prose around it keeps the narrow measure,
          which is what makes prose readable. On a phone the table stays in the column and
          scrolls. The arithmetic is `.ihu-bleed`, which has the menu's width to subtract and
          so cannot be written as a utility here. */}
      <div className="ihu-bleed print:hidden">
        <RealRoomSwitch on={realRoom} onChange={setRealRoom} label={REAL_ROOM_WORDS[lang].toggle} />
        {onScreen && onPhone && (
          <div className="ihu-paper">
            <ScreenTable sheet={onScreen} phone={onPhone} numberWidth="40px" picked={plan && planLabel(plan.code)} />
          </div>
        )}
        {unseen && (
          <p className="mt-2 text-xs font-medium leading-relaxed text-[var(--lg-white)] sm:hidden">
            {SHORT_WORDS[lang].onlyOn(unseen.categories, unseen.plans)}
          </p>
        )}
        {[sharedLimit, participationNote].map((said) => (
          <p key={said} className="mt-2 text-[0.7rem] leading-relaxed text-[var(--lg-mute)]">{said}</p>
        ))}
      </div>

      {hasDci && <div className="ihu-print-dci hidden print:block">{dciList}</div>}

      {drawn && (
        <PlanPicker
          codes={plans.map((p) => p.code)} only={only} perRow={3} lit={plan?.code} lang={lang}
          onPick={(code) => { setAlone(code !== undefined); if (code) setWantPlan(code); }}
        />
      )}

      {/* The way out of the page, and last of the three things on it: a health rider is
          bought on the twenty-eight rows above, so the buttons sit where a reader arrives
          having read them rather than above the table they came for. */}
      {/* The agent's way of putting the arrangement on paper, kept apart from the customer's
          own button below. The copy-link button beside it went when the calculators became
          members-only (owner chose ก, 2026-10-20): a customer cannot open the page any more,
          so the picture in "ส่งให้ลูกค้า" is what goes to them. */}
      <PdfButtons
        path={pdfPath} filename={`iHealthy-Ultra-${only ? `${planLabel(only)}-` : ""}${w.sex[sex]}${age}`}
        lang={lang} printShort={printShort} printFull={printFull}
      />

      <div className="print:hidden">
        <ContactButtons
          copyText={quoteText} cardPath={picture} cardLabel={SHORT_WORDS[lang].kit} words={w.contact}
          tableCardPath={fullPicture} tableLabel={fullLabel}
          videoHref={plan ? videoStartHref({ product: "IHEALTHY", sex, age, plan: plan.code, ...(videoSetup ? { setup: videoSetup } : {}), lang }) : undefined}
          videoLabel={VIDEO_LABEL[lang]}
        />
      </div>

      {sticky && (quoteText || picture) && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--lg-hair)] bg-[var(--lg-ground)]/95 p-3 backdrop-blur sm:hidden print:hidden">
          <ContactButtons copyText={quoteText} cardPath={picture} cardLabel={SHORT_WORDS[lang].kit} tableCardPath={fullPicture} tableLabel={fullLabel} words={w.contact} compact />
        </div>
      )}
    </div>
  );
}
