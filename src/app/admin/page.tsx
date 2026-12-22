import type { Metadata } from "next";
import { loadOverview } from "./overview";
import { OverviewDashboard } from "./OverviewDashboard";
import { gatePage } from "@/lib/auth/viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "ภาพรวม | AdvisorTool" };

export default async function OverviewPage() {
  await gatePage("/admin", "backoffice");
  const overview = await loadOverview();
  return <OverviewDashboard {...overview} now={new Date()} />;
}
