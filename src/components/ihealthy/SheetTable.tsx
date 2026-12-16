import type { CSSProperties, ReactNode } from "react";
import {
  bandColours, BROCHURE, BROCHURE_WORDS, NAMES_IN_CAPITALS, planColour, type BrochureSheet, type SheetCell,
} from "@/lib/ihealthy-brochure";

/**
 * "9,000 ต่อวัน" with its words apart from the figure, so a narrow column can set them under it
 * (`.ihb-per`, theme.css); and a range, which breaks after its dash and nowhere else. A child's
 * limit, starred, and anything with two figures in it are left as they are written.
 */
function figureText(text: string, range: boolean): ReactNode {
  if (text.includes("–")) return range ? <span className="ihb-range">{text}</span> : text;
  const parts = /^(\D*?)(\s*)(\d[\d.,]*)(\s*)(\D*)$/.exec(text);
  if (!parts || text.includes("*") || (!parts[1] && !parts[5])) return text;
  const [, before, gap, figure, space, after] = parts;
  return (
    <>
      {before && <span className="ihb-per">{before}</span>}{gap}{figure}{space}
      {after && <span className="ihb-per">{after}</span>}
    </>
  );
}

/** "(Day Surgery)" and "(7 วัน)" never break inside their brackets; a longer aside may */
const together = (label: string) => label.replace(/\([^()]{1,12}\)/g, (aside) => aside.replace(/ /g, "\u00a0"));

/** "127,820" and "1,000,000": a row with one is set smaller on a phone, so no figure breaks in two */
const long = (cells: string[]) => cells.some((text) => /^\d[\d.,]{6,}$/.test(text)) || undefined;

/** "1,000 บาทต่อวัน" with its figure the heavier, as the short quote has it. */
const figureBold = (text: string): ReactNode =>
  text.split(/(\d[\d.,]*)/).map((part, i) => (/^\d/.test(part) ? <b key={i}>{part}</b> : part));

/**
 * The table of a sheet in the brochure's look (src/lib/ihealthy-brochure.ts), wherever HTML draws
 * it: on paper, and on the agent's screen. Its measure is the stylesheet's, by `className`.
 */
