import type { NextRequest } from "next/server";
import { NAMED_CACHE } from "@/lib/customer-name";
import { backgroundDataUri } from "@/lib/content/store";
import { pngResponse } from "@/lib/draw-png";
import { cardFont } from "@/lib/draw/fonts";
import { FANCY } from "@/lib/line/chat-looks";
import { bgPath, FANCY_KEYS, fancyFacts, fancyFrom } from "@/lib/line/fancy-quote";
import { publicFile } from "@/lib/cloudflare/env";
import { toCanonical } from "../canonical";

export const runtime = "nodejs";
/** The figures come from dated rate tables, so a day of caching is as far as it can go. */
export const revalidate = 86400;

const W = 1080;
const H = 1620;
const centre = { display: "flex", justifyContent: "center", flexShrink: 0 } as const;

/**
 * ใบเสนอแบบสวย (src/lib/line/fancy-quote.ts): the background, then the quote set over it. The figures are
 * worked out here from the arrangement in the address; the background is only ever a picture behind them, and one that is
 * gone is drawn as this look's own.
 */
export async function GET(req: NextRequest) {
  const moved = toCanonical(req, FANCY_KEYS);
  if (moved) return moved;
  const ask = fancyFrom(req.nextUrl.searchParams);
  const card = ask && fancyFacts(ask);
  if (!ask || !card) return new Response("คิดราคาตามที่ระบุไม่ได้", { status: 400 });
  const s = FANCY[ask.look];
  const drawn = ask.bg ? await backgroundDataUri(bgPath(ask.bg)!).catch(() => null) : null;
  const ground = drawn ?? `data:image/jpeg;base64,${(await publicFile(s.file)).toString("base64")}`;

  return pngResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", fontFamily: "Plex", color: s.ink }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn by satori, not a page */}
        <img src={ground} alt="" width={W} height={H} style={{ position: "absolute", left: 0, top: 0, width: W, height: H, objectFit: "cover" }} />
        <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, display: "flex", flexDirection: "column", justifyContent: "center", padding: "150px 130px" }}>
          <div style={{ ...centre, fontFamily: "Trirong", fontSize: 50, fontWeight: 600, lineHeight: 1.5 }}>{card.heading}</div>
          <div style={{ ...centre, fontSize: 33, lineHeight: 1.6, color: s.mute }}>{card.who}</div>
          <div style={{ ...centre, fontSize: 40, fontWeight: 600, lineHeight: 1.4, marginTop: 28, textAlign: "center" }}>{card.plan}</div>
          <div style={{ ...centre, fontSize: 33, color: s.mute, marginTop: 44 }}>{`เบี้ยประกัน${card.price.per}`}</div>
          <div style={{ ...centre, alignItems: "baseline" }}>
            <div style={{ display: "flex", fontSize: 140, fontWeight: 600, lineHeight: 1.15, color: s.figure }}>{card.price.amount}</div>
            <div style={{ display: "flex", fontSize: 42, marginLeft: 18 }}>บาท</div>
          </div>
          {card.alt && <div style={{ ...centre, fontSize: 33, color: s.mute }}>{card.alt}</div>}
          <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, marginTop: 40, padding: "14px 40px", borderRadius: 28, border: `2px solid ${s.line}`, background: s.panel }}>
            {card.rows.map(([label, value], i) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 82, borderTop: i ? `1px solid ${s.line}` : "none" }}>
                <div style={{ display: "flex", flex: 1, fontSize: 31, lineHeight: 1.3, color: s.mute, paddingRight: 24 }}>{label}</div>
                <div style={{ display: "flex", flexShrink: 0, fontSize: 36, fontWeight: 600 }}>{value}</div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, marginTop: 30 }}>
            {card.notes.map((n) => <div key={n} style={{ ...centre, fontSize: 25, lineHeight: 1.5, color: s.mute, textAlign: "center" }}>{n}</div>)}
          </div>
          {card.agent && <div style={{ ...centre, fontSize: 33, fontWeight: 600, marginTop: 30 }}>{card.agent}</div>}
        </div>
      </div>
    ),
    {
      width: W, height: H, ...(ask.small ? { scale: 0.5 } : {}),
      fonts: [
        { name: "Plex", data: cardFont("IBMPlexSansThai-Regular.ttf"), weight: 400, style: "normal" },
        { name: "Plex", data: cardFont("IBMPlexSansThai-SemiBold.ttf"), weight: 600, style: "normal" },
        { name: "Trirong", data: cardFont("Trirong-SemiBold.ttf"), weight: 600, style: "normal" },
      ],
      headers: { "cache-control": ask.customer || ask.agent ? NAMED_CACHE : "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" },
    },
  );
}
