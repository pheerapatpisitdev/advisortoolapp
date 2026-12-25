import { siteUrl } from "@/lib/site-url";

/**
 * The menu pinned under the LINE chat: a picture cut into buttons.
 *
 * Agents only (owner, 2026-12-25; mockup https://claude.ai/artifact/UG9p4rEW7cL1E8m73owcKM): every
 * friend sees the same two tabs, คำนวณเบี้ย and Studio และอื่น ๆ, each six buttons under a strip of
 * two tabs. There is no customers' menu any more.
 *
 * A button writes its words in the chat, as the agent would have typed them, and the bot answers
 * there (menu-answers.ts for most, the premium and clip chats for the rest). A LINE not yet linked
 * to an agent is answered with the card that links it, whichever button it presses.
 *
 * A tab is LINE's own switch between two menus found by alias: it moves the menu without
 * writing anything in the chat. LINE does send the webhook a postback for it, which the
 * conversation ignores, as it ignores everything that is not typed text.
 */

export type MenuName = "calc" | "studio";

export type MenuIcon =
  | "life" | "health" | "shield" | "legacy" | "pa" | "grid"
  | "video" | "story" | "spark" | "bell" | "play" | "wallet";

export interface MenuButton {
  /** what the tap writes in the chat: words the bot answers */
  say: string;
  /** the label, at most twenty characters, which LINE reads out for the button */
  title: string;
  /** a line under the title, drawn on the picture only */
  sub: string;
  icon: MenuIcon;
  /** the one button of the tab drawn in terracotta: where most agents are going */
  lead?: true;
}

export interface MenuSpec {
  name: MenuName;
  /** the name LINE keeps for this menu's current build; a tab switches to a menu by it */
  alias: string;
  /** the words on this menu's own tab, at most twenty characters (they are its tab's label) */
  tab: string;
  width: 2500;
  height: 1686;
  columns: 3;
  /** the bar's own words where the menu is folded, at most fourteen characters */
  chatBarText: string;
  buttons: MenuButton[];
}

/** The strip of tabs along the top of each picture, in the picture's own pixels. */
export const TAB_HEIGHT = 275;

/** what each button writes; menu-answers.ts and the conversation read the same words */
export const PRESSED = {
  life: "คิดเบี้ย Life Protect",
  health: "คิดเบี้ย iHealthy Ultra",
  ishield: "คิดเบี้ย iShield",
  legacy: "คิดเบี้ย มรดก",
  pa: "คิดเบี้ย PA",
  plans: "ทุกแบบประกัน",
  clip: "ทำคลิป",
  story: "คลิปเล่าเรื่อง",
  ask: "ถาม AI",
  news: "มีอะไรใหม่",
  help: "วิธีใช้งาน",
  topUp: "เติมเงิน",
} as const;

export const MENUS: Record<MenuName, MenuSpec> = {
  calc: {
    name: "calc",
    alias: "advisor-calc",
    tab: "คำนวณเบี้ย",
    width: 2500,
    height: 1686,
    columns: 3,
    chatBarText: "advisortool",
    buttons: [
      { say: PRESSED.life, title: "Life Protect", sub: "ชีวิต x 2", icon: "life" },
      { say: PRESSED.health, title: "iHealthy Ultra", sub: "สุขภาพ", icon: "health" },
      { say: PRESSED.ishield, title: "iShield", sub: "โรคร้ายแรง", icon: "shield" },
      { say: PRESSED.legacy, title: "Family Legacy", sub: "มรดก", icon: "legacy" },
      { say: PRESSED.pa, title: "PA", sub: "อุบัติเหตุ", icon: "pa" },
      { say: PRESSED.plans, title: "ทุกแบบประกัน", sub: "เลือกในแชต", icon: "grid", lead: true },
    ],
  },
  studio: {
    name: "studio",
    alias: "advisor-studio",
    tab: "Studio และอื่น ๆ",
    width: 2500,
    height: 1686,
    columns: 3,
    chatBarText: "advisortool",
    buttons: [
      { say: PRESSED.clip, title: "วิดีโอนำเสนอ", sub: "สั่งคลิปในแชต", icon: "video" },
      { say: PRESSED.story, title: "คลิปเล่าเรื่อง", sub: "Studio", icon: "story" },
      { say: PRESSED.ask, title: "ถาม AI", sub: "เงื่อนไข แบบประกัน", icon: "spark" },
      { say: PRESSED.news, title: "มีอะไรใหม่", sub: "อัปเดตล่าสุด", icon: "bell" },
      { say: PRESSED.help, title: "วิธีใช้งาน", sub: "คลิปสอน", icon: "play" },
      { say: PRESSED.topUp, title: "เติมเงิน", sub: "กระเป๋า Studio", icon: "wallet", lead: true },
    ],
  },
};

