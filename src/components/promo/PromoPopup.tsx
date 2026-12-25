import { Suspense } from "react";
import type { Viewer } from "@/lib/auth/access";
import { promoFor } from "@/lib/wallet/promo";
import { PromoDialog } from "./PromoDialog";

/**
 * The running top-up promotion, as a popup on opening the app (owner, 2026-12-25; mockup
 * https://claude.ai/artifact/7AZ86gGRh3jfUYz8H5fsbn). Placed on หน้าหลัก and Studio, which only
 * signed-in people open; never on the calculators and sales pages, which customers see too. It
 * streams in after the page, so no page waits for it.
 */
export function PromoPopup({ viewer }: { viewer: Viewer }) {
  return <Suspense fallback={null}><Read viewer={viewer} /></Suspense>;
}

async function Read({ viewer }: { viewer: Viewer }) {
  const promo = await promoFor(viewer);
  return promo ? <PromoDialog promo={promo} agentId={viewer.agentId} /> : null;
}
