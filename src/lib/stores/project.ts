import { selectionRotation } from '$lib/utils/selectionRotation';
import { splitWallRoomReferences } from '$lib/utils/splitWallRooms';
import { splitWallGeometry } from '$lib/utils/splitWallGeometry';
import { wallPathProfile } from '$lib/utils/wallProfiles';
import { duplicatePlanSelection, pasteClipboardSelection, shiftedOpeningPosition, type PasteOptions, type PasteResult } from '$lib/utils/duplicateSelection';
import { applyCopiedProperties, type PropertyPaste } from '$lib/utils/pasteProperties';
import { settleStacks } from '$lib/utils/furnitureStacking';
import { writable, derived, get, type Writable } from 'svelte/store';
import { embedUi } from '$lib/embed/session';
import { armingStore } from '$lib/utils/armingStore';
import type { Project, Floor, Wall, Door, Window as Win, FurnitureItem, Point, Stair, Column, BackgroundImage, ElementGroup, EntourageItem, InterchangeState, NorthSetting, SavedView } from '$lib/models/types';
import { pruneSavedViews } from '$lib/utils/savedViews';
import { normalizeNorthAngle } from '$lib/utils/northArrow';
import { planWallResize, offsetWallGeometry, finitePoint, validPositiveDimension, validOpeningPosition, type WallEndpoint } from '$lib/utils/wallEditing';
import { getOuterWalls } from '$lib/utils/outerWalls';
import { defaultProjectName } from '$lib/utils/defaultNames';
import { nextFloorLevel, floorLevelBelow, defaultFloorName, floorElevations, validFloorElevation, orderedFloors, DEFAULT_FLOOR_SPACING, MAX_FLOOR_NAME_LENGTH } from '$lib/utils/floors';
import { getWallStartHeight, getWallEndHeight, getWallHeightAt, validWallHeight } from '$lib/models/types';
import { levelWalls, newWallHeight } from '$lib/utils/floorHeights';
import type { DetailTarget, ItemDetails } from '$lib/models/types';
import { detailItem, itemDetails, validateItemDetails } from '$lib/utils/itemDetails';
import { readProject } from '$lib/utils/projectValidation';
import { mergeRoomPlanFloors, selectableContentIds, type AddedContent } from '$lib/utils/roomplanMerge';
import { movePlanSelection } from '$lib/utils/moveToFloor';
import { doorJoin } from '$lib/utils/scanAlignment';
import { nudgeFloor, type NudgeOutcome } from '$lib/utils/nudge';
import { isWallLocked, lockedWallIds, nextWallLock, outerWallLock, unlockedWallUpdates } from '$lib/utils/wallLock';
import { noticeWallLocked, withdrawUndoNotice } from './planNotice';
import { announce, quietly } from './announce';
import { viewOnly, refusedInLook } from './viewOnly';
import { buildingIdForNewFloor, floorsOfBuilding, syncActiveBuilding } from '$lib/utils/buildings';
import { locale, translate } from '$lib/i18n';
import { undoMessage } from '$lib/i18n/undoMessages';


function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function createDefaultFloor(level = 0): Floor {
  const id = uid();
  return { id, name: defaultFloorName(level), level, walls: [], rooms: [], doors: [], windows: [], furniture: [], stairs: [], columns: [], guides: [], measurements: [], annotations: [], textAnnotations: [], groups: [] };
}

/** A plan with one empty floor. Without a name it is "Untitled Project" in the interface language. */
export function createDefaultProject(name = defaultProjectName()): Project {
  const floor = createDefaultFloor();
  return {
    id: uid(),
    name,
    floors: [floor],
    activeFloorId: floor.id,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

const projectStore = writable<Project | null>(null);
/** The project as Look last accepted it (JSON): what a refused edit is put back to. Null in Edit. */
let lookBaseline: string | null = null;
/** Set while the store itself changes what is shown, not the plan: another floor, a project being opened. */
let viewChange = false;
function showInLook(change: () => void) {
  const outer = viewChange;
  viewChange = true;
  try { change(); } finally { viewChange = outer; }
}

/**
 * Every write of the open project passes here, and this is where Look (stores/viewOnly.ts) is enforced
 * for the whole store: in Look a write is taken only when it opens a project or shows another floor.
 * Any other write is an edit that got past its own guard; it is dropped, and because most edits change
 * the project object in place before they write it, the project is put back to what Look last accepted.
 */
function setProject(next: Project | null) {
  if (!get(viewOnly)) return projectStore.set(next);
  const current = get(projectStore);
  if (viewChange || !next || !current || next.id !== current.id) {
    lookBaseline = next ? JSON.stringify(next) : null;
    return projectStore.set(next);
  }
  refusedInLook();
  // Untouched (the usual case): the store keeps the very same object, so nothing is marked unsaved or saved again.
  if (lookBaseline && JSON.stringify(current) !== lookBaseline) projectStore.set(reviveDates(JSON.parse(lookBaseline)));
}
export const currentProject: Writable<Project | null> = {
  subscribe: projectStore.subscribe,
  set: setProject,
  update: (change) => setProject(change(get(projectStore))),
};

export const activeFloor = derived(currentProject, ($p) => {
  if (!$p) return null;
  return $p.floors.find((f) => f.id === $p.activeFloorId) ?? $p.floors[0] ?? null;
});

export type Tool = 'select' | 'wall' | 'door' | 'window' | 'furniture' | 'text' | 'measure' | 'annotate';
/** Choosing anything to draw, place, measure or pick on the plan switches "move the view" off; see armingStore. */
function handOff() { panMode.set(false); }
/** The same for everything that draws, places or changes the plan; in Look it refuses, so no such tool can be armed. */
function armEdit(): boolean {
  if (refusedInLook()) return false;
  handOff();
  return true;
}
const isSet = (value: unknown) => value !== null && value !== false;
export const selectedTool = armingStore<Tool>('select', (tool) => tool !== 'select', armEdit);

/** The user picked a tool by name (Build panel, command palette): the hand goes off for Select too, as with V. */
export function chooseTool(tool: Tool) {
  handOff();
  selectedTool.set(tool);
}

/** Shared activation for the sidebar and keyboard measurement tools. */
export function activateMeasurementTool(tool: 'measure' | 'annotate') {
  panMode.set(false);
  placingFurnitureId.set(null);
  placingStair.set(false);
  placingColumn.set(false);
  placingEntourageId.set(null);
  calibrationMode.set(false);
  doorJoinMode.set(null);
  elevationPickMode.set(false);
  selectedTool.set(tool);
}
export const snapEnabled = writable<boolean>(true);
/** When true, left-click drag pans the canvas instead of selecting */
export const panMode = writable<boolean>(false);
export const showFurnitureStore = writable<boolean>(true);
export const selectedElementId = writable<string | null>(null);
/** Multi-select: set of element IDs currently selected (used alongside selectedElementId for marquee/shift-click) */
export const selectedElementIds = writable<Set<string>>(new Set());
export const viewMode = writable<'2d' | '3d'>('2d');

// Undo / Redo
/** The canvas selection that went with a history state. It travels with the state so Undo leaves the
 *  elements selected that the user had before the step and Redo the ones they had after it. */
interface SelectionSnapshot { id: string | null; ids: string[] }
interface UndoEntry {
  state: string;
  description: string;
  timestamp: number;
  selection?: SelectionSnapshot;
}
const captureSelection = (): SelectionSnapshot => ({ id: get(selectedElementId), ids: [...get(selectedElementIds)] });
const undoStack: UndoEntry[] = [];
const redoStack: UndoEntry[] = [];
function pushHistory(stack: UndoEntry[], entry: UndoEntry) {
  stack.push(entry);
  // Photos must not multiply into an unbounded string history. Always retain
  // the latest step, even for an existing project larger than this budget.
  let bytes = stack.reduce((sum, item) => sum + item.state.length * 2, 0);
  while (stack.length > 1 && (stack.length > 50 || bytes > 32 * 1024 * 1024)) bytes -= stack.shift()!.state.length * 2;
}

/** Reactive store exposing undo history for the UndoHistoryPanel */
export const undoHistoryStore = writable<{ entries: { description: string; timestamp: number }[]; currentIndex: number }>({ entries: [], currentIndex: -1 });

function syncHistoryStore() {
  const entries = undoStack.map(e => ({ description: e.description, timestamp: e.timestamp }));
  // currentIndex: undoStack.length means "current state" (top), entries are past states
  undoHistoryStore.set({ entries, currentIndex: undoStack.length });
}

/** Current undo action description — set before calling mutate/snapshot */
let _nextDescription = '';

// Undo coalescing: rapid consecutive edits to the same field (e.g. typing digits
// into a dimension input, which fires `oninput` per keystroke) should collapse into
// a single undo entry instead of one per keystroke. The first edit pushes the
// pre-edit baseline; subsequent edits sharing the same key within the time window
// reuse it rather than pushing a fresh snapshot.
let _lastCoalesceKey: string | null = null;
let _lastSnapshotTime = 0;
const COALESCE_WINDOW_MS = 800;

/** Break any active coalescing chain so the next edit starts a fresh undo entry. */
function resetCoalescing() {
  _lastCoalesceKey = null;
}

/** Build a coalesce key for an element edit from its type, id, and the fields changed.
 *  Rapid edits to the same element+fields collapse into one undo entry; changing which
 *  fields are edited (or which element) starts a new entry. */
function coalesceKeyFor(type: string, id: string, updates: Record<string, unknown>): string {
  return `${type}:${id}:${Object.keys(updates).sort().join(',')}`;
}

// Undo grouping: batch multiple mutations into a single undo entry
let undoGroupSnapshot: string | null = null;
let undoGroupUpdatedAt: Project['updatedAt'] | undefined;
let undoGroupSelection: SelectionSnapshot | undefined;
let undoGroupDepth = 0;

/** Begin an undo group. Nested calls are supported; only the outermost pair takes effect. */
export function beginUndoGroup() {
  if (get(viewOnly)) return;
  if (undoGroupDepth === 0) {
    const p = get(currentProject);
    undoGroupSnapshot = p ? JSON.stringify(p) : null;
    undoGroupUpdatedAt = p?.updatedAt;
    undoGroupSelection = captureSelection();
  }
  undoGroupDepth++;
}

/** End an undo group. Commits a single undo entry from the state captured at beginUndoGroup(). */
export function endUndoGroup(description?: string) {
  if (undoGroupDepth <= 0) return;
  undoGroupDepth--;
  if (undoGroupDepth === 0) {
    const before = undoGroupSnapshot, updatedAt = undoGroupUpdatedAt, selection = undoGroupSelection;
    const action = description || _nextDescription || 'Group action';
    undoGroupSnapshot = null;
    undoGroupUpdatedAt = undefined;
    undoGroupSelection = undefined;
    _nextDescription = '';
    resetCoalescing();
    const project = get(currentProject);
    if (before !== null && project) settleProjectStacks(project, JSON.parse(before) as Project);
    // Drag frames bump updatedAt; only changed content earns an entry and discards Redo.
    if (before !== null && project && JSON.stringify({ ...project, updatedAt }) !== before) {
      // An Undo offer on a notice is for the edit that raised it; whoever ends this group raises its own afterwards.
      withdrawUndoNotice();
      pushHistory(undoStack, { state: before, description: action, timestamp: Date.now(), selection });
      redoStack.length = 0;
      syncHistoryStore();
    }
    runQueuedExternalEdits();
  }
}

/** Raised when an external edit waited longer than allowed for the user's gesture to finish; nothing was changed. */
export class GestureInProgressError extends Error {}

// Edits from outside the editor (the local agent bridge) that wait for the open undo group to close.
interface QueuedExternalEdit { run: () => void; timer?: ReturnType<typeof setTimeout> }
const queuedExternalEdits: QueuedExternalEdit[] = [];

/**
 * Run an edit made outside the editor (the local agent bridge) once no undo group is open. A gesture collects every
 * frame into one undo group; an edit landing inside it would join the gesture's Undo step, or be overwritten by the
 * gesture's next frame. Queued edits run in order, synchronously, as the group closes, so each one reads the project
 * the gesture left behind and records its own Undo step. With `timeoutMs`, an edit still waiting then is dropped and
 * the promise rejects with GestureInProgressError.
 */
export function afterUndoGroup<T>(edit: () => T, timeoutMs = Infinity): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => { try { resolve(edit()); } catch (error) { reject(error); } };
    if (undoGroupDepth === 0 && !queuedExternalEdits.length) return run();
    const entry: QueuedExternalEdit = { run };
    if (Number.isFinite(timeoutMs)) entry.timer = setTimeout(() => {
      const index = queuedExternalEdits.indexOf(entry);
      if (index < 0) return;
      queuedExternalEdits.splice(index, 1);
      reject(new GestureInProgressError('The user is in the middle of an edit in the editor (dragging or placing something); nothing was changed. Retry in a moment.'));
    }, timeoutMs);
    queuedExternalEdits.push(entry);
  });
}

