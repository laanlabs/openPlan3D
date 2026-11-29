import type { Stair } from '$lib/models/types';
import { beginUndoGroup, endUndoGroup, updateStair } from '$lib/stores/project';

/** Mirror the stair, or put it back (the file then has no flag, as before the first flip). Each flip is
 *  its own undo step, however quickly it follows the last. */
export function flipStair(stair: Pick<Stair, 'id' | 'flipped'>) {
  beginUndoGroup();
  updateStair(stair.id, { flipped: stair.flipped ? undefined : true });
  endUndoGroup('Edit');
}