/** The tabs in the order they sit, left to right: the same on both pictures. */
export const TAB_ORDER: MenuName[] = ["calc", "studio"];

/** The menu every friend sees until they press the other tab. */
export const FIRST_MENU: MenuName = "calc";

/**
 * A page of this app as a link in the chat: absolute, and in the phone's own browser. Google refuses
 * to sign anybody in inside LINE's, and a member signed in once in the phone's browser stays signed in.
 */
export function menuLink(href: string): string {
  const url = new URL(siteUrl(href));
  url.searchParams.set("openExternalBrowser", "1");
  return url.toString();
}

type Bounds = { x: number; y: number; width: number; height: number };

export type MenuArea =
  | { bounds: Bounds; action: { type: "message"; label: string; text: string } }
  | { bounds: Bounds; action: { type: "richmenuswitch"; label: string; richMenuAliasId: string; data: string } };

/** Where each tab sits along the top strip. The last takes what the division left over. */
export function tabBounds(menu: MenuSpec): Bounds[] {
  const w = Math.floor(menu.width / TAB_ORDER.length);
  return TAB_ORDER.map((_, i) => ({
    x: i * w, y: 0, width: i === TAB_ORDER.length - 1 ? menu.width - i * w : w, height: TAB_HEIGHT,
  }));
}

/**
 * Where each button sits under the tabs, left to right and top to bottom. The last column and
 * the last row take whatever the division left over, so the buttons cover the picture to its edge.
 */
export function buttonBounds(menu: MenuSpec): Bounds[] {
  const rows = Math.ceil(menu.buttons.length / menu.columns);
  const cellW = Math.floor(menu.width / menu.columns);
  const cellH = Math.floor((menu.height - TAB_HEIGHT) / rows);
  return menu.buttons.map((_, i) => {
    const col = i % menu.columns;
    const row = Math.floor(i / menu.columns);
    return {
      x: col * cellW,
      y: TAB_HEIGHT + row * cellH,
      width: col === menu.columns - 1 ? menu.width - col * cellW : cellW,
      height: row === rows - 1 ? menu.height - TAB_HEIGHT - row * cellH : cellH,
    };
  });
}

/** Every tappable area of a menu: the two tabs, then its buttons. */
export function menuAreas(menu: MenuSpec): MenuArea[] {
  const tabs: MenuArea[] = tabBounds(menu).map((bounds, i) => {
    const to = MENUS[TAB_ORDER[i]];
    return {
      bounds,
      action: { type: "richmenuswitch", label: to.tab, richMenuAliasId: to.alias, data: `tab=${to.name}` },
    };
  });
  const buttons: MenuArea[] = buttonBounds(menu).map((bounds, i) => {
    const b = menu.buttons[i];
    return { bounds, action: { type: "message", label: b.title, text: b.say } };
  });
  return [...tabs, ...buttons];
}

/** The body LINE's create-menu call takes. */
export function richMenuBody(menu: MenuSpec) {
  return {
    size: { width: menu.width, height: menu.height },
    selected: true,
    name: `advisor-${menu.name}`,
    chatBarText: menu.chatBarText,
    areas: menuAreas(menu),
  };
}

/** The menu a linked agent is shown: the first of the two tabs. */
export const AGENT_MENU: MenuName = FIRST_MENU;
