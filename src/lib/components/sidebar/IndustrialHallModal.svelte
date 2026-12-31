<script lang="ts">
  import { get } from 'svelte/store';
  import { t } from '$lib/i18n';
  import { modalDialog } from '$lib/utils/modalDialog';
  import { canvasCamX, canvasCamY } from '$lib/stores/project';
  import {
    INDUSTRIAL_HALL_PRESETS,
    buildIndustrialHallPlan,
    placeIndustrialHall,
    type IndustrialHallConfig,
    type IndustrialPresetId,
    type IndustrialRoofType,
  } from '$lib/utils/industrialHall';

  interface Props {
    open: boolean;
    onClose: () => void;
  }

  let { open, onClose }: Props = $props();

  let config = $state<IndustrialHallConfig>({ ...INDUSTRIAL_HALL_PRESETS.logistics });

  let preview = $derived(buildIndustrialHallPlan(config, { x: 0, y: 0 }));

  function selectPreset(id: IndustrialPresetId) {
    config = { ...INDUSTRIAL_HALL_PRESETS[id] };
  }

  function handleGenerate() {
    placeIndustrialHall(config, { x: get(canvasCamX), y: get(canvasCamY) });
    onClose();
  }

  const presetItems: Array<{ id: IndustrialPresetId; labelKey: 'industrial.presetLogistics' | 'industrial.presetWorkshop' | 'industrial.presetAgricultural' }> = [
    { id: 'logistics', labelKey: 'industrial.presetLogistics' },
    { id: 'workshop', labelKey: 'industrial.presetWorkshop' },
    { id: 'agricultural', labelKey: 'industrial.presetAgricultural' },
  ];
</script>

{#if open}
  <dialog
    use:modalDialog
    class="modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 whitespace-normal text-left"
    aria-label={$t('industrial.modalTitle')}
    onclick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    oncancel={(e) => { e.preventDefault(); onClose(); }}
  >
    <div class="bg-white rounded-xl shadow-2xl w-[560px] max-w-[calc(100vw-2rem)] max-h-[88vh] flex flex-col overflow-hidden">
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-gray-200 bg-slate-900 text-white">
        <h2 class="text-sm font-semibold">{$t('industrial.modalTitle')}</h2>
        <button type="button" onclick={onClose} aria-label={$t('industrial.cancel')} class="text-white/70 hover:text-white text-xl leading-none">&times;</button>
      </div>

      <div class="overflow-y-auto overflow-x-hidden px-5 py-4 space-y-4 text-xs">
        <div class="grid grid-cols-3 gap-1.5">
          {#each presetItems as p (p.id)}
            <button
              type="button"
              onclick={() => selectPreset(p.id)}
              class="px-2 py-2 rounded-lg border font-medium transition-colors text-center {config.preset === p.id ? 'bg-amber-500 text-white border-amber-500' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}"
            >{$t(p.labelKey)}</button>
          {/each}
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label class="block min-w-0">
            <span class="block text-[11px] text-gray-500">{$t('industrial.lengthM')}</span>
            <input type="number" min="8" max="60" step="0.5" bind:value={config.lengthM} class="mt-0.5 w-full min-w-0 px-2 py-1.5 border border-gray-300 rounded text-xs" />
          </label>
          <label class="block min-w-0">
            <span class="block text-[11px] text-gray-500">{$t('industrial.widthM')}</span>
            <input type="number" min="6" max="40" step="0.5" bind:value={config.widthM} class="mt-0.5 w-full min-w-0 px-2 py-1.5 border border-gray-300 rounded text-xs" />
          </label>
          <label class="block min-w-0">
            <span class="block text-[11px] text-gray-500">{$t('industrial.eaveHeightM')}</span>
            <input type="number" min="3.5" max="14" step="0.5" bind:value={config.eaveHeightM} class="mt-0.5 w-full min-w-0 px-2 py-1.5 border border-gray-300 rounded text-xs" />
          </label>
          <label class="block min-w-0">
            <span class="block text-[11px] text-gray-500">{$t('industrial.roofType')}</span>
            <select
              value={config.roofType}
              onchange={(e) => { config.roofType = e.currentTarget.value as IndustrialRoofType; }}
              class="mt-0.5 w-full min-w-0 px-2 py-1.5 border border-gray-300 rounded text-xs bg-white"
            >
              <option value="gable">{$t('industrial.roofGable')}</option>
              <option value="monopitch">{$t('industrial.roofMonopitch')}</option>
              <option value="flat">{$t('industrial.roofFlat')}</option>
            </select>
          </label>
          <label class="block min-w-0">
            <span class="block text-[11px] text-gray-500">{$t('industrial.baySpacingM')}</span>
            <input type="number" min="3" max="10" step="0.5" bind:value={config.baySpacingM} class="mt-0.5 w-full min-w-0 px-2 py-1.5 border border-gray-300 rounded text-xs" />
          </label>
          <label class="block min-w-0">
            <span class="block text-[11px] text-gray-500">{$t('industrial.truckDoors')}</span>
            <input type="number" min="0" max="4" step="1" bind:value={config.truckDoors} class="mt-0.5 w-full min-w-0 px-2 py-1.5 border border-gray-300 rounded text-xs" />
          </label>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
          <label class="flex items-center gap-2 text-gray-700">
            <input type="checkbox" bind:checked={config.clerestoryWindows} />
            <span>{$t('industrial.clerestoryWindows')}</span>
          </label>
          <label class="flex items-center gap-2 text-gray-700">
            <input type="checkbox" bind:checked={config.includeOffice} />
            <span>{$t('industrial.includeOffice')}</span>
          </label>
          <label class="flex items-center gap-2 text-gray-700">
            <input type="checkbox" bind:checked={config.includeEquipment} />
            <span>{$t('industrial.includeEquipment')}</span>
          </label>
        </div>

        <div class="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-700 font-medium tabular-nums">
          {$t('industrial.summary', {
            area: preview.metrics.areaM2,
            ridge: preview.metrics.ridgeHeightM,
            volume: preview.metrics.volumeM3,
            cols: preview.metrics.columnCount,
          })}
        </div>
      </div>

      <div class="flex items-center justify-end gap-2 px-5 py-3 border-t border-gray-200 bg-gray-50">
        <button type="button" onclick={onClose} class="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 hover:bg-gray-100">{$t('industrial.cancel')}</button>
        <button type="button" onclick={handleGenerate} class="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold">{$t('industrial.generate')}</button>
      </div>
    </div>
  </dialog>
{/if}
