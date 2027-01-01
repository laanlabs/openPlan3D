<script lang="ts">
  import { locale, t } from '$lib/i18n';
  import { furnitureName } from '$lib/i18n/furnitureNames';
  import { chooseTool, currentProject, placingFurnitureId } from '$lib/stores/project';
  import { proSuiteDialogOpen } from '$lib/stores/proSuite';
  import {
    computeMepSchedule,
    downloadMepScheduleCsv,
    filterMepCatalog,
    isMepLinearRun,
    type MepDiscipline,
    type MepScope,
  } from '$lib/utils/mepSchedule';

  let scope = $state<MepScope>('all');
  let discipline = $state<MepDiscipline>('all');

  let items = $derived(filterMepCatalog(scope, discipline));
  let schedule = $derived(computeMepSchedule($currentProject));

  function armSymbol(catalogId: string) {
    chooseTool('select');
    placingFurnitureId.set(catalogId);
    proSuiteDialogOpen.set(false);
  }

  const SCOPES: Array<{ id: MepScope; labelKey: 'proSuite.mepScopeAll' | 'proSuite.mepScopeHome' | 'proSuite.mepScopeIndustrial' }> = [
    { id: 'all', labelKey: 'proSuite.mepScopeAll' },
    { id: 'home', labelKey: 'proSuite.mepScopeHome' },
    { id: 'industrial', labelKey: 'proSuite.mepScopeIndustrial' },
  ];

  const DISCIPLINES: Array<{ id: MepDiscipline; labelKey: 'proSuite.mepScopeAll' | 'catalogCategories.electrical' | 'catalogCategories.plumbing' | 'catalogCategories.hvac' | 'catalogCategories.telecom' }> = [
    { id: 'all', labelKey: 'proSuite.mepScopeAll' },
    { id: 'Electrical', labelKey: 'catalogCategories.electrical' },
    { id: 'Plumbing', labelKey: 'catalogCategories.plumbing' },
    { id: 'HVAC', labelKey: 'catalogCategories.hvac' },
    { id: 'Telecom & Security', labelKey: 'catalogCategories.telecom' },
  ];
</script>

<div class="space-y-3 min-w-0">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div class="flex flex-wrap gap-1">
      {#each SCOPES as s (s.id)}
        <button
          type="button"
          onclick={() => { scope = s.id; }}
          class="px-2.5 py-1 rounded-md border text-[11px] font-medium {scope === s.id ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}"
        >{$t(s.labelKey)}</button>
      {/each}
    </div>
    <p class="text-[11px] text-gray-500">{$t('proSuite.mepClickToPlace')}</p>
  </div>

  <div class="flex flex-wrap gap-1">
    {#each DISCIPLINES as d (d.id)}
      <button
        type="button"
        onclick={() => { discipline = d.id; }}
        class="px-2 py-0.5 rounded-full border text-[10px] font-medium {discipline === d.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'}"
      >{$t(d.labelKey)}</button>
    {/each}
  </div>

  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-80 overflow-y-auto pr-0.5">
    {#each items as item (item.id)}
      <button
        type="button"
        onclick={() => armSymbol(item.id)}
        class="flex items-center gap-2 p-2 rounded-lg border border-gray-200 hover:border-blue-400 hover:bg-blue-50 text-left transition-colors min-w-0"
      >
        <span class="w-7 h-7 rounded-md flex items-center justify-center text-sm shrink-0" style="background-color:{item.color}1f">{item.icon}</span>
        <span class="min-w-0">
          <span class="block text-[11px] font-medium text-gray-800 truncate">{furnitureName(item.id, $locale)}</span>
          <span class="block text-[9px] text-gray-400">
            {isMepLinearRun(item.id) ? `${(item.width / 100).toFixed(1)} m` : `${item.width}×${item.depth} cm`}
          </span>
        </span>
      </button>
    {/each}
  </div>

  <div class="border border-gray-200 rounded-lg overflow-hidden">
    <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-gray-50 border-b border-gray-200">
      <div class="flex items-center gap-3">
        <span class="font-semibold text-gray-800 text-[11px]">{$t('proSuite.mepScheduleTitle')}</span>
        <span class="text-[10px] text-gray-500 tabular-nums">{schedule.totalPoints} {$t('proSuite.mepPoints')} · {schedule.totalLinearM.toFixed(2)} {$t('proSuite.mepLinearMeters')}</span>
      </div>
      {#if schedule.rows.length > 0 && $currentProject}
        <button
          type="button"
          onclick={() => $currentProject && downloadMepScheduleCsv(schedule.rows, $currentProject.name)}
          class="px-2 py-0.5 rounded border border-gray-300 bg-white hover:bg-gray-100 text-[10px] font-medium"
        >{$t('proSuite.mepExportCsv')}</button>
      {/if}
    </div>
    {#if schedule.rows.length === 0}
      <p class="px-3 py-3 text-[11px] text-gray-400">{$t('proSuite.mepEmpty')}</p>
    {:else}
      <div class="max-h-56 overflow-y-auto">
        <table class="w-full text-[11px]">
          <tbody class="divide-y divide-gray-100">
            {#each schedule.rows as row (row.catalogId)}
              <tr>
                <td class="px-2.5 py-1 text-gray-800">{furnitureName(row.catalogId, $locale)}</td>
                <td class="px-2.5 py-1 text-right tabular-nums text-gray-500">{row.count}×</td>
                <td class="px-2.5 py-1 text-right tabular-nums font-medium text-slate-800">{row.isLinearRun ? `${row.totalLengthM.toFixed(2)} m` : '—'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>
