import type { Metadata } from "next";
import { gateLibrary } from "@/lib/web-library/gate";
import { listItems } from "@/lib/web-library/store";
import { LibraryBoard } from "./LibraryBoard";
import "./library.css";

export const dynamic = "force-dynamic";
/** this page's actions read a website and then ask a model */
export const maxDuration = 120;
export const metadata: Metadata = { title: "คลังข้อมูล | หลังบ้าน" };

/** What was read off websites, or typed, and which parts of the system may use it (owner, 2026-12-25). */
export default async function LibraryPage() {
  await gateLibrary();
  return <LibraryBoard items={await listItems()} />;
}
