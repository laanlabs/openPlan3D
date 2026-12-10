import { get, writable } from 'svelte/store';
import { locale, translate } from '$lib/i18n';
import { EDITOR_MODE_KEY, initialEditorMode, type EditorMode } from '$lib/utils/lookMode';
import { isEmbedded } from '$lib/embed/session';
import { announce } from './announce';
import { dismissPlanNotice, planNotice, showPlanNotice } from './planNotice';

/**
 * Look / Edit (issue #174). True in Look: the plan can be moved around, zoomed and read, and nothing
 * on it can be changed. This is the one switch every guard asks:
 *  - the project store refuses edits (stores/project.ts: `currentProject`, `mutate`, Undo/Redo, arming a tool);
 *  - the 2D canvas treats a drag as "move the view" and a tap as "select";
 *  - the keyboard ignores the keys that edit (utils/lookMode.ts: `lookBlocksKey`);
 *  - the panels disable or hide their editing controls.
 * Kept free of the project store so the store itself can ask.
 */
export const viewOnly = writable(false);

/** True while Look is on only because the device is touch-first: the editor then says once how to start editing. */
export const lookHint = writable(false);

const finishers = new Set<() => void>();
/** Run `finish` just before Look turns on, so a drag or a half-drawn wall ends while the plan can still take it. */
export function beforeLook(finish: () => void): () => void {
  finishers.add(finish);
  return () => { finishers.delete(finish); };
}

/** An embedded editor (docs/embedding-v1.md) neither reads nor writes the browser's stored choice: it shares its
 *  origin's storage with the normal editor, and every visit starts from what suits the device. */
function remembered(): string | null {
  if (isEmbedded()) return null;
  try { return typeof localStorage === 'undefined' ? null : localStorage.getItem(EDITOR_MODE_KEY); } catch { return null; }
}

function apply(mode: EditorMode) {
  if (mode === 'look' && !get(viewOnly)) for (const finish of [...finishers]) finish();
  viewOnly.set(mode === 'look');
}

/** Opening the editor: the user's last choice, or what suits the device (see initialEditorMode). Says nothing. */
export function startEditorMode() {
  const matches = (query: string) => typeof matchMedia === 'function' && matchMedia(query).matches;
  const { mode, byDefault } = initialEditorMode({ stored: remembered(), coarsePointer: matches('(pointer: coarse)'), canHover: matches('(hover: hover)') });
  apply(mode);
  lookHint.set(byDefault && mode === 'look');
}

/** The user chose Look or Edit: remembered for this browser and announced to screen readers. */
export function setEditorMode(mode: EditorMode) {
  const changed = get(viewOnly) !== (mode === 'look');
  apply(mode);
  lookHint.set(false);
  if (get(planNotice)?.message === 'lookEdit.blocked') dismissPlanNotice();
  try { if (typeof localStorage !== 'undefined' && !isEmbedded()) localStorage.setItem(EDITOR_MODE_KEY, mode); } catch { /* the choice still holds for this session */ }
  if (changed) announce(translate(get(locale), mode === 'look' ? 'lookEdit.lookOn' : 'lookEdit.editOn'));
}

/** True in Look, after telling the user why nothing happened. Every edit entry point asks this first. */
export function refusedInLook(): boolean {
  if (!get(viewOnly)) return false;
  showPlanNotice({ message: 'lookEdit.blocked', tone: 'blocked', edit: true });
  return true;
}
