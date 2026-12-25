import type { Viewer } from "@/lib/auth/access";
import { gatePage, requireStaff } from "@/lib/auth/viewer";
import { recruitTest } from "@/lib/recruit/test-mode";
import type { Who } from "@/lib/shell/menu";

/**
 * คลังข้อมูล is the Super Admin's, as every page of the back office is. The trial on the owner's Mac
 * (src/lib/recruit/test-mode.ts, never in a production build) has nobody to sign in and no database to ask,
 * so it lets this one page through; every other back-office page still asks for itself.
 */
export const TRIAL_WHO: Who = { name: "Super Admin ทดลอง", room: "", publish: false, connect: false, admin: true, owner: false, super: true };

export async function gateLibrary(): Promise<Viewer | null> {
  return recruitTest() ? null : gatePage("/admin/library", "backoffice");
}

/** for the actions: each asks for itself */
export async function requireLibrary(): Promise<void> {
  if (!recruitTest()) await requireStaff("backoffice");
}
