import type { IHealthyInitial } from "@/lib/ihealthy-choice";
import { compareCardPath } from "@/lib/ihealthy-compare-link";
import { fullCardPath } from "@/lib/ihealthy-full-link";
import type { Lang } from "@/lib/ihealthy-lang";
import { cardPath, cardQuery } from "@/lib/ihealthy-link";
import type { IHealthyTable } from "@/lib/ihealthy-table";

const SHORT_REVISION = 1;
const revised = (path: string, mark: string) => path.replace(/([?&]cv=[^&]*)/, `$1-${mark}`);

/**
 * Where the short quote (src/lib/ihealthy-short.ts) is drawn as a picture, for the calculator and
 * for the compare page. On the whole table's own revisions, whose rows it is cut from, and one of
 * its own.
 */
export const shortCardPath = (table: IHealthyTable, v: IHealthyInitial, lang: Lang = "th"): string =>
  revised(fullCardPath(table, v, lang).replace("/full?", "/short?"), `s${SHORT_REVISION}`);

export const shortComparePath = (table: IHealthyTable, v: IHealthyInitial, lang: Lang = "th"): string =>
  revised(compareCardPath(table, v, lang).replace("/compare?", "/compare/short?"), `s${SHORT_REVISION}`);

/**
 * The two pictures the bot sends, the quote card and the plans side by side. Their own revision,
 * without touching the card's module (the clips' Remotion image is built from it).
 * 1: no watermark (owner, 2026-12-17).
 */
const CHAT_REVISION = 1;
export const chatCardPath = (table: IHealthyTable, v: IHealthyInitial, lang: Lang = "th"): string =>
  revised(cardPath(table, v, lang), `b${CHAT_REVISION}`);
export const chatTableQuery = (table: IHealthyTable, v: IHealthyInitial): string =>
  revised(`?${cardQuery(table, v)}`, `b${CHAT_REVISION}`).slice(1);
