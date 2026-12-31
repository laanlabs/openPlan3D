<script lang="ts">
  import { t, locale } from '$lib/i18n';
  import { modalDialog } from '$lib/utils/modalDialog';
  import { tick } from 'svelte';
  import { currentProject, layerVisibility } from '$lib/stores/project';
  import { projectSettings } from '$lib/stores/settings';
  import { renderPrintPage, createPrintPDF } from '$lib/utils/scaledPrint';
  import {
    PRINT_PAGE_OPTIONS,
    PRINT_SCALES,
    activePrintFloor,
    type PrintOptions,
    type PrintPageSize,
    type PrintScale,
    type PrintTemplate,
    type PrintViewMode,
    type calculatePrintLayout,
  } from '$lib/utils/printLayout';
  import { PROFESSIONAL_VIEW_ORDER, createAllFloorsPrintPdf, createProfessionalPdfSet } from '$lib/utils/professionalPrint';
  import type { FloorSelection } from '$lib/utils/multiFloorLayout';
  import { planContentHidden, planExportVisibility } from '$lib/utils/exportVisibility';

  let { open = $bindable(false) } = $props();
  let pageSize = $state<PrintPageSize>('a4');
  let orientation = $state<'landscape' | 'portrait'>('landscape');
  let scale = $state<PrintScale>(50);
  let floorSelection = $state<FloorSelection>('active');
  let template = $state<PrintTemplate>('standard');
  let viewMode = $state<PrintViewMode>('floorplan');
  let showTitleBlockFields = $state(false);
  let showGrid = $state(true);
  let includeSchedule = $state(true);

  let projectTitle = $state('');
  let subtitle = $state('');
  let client = $state('');
  let architect = $state('');
  let sheetNumber = $state('A-01');
  let revision = $state('01');

  let canvas = $state<HTMLCanvasElement>();
  let layout = $state<ReturnType<typeof calculatePrintLayout> | null>(null);
  let error = $state('');
  let rendering = $state(false);

  const pageMeta = $derived(PRINT_PAGE_OPTIONS.find((p) => p.id === pageSize) ?? PRINT_PAGE_OPTIONS[0]);
  const options = $derived<PrintOptions>({
    pageSize,
    orientation,
    scale,
    floorSelection,
    template,
    viewMode,
    showGrid,
    includeSchedule,
    titleBlock: {
      projectTitle: projectTitle || undefined,
      subtitle: subtitle || undefined,
      client: client || undefined,
      architect: architect || undefined,
      sheetNumber: sheetNumber || 'A-01',
      revision: revision || '01',
    },
  });
  const visibility = $derived(planExportVisibility($layerVisibility, $projectSettings));
  const hidden = $derived(!!$currentProject && planContentHidden(activePrintFloor($currentProject), visibility));

  $effect(() => {
    if (open && $currentProject && !projectTitle) {
      projectTitle = $currentProject.name;
    }
  });

  $effect(() => {
    const project = $currentProject;
    const settings = options;
    const language = $locale;
    const shown = visibility;
    if (!open || !project) return;
    let disposed = false;
    rendering = true;
    void tick().then(() => {
      if (disposed || !canvas) return;
      try { layout = renderPrintPage(canvas, project, settings, language, shown); error = ''; }
      catch (e) { layout = null; error = e instanceof Error ? e.message : $t('print.prepareFailed'); }
      rendering = false;
    });
    return () => { disposed = true; };
  });

  function downloadPDF() {
    if (!$currentProject || !canvas || !layout?.fits || rendering) return;
    try {
      const pdf = createPrintPDF(canvas, $currentProject, options, $locale, visibility);
      const safe = ($currentProject.name || 'floorplan').replace(/[^\p{L}\p{N}_-]+/gu, '-');
      pdf.save(`${safe}-${pageSize.toUpperCase()}-${viewMode}-${layout.scaleLabel.replaceAll(':', '-')}.pdf`);
    } catch (e) {
      error = e instanceof Error ? e.message : $t('print.downloadFailed');
    }
  }

  function downloadPackPDF() {
    if (!$currentProject || rendering) return;
    try {
      const pdf = createProfessionalPdfSet(renderPrintPage, $currentProject, options, PROFESSIONAL_VIEW_ORDER, $locale, visibility);
      const safe = ($currentProject.name || 'floorplan').replace(/[^\p{L}\p{N}_-]+/gu, '-');
      pdf.save(`${safe}-${pageSize.toUpperCase()}-dossier-planos.pdf`);
    } catch (e) {
      error = e instanceof Error ? e.message : $t('print.downloadFailed');
    }
  }

  function downloadAllFloorsPDF() {
    if (!$currentProject || rendering) return;
    try {
      const pdf = createAllFloorsPrintPdf(renderPrintPage, $currentProject, options, $locale, visibility);
      const safe = ($currentProject.name || 'floorplan').replace(/[^\p{L}\p{N}_-]+/gu, '-');
      pdf.save(`${safe}-${pageSize.toUpperCase()}-todas-plantas.pdf`);
    } catch (e) {
      error = e instanceof Error ? e.message : $t('print.downloadFailed');
    }
  }

  const VIEW_OPTIONS: ReadonlyArray<{ id: PrintViewMode; key: 'print.viewFloorplan' | 'print.viewDimensions' | 'print.viewMep' | 'print.viewRenovation' | 'print.viewElevations' | 'print.viewMultiview' }> = [
    { id: 'floorplan', key: 'print.viewFloorplan' },
    { id: 'dimensions', key: 'print.viewDimensions' },
    { id: 'mep', key: 'print.viewMep' },
    { id: 'renovation', key: 'print.viewRenovation' },
    { id: 'elevations', key: 'print.viewElevations' },
    { id: 'multiview', key: 'print.viewMultiview' },
  ];
