<script lang="ts">
  import { t } from '$lib/i18n';
  import { propertiesInUse, propertiesKeptOpen } from '$lib/stores/panelState';
</script>

<!-- Where the Properties panel went: it shows only for a selection unless this tab opens it. Overlays the canvas edge, so the canvas keeps its size. -->
{#if !$propertiesInUse && !$propertiesKeptOpen}
  <button
    data-properties-tab
    class="max-md:hidden absolute right-0 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-1.5 py-3 px-1.5 rounded-l-lg bg-white border border-r-0 border-gray-200 shadow-md text-xs font-medium text-gray-600 hover:text-gray-800 hover:bg-gray-50"
    onclick={() => propertiesKeptOpen.set(true)}
    title={$t('propertiesDock.showHint')}
    aria-label={$t('propertiesDock.show')}
    aria-expanded="false"
  >
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
    <span class="[writing-mode:vertical-rl]">{$t('propertiesDock.title')}</span>
  </button>
{/if}
