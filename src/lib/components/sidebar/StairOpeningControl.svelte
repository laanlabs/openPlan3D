<script lang="ts">
  import { stairFloors } from '$lib/utils/stairFloors';
  import { t } from '$lib/i18n';
  import type { Stair } from '$lib/models/types';
  import { currentProject, updateStair, beginUndoGroup, endUndoGroup } from '$lib/stores/project';
  import { floorsJoinedBy, stairCutsOpening } from '$lib/utils/stairOpenings';

  /** The selected stair, which is on the active floor. */
  let { stair }: { stair: Stair } = $props();
  const cuts = $derived(stairCutsOpening(stair));
  const reaches = $derived(floorsJoinedBy(stairFloors($currentProject, $currentProject?.activeFloorId), $currentProject?.activeFloorId ?? '', stair).length > 0);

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
  <p id="stair-opening-help" class="mt-1 text-xs text-gray-500">{$t(!cuts ? 'stairProperties.openingClosed' : reaches ? 'stairProperties.openingCut' : 'stairProperties.openingNone')}</p>
</div>
