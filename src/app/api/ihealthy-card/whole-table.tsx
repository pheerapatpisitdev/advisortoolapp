import { addressedAs, cleanCustomerName, NAME_KEY, NAMED_CACHE } from "@/lib/customer-name";
import { laidOutHeight, pngResponse } from "@/lib/draw-png";
import { BROCHURE, BROCHURE_WORDS, type BrochureSheet } from "@/lib/ihealthy-brochure";
import { parseLang, type Lang } from "@/lib/ihealthy-lang";
import { ONLY_KEY } from "@/lib/ihealthy-only";
import { ROOM_KEY } from "@/lib/ihealthy-real-room";
import type { NextRequest } from "next/server";
import { HEALTH_QUOTE_KEYS, HEALTH_REPEATABLE, toCanonical } from "../card/canonical";
import { insuredWho, whoRowHeight, type WhoStyle } from "../card/insured-who";
import { BrochureTable, EDGE, Hero, SheetNotes, sheetWidth, tableHeight } from "./brochure";
import { CARD_HEADERS, loadFonts, scriptFonts } from "./draw";

/** the title's row, the line under it, and the space above the table */
const TITLE = 70;
const SUBTITLE = 25;
const ABOVE_TABLE = 18;
/** the space under the short quote's premium and ceiling */
const UNDER_HERO = 24;

/** What the cover rides on, across the picture; long in some languages, so it may take two lines. */
function SheetSubtitle({ text, width }: { text: string; width: number }) {
  return (
    <div style={{ display: "flex", width, fontFamily: "Plex", fontSize: SUBTITLE, lineHeight: 1.4, color: BROCHURE.ink }}>{text}</div>
  );
}

/**
 * A picture of a table of plans in the company brochure's look (src/lib/ihealthy-brochure.ts),
 * the whole one or the short quote's,
 * the customer's name over it where the send panel added one. `make` describes the sheet from
 * the address, and is called again in Thai where the language asked for cannot be drawn.
 */
export async function wholeTablePicture(req: NextRequest, make: (query: URLSearchParams) => BrochureSheet) {
  // one address per picture, so the CDN's copy is the one served (src/app/api/card/canonical.ts)
  // `room=0`: the agent switched the real-room line off (src/lib/ihealthy-real-room.ts);
  // `only=`: the one plan the agent sends (src/lib/ihealthy-only.ts)
  const moved = toCanonical(req, [...HEALTH_QUOTE_KEYS, ROOM_KEY, ONLY_KEY], HEALTH_REPEATABLE);
  if (moved) return moved;
  const query = req.nextUrl.searchParams;
  /** the customer's name the send panel added, over the insured — see the quote card */
  const name = cleanCustomerName(query.get(NAME_KEY));
  const lang: Lang = parseLang(query.get("l") ?? undefined);
  let sheet = make(query);
  // Chinese, Russian and Burmese need letters the Thai face does not have; where they cannot
  // be had the picture is drawn in Thai, as the quote card is
  const letters = JSON.stringify(sheet) + JSON.stringify(BROCHURE_WORDS[lang]) + sheet.plans.join("").toUpperCase() + (name ?? "");
  let extra = await scriptFonts(lang, letters);
  if (extra === undefined) {
    const thai = new URLSearchParams(query);
    thai.delete("l");
    sheet = make(thai);
    extra = [];
  }
  // "คุณ" is Thai's; on a picture in another language the name stands alone
  const named = name ? addressedAs(name, sheet.lang === "th") : undefined;
  const whoStyle: WhoStyle = { size: 40, face: 60, color: BROCHURE.ink, mute: BROCHURE.ink };
  const width = sheetWidth(sheet);
  const inside = width - EDGE * 2;
  const fonts = [...await loadFonts(), ...extra];
  const whoRow = whoRowHeight(TITLE, named, whoStyle);
  const hero = sheet.short?.hero !== undefined;
  const [subtitle, notes, over] = await Promise.all([
    laidOutHeight(<SheetSubtitle text={sheet.subtitle} width={inside} />, inside, fonts),
    laidOutHeight(<SheetNotes notes={sheet.notes} width={inside} />, inside, fonts),
    hero ? laidOutHeight(<Hero sheet={sheet} width={inside} />, inside, fonts) : 0,
  ]);
  const heroRow = hero ? Math.ceil(over) + UNDER_HERO : 0;

  return pngResponse(
    (
      <div
        style={{
          position: "relative", width: "100%", height: "100%", display: "flex", flexDirection: "column",
          padding: EDGE, background: BROCHURE.paper, fontFamily: "Plex", color: BROCHURE.ink,
        }}
      >
        <div style={{ display: "flex", height: whoRow, flexShrink: 0, width: inside, justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: 50, fontWeight: 600, lineHeight: 1.2 }}>{sheet.title}</div>
          {insuredWho(sheet.sex, sheet.who, named, whoStyle)}
        </div>
        <div style={{ display: "flex", height: Math.ceil(subtitle), flexShrink: 0 }}>
          <SheetSubtitle text={sheet.subtitle} width={inside} />
        </div>
        <div style={{ display: "flex", height: ABOVE_TABLE, flexShrink: 0 }} />
        {hero && (
          <div style={{ display: "flex", height: heroRow, flexShrink: 0, alignItems: "flex-start" }}>
            <Hero sheet={sheet} width={inside} />
          </div>
        )}
        <BrochureTable sheet={sheet} />
        <SheetNotes notes={sheet.notes} width={inside} />
      </div>
    ),
    {
      width,
      height: EDGE * 2 + whoRow + Math.ceil(subtitle) + ABOVE_TABLE + heroRow + tableHeight(sheet) + Math.ceil(notes),
      fonts,
      headers: named ? { "cache-control": NAMED_CACHE } : CARD_HEADERS,
    },
  );
}
