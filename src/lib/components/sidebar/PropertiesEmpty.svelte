<script lang="ts">
  import { t } from '$lib/i18n';
  import { propertiesInUse, propertiesKeptOpen } from '$lib/stores/panelState';

  let { is3D = false }: { is3D?: boolean } = $props();
</script>

<!-- The Properties panel with nothing selected, kept open from its tab. Same column as the panel itself, so selecting does not move the canvas. -->
{#if !$propertiesInUse && $propertiesKeptOpen}
  <aside data-properties-empty aria-label={$t('propertiesDock.title')} class="max-md:hidden {is3D ? 'w-80' : 'w-64'} shrink-0 bg-white border-l border-gray-200 flex flex-col p-3">
    <div class="flex items-center justify-between mb-3">
      <h3 class="text-sm font-semibold text-gray-700">{$t('propertiesDock.title')}</h3>
      <button
        class="w-6 h-6 flex items-center justify-center rounded text-gray-500 hover:text-gray-800 hover:bg-gray-100"
        onclick={() => propertiesKeptOpen.set(false)}
        title={$t('propertiesDock.hide')}
        aria-label={$t('propertiesDock.hide')}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
      </button>
    </div>
    <p class="text-sm font-medium text-gray-600">{$t('propertiesDock.nothing')}</p>
    <p class="mt-1 text-xs text-gray-500">{$t(is3D ? 'propertiesDock.select3d' : 'propertiesDock.select2d')}</p>
  </aside>
{/if}