function runQueuedExternalEdits() {
  while (undoGroupDepth === 0 && queuedExternalEdits.length) {
    const entry = queuedExternalEdits.shift()!;
    clearTimeout(entry.timer);
    entry.run();
  }
}

/** Record the project as it is now, or `state` (its JSON before an in-place edit), as the next Undo step. */
function snapshot(description?: string, coalesceKey?: string, state?: string) {
  // Look: nothing changes, so nothing is recorded.
  if (get(viewOnly)) return;
  // If inside an undo group, skip — the group handles the snapshot
  if (undoGroupDepth > 0) return;
  const p = get(currentProject);
  if (!p) return;
  const now = Date.now();
  // Coalesce rapid consecutive edits to the same field: the top-of-stack entry
  // already holds the correct pre-edit baseline, so don't push another snapshot.
  if (
    coalesceKey &&
    coalesceKey === _lastCoalesceKey &&
    now - _lastSnapshotTime < COALESCE_WINDOW_MS &&
    undoStack.length > 0
  ) {
    _lastSnapshotTime = now;
    redoStack.length = 0;
    return;
  }
  pushHistory(undoStack, { state: state ?? JSON.stringify(p), description: description || _nextDescription || 'Edit', timestamp: now, selection: captureSelection() });
  redoStack.length = 0;
  _nextDescription = '';
  _lastCoalesceKey = coalesceKey ?? null;
  _lastSnapshotTime = now;
  withdrawUndoNotice();
  syncHistoryStore();
}

function reviveDates(p: Project): Project {
  if (p.createdAt && !(p.createdAt instanceof Date)) p.createdAt = new Date(p.createdAt as any);
  if (p.updatedAt && !(p.updatedAt instanceof Date)) p.updatedAt = new Date(p.updatedAt as any);
  return p;
}

/** Selections and elevation targets belong to one floor, never the one switched to. */
function clearFloorContext() {
  calibrationMode.set(false);
  calibrationPoints.set([]);
  doorJoinMode.set(null);
  selectedElementId.set(null);
  selectedElementIds.set(new Set());
  selectedRoomId.set(null);
  detectedRoomsStore.set([]);
  elevationWallId.set(null);
  elevationPickMode.set(false);
  selectedTool.set('select');
  placingFurnitureId.set(null);
  placingStair.set(false);
  placingColumn.set(false);
  placingEntourageId.set(null);
}

/** Ids the restored floor no longer holds must not drive the next edit (Delete on a stale selection). */
function pruneFloorContext(project: Project) {
  const floor = project.floors.find(f => f.id === project.activeFloorId) ?? project.floors[0];
  if (!floor) return;
  const ids = new Set([floor.walls, floor.doors, floor.windows, floor.furniture, floor.stairs ?? [], floor.columns ?? [], floor.guides ?? [],
    floor.measurements ?? [], floor.annotations ?? [], floor.textAnnotations ?? [], floor.entourage ?? []].flat().map(item => item.id));
  const prune = (store: Writable<string | null>, known: Set<string>) => {
    const id = get(store);
    if (id !== null && !known.has(id)) store.set(null);
  };
  prune(selectedElementId, ids);
  prune(elevationWallId, new Set(floor.walls.map(wall => wall.id)));
  prune(selectedRoomId, new Set([...floor.rooms, ...get(detectedRoomsStore)].map(room => room.id)));
  const selected = [...get(selectedElementIds)];
  if (selected.some(id => !ids.has(id))) selectedElementIds.set(new Set(selected.filter(id => ids.has(id))));
}

/** Restore a history state with the selection recorded for it; entries without one keep the current selection, pruned. */
function restoreHistoryProject(state: string, selection?: SelectionSnapshot) {
  const project = reviveDates(JSON.parse(state));
  if (get(currentProject)?.activeFloorId !== project.activeFloorId) clearFloorContext();
  currentProject.set(project);
  if (selection) {
    selectedElementId.set(selection.id);
    selectedElementIds.set(new Set(selection.ids));
  }
  pruneFloorContext(project);
}

/** Tell screen readers what Undo or Redo just did, in the words the history panel uses for the step. */
function sayHistory(message: 'announce.undone' | 'announce.redone', description: string) {
  const language = get(locale);
  announce(translate(language, message, { action: undoMessage(description, language) }));
}

export function undo() {
  if (refusedInLook()) return;
  withdrawUndoNotice();
  resetCoalescing();
  const prev = undoStack.pop();
  if (!prev) return;
  const cur = get(currentProject);
  if (cur) pushHistory(redoStack, { state: JSON.stringify(cur), description: prev.description, timestamp: prev.timestamp, selection: captureSelection() });
  quietly(() => restoreHistoryProject(prev.state, prev.selection));
  sayHistory('announce.undone', prev.description);
  syncHistoryStore();
}

export function redo() {
  if (refusedInLook()) return;
  withdrawUndoNotice();
  resetCoalescing();
  const next = redoStack.pop();
  if (!next) return;
  const cur = get(currentProject);
  if (cur) pushHistory(undoStack, { state: JSON.stringify(cur), description: next.description, timestamp: next.timestamp, selection: captureSelection() });
  quietly(() => restoreHistoryProject(next.state, next.selection));
  sayHistory('announce.redone', next.description);
  syncHistoryStore();
}

/** Jump to a specific undo history step by index (0 = oldest) */
export function jumpToUndoStep(targetIndex: number) {
  const total = undoStack.length; // total past states; current state is at index `total`
  if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex > total) return;
  if (targetIndex === total) return; // already at current state
  if (refusedInLook()) return;
  withdrawUndoNotice();
  const cur = get(currentProject);
  if (!cur) return;
  resetCoalescing();

  // Pair each redo state with the action that produced it, just as undo() does.
  // Publish only the final state rather than every intermediate project.
  const stepsBack = total - targetIndex;
  let state = JSON.stringify(cur), selection: SelectionSnapshot | undefined = captureSelection();
  for (let i = 0; i < stepsBack; i++) {
    const entry = undoStack.pop()!;
    pushHistory(redoStack, { state, description: entry.description, timestamp: entry.timestamp, selection });
    state = entry.state;
    selection = entry.selection;
  }
  quietly(() => restoreHistoryProject(state, selection));
  announce(translate(get(locale), 'announce.undoneSteps', { count: stepsBack }));
  syncHistoryStore();
}

const placementCopy = (furniture: FurnitureItem[]) => furniture.map(item => ({ ...item, position: { ...item.position }, scale: { ...item.scale } }));

/** Rest one floor's stacked furniture after an edit (see settleStacks); changes `floor` in place. */
function settleFloorStacks(floor: Floor, before: FurnitureItem[]): boolean {
  const updates = settleStacks(before, floor.furniture);
  for (const item of floor.furniture) {
    if (!updates.has(item.id)) continue;
    const elevation = updates.get(item.id);
    if (elevation === undefined) delete item.elevation; else item.elevation = elevation;
  }
  return updates.size > 0;
}

function settleProjectStacks(project: Project, before: Project) {
  let changed = false;
  for (const floor of project.floors) {
    const previous = before.floors.find(f => f.id === floor.id);
    if (previous && settleFloorStacks(floor, previous.furniture)) changed = true;
  }
  if (changed) currentProject.set({ ...project });
}

/** Apply `fn` to the active floor (or the floor `floorId`) as one Undo step. An edit that changes nothing leaves history, Redo and updatedAt alone. */
function mutate(fn: (floor: Floor) => void, description?: string, coalesceKey?: string, floorId?: string) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  const floor = p?.floors.find((f) => f.id === (floorId ?? p.activeFloorId));
  if (!p || !floor) return;
  const before = JSON.stringify(p);
  // Inside an undo group the group's end settles stacks once, against the state it began from.
  const furnitureBefore = undoGroupDepth === 0 ? placementCopy(floor.furniture) : null;
  fn(floor);
  if (furnitureBefore) settleFloorStacks(floor, furnitureBefore);
  if (JSON.stringify(p) === before) return;
  snapshot(description, coalesceKey, before);
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

