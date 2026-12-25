import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/AppShell";
import { gatePage } from "@/lib/auth/viewer";
import { shellWho } from "@/lib/shell/who";
import { recruitTest } from "@/lib/recruit/test-mode";
import { TRIAL_WHO } from "@/lib/recruit/office-gate";
import type { Metadata } from "next";
import localFont from "next/font/local";
import "./admin.css";

const plex = localFont({
  src: [
    { path: "../api/card/IBMPlexSansThai-Regular.ttf", weight: "400" },
    { path: "../api/card/IBMPlexSansThai-SemiBold.ttf", weight: "600" },
  ],
  display: "swap",
});

/**
 * The tab's name for every back-office page that does not name itself.
 *
 * Without it the tab said "คำนวณเบี้ยประกัน" — the calculator's title, inherited from the root —
 * on every screen here, so six open tabs looked like six copies of the calculator. Each page
 * that has a name of its own sets it; this is what the rest fall back to.
 */
export const metadata: Metadata = { title: "หลังบ้าน | AdvisorTool" };

/**
 * The back office, for the owner and the assistants the owner names (2026-09-27); for the Super
 * Admin alone since 2026-10-15, who signs in with the Google button on the front page.
 *
 * It was open at its address from 2026-09-22, by the owner's choice at the time; now that
 * advisortool shares UnitOS's database, the door is UnitOS's: an agent signs in with their own
 * code, and only staff (src/lib/auth/access.ts) get past this layout. Each page asks again for
 * its own permission, and every action behind it asks for itself — a layout does not guard an
 * action.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // the Super Admin's alone since 2026-10-15 (owner): agents, the owner's own account included,
  // are sent back to /home
  // the trial on the owner's Mac has nobody to sign in; each page still asks for itself
  const who = recruitTest() ? TRIAL_WHO : await shellWho(await gatePage("/admin", "backoffice"));
  if (!who) redirect("/?next=%2Fadmin");
  return (
    // named for where it is, as Studio's menu is (owner chose ข, 2026-10-14); no way out to the
    // front of the app: the Super Admin has none (2026-10-15)
    <div className={`admin-workspace ${plex.className}`}>
      <AppShell signedIn who={who} brand={{ href: "/admin", label: "หลังบ้าน" }}>
        <main className="mx-auto max-w-[1140px] px-4 pt-5 pb-12 sm:px-7 lg:pt-8 xl:px-10">{children}</main>
      </AppShell>
    </div>
  );
}