</script>

<svelte:head>
  {#if open}<style>{`@page { size: ${pageMeta.cssSize} ${orientation}; margin: 0; }`}</style>{/if}
</svelte:head>

{#if open}
  <dialog use:modalDialog class="modal-overlay fixed inset-0 bg-slate-950/70 z-[100] overflow-auto print-overlay-backdrop" aria-label={$t('print.title')} oncancel={(e) => { e.preventDefault(); open = false; }}>
    <div class="sticky top-0 bg-slate-800 text-white p-3 flex flex-wrap items-center gap-2.5 z-[101] print-hide text-xs">
      <h2 class="font-semibold text-sm mr-1">{$t('print.title')}</h2>

      <label class="flex items-center gap-1">
        <span>{$t('print.page')}</span>
        <select bind:value={pageSize} class="bg-slate-700 rounded px-2 py-1">
          {#each PRINT_PAGE_OPTIONS as p (p.id)}
            <option value={p.id}>{p.id === 'letter' ? $t('print.letter') : p.label}</option>
          {/each}
        </select>
      </label>

      <label class="flex items-center gap-1">
        <span>{$t('print.orientation')}</span>
        <select bind:value={orientation} class="bg-slate-700 rounded px-2 py-1">
          <option value="landscape">{$t('print.landscape')}</option>
          <option value="portrait">{$t('print.portrait')}</option>
        </select>
      </label>

      <label class="flex items-center gap-1">
        <span>{$t('print.scale')}</span>
        <select bind:value={scale} class="bg-slate-700 rounded px-2 py-1">
          <option value="fit">{$t('print.fit')}</option>
          {#each PRINT_SCALES as denominator}
            <option value={denominator}>1:{denominator}</option>
          {/each}
        </select>
      </label>

      {#if ($currentProject?.floors.length ?? 0) > 1}
        <label class="flex items-center gap-1">
          <span>{$t('print.floors')}</span>
          <select bind:value={floorSelection} class="bg-slate-700 rounded px-2 py-1">
            <option value="active">{$t('print.floorsActive')}</option>
            <option value="all">{$t('print.floorsAll')}</option>
            {#each $currentProject!.floors as fl (fl.id)}
              <option value={fl.id}>{fl.name}</option>
            {/each}
          </select>
        </label>
      {/if}

      <label class="flex items-center gap-1">
        <span>{$t('print.template')}</span>
        <select bind:value={template} class="bg-slate-700 rounded px-2 py-1">
          <option value="standard">{$t('print.templateStandard')}</option>
          <option value="professional">{$t('print.templateProfessional')}</option>
        </select>
      </label>

      {#if template === 'professional'}
        <label class="flex items-center gap-1">
          <span>{$t('print.view')}</span>
          <select bind:value={viewMode} class="bg-slate-700 rounded px-2 py-1">
            {#each VIEW_OPTIONS as v (v.id)}
              <option value={v.id}>{$t(v.key)}</option>
            {/each}
          </select>
        </label>
        <button type="button" onclick={() => showTitleBlockFields = !showTitleBlockFields} class="bg-slate-700 hover:bg-slate-600 px-2.5 py-1 rounded font-medium">
          {$t('print.titleBlockToggle')}
        </button>
      {/if}

      <button class="bg-blue-600 hover:bg-blue-500 disabled:opacity-40 px-3 py-1 rounded font-semibold" disabled={!layout?.fits || rendering} onclick={downloadPDF}>{$t('print.download')}</button>

      {#if template === 'professional'}
        <button type="button" class="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 px-3 py-1 rounded font-semibold" disabled={rendering || !$currentProject} onclick={downloadPackPDF}>{$t('print.downloadPack')}</button>
      {/if}

      {#if ($currentProject?.floors.length ?? 0) > 1}
        <button type="button" class="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 px-3 py-1 rounded font-semibold" disabled={rendering || !$currentProject} onclick={downloadAllFloorsPDF}>{$t('print.downloadAllFloors')}</button>
      {/if}

      <button class="bg-slate-600 hover:bg-slate-500 disabled:opacity-40 px-3 py-1 rounded" disabled={!layout?.fits || rendering} onclick={() => window.print()}>{$t('print.print')}</button>
      <button class="ml-auto px-3 py-1 hover:text-slate-200" onclick={() => open = false}>{$t('print.close')}</button>

      {#if template === 'professional' && showTitleBlockFields}
        <div class="w-full pt-2 border-t border-slate-700 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 items-end">
          <label class="block min-w-0">
            <span class="block text-[10px] text-slate-300">{$t('print.metaProject')}</span>
            <input type="text" bind:value={projectTitle} class="mt-0.5 w-full min-w-0 bg-slate-700 rounded px-2 py-1 text-white" />
          </label>
          <label class="block min-w-0">
            <span class="block text-[10px] text-slate-300">{$t('print.metaSubtitle')}</span>
            <input type="text" bind:value={subtitle} class="mt-0.5 w-full min-w-0 bg-slate-700 rounded px-2 py-1 text-white" />
          </label>
          <label class="block min-w-0">
            <span class="block text-[10px] text-slate-300">{$t('print.metaClient')}</span>
            <input type="text" bind:value={client} class="mt-0.5 w-full min-w-0 bg-slate-700 rounded px-2 py-1 text-white" />
          </label>
          <label class="block min-w-0">
            <span class="block text-[10px] text-slate-300">{$t('print.metaArchitect')}</span>
            <input type="text" bind:value={architect} class="mt-0.5 w-full min-w-0 bg-slate-700 rounded px-2 py-1 text-white" />
          </label>
          <label class="block min-w-0">
            <span class="block text-[10px] text-slate-300">{$t('print.metaSheetNo')}</span>
            <input type="text" bind:value={sheetNumber} class="mt-0.5 w-full min-w-0 bg-slate-700 rounded px-2 py-1 text-white" />
          </label>
          <label class="block min-w-0">
            <span class="block text-[10px] text-slate-300">{$t('print.metaRevision')}</span>
            <input type="text" bind:value={revision} class="mt-0.5 w-full min-w-0 bg-slate-700 rounded px-2 py-1 text-white" />
          </label>
          <div class="flex flex-col gap-1 text-[10px] text-slate-200 pb-0.5">
            <label class="flex items-center gap-1"><input type="checkbox" bind:checked={showGrid} />{$t('print.metaGrid')}</label>
            <label class="flex items-center gap-1"><input type="checkbox" bind:checked={includeSchedule} />{$t('print.metaSchedule')}</label>
          </div>
        </div>
      {/if}

      <div class="w-full flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
        <p>{$t('print.help')}</p>
        {#if layout}
          <span class="font-mono bg-slate-700/80 px-2 py-0.5 rounded tabular-nums">
            {pageSize.toUpperCase()} · {Math.round(layout.pageWidth)}×{Math.round(layout.pageHeight)} mm · {options.scale === 'fit' ? $t('print.fit') : layout.scaleLabel}
          </span>
        {/if}
      </div>

      {#if error}<p role="alert" class="w-full text-amber-200">{error}</p>
      {:else if !rendering && !layout}<p role="status" class="w-full text-amber-200">{$t(hidden ? 'print.hidden' : 'print.empty')}</p>
      {:else if layout && !layout.fits}<p role="alert" class="w-full text-amber-200">{$t('print.overflow')}</p>{/if}
    </div>

    <div class="print-page bg-white mx-auto my-6 shadow-xl" style:width={layout ? `${Math.min(layout.pageWidth, 320)}mm` : '279.4mm'} style:max-width="calc(100vw - 2rem)">
      <canvas bind:this={canvas} class="block w-full h-auto" aria-label={$t('print.canvas')}></canvas>
    </div>
  </dialog>
{/if}
