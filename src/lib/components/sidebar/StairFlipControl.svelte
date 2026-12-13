<script lang="ts">
  import { t } from '$lib/i18n';
  import type { Stair } from '$lib/models/types';
  import { flipStair } from '$lib/utils/stairFlip';
  import { stairHasHandedness } from '$lib/utils/stairPlanGeometry';

  /** The selected stair. A straight stair has no handedness, so it gets no control. */
  let { stair }: { stair: Stair } = $props();
  const type = $derived(stair.stairType || 'straight');
</script>

{#if stairHasHandedness(stair)}
  <div data-stair-flip>
    <button aria-pressed={stair.flipped === true} onclick={() => flipStair(stair)}
      class="w-full px-2 py-1.5 border rounded text-sm transition-colors {stair.flipped ? 'bg-blue-100 border-blue-400 text-blue-700' : 'border-gray-200 hover:bg-gray-50'}">⇄ {$t('stairProperties.flip')}</button>
    <p class="mt-1 text-xs text-gray-500">{$t(type === 'l-shaped' || type === 'winder' ? 'stairProperties.flipL' : type === 'u-shaped' ? 'stairProperties.flipU' : 'stairProperties.flipSpiral')}</p>
  </div>
{/if}
