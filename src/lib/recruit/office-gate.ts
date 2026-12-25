import type { Viewer } from "@/lib/auth/access";
import { gatePage, requireStaff } from "@/lib/auth/viewer";
import type { Who } from "@/lib/shell/menu";
import { recruitTest } from "./test-mode";

/**
 * คลังข้อมูล and อัตรา Advisor Recruit are the Super Admin's, as every page of the back office is. The trial on
 * the owner's Mac (./test-mode.ts, never in a production build) has nobody to sign in and no database to ask,
 * so it lets these two pages through; every other back-office page still asks for itself.
 */
export const TRIAL_WHO: Who = { name: "Super Admin ทดลอง", room: "", publish: false, connect: false, admin: true, owner: false, super: true };

export async function gateOffice(page: "/admin/library" | "/admin/recruit-rates"): Promise<Viewer | null> {
  return recruitTest() ? null : gatePage(page, "backoffice");
}

/** for the actions: each asks for itself */
export async function requireOffice(): Promise<void> {
  if (!recruitTest()) await requireStaff("backoffice");
}