const samePoint = (a: Point, b: Point) => a.x === b.x && a.y === b.y;

export function addWall(start: Point, end: Point): string {
  const id = uid();
  mutate((f) => {
    // Copy the coordinates: the canvas passes magnet-snap results (with snappedTo* flags) and
    // reuses one point for the next wall's start; the model keeps plain, independent points.
    const height = newWallHeight(f.walls); // as high as the walls of its floor; 280 cm on a floor without walls
    f.walls.push({ id, start: { x: start.x, y: start.y }, end: { x: end.x, y: end.y }, thickness: 15, height, startHeight: height, endHeight: height, color: '#444444' });
  }, 'Added wall');
  if (typeof window !== 'undefined') import('$lib/stores/onboarding.svelte').then(m => m.triggerTip('first-wall', end.x > 400 ? 300 : end.x + 20, 120)).catch(() => {});
  return id;
}

/** The active floor's wall `id` when it is locked. Every wall-geometry edit below asks this first. */
function lockedWall(id: string): Wall | undefined {
  const wall = get(activeFloor)?.walls.find(w => w.id === id);
  return isWallLocked(wall) ? wall : undefined;
}
/** True, with a notice saying why nothing happened, when wall `id` is locked. */
function refusedByLock(id: string): boolean {
  if (!lockedWall(id)) return false;
  noticeWallLocked();
  return true;
}

export function removeWall(id: string) {
  if (refusedByLock(id)) return;
  mutate((f) => {
    f.walls = f.walls.filter((w) => w.id !== id);
    f.doors = f.doors.filter((d) => d.wallId !== id);
    f.windows = f.windows.filter((w) => w.wallId !== id);
  }, 'Deleted wall');
}

export function addDoor(wallId: string, position: number, doorType: Door['type'] = 'single'): string {
  const id = uid();
  const defaults: Record<Door['type'], { width: number; height: number }> = {
    single: { width: 90, height: 210 },
    double: { width: 150, height: 210 },
    sliding: { width: 180, height: 210 },
    french: { width: 150, height: 210 },
    pocket: { width: 90, height: 210 },
    bifold: { width: 180, height: 210 },
    opening: { width: 100, height: 210 },
    garage: { width: 240, height: 210 },
  };
  const { width, height } = defaults[doorType];
  mutate((f) => {
    f.doors.push({ id, wallId, position, width, height, type: doorType, swingDirection: 'left', flipSide: false });
  }, `Added ${doorType} door`);
  if (typeof window !== 'undefined') {
    import('$lib/stores/onboarding.svelte').then(m => m.triggerTip('first-door', 300, 120)).catch(() => {});
  }
  return id;
}

export function addWindow(wallId: string, position: number, windowType: import('$lib/models/types').Window['type'] = 'standard'): string {
  const id = uid();
  const defaults: Record<import('$lib/models/types').Window['type'], { width: number; height: number }> = {
    standard: { width: 120, height: 120 },
    fixed: { width: 100, height: 100 },
    casement: { width: 80, height: 130 },
    sliding: { width: 180, height: 120 },
    bay: { width: 200, height: 150 },
  };
  const { width, height } = defaults[windowType];
  mutate((f) => {
    f.windows.push({ id, wallId, position, width, height, sillHeight: 90, type: windowType });
  }, `Added ${windowType} window`);
  return id;
}

export function addFurniture(catalogId: string, position: Point): string {
  const id = uid();
  mutate((f) => {
    f.furniture.push({ id, catalogId, position, rotation: 0, scale: { x: 1, y: 1, z: 1 } });
  }, `Added ${catalogId}`);
  if (typeof window !== 'undefined') {
    import('$lib/stores/onboarding.svelte').then(m => m.triggerTip('first-furniture', position.x + 20, position.y + 20)).catch(() => {});
  }
  return id;
}

/** Snapshot the current state before a drag begins (call once at drag start) */
export function beginDrag(description = 'Moved element') {
  snapshot(description);
}

/** Move furniture without creating an undo snapshot on every call (used during drag).
 *  Call `beginDrag()` when the drag starts to snapshot the pre-drag state. */
export function moveFurniture(id: string, position: Point) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p) return;
  const floor = p.floors.find((f) => f.id === p.activeFloorId);
  if (!floor) return;
  const item = floor.furniture.find((fi) => fi.id === id);
  if (item && !samePoint(item.position, position)) {
    item.position = position;
    p.updatedAt = new Date();
    currentProject.set({ ...p });
  }
}

/** Apply one drag frame atomically. The canvas owns the enclosing undo group. */
export function transformFurnitureDuringDrag(id: string, updates: Partial<Pick<FurnitureItem, 'position' | 'rotation' | 'scale'>>) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  const floor = p?.floors.find(f => f.id === p.activeFloorId);
  const item = floor?.furniture.find(fi => fi.id === id);
  if (!p || !item) return;
  const { position, rotation, scale } = updates;
  if ((!position || samePoint(item.position, position)) && (rotation === undefined || rotation === item.rotation)
    && (!scale || (scale.x === item.scale.x && scale.y === item.scale.y && scale.z === item.scale.z))) return;
  Object.assign(item, updates);
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

/** Snapshot the current state before a drag begins (call once at drag start).
 *  Alias for beginDrag() for backward compatibility. */
export function commitFurnitureMove() {
  snapshot('Moved furniture');
}

/**
 * Move the selection by an exact `delta` (plan cm) as one Undo step; see nudgeFloor for what moves and how.
 * Presses that share a `burst` name (the repeats of one held key) and follow within the coalescing window
 * join the Undo step of the first.
 */
export function nudgeSelection(ids: ReadonlySet<string>, delta: Point, burst?: string): NudgeOutcome {
  let outcome: NudgeOutcome = { moved: 0, locked: 0, blocked: false };
  mutate(floor => { outcome = nudgeFloor(floor, ids, delta); }, 'Moved plan geometry', burst);
  return outcome;
}

/** Rotate supported unlocked objects and walls around their collective bounds center. */
export function rotateSelection(ids: ReadonlySet<string>, degrees = 15) {
  const project = get(currentProject), floor = get(activeFloor);
  if (!project || !floor) return;
  const updates = selectionRotation(floor,ids,degrees,project.customEntourage);
  if (lockedWallIds(floor.walls, ids).size) noticeWallLocked('wallLock.blockedSelection');
  if (!updates.size) return;
  mutate(f => {
    for (const item of [...f.furniture,...f.stairs ?? [],...f.columns ?? [],...f.entourage ?? []]) {
      const update = updates.get(item.id);
      if (update) Object.assign(item,update);
    }
    for (const wall of f.walls) {
      const update = updates.get(wall.id)?.wall;
      if (update) Object.assign(wall,update);
    }
    for (const item of f.textAnnotations ?? []) {
      const update = updates.get(item.id);
      if (update) Object.assign(item, { x:update.position.x,y:update.position.y,rotation:update.rotation });
    }
    for (const item of [...f.measurements ?? [],...f.annotations ?? []]) {
      const update = updates.get(item.id);
      if (update?.endpoints) Object.assign(item,update.endpoints);
    }
  }, 'Rotated selection');
}

export function rotateFurniture(id: string, angle: number) {
  mutate((f) => {
    const item = f.furniture.find((fi) => fi.id === id);
    if (item) item.rotation = (item.rotation + angle) % 360;
  }, 'Rotated furniture');
}

export function setFurnitureRotation(id: string, angle: number) {
  mutate((f) => {
    const item = f.furniture.find((fi) => fi.id === id);
    if (item) item.rotation = ((angle % 360) + 360) % 360;
  });
}

export function scaleFurniture(id: string, scale: { x: number; y: number }) {
  const item = get(activeFloor)?.furniture.find(item => item.id === id);
  if (!item || !Number.isFinite(scale.x) || !Number.isFinite(scale.y)) return;
  const bounded = (value: number) => (value < 0 ? -1 : 1) * Math.max(0.2, Math.abs(value));
  updateFurniture(id, { scale: { x: bounded(scale.x), y: bounded(scale.y), z: item.scale.z } });
}

/** Furniture array order controls painting and hit testing in the plan. */
export function reorderFurniture(id: string, destination: 'front' | 'back') {
  const furniture = get(activeFloor)?.furniture;
  if (!furniture) return;
  const index = furniture.findIndex(item => item.id === id);
  const target = destination === 'front' ? furniture.length - 1 : 0;
  if (index < 0 || index === target) return;
  mutate(floor => {
    const [item] = floor.furniture.splice(index, 1);
    floor.furniture.splice(target, 0, item);
  }, destination === 'front' ? 'Brought furniture to front' : 'Sent furniture to back');
}

export function removeFurniture(id: string) {
  mutate((f) => {
    f.furniture = f.furniture.filter((fi) => fi.id !== id);
  }, 'Deleted furniture');
}

// Stairs
export function addStair(position: Point): string {
  const id = uid();
  mutate((f) => {
    if (!f.stairs) f.stairs = [];
    f.stairs.push({ id, position, rotation: 0, width: 100, depth: 300, riserCount: 14, direction: 'up', stairType: 'straight' });
  }, 'Added stair');
  return id;
}

export function updateStair(id: string, updates: Partial<Stair>) {
  mutate((f) => {
    if (!f.stairs) return;
    const s = f.stairs.find((s) => s.id === id);
    if (s) Object.assign(s, updates);
  }, undefined, coalesceKeyFor('stair', id, updates));
}

export function removeStair(id: string) {
  mutate((f) => {
    if (!f.stairs) return;
    f.stairs = f.stairs.filter((s) => s.id !== id);
  });
}

export function moveStair(id: string, position: Point) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p) return;
  const floor = p.floors.find((f) => f.id === p.activeFloorId);
  if (!floor || !floor.stairs) return;
  const s = floor.stairs.find((s) => s.id === id);
  if (s && !samePoint(s.position, position)) {
    s.position = position;
    p.updatedAt = new Date();
    currentProject.set({ ...p });
  }
}

/** One frame of a handle drag on a stair (turning or resizing it); the canvas groups the drag into one undo step. */
export function transformStairDuringDrag(id: string, updates: Partial<Pick<Stair, 'position' | 'rotation' | 'width' | 'depth'>>) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  const stair = p?.floors.find((f) => f.id === p.activeFloorId)?.stairs?.find((s) => s.id === id);
  if (!p || !stair) return;
  const { position, rotation, width, depth } = updates;
  if ((!position || samePoint(stair.position, position)) && (rotation === undefined || rotation === stair.rotation)
    && (width === undefined || width === stair.width) && (depth === undefined || depth === stair.depth)) return;
  Object.assign(stair, updates);
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

