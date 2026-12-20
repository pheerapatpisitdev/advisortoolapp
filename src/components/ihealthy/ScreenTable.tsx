import { SheetTable } from "@/components/ihealthy/SheetTable";
import type { BrochureSheet } from "@/lib/ihealthy-brochure";

/** One plan's column on a computer and on a phone, by how many plans stand on the table. */
const WIDE = [0, 30, 24, 18, 15, 13, 11];
const PHONE = [0, 40, 27, 18.5, 15.5, 13, 11];

/**
 * The brochure's table as the agent reads it (owner, 2026-12-17, mockup
 * https://claude.ai/artifact/A9aH5s4nSBc9s5wTPs1ADv). A phone takes its own sheet where it shows
 * fewer plans: the cells are merged over the plans on the table, so two widths are two tables.
 */
export function ScreenTable(
  { sheet, phone = sheet, numberWidth = "52px", ...marks }: {
    sheet: BrochureSheet;
    phone?: BrochureSheet;
    /** the category numbers' column on a computer */
    numberWidth?: string;
    picked?: string;
    lead?: { label: string; cells: string[] };
    labelNote?: { label: string; note: string };
  },
) {
  return (
    <>
      <SheetTable
        sheet={phone} className="ihb-on sm:hidden" {...marks}
        numberWidth="24px" planWidth={`${PHONE[phone.plans.length]}%`}
      />
      <SheetTable
        sheet={sheet} className="ihb-on hidden sm:table" {...marks}
        numberWidth={numberWidth} planWidth={`${WIDE[sheet.plans.length]}%`}
      />
    </>
  );
}
