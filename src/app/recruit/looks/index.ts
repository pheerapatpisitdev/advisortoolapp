import type { LookId } from "@/lib/recruit/looks";
import { Home } from "./plain/Home";
import { IncomeTool } from "./plain/IncomeTool";
import { SlideBody } from "./plain/Slides";

/**
 * The screens that differ from look to look. A new look is a folder beside plain/ with these three, its colours
 * in recruit.css under its own data-look, and `ready` in src/lib/recruit/looks.ts; the pages, the calculator,
 * the presentations and the warnings are already the same ones.
 */
const PLAIN = { Home, IncomeTool, SlideBody };
const SCREENS: Partial<Record<LookId, typeof PLAIN>> = { plain: PLAIN };

export const screensOf = (look: LookId) => SCREENS[look] ?? PLAIN;
