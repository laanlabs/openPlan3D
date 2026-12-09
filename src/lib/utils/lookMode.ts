/**
 * Look / Edit (issue #174): the pure rules of the editor's view-only mode. The state itself is in
 * stores/viewOnly.ts; the project store refuses edits while it is on.
 */
export type EditorMode = 'look' | 'edit';

/** Where the browser remembers the user's last choice. */
export const EDITOR_MODE_KEY = 'o3d_editor_mode';

export interface ModeInputs {
  /** What the browser remembered (any other value counts as nothing). */
  stored?: string | null;
  /** The primary pointer is a finger: `(pointer: coarse)`. */
  coarsePointer: boolean;
  /** The primary pointer can hover: `(hover: hover)`. A tablet with a mouse attached reports true. */
  canHover: boolean;
}

/**
 * The mode a project opens in. The user's last choice wins; without one, a touch-first device
 * (phone, tablet: a finger that cannot hover) opens in Look, because there a drag meant to move
 * the view moves a wall, and everything else opens in Edit as it always did.
 * `byDefault` is true when the device decided, so the editor can say once how to start editing.
 */
export function initialEditorMode({ stored, coarsePointer, canHover }: ModeInputs): { mode: EditorMode; byDefault: boolean } {
  if (stored === 'look' || stored === 'edit') return { mode: stored, byDefault: false };
  return { mode: coarsePointer && !canHover ? 'look' : 'edit', byDefault: true };
}

type Key = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

/**
 * Keys that change the plan, or arm a tool that would, and so do nothing in Look: Delete, the arrow
 * nudges, the tool letters, rotate, paste, lock, group, Undo and Redo, and the plan's context menu.
 * Everything about the view stays: Esc, Tab (2D/3D), F, G, L, H, +/−, Space, copy, select all, Save.
 */
export function lookBlocksKey(e: Key): boolean {
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (key === 'Delete' || key === 'Backspace' || key === 'ContextMenu' || key.startsWith('Arrow')) return true;
  if (key === 'F10') return e.shiftKey;
  if (e.ctrlKey || e.metaKey) return ['z', 'y', 'v', 'l', 'g'].includes(key);
  if (e.altKey) return false;
  return ['w', 'd', 't', 'm', 'n', 'r'].includes(key);
}

/** A press and release this close together (screen px) is a tap that selects; further is a drag that moves the view. */
export const LOOK_TAP_SLOP = 6;
export function isLookTap(down: { x: number; y: number }, up: { x: number; y: number }): boolean {
  return Math.hypot(up.x - down.x, up.y - down.y) <= LOOK_TAP_SLOP;
}
