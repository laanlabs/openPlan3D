import { writable, type Writable } from 'svelte/store';
import { isEmbedded } from '$lib/embed/session';

/** An open/closed choice that survives reloads. Blocked or full storage keeps it for the session only. */
export function rememberedFlag(key: string): Writable<boolean> {
  let current = false;
  try { current = typeof localStorage !== 'undefined' && localStorage.getItem(key) === 'true'; } catch { /* storage is blocked */ }
  const store = writable(current);
  // Only a change is written: opening the editor adds nothing to storage.
  const set = (value: boolean) => {
    if (value === current) return;
    current = value;
    // An embedded editor's choices last for the visit (docs/embedding-v1.md).
    try { if (typeof localStorage !== 'undefined' && !isEmbedded()) localStorage.setItem(key, String(value)); } catch { /* the choice still holds for this session */ }
    store.set(value);
  };
  return { subscribe: store.subscribe, set, update: (change) => set(change(current)) };
}

/** True while the Properties panel has a selection (or a tracing image) to show. Set by PropertiesPanel. */
export const propertiesInUse = writable(false);

/**
 * The Properties panel closes itself when nothing is selected (issue #164: "the right toolbar
 * randomly closed"). Its tab on the canvas edge turns this on, which keeps the panel open, empty
 * and saying what to select.
 */
export const propertiesKeptOpen = rememberedFlag('o3d_properties_open');

/**
 * The groups of the Element List that are unfolded. The list starts folded; what the user unfolds
 * stays unfolded while the editor is open, also after the panel was closed. Not kept across reloads.
 */
export const elementListOpenGroups = writable<ReadonlySet<string>>(new Set());
