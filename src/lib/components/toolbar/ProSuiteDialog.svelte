<script lang="ts">
  import { locale, t } from '$lib/i18n';
  import { modalDialog } from '$lib/utils/modalDialog';
  import { activeFloor, currentProject, selectedElementId, updateDoor, updateWall, updateWindow } from '$lib/stores/project';
  import { projectSettings } from '$lib/stores/settings';
  import { proSuiteDialogOpen, proSuiteTab } from '$lib/stores/proSuite';
  import { phaseViewMode } from '$lib/stores/renovationPhase';
  import { solarState } from '$lib/stores/solarStudy';
  import { computeRenovationSummary, effectivePhase, type PhaseViewMode } from '$lib/utils/renovationPhase';
  import {
    computeProjectBudget,
    downloadBudgetCsv,
    formatMoney,
    loadBudgetRates,
    saveBudgetRates,
    type BudgetRates,
  } from '$lib/utils/budgetEngine';
  import { downloadProjectDossierPdf } from '$lib/utils/dossierPdf';
  import { SOLAR_CITY_PRESETS, computeSolarPosition } from '$lib/utils/solarStudy';
  import { downloadIfcFile, summarizeIfcEntities } from '$lib/utils/ifcExport';
  import type { RenovationPhase } from '$lib/models/types';
  import ProAutoFurnishTab from './ProAutoFurnishTab.svelte';
  import ProBrandCatalogTab from './ProBrandCatalogTab.svelte';
  import ProMepTab from './ProMepTab.svelte';
  import ProShoppingListTab from './ProShoppingListTab.svelte';
  import SolarMapPicker from './SolarMapPicker.svelte';
  import SolarTerrain3dControls from './SolarTerrain3dControls.svelte';

  let rates = $state<BudgetRates>(loadBudgetRates());
  let includeBudget = $state(true);
  let includePhases = $state(true);

  let phases = $derived($currentProject ? computeRenovationSummary($currentProject) : null);
  let budget = $derived($currentProject ? computeProjectBudget($currentProject, rates, $projectSettings.wallMeasureMode, $locale) : null);
  let ifcCounts = $derived($currentProject ? summarizeIfcEntities($currentProject) : null);
  let solarPos = $derived(computeSolarPosition({
    latitude: $solarState.latitude,
    longitude: $solarState.longitude,
    month: $solarState.month,
    day: $solarState.day,
    hourLocal: $solarState.hourLocal,
    northAngleDeg: $currentProject?.north?.angle ?? 0,
  }));

  let selectedPhaseTarget = $derived.by(() => {
    const f = $activeFloor;
    const id = $selectedElementId;
    if (!f || !id) return null;
    const w = f.walls.find((x) => x.id === id);
    if (w) return { kind: 'wall' as const, id: w.id, phase: effectivePhase(w) };
    const d = f.doors.find((x) => x.id === id);
    if (d) return { kind: 'door' as const, id: d.id, phase: effectivePhase(d) };
    const win = f.windows.find((x) => x.id === id);
    if (win) return { kind: 'window' as const, id: win.id, phase: effectivePhase(win) };
    return null;
  });

  function updateRate<K extends keyof BudgetRates>(key: K, value: BudgetRates[K]) {
    rates = { ...rates, [key]: value };
    saveBudgetRates(rates);
  }

  function applyPhaseToSelection(phase: RenovationPhase) {
    if (!selectedPhaseTarget) return;
    if (selectedPhaseTarget.kind === 'wall') updateWall(selectedPhaseTarget.id, { phase });
    else if (selectedPhaseTarget.kind === 'door') updateDoor(selectedPhaseTarget.id, { phase });
    else updateWindow(selectedPhaseTarget.id, { phase });
  }

  function exportDossier() {
    if (!$currentProject) return;
    downloadProjectDossierPdf(
      $currentProject,
      {
        presentation: {
          theme: 'watercolor',
          paperSize: 'a3',
          orientation: 'landscape',
          scale: 'auto',
          title: $currentProject.name,
          subtitle: '',
          coordinates: `${$solarState.latitude.toFixed(4)}, ${$solarState.longitude.toFixed(4)}`,
          sheetTitle: $t('presentation.defaultSheetTitle'),
          showShadows: true,
          showDimensions: true,
          showFurniture: true,
          showCompass: true,
          showTitleBlock: true,
        },
        rates,
        includeBudget,
        includePhases,
      },
      $locale,
    );
  }

  function close() {
    proSuiteDialogOpen.set(false);
  }

  const VIEW_MODES: Array<{ id: PhaseViewMode; labelKey: 'proSuite.viewAll' | 'proSuite.viewExisting' | 'proSuite.viewDemolition' | 'proSuite.viewProposed' }> = [
    { id: 'all', labelKey: 'proSuite.viewAll' },
    { id: 'existing', labelKey: 'proSuite.viewExisting' },
    { id: 'demolition', labelKey: 'proSuite.viewDemolition' },
    { id: 'proposed', labelKey: 'proSuite.viewProposed' },
  ];
  const SEASONS = [
    { label: 'Jun 21', month: 6, day: 21 },
    { label: 'Mar/Sep 21', month: 3, day: 21 },
    { label: 'Dec 21', month: 12, day: 21 },
  ];