// Background Image
export function setBackgroundImage(bg: BackgroundImage | undefined) {
  mutate((f) => {
    f.backgroundImage = bg;
  });
}

export function updateBackgroundImage(updates: Partial<BackgroundImage>) {
  mutate((f) => {
    if (f.backgroundImage) Object.assign(f.backgroundImage, updates);
  });
}

/** One frame of dragging the image. The caller's undo group makes the whole drag one step. */
export function moveBackgroundImage(position: Point) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  const bg = p?.floors.find((f) => f.id === p.activeFloorId)?.backgroundImage;
  if (!p || !bg || samePoint(bg.position, position)) return;
  bg.position = position;
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

// Column functions
export function addColumn(position: Point, shape: 'round' | 'square' = 'round'): string {
  const id = uid();
  mutate((f) => {
    if (!f.columns) f.columns = [];
    f.columns.push({ id, position, rotation: 0, shape, diameter: 30, height: 280, color: '#cccccc' });
  }, `Added ${shape} column`);
  return id;
}

export function updateColumn(id: string, updates: Partial<Column>) {
  mutate((f) => {
    if (!f.columns) return;
    const c = f.columns.find((c) => c.id === id);
    if (c) Object.assign(c, updates);
  }, undefined, coalesceKeyFor('column', id, updates));
}

export function removeColumn(id: string) {
  mutate((f) => {
    if (!f.columns) return;
    f.columns = f.columns.filter((c) => c.id !== id);
  });
}

export function moveColumn(id: string, position: Point) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p) return;
  const floor = p.floors.find((f) => f.id === p.activeFloorId);
  if (!floor || !floor.columns) return;
  const c = floor.columns.find((c) => c.id === id);
  if (c && !samePoint(c.position, position)) {
    c.position = position;
    p.updatedAt = new Date();
    currentProject.set({ ...p });
  }
}

/** Tool for placing columns */
export const placingColumn = armingStore<boolean>(false, isSet, armEdit);
export const placingColumnShape = writable<'round' | 'square'>('round');

/** Tool for placing stairs */
export const placingStair = armingStore<boolean>(false, isSet, armEdit);

// --- Entourage (2D presentation symbols) ---
export const placingEntourageId = armingStore<string | null>(null, isSet, armEdit);

export function addEntourageItem(defId: string, position: Point, width: number): string {
  const id = uid();
  mutate((f) => {
    if (!f.entourage) f.entourage = [];
    f.entourage.push({ id, defId, position, width, rotation: 0 });
  }, 'Added entourage');
  return id;
}

/** Move an entourage item without snapshotting (used during drag). */
export function moveEntourage(id: string, position: Point) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p) return;
  const floor = p.floors.find((f) => f.id === p.activeFloorId);
  const item = floor?.entourage?.find((e) => e.id === id);
  if (item && !samePoint(item.position, position)) {
    item.position = position;
    p.updatedAt = new Date();
    currentProject.set({ ...p });
  }
}

/** Resize an entourage item without snapshotting (used during handle drag). */
export function resizeEntourage(id: string, width: number) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p) return;
  const floor = p.floors.find((f) => f.id === p.activeFloorId);
  const item = floor?.entourage?.find((e) => e.id === id);
  if (item && item.width !== width) {
    item.width = width;
    p.updatedAt = new Date();
    currentProject.set({ ...p });
  }
}

export function updateEntourageItem(id: string, updates: Partial<EntourageItem>) {
  mutate((f) => {
    const e = f.entourage?.find((e) => e.id === id);
    if (e) Object.assign(e, updates);
  }, undefined, coalesceKeyFor('entourage', id, updates));
}

/** Register an uploaded PNG as a reusable project-level entourage symbol. */
export function addCustomEntourage(name: string, dataUrl: string, aspect: number): string {
  if (refusedInLook()) return '';
  const p = get(currentProject);
  if (!p) return '';
  snapshot('Added custom entourage');
  if (!p.customEntourage) p.customEntourage = [];
  const id = uid();
  p.customEntourage.push({ id, name, dataUrl, aspect });
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  return id;
}

/** Scale calibration mode */
export const calibrationMode = armingStore<boolean>(false, isSet, armEdit);
export const calibrationPoints = writable<Point[]>([]);

/** Delete a room's exclusive boundary and metadata, preserving neighboring rooms. */
export function removeRoom(id: string) {
  const floor = get(activeFloor);
  if (!floor) return;
  const rooms = [...floor.rooms, ...get(detectedRoomsStore)];
  const room = rooms.find(room => room.id === id);
  if (!room) return;
  const retainedWalls = new Set(rooms.filter(room => room.id !== id).flatMap(room => room.walls));
  // Deleting only the unlocked walls would leave a broken room behind: the room stays whole.
  if (room.walls.some(wallId => !retainedWalls.has(wallId) && lockedWall(wallId))) { noticeWallLocked('wallLock.blockedRoom'); return; }
  beginUndoGroup();
  try {
    for (const wallId of room.walls) {
      if (!retainedWalls.has(wallId)) removeElement(wallId);
    }
    mutate(floor => { floor.rooms = floor.rooms.filter(room => room.id !== id); }, 'Deleted room');
    detectedRoomsStore.update(rooms => rooms.filter(room => room.id !== id));
  } finally {
    endUndoGroup();
  }
}

export function removeElement(id: string) {
  if (refusedByLock(id)) return;
  mutate((f) => {
    // Check if the element being removed is a wall — if so, also remove associated doors/windows
    const isWall = f.walls.some((w) => w.id === id);
    const removedIds = new Set([id]);
    if (isWall) for (const opening of [...f.doors, ...f.windows]) {
      if (opening.wallId === id) removedIds.add(opening.id);
    }
    f.walls = f.walls.filter((w) => w.id !== id);
    if (isWall) {
      // Cascade delete: remove doors and windows attached to this wall
      f.doors = f.doors.filter((d) => d.wallId !== id);
      f.windows = f.windows.filter((w) => w.wallId !== id);
    }
    f.doors = f.doors.filter((d) => d.id !== id);
    f.windows = f.windows.filter((w) => w.id !== id);
    f.furniture = f.furniture.filter((fi) => fi.id !== id);
    if (f.stairs) f.stairs = f.stairs.filter((s) => s.id !== id);
    if (f.columns) f.columns = f.columns.filter((c) => c.id !== id);
    if (f.textAnnotations) f.textAnnotations = f.textAnnotations.filter((t) => t.id !== id);
    if (f.measurements) f.measurements = f.measurements.filter(item => item.id !== id);
    if (f.annotations) f.annotations = f.annotations.filter(item => item.id !== id);
    if (f.entourage) f.entourage = f.entourage.filter((e) => e.id !== id);
    if (f.groups) f.groups = f.groups.map(group => ({ ...group, elementIds: group.elementIds.filter(itemId => !removedIds.has(itemId)) })).filter(group => group.elementIds.length >= 2);
  }, 'Deleted element');
}

/** Move a wall endpoint without creating an undo snapshot (for dragging) */
export function moveWallEndpoint(id: string, endpoint: 'start' | 'end', position: Point) {
  if (refusedInLook()) return;
  if (!finitePoint(position)) return;
  const p = get(currentProject);
  if (!p) return;
  const floor = p.floors.find((f) => f.id === p.activeFloorId);
  if (!floor) return;
  const w = floor.walls.find((w) => w.id === id);
  if (w && !isWallLocked(w) && !samePoint(w[endpoint], position)) {
    // Store only x/y: the drag passes magnet-snap results carrying snappedTo* flags and the
    // same object to every joined corner, which otherwise reach saves and Download JSON.
    w[endpoint] = { x: position.x, y: position.y };
    p.updatedAt = new Date();
    currentProject.set({ ...p });
  }
}

/** Translate wall geometry during a drag; the canvas owns the Undo group. */
export function moveWallGeometryDuringDrag(id: string, geometry: Pick<Wall, 'start' | 'end' | 'curvePoint'>) {
  if (refusedInLook()) return;
  if (!finitePoint(geometry.start) || !finitePoint(geometry.end) ||
    (geometry.curvePoint !== undefined && !finitePoint(geometry.curvePoint))) return;
  const project = get(currentProject);
  const wall = project?.floors.find(floor => floor.id === project.activeFloorId)?.walls.find(wall => wall.id === id);
  if (!project || !wall || isWallLocked(wall)) return;
  if (samePoint(wall.start, geometry.start) && samePoint(wall.end, geometry.end)
    && (!geometry.curvePoint || (wall.curvePoint && samePoint(wall.curvePoint, geometry.curvePoint)))) return;
  wall.start = { x: geometry.start.x, y: geometry.start.y };
  wall.end = { x: geometry.end.x, y: geometry.end.y };
  if (geometry.curvePoint) wall.curvePoint = { x: geometry.curvePoint.x, y: geometry.curvePoint.y };
  project.updatedAt = new Date();
  currentProject.set({ ...project });
}

/** Resize joined corners atomically. Openings keep their normalized wall positions.
 * `plan` decides what `length` means: the centreline, or with planStatedWallResize what the wall's dimension line shows. */
export function resizeWallLength(id: string, length: number, fixed: WallEndpoint = 'start', plan: typeof planWallResize = planWallResize): string | null {
  const floor = get(activeFloor);
  if (!floor) return 'Select a floor first.';
  let changes: Map<string, Partial<Wall>>;
  try { changes = plan(floor.walls, id, length, fixed); }
  catch (error) { return error instanceof Error ? error.message : 'The wall could not be resized.'; }
  if (!changes.size) return null;
  // The resized wall, or a wall joined to its moving corner, is locked: nothing changes.
  if ([...changes.keys()].some(wallId => lockedWall(wallId))) {
    return lockedWall(id) ? 'This wall is locked. Unlock it to change its length.' : 'A locked wall is joined to the corner that would move. Choose the other fixed endpoint or unlock that wall.';
  }
  mutate(f => {
    for (const wall of f.walls) {
      const updates = changes.get(wall.id);
      if (updates) Object.assign(wall, updates);
    }
  }, 'Resized connected wall', `wall-length:${id}:${fixed}`);
  return null;
}

/** Apply planned wall changes for a room's new size as one Undo step. `plan` throws to refuse; nothing changes then.
 * Openings keep their normalized wall positions. */
