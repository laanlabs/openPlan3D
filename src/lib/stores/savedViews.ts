// Saved 3D views (issue #182): the edits to `project.savedViews`, each one Undo step and refused in Look,
// and the one way to open a view. The list logic is in utils/savedViews.ts; the camera in
// utils/viewer3d/savedViewCamera.ts.
import { derived, get, writable } from 'svelte/store';
import type { SavedView } from '$lib/models/types';
import { commitSavedViews, currentProject, setActiveFloor, viewMode } from './project';
import { refusedInLook } from './viewOnly';
import { withAddedView, withRenamedView, withUpdatedView, withoutView, type ViewPose } from '$lib/utils/savedViews';

/** The open project's saved views, in the order they were saved. */
export const savedViews = derived(currentProject, project => project?.savedViews ?? []);

const current = (): SavedView[] => get(currentProject)?.savedViews ?? [];

/** Save `pose` as a new view of the active floor. Returns the new view's id, which never changes afterwards. */
export function addSavedView(name: string, pose: ViewPose): string | null {
  if (refusedInLook()) return null;
  const project = get(currentProject);
  const added = project && withAddedView(current(), project.activeFloorId, name, pose);
  return added && commitSavedViews(added.views, 'Saved view') ? added.id : null;
}

/** Give a view another name. Blank names and the same name change nothing. */
export function renameSavedView(id: string, name: string): boolean {
  if (refusedInLook()) return false;
  const next = withRenamedView(current(), id, name);
  return !!next && commitSavedViews(next, 'Renamed view');
}

/** Point an existing view at `pose` on the active floor. Its id and name stay. */
export function updateSavedView(id: string, pose: ViewPose): boolean {
  if (refusedInLook()) return false;
  const project = get(currentProject);
  const next = project && withUpdatedView(current(), id, project.activeFloorId, pose);
  return !!next && commitSavedViews(next, 'Updated view');
}

export function deleteSavedView(id: string): boolean {
  if (refusedInLook()) return false;
  const next = withoutView(current(), id);
  return !!next && commitSavedViews(next, 'Deleted view');
}

/** The view the 3D viewer has been asked to show and has not shown yet. `turn` tells two requests for the same view apart. */
export const savedViewRequest = writable<{ id: string; turn: number } | null>(null);
/** The view shown last, until the list no longer has it. The list marks it. */
export const shownSavedViewId = writable<string | null>(null);
let turn = 0;

/**
 * Open a saved view by its id: switch to 3D and to the view's floor, then put the camera where the view
 * was saved, in its mode and with its settings. Changes nothing in the plan, so it works in Look.
 * Returns false when the open project has no such view. The 3D viewer takes the request as soon as it
 * is running (SavedViewsPanel.svelte), which on a first visit to 3D is after it has loaded.
 */
export function openSavedView(id: string): boolean {
  const view = current().find(view => view.id === id);
  if (!view) return false;
  viewMode.set('3d');
  setActiveFloor(view.floorId);
  savedViewRequest.set({ id, turn: ++turn });
  return true;
}