</script>

{#if $proSuiteDialogOpen}
  <dialog
    use:modalDialog
    class="modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 whitespace-normal text-left"
    aria-label={$t('proSuite.title')}
    onclick={(e) => { if (e.target === e.currentTarget) close(); }}
    oncancel={(e) => { e.preventDefault(); close(); }}
  >
    <div data-pro-suite-dialog class="bg-white rounded-xl shadow-2xl w-[1120px] max-w-[calc(100vw-2rem)] max-h-[90vh] min-h-[min(560px,85vh)] flex flex-col overflow-hidden">
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-gray-200 bg-slate-900 text-white">
        <h2 class="text-base font-semibold">{$t('proSuite.title')}</h2>
        <button onclick={close} aria-label={$t('proSuite.close')} class="text-white/70 hover:text-white text-xl leading-none">&times;</button>
      </div>

      <div class="flex flex-wrap border-b border-gray-200 px-4 pt-2 gap-1 text-xs font-medium bg-gray-50">
        <button onclick={() => proSuiteTab.set('phases')} class="px-3 py-2 rounded-t-lg border-b-2 {$proSuiteTab === 'phases' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}">{$t('proSuite.tabPhases')}</button>
        <button onclick={() => proSuiteTab.set('furnish')} class="px-3 py-2 rounded-t-lg border-b-2 {$proSuiteTab === 'furnish' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}">{$t('proSuite.tabFurnish')}</button>
        <button onclick={() => proSuiteTab.set('brands')} class="px-3 py-2 rounded-t-lg border-b-2 {$proSuiteTab === 'brands' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}">{$t('proSuite.tabBrands')}</button>
        <button onclick={() => proSuiteTab.set('mep')} class="px-3 py-2 rounded-t-lg border-b-2 {$proSuiteTab === 'mep' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}">{$t('proSuite.tabMep')}</button>
        <button onclick={() => proSuiteTab.set('shopping')} class="px-3 py-2 rounded-t-lg border-b-2 {$proSuiteTab === 'shopping' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}">{$t('proSuite.tabShopping')}</button>
        <button onclick={() => proSuiteTab.set('budget')} class="px-3 py-2 rounded-t-lg border-b-2 {$proSuiteTab === 'budget' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}">{$t('proSuite.tabBudget')}</button>
        <button onclick={() => proSuiteTab.set('solar')} class="px-3 py-2 rounded-t-lg border-b-2 {$proSuiteTab === 'solar' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}">{$t('proSuite.tabSolar')}</button>
        <button onclick={() => proSuiteTab.set('ifc')} class="px-3 py-2 rounded-t-lg border-b-2 {$proSuiteTab === 'ifc' ? 'border-blue-600 text-blue-700 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'}">{$t('proSuite.tabIfc')}</button>
      </div>

      <div class="overflow-y-auto overflow-x-hidden px-5 py-4 space-y-4 text-xs">
        {#if $proSuiteTab === 'phases'}
          <div class="space-y-2">
            <p class="font-semibold text-gray-800">{$t('proSuite.phaseView')}</p>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {#each VIEW_MODES as mode}
                <button
                  type="button"
                  onclick={() => phaseViewMode.set(mode.id)}
                  class="py-1.5 px-2 rounded-lg border font-medium transition-colors {$phaseViewMode === mode.id ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}"
                >{$t(mode.labelKey)}</button>
              {/each}
            </div>
          </div>

          {#if phases}
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div class="rounded-lg border border-gray-200 bg-gray-50 p-3">
                <p class="text-[11px] font-semibold text-gray-600">{$t('phase.existing')}</p>
                <p class="text-base font-bold text-slate-800 tabular-nums">{phases.existingWallLengthM} m</p>
                <p class="text-[11px] text-gray-500 tabular-nums">{phases.existingWallAreaM2} m²</p>
              </div>
              <div class="rounded-lg border border-red-200 bg-red-50 p-3">
                <p class="text-[11px] font-semibold text-red-700">{$t('phase.demolish')}</p>
                <p class="text-base font-bold text-red-800 tabular-nums">{phases.demolishWallLengthM} m</p>
                <p class="text-[11px] text-red-600 tabular-nums">{phases.demolishWallAreaM2} m² · {phases.demolishDoors}D/{phases.demolishWindows}W</p>
              </div>
              <div class="rounded-lg border border-blue-200 bg-blue-50 p-3">
                <p class="text-[11px] font-semibold text-blue-700">{$t('phase.new')}</p>
                <p class="text-base font-bold text-blue-800 tabular-nums">{phases.newWallLengthM} m</p>
                <p class="text-[11px] text-blue-600 tabular-nums">{phases.newWallAreaM2} m² · {phases.newDoors}D/{phases.newWindows}W</p>
              </div>
            </div>
          {/if}

          <div class="rounded-lg border border-gray-200 p-3 space-y-2">
            <p class="font-semibold text-gray-800">{$t('phase.label')}</p>
            {#if selectedPhaseTarget}
              <p class="text-gray-500">{selectedPhaseTarget.kind}: <code class="font-mono">{selectedPhaseTarget.id}</code></p>
              <div class="grid grid-cols-3 gap-1.5">
                <button type="button" onclick={() => applyPhaseToSelection('existing')} class="py-1.5 rounded border {selectedPhaseTarget.phase === 'existing' ? 'bg-slate-800 text-white border-slate-800 font-semibold' : 'bg-white border-gray-200'}">{$t('phase.existing')}</button>
                <button type="button" onclick={() => applyPhaseToSelection('demolish')} class="py-1.5 rounded border {selectedPhaseTarget.phase === 'demolish' ? 'bg-red-600 text-white border-red-600 font-semibold' : 'bg-white border-gray-200 text-red-700'}">{$t('phase.demolish')}</button>
                <button type="button" onclick={() => applyPhaseToSelection('new')} class="py-1.5 rounded border {selectedPhaseTarget.phase === 'new' ? 'bg-blue-600 text-white border-blue-600 font-semibold' : 'bg-white border-gray-200 text-blue-700'}">{$t('phase.new')}</button>
              </div>
            {:else}
              <p class="text-gray-400">{$t('proSuite.selectElementHint')}</p>
            {/if}
          </div>
        {:else if $proSuiteTab === 'furnish'}
          <ProAutoFurnishTab currency={rates.currency} />
        {:else if $proSuiteTab === 'brands'}
          <ProBrandCatalogTab currency={rates.currency} />
        {:else if $proSuiteTab === 'mep'}
          <ProMepTab />
        {:else if $proSuiteTab === 'shopping'}
          <ProShoppingListTab currency={rates.currency} />
        {:else if $proSuiteTab === 'budget'}
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('proSuite.currency')}</span>
              <select value={rates.currency} onchange={(e) => updateRate('currency', e.currentTarget.value as BudgetRates['currency'])} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded">
                <option value="EUR">EUR (€)</option>
                <option value="USD">USD ($)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </label>
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('proSuite.taxPct')}</span>
              <input type="number" min="0" max="50" value={rates.taxPct} oninput={(e) => updateRate('taxPct', Math.max(0, Number(e.currentTarget.value) || 0))} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded" />
            </label>
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('proSuite.wastePct')}</span>
              <input type="number" min="0" max="50" value={rates.flooringWastePct} oninput={(e) => updateRate('flooringWastePct', Math.max(0, Number(e.currentTarget.value) || 0))} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded" />
            </label>
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('proSuite.rateDemolish')}</span>
              <input type="number" min="0" value={rates.demolishWallM2} oninput={(e) => updateRate('demolishWallM2', Math.max(0, Number(e.currentTarget.value) || 0))} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded" />
            </label>
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('proSuite.rateNewWall')}</span>
              <input type="number" min="0" value={rates.newWallM2} oninput={(e) => updateRate('newWallM2', Math.max(0, Number(e.currentTarget.value) || 0))} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded" />
            </label>
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('proSuite.rateFloor')}</span>
              <input type="number" min="0" value={rates.flooringM2} oninput={(e) => updateRate('flooringM2', Math.max(0, Number(e.currentTarget.value) || 0))} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded" />
            </label>
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('proSuite.ratePaint')}</span>
              <input type="number" min="0" value={rates.wallPaintM2} oninput={(e) => updateRate('wallPaintM2', Math.max(0, Number(e.currentTarget.value) || 0))} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded" />
            </label>
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('proSuite.rateDoor')}</span>
              <input type="number" min="0" value={rates.newDoorUd} oninput={(e) => updateRate('newDoorUd', Math.max(0, Number(e.currentTarget.value) || 0))} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded" />
            </label>
          </div>

          {#if budget}
            <div class="border border-gray-200 rounded-lg overflow-hidden">
              <table class="w-full text-[11px]">
                <thead class="bg-gray-50 text-gray-500">
                  <tr>
                    <th class="text-left px-2 py-1.5 font-medium">{$t('budget.colCode')}</th>
                    <th class="text-left px-2 py-1.5 font-medium">{$t('budget.colItem')}</th>
                    <th class="text-right px-2 py-1.5 font-medium">{$t('budget.colQty')}</th>
                    <th class="text-right px-2 py-1.5 font-medium">{$t('budget.colSubtotal')}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                  {#each budget.items as item (item.id)}
                    <tr>
                      <td class="px-2 py-1.5 font-mono text-gray-500">{item.code}</td>
                      <td class="px-2 py-1.5 text-gray-800">
                        {item.description}
                        {#if item.link}
                          <a href={item.link} target="_blank" rel="noopener noreferrer" class="ml-1 text-sky-600 hover:text-sky-800" title={item.link}>↗</a>
                        {/if}
                      </td>
                      <td class="px-2 py-1.5 text-right tabular-nums text-gray-600">{item.quantity.toFixed(2)} {item.unit}</td>
                      <td class="px-2 py-1.5 text-right tabular-nums font-medium text-gray-900">{formatMoney(item.subtotal, budget.currency)}</td>
                    </tr>
                  {/each}
                </tbody>
                <tfoot class="bg-slate-50 border-t border-gray-200 font-semibold">
                  <tr><td colspan="3" class="px-2 py-1 text-right text-gray-600">{$t('budget.net')}</td><td class="px-2 py-1 text-right tabular-nums">{formatMoney(budget.netTotal, budget.currency)}</td></tr>
                  <tr><td colspan="3" class="px-2 py-1 text-right text-gray-600">{$t('budget.tax', { pct: budget.taxPct })}</td><td class="px-2 py-1 text-right tabular-nums">{formatMoney(budget.taxAmount, budget.currency)}</td></tr>
                  <tr class="text-sm text-slate-900"><td colspan="3" class="px-2 py-1.5 text-right">{$t('budget.total')}</td><td class="px-2 py-1.5 text-right tabular-nums">{formatMoney(budget.grandTotal, budget.currency)}</td></tr>
                </tfoot>
              </table>
            </div>
            <div class="flex flex-wrap items-center gap-2 justify-between">
              <div class="flex items-center gap-3 text-[11px] text-gray-600">
                <label class="flex items-center gap-1"><input type="checkbox" bind:checked={includePhases} />{$t('proSuite.tabPhases')}</label>
                <label class="flex items-center gap-1"><input type="checkbox" bind:checked={includeBudget} />{$t('proSuite.tabBudget')}</label>
              </div>
              <div class="flex gap-2">
                <button type="button" onclick={() => budget && $currentProject && downloadBudgetCsv(budget, $currentProject.name, $locale)} class="px-3 py-1.5 rounded-lg border border-gray-300 hover:bg-gray-50 font-medium">{$t('proSuite.exportBudgetCsv')}</button>
                <button type="button" onclick={exportDossier} class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold">{$t('proSuite.exportDossierPdf')}</button>
              </div>
            </div>
          {/if}
        {:else if $proSuiteTab === 'solar'}
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="flex items-center gap-2 font-semibold text-gray-800">
              <input type="checkbox" checked={$solarState.enabled} onchange={(e) => solarState.update((s) => ({ ...s, enabled: e.currentTarget.checked }))} />
              {$t('proSuite.solarEnable')}
            </label>
            <label class="flex items-center gap-2 text-gray-700">
              <input type="checkbox" checked={$solarState.show2dShadows} onchange={(e) => solarState.update((s) => ({ ...s, show2dShadows: e.currentTarget.checked }))} />
              {$t('proSuite.solar2dShadows')}
            </label>
          </div>
          <div class="flex flex-wrap gap-1.5">
            {#each SOLAR_CITY_PRESETS as city}
              <button type="button" onclick={() => solarState.update((s) => ({ ...s, latitude: city.latitude, longitude: city.longitude }))} class="px-2 py-1 rounded border border-gray-200 hover:bg-gray-50 text-[11px]">{city.name}</button>
            {/each}
          </div>
          <SolarMapPicker
            latitude={$solarState.latitude}
            longitude={$solarState.longitude}
            azimuthDeg={solarPos.azimuthDeg}
            isDaylight={solarPos.isDaylight}
            onPick={(lat, lon) => solarState.update((s) => ({ ...s, latitude: lat, longitude: lon }))}
          />
          <SolarTerrain3dControls />
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">Lat</span>
              <input type="number" step="0.01" value={$solarState.latitude} oninput={(e) => solarState.update((s) => ({ ...s, latitude: Number(e.currentTarget.value) || 0 }))} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded" />
            </label>
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">Lon</span>
              <input type="number" step="0.01" value={$solarState.longitude} oninput={(e) => solarState.update((s) => ({ ...s, longitude: Number(e.currentTarget.value) || 0 }))} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded" />
            </label>
            <div class="col-span-2 flex items-end gap-1">
              {#each SEASONS as sc}
                <button type="button" onclick={() => solarState.update((s) => ({ ...s, month: sc.month, day: sc.day }))} class="flex-1 py-1 rounded border text-[11px] {$solarState.month === sc.month && $solarState.day === sc.day ? 'bg-amber-500 text-white border-amber-500 font-semibold' : 'bg-white border-gray-200 hover:bg-gray-50'}">{sc.label}</button>
              {/each}
            </div>
          </div>
          <label class="block">
            <span class="flex justify-between text-[11px] text-gray-600 mb-1">
              <span>{$t('proSuite.solarHour')}</span>
              <span class="font-mono font-semibold">{String(Math.floor($solarState.hourLocal)).padStart(2, '0')}:{String(Math.round(($solarState.hourLocal % 1) * 60)).padStart(2, '0')}</span>
            </span>
            <input type="range" min="5" max="22" step="0.25" value={$solarState.hourLocal} oninput={(e) => solarState.update((s) => ({ ...s, hourLocal: Number(e.currentTarget.value) }))} class="w-full" />
          </label>
          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="rounded-lg bg-amber-50 border border-amber-200 p-2.5"><p class="text-[10px] text-amber-700">{$t('proSuite.solarAltitude')}</p><p class="text-sm font-bold text-amber-950 tabular-nums">{solarPos.altitudeDeg}°</p></div>
            <div class="rounded-lg bg-sky-50 border border-sky-200 p-2.5"><p class="text-[10px] text-sky-700">{$t('proSuite.solarAzimuth')}</p><p class="text-sm font-bold text-sky-950 tabular-nums">{solarPos.azimuthDeg}°</p></div>
            <div class="rounded-lg bg-slate-50 border border-slate-200 p-2.5"><p class="text-[10px] text-slate-600">{$t('proSuite.solarShadow')}</p><p class="text-sm font-bold text-slate-900 tabular-nums">{solarPos.isDaylight ? `${solarPos.shadowLengthFactor}×` : $t('proSuite.solarNight')}</p></div>
          </div>
        {:else if $proSuiteTab === 'ifc'}
          <p class="text-gray-600">{$t('proSuite.ifcHelp')}</p>
          {#if ifcCounts}
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {#each Object.entries(ifcCounts) as [cls, count]}
                <div class="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 flex items-center justify-between gap-2 min-w-0">
                  <code class="text-[11px] text-gray-700 truncate">{cls}</code>
                  <span class="font-bold text-slate-900 tabular-nums">{count}</span>
                </div>
              {/each}
            </div>
          {/if}
          <button
            type="button"
            disabled={!$currentProject}
            onclick={() => $currentProject && downloadIfcFile($currentProject, { latitude: $solarState.latitude, longitude: $solarState.longitude })}
            class="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-40"
          >{$t('proSuite.exportIfc')}</button>
        {/if}
      </div>
    </div>
  </dialog>
{/if}