export function SheetTable(
  { sheet, className, numberWidth, planWidth, picked, lead, labelNote }: {
    sheet: BrochureSheet;
    className: string;
    /** the category numbers' column and one plan's, as CSS widths; the names take the rest */
    numberWidth: string;
    planWidth: string;
    /** the plan being priced, whose column is outlined on screen */
    picked?: string;
    /** what the plans cost, straight under their ceilings (the compare page) */
    lead?: { label: string; cells: string[] };
    /** a smaller line under one benefit's name */
    labelNote?: { label: string; note: string };
  },
) {
  const { plans, short } = sheet;
  const words = BROCHURE_WORDS[sheet.lang];
  const bands = bandColours(plans);
  const colours = plans.map(planColour);
  const before = short ? 1 : 2;
  const limited = !short?.hero;
  // "DIAMOND" does not fit the fourth of a phone's columns
  const capitals = plans.length === 1 || (plans.length <= NAMES_IN_CAPITALS && plans.every((p) => p.length <= 6));
  const chosen = picked === undefined ? -1 : plans.indexOf(picked);
  const pick = (col: number, edge = "") => (col === chosen ? ` ihb-pick${edge}` : "");
  const ground = (c: SheetCell) => (
    c.tone === "none" ? BROCHURE.notCovered : c.tone === "plan" ? colours[c.col].wash : BROCHURE.covered
  );
  return (
    <table className={className} style={{ "--ihb-band": bands.band, color: BROCHURE.ink } as CSSProperties}>
      <colgroup>
        {!short && <col style={{ width: numberWidth }} />}
        <col />
        {plans.map((p) => <col key={p} style={{ width: planWidth }} />)}
      </colgroup>
      <tbody>
        <tr>
          {!short && <th rowSpan={2} className="ihb-n" style={{ background: BROCHURE.numberHead, color: BROCHURE.paper }}>{words.number}</th>}
          <th className="ihb-flush" style={{ background: BROCHURE.ink, color: BROCHURE.paper }}>{short?.cover ?? words.cover}</th>
          {plans.map((p, i) => (
            <th key={p} scope="col" className={`ihb-flat ihb-value${pick(i, " ihb-pick-top")}`} style={{ background: colours[i].band, color: colours[i].ink }}>
              {capitals ? p.toUpperCase() : p}
            </th>
          ))}
        </tr>
        {limited && (
          <tr>
            <th className="ihb-flush" style={{ background: BROCHURE.limit }}>{sheet.limit.label}</th>
            {sheet.limit.cells.map((text, i) => (
              <th key={plans[i]} className={`ihb-flat ihb-value${pick(i)}`} style={{ background: colours[i].wash }}>{text}</th>
            ))}
          </tr>
        )}
        {lead && (
          <tr data-long={long(lead.cells)}>
            <th colSpan={before} className="ihb-label ihb-lead" style={{ background: BROCHURE.premium, color: BROCHURE.paper }}>{lead.label}</th>
            {lead.cells.map((text, i) => (
              <td key={plans[i]} className="ihb-value ihb-strong ihb-total ihb-lead" style={{ background: BROCHURE.premium, color: BROCHURE.paper }}>{text}</td>
            ))}
          </tr>
        )}
        {sheet.rows.map((row, y) => row.kind === "band" ? (
          <tr key={y}><th colSpan={plans.length + before} className="ihb-band" style={{ background: bands.band }}>{row.label}</th></tr>
        ) : (
          <tr key={y} data-long={long(row.cells.map((c) => c.text))}>
            {!short && row.number !== undefined && (
              <td
                rowSpan={row.number?.rows} className="ihb-n"
                style={{ background: BROCHURE.numbers[row.number?.shade ?? 1] }}
              >
                {row.number?.text}
              </td>
            )}
            <td
              className={`ihb-label ${row.sub ? "ihb-sub" : ""} ${row.strong ? "ihb-strong" : ""}`}
              style={{ background: row.tone === "head" ? bands.head : BROCHURE.labels[row.tone] }}
            >
              {together(row.label)}
              {labelNote?.label === row.label && <small>{labelNote.note}</small>}
            </td>
            {row.cells.map((c) => (
              <td
                key={c.col} colSpan={c.cols} rowSpan={c.rows} style={{ background: ground(c) }}
                className={`ihb-value ${c.tone === "plan" || c.tone === "none" ? "ihb-strong" : ""} ${c.col === 0 ? "ihb-first" : ""}${c.tone === "plan" ? pick(c.col) : ""}`}
              >
                {c.tone === "plan" ? figureText(c.text, plans.length > 1) : short ? figureBold(c.text) : c.text}
                {c.note && <small>{c.note}</small>}
              </td>
            ))}
          </tr>
        ))}
        {sheet.premium && (
          <>
            <tr><th colSpan={plans.length + before} className="ihb-band" style={{ background: BROCHURE.premium }}>{sheet.premium.heading}</th></tr>
            {sheet.premium.lines.map((line) => (
              <tr key={line.label} data-long={long(line.cells)}>
                <td
                  colSpan={before} className={`ihb-label ihb-ruled ${line.total ? "ihb-strong" : ""}`}
                  style={{ background: BROCHURE.premiumLabel }}
                >
                  {line.label}
                </td>
                {line.cells.map((text, i) => (
                  <td
                    key={plans[i]} style={{ background: line.total ? colours[i].wash : BROCHURE.premiumCell }}
                    className={`ihb-value ihb-strong ${line.total ? `ihb-total${pick(i, " ihb-pick-end")}` : ""} ${i === 0 ? "ihb-first" : ""}`}
                  >
                    {text}
                  </td>
                ))}
              </tr>
            ))}
          </>
        )}
      </tbody>
    </table>
  );
}
