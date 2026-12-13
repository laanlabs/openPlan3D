<script lang="ts">
  import { t } from '$lib/i18n';
  import type { Stair } from '$lib/models/types';
  import { updateStair, beginUndoGroup, endUndoGroup } from '$lib/stores/project';
  import { DEFAULT_WINDERS, MAX_WINDERS, MIN_WINDERS, winderSetting } from '$lib/utils/stairWinder';

  /** The selected stair. Only a quarter-turn stair has winders. */
  let { stair }: { stair: Stair } = $props();
  const counts = Array.from({ length: MAX_WINDERS - MIN_WINDERS + 1 }, (_, i) => MIN_WINDERS + i);

  /** Each choice is its own undo step; the default leaves no number in the file. */
  function setWinders(count: number) {
    beginUndoGroup();
    updateStair(stair.id, { winders: count === DEFAULT_WINDERS ? undefined : count });
    endUndoGroup('Edit');
  }
</script>

{#if stair.stairType === 'winder'}
  <label class="block" data-stair-winders>
    <span class="text-xs text-gray-500">{$t('stairProperties.winders')}</span>
    <select value={winderSetting(stair)} aria-describedby="stair-winders-help" onchange={(e) => setWinders(Number((e.target as HTMLSelectElement).value))}
      class="w-full px-2 py-1 border border-gray-200 rounded text-sm">
      {#each counts as count (count)}<option value={count}>{count}</option>{/each}
    </select>
    <span id="stair-winders-help" class="mt-1 block text-xs text-gray-500">{$t('stairProperties.windersHelp')}</span>
  </label>
{/if}
