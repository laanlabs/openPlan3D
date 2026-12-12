<script lang="ts">
  import { stairFloors } from '$lib/utils/stairFloors';
  import { t } from '$lib/i18n';
  import type { Stair } from '$lib/models/types';
  import { currentProject, updateStair, beginUndoGroup, endUndoGroup } from '$lib/stores/project';
  import { projectSettings } from '$lib/stores/settings';
  import { stairCutsOpening, stairOpeningState, stairRiserHeight } from '$lib/utils/stairOpenings';

  /** The selected stair, which is on the active floor. */
  let { stair }: { stair: Stair } = $props();
  const cuts = $derived(stairCutsOpening(stair));
  const floors = $derived(stairFloors($currentProject, $currentProject?.activeFloorId));
  const state = $derived(stairOpeningState(floors, $currentProject?.activeFloorId ?? '', stair));
  // Why nothing is cut, when that is so: said here rather than left to be found out in 3D.
  const help = $derived.by(() => {
    if (state !== 'steep') return $t(state === 'closed' ? 'stairProperties.openingClosed' : state === 'cut' ? 'stairProperties.openingCut' : 'stairProperties.openingNone');
    const riser = stairRiserHeight(floors, $currentProject?.activeFloorId ?? '', stair), imperial = $projectSettings.units === 'imperial';
    return $t('stairProperties.openingSteep', { count: stair.riserCount, length: `${Math.round((imperial ? riser / 2.54 : riser) * 10) / 10} ${imperial ? 'in' : 'cm'}` });
  });

  /** Its own undo step; switching back on leaves no flag in the file. */
  function setOpening(on: boolean) {
    beginUndoGroup();
    updateStair(stair.id, { closedAbove: on ? undefined : true });
    endUndoGroup('Edit');
  }
</script>

<div data-stair-opening>
  <label class="flex items-center gap-1.5 text-sm text-gray-700">
    <input type="checkbox" checked={cuts} aria-describedby="stair-opening-help" onchange={(e) => setOpening((e.target as HTMLInputElement).checked)} />
    {$t('stairProperties.opening')}
  </label>
  <p id="stair-opening-help" class="mt-1 text-xs text-gray-500">{help}</p>
</div>
