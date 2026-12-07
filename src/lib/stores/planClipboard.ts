import { derived, get, writable } from 'svelte/store';
import type { TranslationKey } from '$lib/i18n';
import type { Floor, Point } from '$lib/models/types';
import { propertiesApply } from '$lib/utils/pasteProperties';
import { activeFloor, currentProject, pasteClipboard, pasteProperties, selectedElementId, selectedElementIds } from './project';

/** A copied selection: the floor as it was when copied, and the ids copied from it. */
export interface PlanClipboard {
  floor: Floor;
  ids: string[];
  projectId: string;
  /** Pastes made so far, by destination floor id. */
  pastes: Record<string, number>;
}
export interface ClipboardNotice { tone: 'done' | 'problem'; message: TranslationKey; values?: Record<string, number> }

export const planClipboard = writable<PlanClipboard | null>(null);
/** What the last clipboard action did or could not do, for ClipboardNotice.svelte. */
export const clipboardNotice = writable<ClipboardNotice | null>(null);

let noticeTimer: ReturnType<typeof setTimeout> | undefined;
function notify(notice: ClipboardNotice | null) {
  clearTimeout(noticeTimer);
  clipboardNotice.set(notice);
  // A confirmation goes away by itself; a problem stays until it is dismissed or the next clipboard action.
  if (notice?.tone === 'done') noticeTimer = setTimeout(() => clipboardNotice.set(null), 5000);
}
export function dismissClipboardNotice() { notify(null); }

/** Words for screen readers only, read out by ClipboardNotice's hidden live region; `turn` tells two identical messages apart. */
export const spokenNotice = writable<{ message: TranslationKey; values?: Record<string, string | number>; turn: number } | null>(null);
let spokenTimer: ReturnType<typeof setTimeout> | undefined, spokenTurn = 0;
/** Tell screen reader users what a keyboard action just did, without showing a notice. */
export function speak(message: TranslationKey, values?: Record<string, string | number>) {
  clearTimeout(spokenTimer);
  spokenNotice.set({ message, values, turn: ++spokenTurn });
  spokenTimer = setTimeout(() => spokenNotice.set(null), 5000);
}

// The clipboard belongs to one project; a notice belongs to the floor it was raised on.
let noticeFloor: string | undefined;
currentProject.subscribe(project => {
  if (get(planClipboard) && get(planClipboard)!.projectId !== project?.id) planClipboard.set(null);
  if (noticeFloor !== project?.activeFloorId) { noticeFloor = project?.activeFloorId; if (get(clipboardNotice)) notify(null); }
});

const counted = (count: number, one: TranslationKey, many: TranslationKey): ClipboardNotice =>
  ({ tone: 'problem', message: count === 1 ? one : many, values: { count } });

/** Copy the elements among `ids` on the active floor; false when none of them can be copied. */
export function copyPlanSelection(ids: Iterable<string>): boolean {
  const floor = get(activeFloor), project = get(currentProject);
  if (!floor || !project) return false;
  const copyable = new Set([floor.walls, floor.doors, floor.windows, floor.furniture, floor.stairs ?? [], floor.columns ?? [], floor.entourage ?? [],
    floor.textAnnotations ?? [], floor.measurements ?? [], floor.annotations ?? []].flat().map(item => item.id));
  const copied = [...ids].filter(id => copyable.has(id));
  if (!copied.length) return false;
  // The tracing image can be megabytes and is never pasted.
  planClipboard.set({ floor: structuredClone({ ...floor, backgroundImage: undefined }), ids: copied, projectId: project.id, pastes: {} });
  notify(null);
  return true;
}

/**
 * Paste the clipboard into the active floor and select what arrived; false when there is nothing to paste.
 *
 * On the floor copied from, each paste lands 30 cm further from the original. On another floor
 * the first paste lands in the same place as the original and later ones step away from it.
 * `wallId` is the wall the user selected and `pointer` the pointer in plan coordinates: doors and
 * windows copied without their wall land on that wall, under the pointer when it is near.
 */