export function resizeRoomWalls(plan: (walls: Wall[]) => Map<string, Partial<Wall>>): string | null {
  const floor = get(activeFloor);
  if (!floor) return 'Select a floor first.';
  let changes: Map<string, Partial<Wall>>;
  try { changes = plan(floor.walls); }
  catch (error) { return error instanceof Error ? error.message : 'The room could not be resized.'; }
  if (!changes.size) return null;
  mutate(f => {
    for (const wall of f.walls) {
      const updates = changes.get(wall.id);
      if (updates) Object.assign(wall, updates);
    }
  }, 'Resized room');
  return null;
}

function unchangedFields(current: object, updates: object): boolean {
  return Object.entries(updates).every(([key, value]) => Object.is((current as Record<string, unknown>)[key], value));
}

export function updateWall(id: string, updates: Partial<Wall>) {
  const wall = get(activeFloor)?.walls.find(w => w.id === id);
  if (!wall) return;
  // A locked wall keeps its plan geometry; the rest of the edit still applies.
  const allowed = unlockedWallUpdates(wall, updates);
  if (allowed.refused) noticeWallLocked();
  updates = allowed.updates;
  if (!Object.keys(updates).length) return;
  const unchanged = Object.entries(updates).every(([key, value]) => {
    if (key === 'start' || key === 'end' || key === 'curvePoint') {
      const point = updates[key], previous = wall[key];
      if (point && previous) return point.x === previous.x && point.y === previous.y;
    }
    return Object.is(wall[key as keyof Wall], value);
  });
  const flattening = updates.height !== undefined && updates.startHeight === undefined && updates.endHeight === undefined
    && (getWallStartHeight(wall) !== updates.height || getWallEndHeight(wall) !== updates.height);
  if (unchanged && !flattening) return;
  if ('thickness' in updates && !validPositiveDimension(updates.thickness)) return;
  if (['start', 'end'].some(key => key in updates && !finitePoint(updates[key as 'start' | 'end']))) return;
  if (updates.curvePoint !== undefined && !finitePoint(updates.curvePoint)) return;
  if (['height', 'startHeight', 'endHeight'].some(key => key in updates && !validWallHeight(updates[key as keyof Wall]))) return;
  mutate((f) => {
    const w = f.walls.find((w) => w.id === id);
    if (w) {
      Object.assign(w, updates);
      if (updates.height !== undefined && updates.startHeight === undefined && updates.endHeight === undefined) {
        w.startHeight = updates.height;
        w.endHeight = updates.height;
      } else {
        const startH = getWallStartHeight(w);
        const endH = getWallEndHeight(w);
        w.startHeight = startH;
        w.endHeight = endH;
        w.height = Math.max(startH, endH);
      }
    }
  }, undefined, coalesceKeyFor('wall', id, updates));
}

export function reverseWall(id: string) {
  mutate((f) => {
    const w = f.walls.find((w) => w.id === id);
    if (!w) return;
    const oldStart = { ...w.start };
    w.start = { ...w.end };
    w.end = oldStart;

    const startH = getWallStartHeight(w);
    const endH = getWallEndHeight(w);
    w.startHeight = endH;
    w.endHeight = startH;
    w.height = Math.max(startH, endH);
    [w.interiorColor, w.exteriorColor] = [w.exteriorColor, w.interiorColor];
    [w.interiorTexture, w.exteriorTexture] = [w.exteriorTexture, w.interiorTexture];

    for (const d of f.doors) {
      if (d.wallId === id) {
        d.position = 1 - d.position;
        d.swingDirection = d.swingDirection === 'left' ? 'right' : 'left';
        d.flipSide = !d.flipSide;
      }
    }
    for (const win of f.windows) {
      if (win.wallId === id) {
        win.position = 1 - win.position;
      }
    }
  }, 'Reversed wall direction');
}

export function updateDoor(id: string, updates: Partial<Door>) {
  const door = get(activeFloor)?.doors.find(d => d.id === id);
  if (!door || unchangedFields(door, updates)) return;
  if (['width', 'height'].some(key => key in updates && !validPositiveDimension(updates[key as 'width' | 'height']))) return;
  if ('position' in updates && !validOpeningPosition(updates.position)) return;
  mutate((f) => {
    const d = f.doors.find((d) => d.id === id);
    if (d) Object.assign(d, updates);
  }, undefined, coalesceKeyFor('door', id, updates));
}

export function updateWindow(id: string, updates: Partial<Win>) {
  const window = get(activeFloor)?.windows.find(w => w.id === id);
  if (!window || unchangedFields(window, updates)) return;
  if (['width', 'height'].some(key => key in updates && !validPositiveDimension(updates[key as 'width' | 'height']))) return;
  if ('sillHeight' in updates && !validWallHeight(updates.sillHeight)) return;
  if ('position' in updates && !validOpeningPosition(updates.position)) return;
  mutate((f) => {
    const w = f.windows.find((w) => w.id === id);
    if (w) Object.assign(w, updates);
  }, undefined, coalesceKeyFor('window', id, updates));
}

export function updateFurniture(id: string, updates: Partial<FurnitureItem>) {
  const item = get(activeFloor)?.furniture.find(item => item.id === id);
  if (!item) return;
  if (Object.keys(updates).every(key => {
    if (key === 'position' && updates.position) {
      return item.position.x === updates.position.x && item.position.y === updates.position.y;
    }
    if (key === 'scale' && updates.scale) {
      return item.scale.x === updates.scale.x && item.scale.y === updates.scale.y && item.scale.z === updates.scale.z;
    }
    return item[key as keyof FurnitureItem] === updates[key as keyof FurnitureItem];
  })) return;
  mutate((f) => {
    const fi = f.furniture.find((fi) => fi.id === id);
    if (fi) Object.assign(fi, updates);
  }, undefined, coalesceKeyFor('furniture', id, updates));
}

/** Commit prepared metadata/photo edits only to the project that was read. */
export function commitItemDetails(expected: Project, next: Project, description: string, coalesceKey?: string) {
  if (refusedInLook()) return;
  if (get(currentProject) !== expected || next.id !== expected.id) throw new Error('The project changed while the photo was being prepared. Select the photo again.');
  const valid = readProject(next);
  if (JSON.stringify(expected) === JSON.stringify(valid)) return;
  snapshot(description, coalesceKey);
  valid.updatedAt = new Date();
  currentProject.set(valid);
}

/**
 * Replace the open project with a version prepared outside the editor (the local agent bridge): validated like an
 * import, recorded as one Undo step, saved by autosave like any edit. Keeps the floor the user is looking at.
 * Returns false when nothing changed. Call it through afterUndoGroup(), never while a gesture's undo group is open.
 */
export function applyExternalProject(next: Project, description = 'Agent edit'): boolean {
  if (undoGroupDepth > 0) throw new Error('An external edit cannot land inside an undo group; queue it with afterUndoGroup().');
  if (refusedInLook()) throw new Error('The editor is in Look (view only); nothing was changed. The user can switch it to Edit in the top bar.');
  const current = get(currentProject);
  if (!current) throw new Error('No project is open.');
  if (next.id !== current.id) throw new Error('The edit is for a different project than the one open.');
  const valid = readProject(next);
  if (valid.floors.some(f => f.id === current.activeFloorId)) valid.activeFloorId = current.activeFloorId;
  if (JSON.stringify({ ...valid, updatedAt: current.updatedAt }) === JSON.stringify(current)) return false;
  snapshot(description);
  resetCoalescing();
  valid.updatedAt = new Date();
  currentProject.set(reviveDates(valid));
  pruneFloorContext(valid);
  return true;
}

export function updateItemDetails(target: DetailTarget, patch: ItemDetails) {
  if (refusedInLook()) return;
  const project = get(currentProject);
  if (!project || project.activeFloorId !== target.floorId) return;
  const next = readProject(project), floor = next.floors.find(f => f.id === target.floorId)!;
  if (target.kind === 'rooms' && !detailItem(next, target)) {
    const detected = get(detectedRoomsStore).find(r => r.id === target.id);
    if (detected) floor.rooms.push(structuredClone(detected));
  }
  const item = detailItem(next, target);
  if (!item) return;
  const details = { ...itemDetails(project, target), ...patch };
  validateItemDetails(details, target.kind);
  item.details = details;
  commitItemDetails(project, next, 'Changed item details', coalesceKeyFor(`details:${target.floorId}:${target.kind}`, target.id, { ...patch }));
}

export function updateRoom(id: string, updates: Partial<{ details: import('$lib/models/types').ItemDetails; name: string; floorTexture: string; floorOpening: boolean; color: string; wallColor: string | undefined; roomType: import('$lib/models/types').RoomCategory; labelOffset: import('$lib/models/types').Point | undefined }>) {
  const floor = get(activeFloor);
  if (!floor || Object.keys(updates).length === 0) return;
  const saved = floor.rooms.find(room => room.id === id);
  if (!saved && !get(detectedRoomsStore).some(room => room.id === id)) return;
  if (saved && Object.entries(updates).every(([key, value]) => {
    if (key === 'labelOffset' && value && typeof value === 'object' && 'x' in value && saved.labelOffset) {
      return value.x === saved.labelOffset.x && value.y === saved.labelOffset.y;
    }
    return saved[key as keyof typeof updates] === value;
  })) return;
  mutate((f) => {
    let r = f.rooms.find((r) => r.id === id);
    if (r) {
      Object.assign(r, updates);
    } else {
      // Room not in floor.rooms yet (dynamically detected) — add it so changes persist on save
      const detected = get(detectedRoomsStore).find((r) => r.id === id);
      if (detected) f.rooms.push({ ...detected, ...updates });
    }
  }, undefined, coalesceKeyFor('room', id, updates));
}

/**
 * What a newly added storey starts from.
 * - `outer`  — the envelope of the current floor, so the storey sits on the
 *              same footprint and its exterior lines up with the floor below.
 * - `copy`   — every wall of the current floor, partitions included.
 * - `empty`  — a blank floor.
 */
export type FloorSeed = 'empty' | 'outer' | 'copy';

/** Where a new storey goes: above the top floor or under the lowest one. */
export type FloorPosition = 'top' | 'below';

