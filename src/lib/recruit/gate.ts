import { cache } from "react";
import type { Viewer } from "@/lib/auth/access";
import { gatePage, getViewer } from "@/lib/auth/viewer";
import { getContact } from "@/lib/quote-video/contact";
import { recruitTest } from "./test-mode";

/** the one account let in for now: the owner's own agent account (owner, 2026-12-25), a code in its own room */
export const LET_IN = { code: "086678", room: "83g" };

/**
 * Who may open Advisor Recruit. Advisor Tool's own sign-in and session (owner, 2026-12-25: one back end, only
 * the face is separate), and nobody yet but the account above, not even the owner's 015495. It opens nothing
 * else: that account has no rights in the back office. Widening it is this one function.
 */
export function mayRecruit(viewer: Pick<Viewer, "kind" | "code" | "tenantSlug">): boolean {
  return viewer.kind === "unitos" && viewer.code === LET_IN.code && viewer.tenantSlug === LET_IN.room;
}

const TRIAL: Viewer = {
  kind: "unitos", agentId: "00000000-0000-4000-8000-00000000ec01", code: "000000", name: "สมชาย ตัวอย่าง",
  tenantId: null, tenantSlug: "trial", tenantName: "ทีมทดลอง", trial: false,
  staff: { owner: true, publish: false, connect: false, admin: false },
};

/** for pages: sent to sign in when signed out; null when signed in and not let in yet */
export const gateRecruit = cache(async (): Promise<Viewer | null> => {
  if (recruitTest()) return TRIAL;
  const viewer = await gatePage("/recruit");
  return mayRecruit(viewer) ? viewer : null;
});

/** for server actions: a layout's gate does not cover an action, so each one asks */
export async function requireRecruit(): Promise<Viewer> {
  if (recruitTest()) return TRIAL;
  const viewer = await getViewer();
  if (!viewer) throw new Error("กรุณาเข้าสู่ระบบก่อน");
  if (!mayRecruit(viewer)) throw new Error("Advisor Recruit ยังไม่เปิดให้บัญชีนี้");
  return viewer;
}

export interface Speaker { name: string; team: string; phone: string; line: string }

/** who is presenting, for the first and last page: the name and numbers of บัญชีของฉัน in Advisor Tool, read only */
export async function speakerOf(viewer: Viewer): Promise<Speaker> {
  if (recruitTest()) return { name: viewer.name, team: viewer.tenantName, phone: "080-000-0000", line: "@example" };
  const c = await getContact(viewer.agentId).catch((e: unknown) => {
    console.error("recruit speaker unreadable:", e instanceof Error ? e.message : e);
    return null;
  });
  return { name: c?.name || viewer.name, team: viewer.tenantName, phone: c?.phone ?? "", line: c?.line ?? "" };
}
