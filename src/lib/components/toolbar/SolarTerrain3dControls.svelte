<script lang="ts">
  import { t } from '$lib/i18n';
  import { solarState } from '$lib/stores/solarStudy';

  function resetAlignment() {
    solarState.update((s) => ({
      ...s,
      terrain3dOffsetXM: 0,
      terrain3dOffsetZM: 0,
      terrain3dRotationDeg: 0,
    }));
  }
</script>

<div class="rounded-lg border border-sky-200 bg-sky-50/60 p-3 space-y-2.5 min-w-0">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <label class="flex items-center gap-2 font-semibold text-slate-800">
      <input
        type="checkbox"
        checked={$solarState.terrain3dEnabled}
        onchange={(e) => solarState.update((s) => ({ ...s, terrain3dEnabled: e.currentTarget.checked }))}
      />
      <span>{$t('proSuite.terrain3dEnable')}</span>
    </label>
    {#if $solarState.terrain3dEnabled}
      <div class="flex rounded-md overflow-hidden border border-gray-300 bg-white text-[10px] font-medium">
        <button
          type="button"
          onclick={() => solarState.update((s) => ({ ...s, terrain3dMode: 'satellite' }))}
          class="px-2 py-1 {$solarState.terrain3dMode === 'satellite' ? 'bg-slate-900 text-white' : 'text-gray-700 hover:bg-gray-100'}"
        >{$t('proSuite.mapModeSatellite')}</button>
        <button
          type="button"
          onclick={() => solarState.update((s) => ({ ...s, terrain3dMode: 'osm' }))}
          class="px-2 py-1 {$solarState.terrain3dMode === 'osm' ? 'bg-slate-900 text-white' : 'text-gray-700 hover:bg-gray-100'}"
        >{$t('proSuite.mapModeMap')}</button>
      </div>
    {/if}
  </div>

  {#if $solarState.terrain3dEnabled}
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
      <label class="block min-w-0">
        <span class="block text-[10px] text-gray-600">{$t('proSuite.terrain3dZoom')}</span>
        <select
          value={$solarState.terrain3dZoom}
          onchange={(e) => solarState.update((s) => ({ ...s, terrain3dZoom: Number(e.currentTarget.value) }))}
          class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white text-[11px]"
        >
          <option value={19}>19 (~250 m)</option>
          <option value={18}>18 (~550 m)</option>
          <option value={17}>17 (~1.1 km)</option>
        </select>
      </label>
      <label class="block min-w-0">
        <span class="block text-[10px] text-gray-600">{$t('proSuite.terrain3dOffsetX')}</span>
        <input
          type="number"
          step="0.5"
          value={$solarState.terrain3dOffsetXM}
          oninput={(e) => solarState.update((s) => ({ ...s, terrain3dOffsetXM: Number(e.currentTarget.value) || 0 }))}
          class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white text-[11px]"
        />
      </label>
      <label class="block min-w-0">
        <span class="block text-[10px] text-gray-600">{$t('proSuite.terrain3dOffsetZ')}</span>
        <input
          type="number"
          step="0.5"
          value={$solarState.terrain3dOffsetZM}
          oninput={(e) => solarState.update((s) => ({ ...s, terrain3dOffsetZM: Number(e.currentTarget.value) || 0 }))}
          class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white text-[11px]"
        />
      </label>
      <label class="block min-w-0">
        <span class="block text-[10px] text-gray-600">{$t('proSuite.terrain3dRotation')}</span>
        <input
          type="number"
          step="1"
          min="-180"
          max="180"
          value={$solarState.terrain3dRotationDeg}
          oninput={(e) => solarState.update((s) => ({ ...s, terrain3dRotationDeg: Number(e.currentTarget.value) || 0 }))}
          class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white text-[11px]"
        />
      </label>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-[11px] text-sky-900/80">{$t('proSuite.terrain3dHint')}</p>
      <button
        type="button"
        onclick={resetAlignment}
        class="px-2 py-0.5 rounded border border-sky-300 bg-white hover:bg-sky-100 text-sky-800 text-[10px] font-medium shrink-0"
      >{$t('proSuite.terrain3dReset')}</button>
    </div>
  {/if}
</div>
