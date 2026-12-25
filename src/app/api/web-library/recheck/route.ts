import { NextResponse } from "next/server";
import { refuseUnlessCron } from "@/lib/cron-auth";
import { lookAtDue } from "@/lib/web-library/recheck";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Called once a day by the database (supabase/migrations/20270103_web_library.sql): the websites of คลังข้อมูล last looked at a week ago. */
export async function GET(req: Request) {
  const refused = await refuseUnlessCron(req);
  if (refused) return refused;
  try {
    return NextResponse.json({ ok: true, ...(await lookAtDue()) });
  } catch (e) {
    console.error("library recheck failed:", e);
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
