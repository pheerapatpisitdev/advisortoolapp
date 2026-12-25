import {
  createRichMenu, deleteRichMenu, deleteRichMenuAlias, listRichMenus, pointAliasAt, setDefaultRichMenu, uploadRichMenuImage,
} from "@/lib/line/client";
import { FIRST_MENU, MENUS, richMenuBody } from "@/lib/line/rich-menu";
import { drawMenu } from "@/lib/line/rich-menu-image";

/** the customers' menu's alias, taken off by the first rebuild after that menu went (owner, 2026-12-25) */
const CUSTOMER_ALIAS = "advisor-customer";

/**
 * Builds the LINE account's menus afresh, from POST /api/line/rich-menu or the back office.
 *
 * Two menus, the two tabs, shown to every friend of the account (owner, 2026-12-25: agents only).
 * Each is created, drawn on, and given its alias. A tab switches to a menu by alias, which LINE does
 * not check when the menu is made, so they can be made in any order. Menus this app made earlier
 * (their names begin "advisor-") are deleted once the new ones are in place, so running it twice
 * leaves two menus, not four. Deleting a menu drops everybody linked to it back to the default,
 * which is the new first tab.
 *
 * On a failure the error carries what was made before it, so it can be found and deleted.
 */
export async function rebuildMenus(): Promise<{ menus: Record<string, string>; deleted: number }> {
  const made: Record<string, string> = {};
  try {
    for (const menu of Object.values(MENUS)) {
      const png = await (await drawMenu(menu)).arrayBuffer();
      const id = await createRichMenu(richMenuBody(menu));
      await uploadRichMenuImage(id, png);
      await pointAliasAt(menu.alias, id);
      made[menu.name] = id;
    }
    await setDefaultRichMenu(made[FIRST_MENU]);
    await deleteRichMenuAlias(CUSTOMER_ALIAS);
    const fresh = new Set(Object.values(made));
    const old = (await listRichMenus()).filter((m) => m.name.startsWith("advisor-") && !fresh.has(m.richMenuId));
    for (const m of old) await deleteRichMenu(m.richMenuId);
    return { menus: made, deleted: old.length };
  } catch (e) {
    throw Object.assign(e instanceof Error ? e : new Error(String(e)), { made });
  }
}