export function pastePlanClipboard(target: { wallId?: string | null; pointer?: Point | null } = {}): boolean {
  const clipboard = get(planClipboard), floor = get(activeFloor);
  if (!clipboard?.ids.length || !floor) return false;
  const sameFloor = clipboard.floor.id === floor.id;
  const step = (clipboard.pastes[floor.id] ?? 0) + (sameFloor ? 1 : 0);
  const result = pasteClipboard(clipboard.floor, new Set(clipboard.ids), { step, sameFloor, wallId: target.wallId, pointer: target.pointer });
  if (result.ids.length) {
    planClipboard.set({ ...clipboard, pastes: { ...clipboard.pastes, [floor.id]: (clipboard.pastes[floor.id] ?? 0) + 1 } });
    selectedElementIds.set(new Set(result.ids));
    selectedElementId.set(result.ids[0]);
  }
  notify(result.unplacedOpenings ? counted(result.unplacedOpenings, 'clipboard.noWallOne', 'clipboard.noWallMany')
    : result.missingModels ? counted(result.missingModels, 'clipboard.modelGoneOne', 'clipboard.modelGoneMany') : null);
  return true;
}

/** The wall a paste should put doors and windows on: the selection, when it is one wall of the active floor. */
export function pasteWallTarget(selection: ReadonlySet<string>): string | null {
  if (selection.size !== 1) return null;
  const [id] = selection;
  return get(activeFloor)?.walls.some(wall => wall.id === id) ? id : null;
}

/** Whether the clipboard holds a door or window copied without its wall. */
export function clipboardHasLooseOpenings(clipboard: PlanClipboard | null): boolean {
  if (!clipboard) return false;
  const ids = new Set(clipboard.ids);
  return [...clipboard.floor.doors, ...clipboard.floor.windows].some(item => ids.has(item.id) && !ids.has(item.wallId));
}

/** Whether Paste Properties would change anything among `targetIds` on `floor`. */
export function clipboardPropertiesApply(clipboard: PlanClipboard | null, floor: Floor | null, targetIds: Iterable<string>): boolean {
  return !!clipboard && !!floor && propertiesApply(clipboard.floor, clipboard.ids, floor, targetIds);
}

/**
 * Give the elements `targetIds` of the active floor the copied item's properties (see
 * utils/pasteProperties) as one Undo step, and say what happened; false when the clipboard is empty.
 */
export function pasteClipboardProperties(targetIds: Iterable<string>): boolean {
  const clipboard = get(planClipboard);
  if (!clipboard?.ids.length || !get(activeFloor)) return false;
  const { applied, skipped, hasSource } = pasteProperties(clipboard.floor, clipboard.ids, new Set(targetIds));
  const total = applied + skipped;
  notify(!hasSource ? { tone: 'problem', message: 'clipboard.propertiesNone' }
    : !total ? { tone: 'problem', message: 'clipboard.propertiesNoTarget' }
    : !applied ? { tone: 'problem', message: 'clipboard.propertiesOtherKind' }
    : skipped ? { tone: 'done', message: 'clipboard.propertiesSome', values: { count: applied, total } }
    : { tone: 'done', message: applied === 1 ? 'clipboard.propertiesOne' : 'clipboard.propertiesMany', values: { count: applied } });
  return true;
}

/** The plan elements selected through the shared selection stores (notes included; measurements and dimensions have no properties). */
function selectionIds(id: string | null, ids: ReadonlySet<string>): Set<string> {
  return new Set(id ? [...ids, id] : ids);
}
/** True while Paste Properties has something to do for the current selection. */
export const canPastePropertiesToSelection = derived([planClipboard, activeFloor, selectedElementId, selectedElementIds],
  ([$clipboard, $floor, $id, $ids]) => clipboardPropertiesApply($clipboard, $floor, selectionIds($id, $ids)));
export function pastePropertiesToSelection(): boolean {
  return pasteClipboardProperties(selectionIds(get(selectedElementId), get(selectedElementIds)));
}
