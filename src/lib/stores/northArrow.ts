import { writable } from 'svelte/store';
import { currentProject, selectedElementId, selectedElementIds, selectedRoomId } from './project';

/**
 * True while the north arrow is the selection on the 2D plan: it shows its rotate handle and the
 * Properties panel shows its controls. The arrow is not a floor element and has no id, so it is
 * kept apart from `selectedElementId`; selecting anything else clears it.
 */
export const northArrowSelected = writable(false);

selectedElementId.subscribe(id => { if (id) northArrowSelected.set(false); });
selectedElementIds.subscribe(ids => { if (ids.size) northArrowSelected.set(false); });
selectedRoomId.subscribe(id => { if (id) northArrowSelected.set(false); });
// Another project is another arrow.
let projectId: string | undefined;
currentProject.subscribe(project => {
  if (project?.id === projectId) return;
  projectId = project?.id;
  northArrowSelected.set(false);
});
