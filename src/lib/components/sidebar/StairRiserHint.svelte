<script lang="ts">
  import { t } from '$lib/i18n';
  import type { Stair } from '$lib/models/types';
  import { updateStair, beginUndoGroup, endUndoGroup } from '$lib/stores/project';
  import { MAX_USUAL_RISER, MIN_USUAL_RISER, riserHint } from '$lib/utils/stairRiserHint';

  /** The selected stair, its total rise in cm, and the panel's way of writing a length in the project's units. */
  let { stair, rise, length }: { stair: Stair; rise: number; length: (cm: number) => string } = $props();
  const hint = $derived(riserHint(rise, stair.riserCount));

  /** One click, one undo step. */
  function useSuggested(count: number) {
    beginUndoGroup();
    updateStair(stair.id, { riserCount: count });
    endUndoGroup('Edit');
  }
</script>

<!-- Always present, so a screen reader hears the hint when it appears. -->
<div data-stair-riser-hint role="status">
  {#if hint}
    <p class="text-amber-700">{$t(hint.kind === 'low' ? 'stairProperties.riserLow' : 'stairProperties.riserHigh', { min: length(MIN_USUAL_RISER), max: length(MAX_USUAL_RISER) })}</p>
    {#if hint.suggested}
      <button type="button" onclick={() => useSuggested(hint.suggested!)}
        class="mt-1 w-full px-2 py-1.5 border border-gray-200 rounded text-sm text-gray-700 hover:bg-gray-50">{$t('stairProperties.riserUse', { count: hint.suggested, length: length(rise / hint.suggested) })}</button>
    {/if}
  {/if}
</div>
