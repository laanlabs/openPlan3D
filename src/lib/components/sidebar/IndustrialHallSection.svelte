<script lang="ts">
  import { get } from 'svelte/store';
  import { t } from '$lib/i18n';
  import { canvasCamX, canvasCamY } from '$lib/stores/project';
  import { INDUSTRIAL_HALL_PRESETS, placeIndustrialHall, type IndustrialPresetId } from '$lib/utils/industrialHall';
  import IndustrialHallModal from './IndustrialHallModal.svelte';

  let modalOpen = $state(false);

  const presets: Array<{
    id: IndustrialPresetId;
    icon: string;
    labelKey: 'industrial.presetLogistics' | 'industrial.presetWorkshop' | 'industrial.presetAgricultural';
    size: string;
  }> = [
    { id: 'logistics', icon: '🏭', labelKey: 'industrial.presetLogistics', size: '20×12 m · 7.5 m' },
    { id: 'workshop', icon: '🔧', labelKey: 'industrial.presetWorkshop', size: '16×10 m · 6 m' },
    { id: 'agricultural', icon: '📦', labelKey: 'industrial.presetAgricultural', size: '24×15 m · 6.5 m' },
  ];

  function quickPlace(id: IndustrialPresetId) {
    placeIndustrialHall(INDUSTRIAL_HALL_PRESETS[id], { x: get(canvasCamX), y: get(canvasCamY) });
  }
</script>

<hr class="my-3 border-gray-200" />

<h3 class="text-xs font-semibold text-gray-400 uppercase mb-2">{$t('industrial.title')}</h3>
<p class="text-xs text-gray-400 mb-3">{$t('industrial.help')}</p>

<div class="grid grid-cols-1 gap-2">
  {#each presets as p (p.id)}
    <button
      type="button"
      onclick={() => quickPlace(p.id)}
      class="flex items-center gap-2.5 px-3 py-2 rounded-lg border-2 border-gray-100 hover:border-amber-300 hover:bg-amber-50 transition-colors text-left"
    >
      <span class="w-9 h-9 rounded-md bg-amber-50 flex items-center justify-center text-lg shrink-0">{p.icon}</span>
      <span class="min-w-0">
        <span class="block text-xs font-medium text-gray-700 truncate">{$t(p.labelKey)}</span>
        <span class="block text-[10px] text-gray-400 tabular-nums">{p.size}</span>
      </span>
    </button>
  {/each}
</div>

<button
  type="button"
  onclick={() => { modalOpen = true; }}
  class="mt-2.5 w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors"
>{$t('industrial.customButton')}</button>

<IndustrialHallModal open={modalOpen} onClose={() => { modalOpen = false; }} />
