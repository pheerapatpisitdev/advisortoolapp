import type { Metadata } from "next";
import { thaiYear } from "@/lib/recruit/figures";
import { gateOffice } from "@/lib/recruit/office-gate";
import { readYears } from "@/lib/recruit/rates-store";
import { RatesBoard } from "./RatesBoard";
import "../library/library.css";
import "./rates.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "อัตรา Advisor Recruit | หลังบ้าน" };

/** The year's rates and promotion list behind Advisor Recruit's figures (owner approved the mockup, 2026-12-25). */
export default async function RecruitRatesPage() {
  await gateOffice("/admin/recruit-rates");
  const thisYear = thaiYear();
  // last year's is only there to be copied from
  const years = await readYears([thisYear - 1, thisYear, thisYear + 1]);
  // from October the year to fill in is the next one
  const month = new Date(Date.now() + 7 * 3_600_000).getUTCMonth() + 1;
  return <RatesBoard years={years} thisYear={thisYear} first={month >= 10 ? thisYear + 1 : thisYear} />;
}
