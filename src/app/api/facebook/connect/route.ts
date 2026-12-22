import { NextResponse } from "next/server";
import {
  authorizeUrl, makeState, newStateNonce, oauthIsConfigured, STATE_COOKIE, stateCookieOptions,
} from "@/lib/facebook/oauth";
import { requestOrigin } from "@/lib/facebook/origin";
import { can } from "@/lib/auth/access";
import { getViewer } from "@/lib/auth/viewer";

export const dynamic = "force-dynamic";

/**
 * Sends the owner to Facebook's own login screen. Nothing is stored until they come back.
 *
 * The state's nonce also goes into a cookie only the callback sees, so the login can be finished
 * only in this browser (src/lib/facebook/oauth.ts). The ad accounts' logins (`?for=ads`,
 * `?for=ads-manage`) were closed 2026-12-22 (owner).
 */
export async function GET(req: Request) {
  const origin = requestOrigin(req);
  const home = "/admin/pages";
  // Pages are the Super Admin's since 2026-10-15 (owner)
  const viewer = await getViewer();
  if (!viewer) return NextResponse.redirect(`${origin}/?next=${encodeURIComponent(home)}`);
  if (!can(viewer, "backoffice")) return NextResponse.redirect(`${origin}/studio`);
  if (!oauthIsConfigured()) {
    return NextResponse.redirect(`${origin}${home}?fb=unconfigured`);
  }
  const nonce = newStateNonce();
  const res = NextResponse.redirect(authorizeUrl(origin, makeState("pages", nonce)));
  res.cookies.set(STATE_COOKIE, nonce, stateCookieOptions());
  return res;
}
