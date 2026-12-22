/** the script editor's boxes and chips (ScriptEditor, MotionFields): the studio's tokens, one place */

export const field = "w-full rounded-lg border border-[var(--ct-line)] bg-[var(--ct-panel)] px-3 py-2 text-sm disabled:opacity-60";
export const chip = (on: boolean) =>
  `min-h-11 rounded-full border px-4 py-1.5 text-sm ${on ? "border-[var(--ct-solid)] bg-[var(--ct-soft)] font-medium text-[var(--ct-accent)]" : "border-[var(--ct-line)] text-[var(--ct-mute)] hover:bg-[var(--ct-ground)]"}`;
/** a small button beside the boxes: move a scene or a shot, add or remove one (ละครตัวเส้น's storyboard) */
export const small = "min-h-11 rounded-lg border border-[var(--ct-line)] px-3 text-sm text-[var(--ct-mute)] hover:bg-[var(--ct-ground)] disabled:opacity-40";
/** the words of a scene's picture, in characters (checkedPromptStory) */
export const PICTURE_MAX = 300;