export function addFloor(name?: string, seed: FloorSeed = 'outer', position: FloorPosition = 'top') {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p) return;
  snapshot('Added floor');
  // Levels drive the 3D stacking order, so derive from the highest (or lowest)
  // existing level rather than the floor count — removing a middle floor would
  // otherwise hand the next storey a level that is already taken.
  // With several buildings (utils/buildings.ts) the new storey joins the active floor's building and its stack.
  const stack = floorsOfBuilding(p, p.activeFloorId), buildingId = buildingIdForNewFloor(p, p.activeFloorId);
  const level = position === 'top' ? nextFloorLevel(stack) : floorLevelBelow(stack);
  const floor = createDefaultFloor(level);
  if (buildingId) floor.buildingId = buildingId;
  // Continue from the neighbouring floor's adjusted elevation, retaining any skipped levels.
  const entries = floorElevations(stack);
  const neighbour = position === 'top' ? entries.at(-1) : entries[0];
  if (neighbour) {
    const elevation = neighbour.elevation + (level - neighbour.level) * DEFAULT_FLOOR_SPACING;
    if (elevation !== level * DEFAULT_FLOOR_SPACING && validFloorElevation(elevation)) floor.elevation = elevation;
  }
  if (name !== undefined) floor.name = name;
  if (seed !== 'empty') {
    const cur = p.floors.find(f => f.id === p.activeFloorId);
    if (cur) {
      // Walls only — doors and windows belong to the storey they were placed
      // on (a front door does not repeat upstairs) and carry wall ids that no
      // longer resolve once the walls are re-issued.
      const source = seed === 'outer' ? getOuterWalls(cur.walls) : cur.walls;
      // Copies start unlocked, as duplicated and pasted walls do.
      floor.walls = source.map(({ locked: _locked, ...w }) => ({ ...w, id: uid(), start: { ...w.start }, end: { ...w.end },
        ...(w.curvePoint ? { curvePoint: { ...w.curvePoint } } : {}) }));
    }
  }
  clearFloorContext();
  p.floors.push(floor);
  p.activeFloorId = floor.id;
  syncActiveBuilding(p);
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

/** Rename a floor. Blank names are ignored; names are trimmed and capped, and rapid edits share one step. */
export function renameFloor(floorId: string, name: string) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  const floor = p?.floors.find(f => f.id === floorId);
  const trimmed = name.trim().slice(0, MAX_FLOOR_NAME_LENGTH);
  if (!p || !floor || !trimmed || floor.name === trimmed) return;
  snapshot('Renamed floor', `floor-name:${floorId}`);
  floor.name = trimmed;
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

export function removeFloor(id: string) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p || p.floors.length <= 1 || !p.floors.some(f => f.id === id)) return;
  // A building keeps at least one floor: without one it could not be shown or switched to.
  const stack = floorsOfBuilding(p, id).filter(f => f.id !== id);
  if (!stack.length) return;
  snapshot('Removed floor');
  if (p.activeFloorId === id) clearFloorContext();
  p.floors = p.floors.filter(f => f.id !== id);
  pruneSavedViews(p); // its saved 3D views go with it, in the same Undo step
  if (p.activeFloorId === id) {
    p.activeFloorId = stack[0].id;
    syncActiveBuilding(p);
  }
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

export function setActiveFloor(floorId: string) {
  const p = get(currentProject);
  if (!p) return;
  if (p.activeFloorId !== floorId && p.floors.some((f) => f.id === floorId)) {
    clearFloorContext();
    p.activeFloorId = floorId;
    syncActiveBuilding(p);
    showInLook(() => currentProject.set({ ...p }));
  }
}

/** An omitted elevation restores the legacy level-based default. */
export function updateFloorElevation(floorId: string, elevation?: number) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p || (elevation !== undefined && !validFloorElevation(elevation))) return;
  const entry = floorElevations(p.floors).find(entry => entry.floor.id === floorId);
  if (!entry || (elevation === undefined ? entry.floor.elevation === undefined : entry.elevation === elevation)) return;
  snapshot('Changed floor level', `floor-elevation:${floorId}`);
  if (elevation === undefined) delete entry.floor.elevation;
  else entry.floor.elevation = elevation;
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

/** Omission restores the legacy 5 cm slab. */
export function updateFloorSlabThickness(floorId: string, thickness?: number) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p || (thickness !== undefined && (typeof thickness !== 'number' || !Number.isFinite(thickness) || thickness <= 0))) return;
  const floor = p.floors.find(f => f.id === floorId);
  if (!floor || (thickness === undefined ? floor.slabThickness === undefined : (floor.slabThickness ?? 5) === thickness)) return;
  snapshot('Changed slab thickness', `floor-slab:${floorId}`);
  if (thickness === undefined) delete floor.slabThickness;
  else floor.slabThickness = thickness;
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

/** Settings → Project → Heights: every wall of the floor gets this height at both ends, as one Undo step. */
export const setFloorWallHeight = (floorId: string, height: number) => mutate(floor => { levelWalls(floor.walls, height); }, 'Changed wall heights', undefined, floorId);

/** Every history entry restores the whole project, so a rename must be a step of its own. */
export function updateProjectName(name: string) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p || p.name === name || get(embedUi).nameLocked) return; // a host that named the plan keeps the name
  snapshot('Renamed project', 'project-name');
  p.name = name;
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

/** The Settings dialog edits per keystroke; rapid edits share one step. */
export function updateProjectDescription(description: string) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p || (p.description ?? '') === description) return;
  snapshot('Changed project description', 'project-description');
  p.description = description;
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

/** Apply one change to `project.north`; identical values record nothing. Inside an undo group this is one frame of a drag. */
function changeNorth(change: (north: NorthSetting) => void, record: () => void) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p) return;
  const next: NorthSetting = { ...(p.north ?? { angle: 0 }) };
  change(next);
  if (JSON.stringify(next) === JSON.stringify(p.north)) return;
  record();
  p.north = next;
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

/** North, in degrees clockwise from the plan's up direction. Sets it at 0–360 whatever is passed; typing shares one Undo step. */
export function setNorthAngle(angle: number) {
  if (!Number.isFinite(angle)) return;
  changeNorth(north => { north.angle = normalizeNorthAngle(angle); }, () => snapshot('Set north direction', 'north-angle'));
}

/** Show or hide the arrow on the plan and in its exports. Showing it on a project without north sets north to up. */
export function setNorthArrowShown(shown: boolean) {
  if (!shown && !get(currentProject)?.north) return;
  changeNorth(north => { if (shown) delete north.showArrow; else north.showArrow = false; }, () => snapshot('Changed north arrow'));
}

/** Place the arrow (plan centimetres, every floor), or pass null to return it to its automatic place beside the plan. */
export function moveNorthArrow(position: Point | null) {
  if (position && !(Number.isFinite(position.x) && Number.isFinite(position.y))) return;
  changeNorth(north => { if (position) north.position = { x: position.x, y: position.y }; else delete north.position; }, () => snapshot('Moved north arrow'));
}

/** Forget the north direction: the project is as it was before north was set. */
export function clearNorth() {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p || p.north === undefined) return;
  snapshot('Removed north direction');
  delete p.north;
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

/** Replace the project's saved 3D views as one Undo step. stores/savedViews.ts decides what the new list is. */
export function commitSavedViews(views: SavedView[], description: string): boolean {
  if (refusedInLook()) return false;
  const p = get(currentProject);
  if (!p) return false;
  snapshot(description);
  if (views.length) p.savedViews = views; else delete p.savedViews;
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  return true;
}

export function loadProject(project: Project) {
  undoStack.length = 0;
  redoStack.length = 0;
  undoGroupDepth = 0;
  undoGroupSnapshot = null;
  undoGroupSelection = undefined;
  _nextDescription = '';
  resetCoalescing();
  clearFloorContext();
  showInLook(() => currentProject.set(project));
  syncHistoryStore();
  // Edits queued for the previous project run now and find a different project open.
  runQueuedExternalEdits();
}

/** How many elements a merge placed and their ids per floor, for selecting them afterwards. */
export type RoomPlanMergeResult = { placed: number; added: AddedContent[] };

/** Commit a pure merge as one history entry. Nothing changes while no project is open. */
function applyRoomPlanMerge(floors: Floor[], description: string, gapCm?: number, interchange?: InterchangeState): RoomPlanMergeResult {
  const p = get(currentProject);
  if (!p || refusedInLook()) return { placed: 0, added: [] };
  const { project, placed, added } = mergeRoomPlanFloors(p, floors, gapCm, interchange);
  snapshot(description);
  project.updatedAt = new Date();
  currentProject.set(project);
  return { placed, added };
}

/** Add one floor's content beside the active floor's, whatever level it was scanned as. */
export function importFloorIntoCurrentProject(floor: Floor, gapCm?: number): RoomPlanMergeResult {
  const p = get(currentProject);
  if (!p) return { placed: 0, added: [] };
  const entries = orderedFloors(p.floors);
  const active = entries.find(entry => entry.floor.id === p.activeFloorId) ?? entries[0];
  if (!active) return { placed: 0, added: [] };
  return applyRoomPlanMerge([{ ...floor, level: active.level }], 'Imported floor', gapCm);
}

/** Stitch RoomPlan storeys into the open plan by level, as a single undo step; `interchange` carries the file's sibling data. */
export function addRoomPlanFloorsToProject(floors: Floor[], gapCm?: number, interchange?: InterchangeState): RoomPlanMergeResult {
  return applyRoomPlanMerge(floors, 'Added RoomPlan scan', gapCm, interchange);
}

/** Add a single-storey scan beside the content of the floor `floorId`, whatever level it was scanned as,
 *  as one undo step; `interchange` carries the file's sibling data. Nothing changes if that floor is gone. */
export function addRoomPlanFloorToFloor(floor: Floor, floorId: string, gapCm?: number, interchange?: InterchangeState): RoomPlanMergeResult {
  const p = get(currentProject);
  const target = p && orderedFloors(p.floors).find(entry => entry.floor.id === floorId);
  if (!target) return { placed: 0, added: [] };
  return applyRoomPlanMerge([{ ...floor, level: target.level }], 'Added RoomPlan scan', gapCm, interchange);
}

/** Show `floorId` with exactly `ids` selected and a clean editing context (select tool, nothing being placed). */
export function selectImportedElements(floorId: string, ids: string[]) {
  const p = get(currentProject);
  if (!p || !p.floors.some(f => f.id === floorId)) return;
  if (p.activeFloorId !== floorId) setActiveFloor(floorId); else clearFloorContext();
  selectedElementIds.set(new Set(ids.length > 1 ? ids : []));
  selectedElementId.set(ids.length === 1 ? ids[0] : null);
}

/** Move the selected content from the active floor to `targetFloorId`, keeping positions
 *  (see utils/moveToFloor), as one undo step. The target floor becomes the active one with the
 *  moved elements selected. Returns their ids; nothing changes when nothing would move. */
export function moveSelectionToFloor(ids: ReadonlySet<string>, targetFloorId: string): string[] {
  // Said in its own words: the elements leave the active floor first, which would be heard as a deletion.
  const moved = quietly(() => moveSelectionToFloorQuietly(ids, targetFloorId));
  const floor = moved.length ? get(currentProject)?.floors.find(f => f.id === targetFloorId) : undefined;
  if (floor) announce(translate(get(locale), 'announce.floor', { name: floor.name }));
  return moved;
}

function moveSelectionToFloorQuietly(ids: ReadonlySet<string>, targetFloorId: string): string[] {
  const p = get(currentProject);
  if (!p || !ids.size || targetFloorId === p.activeFloorId || refusedInLook()) return [];
  const source = p.floors.find(f => f.id === p.activeFloorId), target = p.floors.find(f => f.id === targetFloorId);
  if (!source || !target) return [];
  if (lockedWallIds(source.walls, ids).size) { noticeWallLocked('wallLock.blockedSelection'); return []; }
  const nextSource = structuredClone(source), nextTarget = structuredClone(target);
  const moved = movePlanSelection(nextSource, nextTarget, ids, uid);
  if (!moved.length) return [];
  snapshot('Moved to floor');
  p.floors = p.floors.map(f => f.id === source.id ? nextSource : f.id === target.id ? nextTarget : f);
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  selectImportedElements(target.id, moved);
  return moved;
}

/** Door-to-door scan alignment: the door picked first, until a second door is clicked or the mode is cancelled. */
export const doorJoinMode = armingStore<{ firstDoorId: string } | null>(null, isSet, armEdit);

/**
 * Carry the wall group holding `movingDoorId` onto the far side of `targetDoorId`'s wall
 * (see utils/scanAlignment) as one history entry, then select what moved, which also ends
 * the pick mode. False, with no history entry and the mode untouched, when the doors cannot
 * be joined.
 */
export function joinScanDoors(movingDoorId: string, targetDoorId: string, gapCm?: number): boolean {
  const p = get(currentProject);
  const floor = p?.floors.find(f => f.id === p.activeFloorId);
  const joined = floor ? doorJoin(floor, movingDoorId, targetDoorId, gapCm) : null;
  if (!joined) return false;
  if (lockedWallIds(floor!.walls, joined.movedIds).size) { noticeWallLocked('wallLock.blockedSelection'); return false; }
  mutate(f => { Object.assign(f, joined.floor); }, 'Joined doors');
  selectImportedElements(floor!.id, selectableContentIds(joined.floor, joined.movedIds));
  return true;
}

export const selectedRoomId = writable<string | null>(null);
/** Detected rooms (synced from canvas room detection) */
export const detectedRoomsStore = writable<import('$lib/models/types').Room[]>([]);
/** catalogId currently being placed (null = not placing) */
export const placingFurnitureId = armingStore<string | null>(null, isSet, armEdit);
/** Rotation angle for furniture being placed */
export const placingRotation = writable<number>(0);
/** Door subtype currently selected for placement */
export const placingDoorType = writable<Door['type']>('single');
/** Window subtype currently selected for placement */
export const placingWindowType = writable<import('$lib/models/types').Window['type']>('standard');

/** Duplicate a door onto the same wall */
export function duplicateDoor(id: string): string | null {
  const p = get(currentProject);
  if (!p) return null;
  const floor = p.floors.find(f => f.id === p.activeFloorId);
  if (!floor) return null;
  const d = floor.doors.find(d => d.id === id);
  if (!d) return null;
  const wall = floor.walls.find(w => w.id === d.wallId);
  if (!wall) return null;
  const newPos = shiftedOpeningPosition(wall, d);
  const newId = uid();
  mutate(f => {
    f.doors.push({ ...d, id: newId, position: newPos });
  });
  return newId;
}

/** Duplicate a window onto the same wall */
export function duplicateWindow(id: string): string | null {
  const p = get(currentProject);
  if (!p) return null;
  const floor = p.floors.find(f => f.id === p.activeFloorId);
  if (!floor) return null;
  const w = floor.windows.find(w => w.id === id);
  if (!w) return null;
  const wall = floor.walls.find(candidate => candidate.id === w.wallId);
  if (!wall) return null;
  const newPos = shiftedOpeningPosition(wall, w);
  const newId = uid();
  mutate(f => {
    f.windows.push({ ...w, id: newId, position: newPos });
  });
  return newId;
}

/** Duplicate the full canvas selection in one history action. */
export function duplicateSelection(ids: ReadonlySet<string>): string[] {
  const floor = get(activeFloor);
  if (!floor || !ids.size) return [];
  const copy = structuredClone(floor);
  const newIds = duplicatePlanSelection(copy, ids, uid);
  if (newIds.length) mutate(f => Object.assign(f, copy), 'Duplicated selection');
  return newIds;
}

/** Paste a captured selection into the floor it was copied from, with one history entry and no dependence on source IDs. */
export function pasteSelection(source: Floor, ids: ReadonlySet<string>, step = 1): string[] {
  return pasteClipboard(source, ids, { step }).ids;
}

/**
 * Paste a captured selection into the active floor, which need not be the floor it was copied
 * from, as one history entry (see pasteClipboardSelection). Furniture whose custom model the
 * project no longer defines is left out, and photo references the project no longer holds are dropped.
 */
export function pasteClipboard(source: Floor, ids: ReadonlySet<string>, options: PasteOptions = {}): PasteResult {
  const p = get(currentProject), floor = get(activeFloor);
  if (!p || !floor) return { ids: [], unplacedOpenings: 0, missingModels: 0 };
  const copy = structuredClone(floor);
  const result = pasteClipboardSelection(source, copy, ids, uid, { ...options,
    modelIds: new Set(p.customModels?.map(model => model.id)),
    assetNames: new Set(Object.keys(p.projectPackage?.assets ?? {}).map(path => path.replace(/^assets\//, ''))) });
  if (result.ids.length) mutate(f => Object.assign(f, copy), 'Pasted selection');
  return result;
}

/** Give the selected elements the properties of the copied item of their kind, as one history entry (see applyCopiedProperties). */
export function pasteProperties(source: Floor, sourceIds: readonly string[], targetIds: ReadonlySet<string>): PropertyPaste {
  const floor = get(activeFloor);
  if (!floor) return { applied: 0, skipped: 0, hasSource: false };
  const copy = structuredClone(floor);
  const result = applyCopiedProperties(source, sourceIds, copy, targetIds);
  if (result.applied) mutate(f => Object.assign(f, copy), 'Pasted properties');
  return result;
}

/** Duplicate furniture */
export function duplicateFurniture(id: string): string | null {
  const p = get(currentProject);
  if (!p) return null;
  const floor = p.floors.find(f => f.id === p.activeFloorId);
  if (!floor) return null;
  const fi = floor.furniture.find(fi => fi.id === id);
  if (!fi) return null;
  const newId = uid();
  mutate(f => {
    f.furniture.push({ ...fi, id: newId, position: { x: fi.position.x + 30, y: fi.position.y + 30 } });
  });
  return newId;
}

/** Move a wall parallel to itself (both endpoints shift by the same perpendicular offset) without undo snapshot (for dragging) */
export function moveWallParallel(id: string, dx: number, dy: number) {
  if (refusedInLook()) return;
  if (dx === 0 && dy === 0) return;
  const p = get(currentProject);
  if (!p) return;
  const floor = p.floors.find((f) => f.id === p.activeFloorId);
  if (!floor) return;
  const w = floor.walls.find((w) => w.id === id);
  if (w && !isWallLocked(w)) {
    w.start = { x: w.start.x + dx, y: w.start.y + dy };
    w.end = { x: w.end.x + dx, y: w.end.y + dy };
    if (w.curvePoint) {
      w.curvePoint = { x: w.curvePoint.x + dx, y: w.curvePoint.y + dy };
    }
    p.updatedAt = new Date();
    currentProject.set({ ...p });
  }
}

/** An opening belongs to one wall, so a split cannot cross its interior. */
export function wallSplitIntersectsOpening(id: string, t: number): boolean {
  const p = get(currentProject);
  const floor = p?.floors.find(f => f.id === p.activeFloorId);
  const wall = floor?.walls.find(w => w.id === id);
  if (!floor || !wall || !Number.isFinite(t) || t <= 0 || t >= 1) return false;
  const geometry = splitWallGeometry(wall, t);
  const first = wallPathProfile({ ...wall, ...geometry.first });
  const second = wallPathProfile({ ...wall, ...geometry.second });
  return [...floor.doors, ...floor.windows].some(opening => {
    if (opening.wallId !== id) return false;
    const clearance = opening.position <= t
      ? first.length - first.distanceAt(opening.position / t)
      : second.distanceAt((opening.position - t) / (1-t));
    return clearance < opening.width / 2 - 1e-7;
  });
}

/** Split a wall into two segments at a given parameter t (0-1) */
export function splitWall(id: string, t: number): string | null {
  if (refusedInLook()) return null;
  const p = get(currentProject);
  if (!p) return null;
  const floor = p.floors.find((f) => f.id === p.activeFloorId);
  if (!floor) return null;
  const w = floor.walls.find((w) => w.id === id);
  if (!w) return null;
  if (!Number.isFinite(t) || t <= 0.001 || t >= 0.999) return null; // prevent division by zero at extremes
  if (wallSplitIntersectsOpening(id, t)) return null;
  if (refusedByLock(id)) return null; // A split shortens the wall.
  snapshot('Split wall');
  const geometry = splitWallGeometry(w, t);
  const midPt = geometry.first.end;
  const startH = getWallStartHeight(w);
  const endH = getWallEndHeight(w);
  const midH = getWallHeightAt(w, t);
  const newId = uid();
  const roomReferences = splitWallRoomReferences(floor, w, t, newId);
  // New wall from midpoint to original end
  floor.walls.push({
    ...w,
    ...geometry.second,
    id: newId,
    start: { ...midPt },
    end: { ...w.end },
    thickness: w.thickness,
    height: Math.max(midH, endH),
    startHeight: midH,
    endHeight: endH,
    color: w.color,
    interiorColor: w.interiorColor,
    interiorTexture: w.interiorTexture,
    exteriorColor: w.exteriorColor,
    exteriorTexture: w.exteriorTexture,
  });
  // Shorten original wall to midpoint
  for (const room of floor.rooms) {
    const references = roomReferences.get(room.id);
    if (references) room.walls = references;
  }
  for (const group of floor.groups ?? []) {
    if (group.elementIds.includes(id)) {
      group.elementIds = group.elementIds.flatMap(member => member === id ? [id, newId] : [member]);
    }
  }
  w.end = { ...midPt };
  if (geometry.first.curvePoint) w.curvePoint = geometry.first.curvePoint;
  w.startHeight = startH;
  w.endHeight = midH;
  w.height = Math.max(startH, midH);
  // Move doors/windows on the original wall: adjust positions
  for (const d of floor.doors) {
    if (d.wallId === id) {
      if (d.position > t) {
        d.wallId = newId;
        d.position = (d.position - t) / (1 - t);
      } else {
        d.position = d.position / t;
      }
    }
  }
  for (const win of floor.windows) {
    if (win.wallId === id) {
      if (win.position > t) {
        win.wallId = newId;
        win.position = (win.position - t) / (1 - t);
      } else {
        win.position = win.position / t;
      }
    }
  }
  p.updatedAt = new Date();
  currentProject.set({ ...p });
  return newId;
}

/** Duplicate a wall */
export function duplicateWall(id: string): string | null {
  const p = get(currentProject);
  if (!p) return null;
  const floor = p.floors.find(f => f.id === p.activeFloorId);
  if (!floor) return null;
  const w = floor.walls.find(w => w.id === id);
  if (!w) return null;
  const newId = uid();
  mutate(f => {
    const copy = { ...w, id: newId, ...offsetWallGeometry(w, 30, 30) }; // the curve point moves with the ends (#216)
    delete copy.locked; // A copy is a new wall still to be placed.
    f.walls.push(copy);
  });
  return newId;
}

// --- Guide Lines ---
export function addGuide(orientation: 'horizontal' | 'vertical', position: number): string {
  const id = uid();
  mutate(f => {
    if (!f.guides) f.guides = [];
    f.guides.push({ id, orientation, position });
  });
  return id;
}

export function moveGuide(id: string, position: number) {
  mutate(f => {
    if (!f.guides) return;
    const g = f.guides.find(g => g.id === id);
    if (g) g.position = position;
  });
}

export function removeGuide(id: string) {
  mutate(f => {
    if (!f.guides) return;
    f.guides = f.guides.filter(g => g.id !== id);
  });
}

// --- Measurements ---
export function addMeasurement(x1: number, y1: number, x2: number, y2: number): string {
  const id = uid();
  mutate(f => {
    if (!f.measurements) f.measurements = [];
    f.measurements.push({ id, x1, y1, x2, y2 });
  });
  return id;
}

export function updateMeasurement(id: string, updates: Partial<{ x1: number; y1: number; x2: number; y2: number }>) {
  mutate(f => {
    const item = f.measurements?.find(item => item.id === id);
    if (item) Object.assign(item, updates);
  }, undefined, coalesceKeyFor('measurement', id, updates));
}

export function removeMeasurement(id: string) {
  removeElement(id);
}

// --- Annotations ---
export function addAnnotation(x1: number, y1: number, x2: number, y2: number, offset = 40, label?: string): string {
  const id = uid();
  mutate(f => {
    if (!f.annotations) f.annotations = [];
    f.annotations.push({ id, x1, y1, x2, y2, offset, label });
  });
  return id;
}

export function removeAnnotation(id: string) {
  removeElement(id);
}

export function updateAnnotation(id: string, updates: Partial<{ x1: number; y1: number; x2: number; y2: number; offset: number; label: string }>) {
  mutate(f => {
    if (!f.annotations) return;
    const a = f.annotations.find(a => a.id === id);
    if (!a) return;
    Object.assign(a, updates);
  }, undefined, coalesceKeyFor('annotation', id, updates));
}

// --- Text Annotations ---
export function addTextAnnotation(x: number, y: number, text: string, fontSize = 16, color = '#1e293b', rotation = 0): string {
  const id = uid();
  mutate(f => {
    if (!f.textAnnotations) f.textAnnotations = [];
    f.textAnnotations.push({ id, x, y, text, fontSize, color, rotation });
  });
  return id;
}

export function removeTextAnnotation(id: string) {
  removeElement(id);
}

export function updateTextAnnotation(id: string, updates: Partial<{ x: number; y: number; text: string; fontSize: number; color: string; rotation: number }>) {
  mutate(f => {
    if (!f.textAnnotations) return;
    const t = f.textAnnotations.find(t => t.id === id);
    if (!t) return;
    Object.assign(t, updates);
  }, undefined, coalesceKeyFor('textAnnotation', id, updates));
}

export function moveTextAnnotation(id: string, position: { x: number; y: number }) {
  if (refusedInLook()) return;
  const p = get(currentProject);
  if (!p) return;
  const floor = p.floors.find(f => f.id === p.activeFloorId);
  if (!floor?.textAnnotations) return;
  const t = floor.textAnnotations.find(t => t.id === id);
  if (!t || (t.x === position.x && t.y === position.y)) return;
  t.x = position.x;
  t.y = position.y;
  p.updatedAt = new Date();
  currentProject.set({ ...p });
}

// Layer visibility store (used by ElementListPanel, FloorPlanCanvas and the plan exports)
/** `floorBelow` is the dimmed reference underlay of the storey beneath the active one; `roomLabels` shows room names and areas; `plotBoundary` is the outline of the plot (`site.boundary`) under the plan. */
export const layerVisibility = writable<{ walls: boolean; doors: boolean; windows: boolean; furniture: boolean; stairs: boolean; columns: boolean; guides: boolean; measurements: boolean; annotations: boolean; textAnnotations: boolean; entourage: boolean; floorBelow: boolean; roomLabels: boolean; plotBoundary: boolean }>({
  walls: true, doors: true, windows: true, furniture: true, stairs: true, columns: true, guides: true, measurements: true, annotations: true, textAnnotations: true, entourage: true, floorBelow: true, roomLabels: true, plotBoundary: true,
});

// --- Lock ---
/** Lock the supported selection (furniture, symbols, walls) together; unlock when every item is already locked. */
export function toggleSelectionLock(ids: ReadonlySet<string>) {
  const floor = get(activeFloor);
  if (!floor) return;
  const items = [...floor.furniture, ...floor.entourage ?? []].filter(item => ids.has(item.id));
  const wallLock = nextWallLock(floor.walls, ids);
  if (!items.length && wallLock === null) return;
  const locked = items.some(item => !item.locked) || wallLock === true;
  mutate(f => {
    for (const item of [...f.furniture, ...f.entourage ?? []]) {
      if (ids.has(item.id)) item.locked = locked;
    }
    lockWalls(f, ids, locked);
  }, locked ? 'Locked selection' : 'Unlocked selection');
}

/** Unlocked is the absence of the field, so files without locks stay as they were. */
function lockWalls(floor: Floor, ids: ReadonlySet<string>, locked: boolean) {
  for (const wall of floor.walls) {
    if (!ids.has(wall.id)) continue;
    if (locked) wall.locked = true; else delete wall.locked;
  }
}

/** Lock or unlock the given walls of the active floor as one Undo step. */
export function setWallsLocked(ids: ReadonlySet<string>, locked: boolean) {
  mutate(f => lockWalls(f, ids, locked), locked ? 'Locked selection' : 'Unlocked selection');
}

/** Lock or unlock every outer wall of the active floor (see utils/outerWalls). Returns how many walls that is. */
export function setOuterWallsLocked(locked: boolean): number {
  const floor = get(activeFloor);
  if (!floor) return 0;
  const { ids } = outerWallLock(floor.walls);
  if (ids.size) setWallsLocked(ids, locked);
  return ids.size;
}

export function toggleFurnitureLock(id: string) {
  mutate((f) => {
    const fi = f.furniture.find((fi) => fi.id === id);
    if (fi) fi.locked = !fi.locked;
  });
}

export function setFurnitureLocked(id: string, locked: boolean) {
  mutate((f) => {
    const fi = f.furniture.find((fi) => fi.id === id);
    if (fi) fi.locked = locked;
  });
}

// --- Element Groups ---
export function createGroup(elementIds: string[]): string | null {
  if (elementIds.length < 2) return null;
  const id = uid();
  mutate((f) => {
    if (!f.groups) f.groups = [];
    // Remove any existing group membership for these elements
    f.groups = f.groups.map(g => ({
      ...g,
      elementIds: g.elementIds.filter(eid => !elementIds.includes(eid))
    })).filter(g => g.elementIds.length >= 2);
    f.groups.push({ id, elementIds: [...elementIds] });
  });
  return id;
}

export function ungroup(groupId: string) {
  mutate((f) => {
    if (!f.groups) return;
    f.groups = f.groups.filter(g => g.id !== groupId);
  });
}

export function ungroupElements(elementIds: string[]) {
  mutate((f) => {
    if (!f.groups) return;
    f.groups = f.groups.filter(g => !g.elementIds.some(eid => elementIds.includes(eid)));
  });
}

export function findGroupForElement(floor: Floor, elementId: string): ElementGroup | undefined {
  if (!floor.groups) return undefined;
  return floor.groups.find(g => g.elementIds.includes(elementId));
}

/** Wall id whose face-on elevation editor is open (null = closed) */
export const elevationWallId = writable<string | null>(null);
/** Armed when Elevation is requested with no wall selected: the next wall
 *  clicked in the plan canvas opens its elevation; empty click / Esc cancels */
export const elevationPickMode = armingStore<boolean>(false, isSet, handOff);

// Zoom store for 2D canvas — shared between FloorPlanCanvas and TopBar
export const canvasZoom = writable<number>(1);
export const canvasMinimumZoom = writable<number>(0.1);
// Camera position stores for 2D canvas — used to compute viewport center
export const canvasCamX = writable<number>(0);
export const canvasCamY = writable<number>(0);

// Look / Edit. Entering Look puts every drawing and placing tool down and remembers the plan as it is;
// leaving it puts back anything that was changed in place without being written (nothing should be).
viewOnly.subscribe((look) => {
  const project = get(projectStore);
  if (look) {
    selectedTool.set('select');
    placingFurnitureId.set(null);
    placingEntourageId.set(null);
    doorJoinMode.set(null);
    placingStair.set(false);
    placingColumn.set(false);
    calibrationMode.set(false);
    calibrationPoints.set([]);
    lookBaseline = project ? JSON.stringify(project) : null;
  } else {
    if (lookBaseline && project && JSON.stringify(project) !== lookBaseline) projectStore.set(reviveDates(JSON.parse(lookBaseline)));
    lookBaseline = null;
  }
});
