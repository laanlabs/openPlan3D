<script lang="ts">
  import { tick } from 'svelte';
  import { locale, t, type TranslationKey } from '$lib/i18n';
  import { modalDialog } from '$lib/utils/modalDialog';
  import { currentProject } from '$lib/stores/project';
  import { presentationDialogOpen } from '$lib/stores/presentationPlan';
  import { hasGeminiKey, hasOpenAIKey, openAISettings } from '$lib/stores/aiKeys';
  import { AI_MODELS, GeminiApiError, runGeminiRender } from '$lib/utils/viewer3d/aiRender';
  import { aiRenderMessage } from '$lib/i18n/aiRenderMessages';
  import { generateOpenAIRenderImage } from '$lib/utils/openaiClient';
  import {
    buildPresentationAiPrompt,
    type AiPlanStyleId,
    type PresentationOptions,
    type PresentationScale,
    type PresentationThemeId,
  } from '$lib/utils/presentationStyles';
  import {
    exportPresentationPdf,
    exportPresentationPng,
    renderPresentationArtwork,
    renderPresentationSheet,
  } from '$lib/utils/presentationPlanRenderer';
  import { exportPresentationAllFloorsPdf, type FloorSelection } from '$lib/utils/multiFloorLayout';

  let canvas = $state<HTMLCanvasElement>();
  let theme = $state<PresentationThemeId>('watercolor');
  let paperSize = $state<'a4' | 'a3' | 'a2' | 'a1' | 'a0'>('a3');
  let orientation = $state<'landscape' | 'portrait'>('landscape');
  let scale = $state<PresentationScale>('auto');
  let floorSelection = $state<FloorSelection>('active');
  let title = $state('');
  let subtitle = $state('');
  let coordinates = $state('');
  let sheetTitle = $state('');
  let showShadows = $state(true);
  let showDimensions = $state(true);
  let showFurniture = $state(true);
  let showCompass = $state(true);
  let showTitleBlock = $state(true);

  let aiStyle = $state<AiPlanStyleId>('watercolor-site');
  let aiModel = $state(AI_MODELS[0].id);
  let aiExtra = $state('');
  let aiProvider = $state<'gemini' | 'openai'>('gemini');
  let aiRendering = $state(false);
  let aiError = $state('');
  let aiErrorStatus = $state<number | null>(null);
  let aiErrorDetail = $state<string | null>(null);
  let aiImage = $state.raw<HTMLImageElement | null>(null);
  let viewMode = $state<'vector' | 'ai'>('vector');
  let aiController: AbortController | null = null;

  let geminiReady = $derived($presentationDialogOpen && hasGeminiKey());
  let openAIReady = $derived($presentationDialogOpen && (hasOpenAIKey() || !!$openAISettings.baseUrl));

  $effect(() => {
    if ($presentationDialogOpen && $currentProject) {
      if (!title) title = $currentProject.name;
      if (!sheetTitle) sheetTitle = $t('presentation.defaultSheetTitle');
      if ($currentProject.floors.length > 1 && floorSelection === 'active') floorSelection = 'all';
      if (hasGeminiKey()) aiProvider = 'gemini';
      else if (hasOpenAIKey() || $openAISettings.baseUrl) aiProvider = 'openai';
    }
  });

  const options = $derived<PresentationOptions>({
    theme,
    paperSize,
    orientation,
    scale,
    floorSelection,
    title,
    subtitle,
    coordinates,
    sheetTitle,
    showShadows,
    showDimensions,
    showFurniture,
    showCompass,
    showTitleBlock,
  });

  $effect(() => {
    const project = $currentProject;
    const opts = options;
    const lang = $locale;
    const img = viewMode === 'ai' ? aiImage : null;
    if (!$presentationDialogOpen || !project) return;
    let cancelled = false;
    void tick().then(() => {
      if (cancelled || !canvas) return;
      renderPresentationSheet(canvas, project, opts, lang, img);
    });
    return () => { cancelled = true; };
  });

  function close() {
    aiController?.abort();
    aiController = null;
    aiRendering = false;
    presentationDialogOpen.set(false);
  }

  function loadImage(dataUrl: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode generated AI image.'));
      img.src = dataUrl;
    });
  }

  async function generateAiRender() {
    if (!$currentProject || aiRendering) return;
    aiError = '';
    aiErrorStatus = null;
    aiErrorDetail = null;
    aiRendering = true;
    const controller = new AbortController();
    aiController = controller;
    try {
      const refCanvas = document.createElement('canvas');
      renderPresentationArtwork(refCanvas, $currentProject, { ...options, showTitleBlock: false, showCompass: false }, $locale, 1536, 1024);
      const captureFn = () => refCanvas.toDataURL('image/png');
      const prompt = buildPresentationAiPrompt(aiStyle, aiExtra);
      let dataUrl: string;
      if (aiProvider === 'openai') {
        const b64 = captureFn().split(',')[1];
        dataUrl = await generateOpenAIRenderImage($openAISettings, b64, prompt, fetch, controller.signal);
      } else {
        dataUrl = await runGeminiRender(controller.signal, aiModel, captureFn, () => prompt);
      }
      aiImage = await loadImage(dataUrl);
      viewMode = 'ai';
    } catch (error) {
      if (error instanceof GeminiApiError) {
        aiError = error.message;
        aiErrorStatus = error.status;
        aiErrorDetail = error.detail;
      } else {
        aiError = error instanceof Error ? error.message : 'AI render failed.';
        aiErrorStatus = null;
        aiErrorDetail = null;
      }
    } finally {
      if (aiController === controller) aiController = null;
      aiRendering = false;
    }
  }

  const THEME_CARDS: Array<{ id: PresentationThemeId; labelKey: TranslationKey; swatch: string }> = [
    { id: 'watercolor', labelKey: 'presentation.themeWatercolor', swatch: 'from-[#f4ead8] via-[#d6e6c7] to-[#8d6752]' },
    { id: 'modern-color', labelKey: 'presentation.themeModern', swatch: 'from-[#f1f5f9] via-[#dcfce7] to-[#1e293b]' },
    { id: 'blueprint', labelKey: 'presentation.themeBlueprint', swatch: 'from-[#133566] via-[#1d4ed8] to-[#dbeafe]' },
    { id: 'nordic-pastel', labelKey: 'presentation.themeNordic', swatch: 'from-[#efeae1] via-[#d7e2d0] to-[#5c5852]' },
  ];

  const AI_STYLE_OPTIONS: Array<{ id: AiPlanStyleId; labelKey: TranslationKey }> = [
    { id: 'watercolor-site', labelKey: 'presentation.aiWatercolor' },
    { id: 'photoreal-topdown', labelKey: 'presentation.aiPhotoreal' },
    { id: 'marker-sketch', labelKey: 'presentation.aiMarker' },
    { id: 'scale-model', labelKey: 'presentation.aiModel' },
  ];
</script>

{#if $presentationDialogOpen}
  <dialog
    use:modalDialog
    class="modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 whitespace-normal text-left"
    aria-label={$t('presentation.title')}
    onclick={(e) => { if (e.target === e.currentTarget) close(); }}
    oncancel={(e) => { e.preventDefault(); close(); }}
  >
    <div class="bg-white rounded-xl shadow-2xl w-[1240px] max-w-[calc(100vw-2rem)] h-[90vh] flex flex-col overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-gray-200 bg-slate-900 text-white">
        <h2 class="text-sm font-semibold">{$t('presentation.title')}</h2>
        <div class="flex items-center gap-2">
          {#if aiImage}
            <div class="flex bg-white/10 rounded-lg p-0.5 text-xs">
              <button type="button" onclick={() => viewMode = 'vector'} class="px-2.5 py-1 rounded-md {viewMode === 'vector' ? 'bg-white text-slate-900 font-semibold' : 'text-white/80'}">{$t('presentation.viewVector')}</button>
              <button type="button" onclick={() => viewMode = 'ai'} class="px-2.5 py-1 rounded-md {viewMode === 'ai' ? 'bg-white text-slate-900 font-semibold' : 'text-white/80'}">{$t('presentation.viewAi')}</button>
            </div>
          {/if}
          <button type="button" onclick={() => canvas && exportPresentationPng(canvas, title || $currentProject?.name || 'floorplan')} class="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium">{$t('presentation.downloadPng')}</button>
          <button type="button" onclick={() => canvas && exportPresentationPdf(canvas, { paperSize, orientation }, title || $currentProject?.name || 'floorplan')} class="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold">{$t('presentation.downloadPdf')}</button>
          {#if ($currentProject?.floors.length ?? 0) > 1}
            <button type="button" onclick={() => $currentProject && exportPresentationAllFloorsPdf(renderPresentationSheet, $currentProject, options, $locale)} class="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold">{$t('presentation.downloadAllFloorsPdf')}</button>
          {/if}
          <button type="button" onclick={close} aria-label={$t('presentation.close')} class="px-2 py-0.5 text-white/70 hover:text-white text-xl leading-none">&times;</button>
        </div>
      </div>

      <div class="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        <aside class="w-full md:w-72 shrink-0 overflow-y-auto overflow-x-hidden border-b md:border-b-0 md:border-r border-gray-200 p-3.5 space-y-4 text-xs bg-gray-50">
          <div>
            <p class="font-semibold text-gray-800 mb-1.5">{$t('presentation.themeLabel')}</p>
            <div class="grid grid-cols-2 gap-1.5">
              {#each THEME_CARDS as card}
                <button
                  type="button"
                  onclick={() => { theme = card.id; viewMode = 'vector'; }}
                  class="p-1.5 rounded-lg border text-left transition-colors {theme === card.id ? 'border-blue-600 bg-blue-50' : 'border-gray-200 bg-white hover:bg-gray-50'}"
                >
                  <span class="block h-5 rounded mb-1 bg-gradient-to-r {card.swatch}"></span>
                  <span class="text-[11px] font-medium text-gray-800 block truncate">{$t(card.labelKey)}</span>
                </button>
              {/each}
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('presentation.paperSize')}</span>
              <select bind:value={paperSize} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white">
                <option value="a4">A4</option>
                <option value="a3">A3</option>
                <option value="a2">A2</option>
                <option value="a1">A1</option>
                <option value="a0">A0</option>
              </select>
            </label>
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('presentation.orientation')}</span>
              <select bind:value={orientation} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white">
                <option value="landscape">{$t('presentation.landscape')}</option>
                <option value="portrait">{$t('presentation.portrait')}</option>
              </select>
            </label>
            <label class="block min-w-0 col-span-2">
              <span class="block text-[11px] text-gray-500">{$t('presentation.scale')}</span>
              <select bind:value={scale} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white">
                <option value="auto">{$t('presentation.scaleAuto')}</option>
                {#each [50, 100, 200, 250] as s}
                  <option value={s}>1:{s}</option>
                {/each}
              </select>
            </label>
            {#if ($currentProject?.floors.length ?? 0) > 1}
              <label class="block min-w-0 col-span-2">
                <span class="block text-[11px] text-gray-500">{$t('presentation.floors')}</span>
                <select bind:value={floorSelection} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white">
                  <option value="all">{$t('presentation.floorsAll')}</option>
                  <option value="active">{$t('presentation.floorsActive')}</option>
                  {#each $currentProject!.floors as fl (fl.id)}
                    <option value={fl.id}>{fl.name}</option>
                  {/each}
                </select>
              </label>
            {/if}
          </div>

          <div class="grid grid-cols-2 gap-1.5 text-[11px] text-gray-700">
            <label class="flex items-center gap-1.5"><input type="checkbox" bind:checked={showShadows} />{$t('presentation.shadows')}</label>
            <label class="flex items-center gap-1.5"><input type="checkbox" bind:checked={showDimensions} />{$t('presentation.dimensions')}</label>
            <label class="flex items-center gap-1.5"><input type="checkbox" bind:checked={showFurniture} />{$t('presentation.furniture')}</label>
            <label class="flex items-center gap-1.5"><input type="checkbox" bind:checked={showCompass} />{$t('presentation.compass')}</label>
            <label class="flex items-center gap-1.5 col-span-2"><input type="checkbox" bind:checked={showTitleBlock} />{$t('presentation.titleBlock')}</label>
          </div>

          <div class="space-y-2 border-t border-gray-200 pt-3">
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('presentation.projectTitle')}</span>
              <input type="text" bind:value={title} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white" />
            </label>
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('presentation.subtitle')}</span>
              <input type="text" bind:value={subtitle} placeholder="Calle / Ciudad" class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white" />
            </label>
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('presentation.coordinates')}</span>
              <input type="text" bind:value={coordinates} placeholder="43.3510, -8.3377" class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white" />
            </label>
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('presentation.sheetTitle')}</span>
              <input type="text" bind:value={sheetTitle} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white" />
            </label>
          </div>

          <div class="space-y-2 border-t border-gray-200 pt-3">
            <p class="font-semibold text-gray-800">{$t('presentation.aiHeading')}</p>
            <label class="block min-w-0">
              <span class="block text-[11px] text-gray-500">{$t('presentation.aiStyle')}</span>
              <select bind:value={aiStyle} class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white">
                {#each AI_STYLE_OPTIONS as opt}
                  <option value={opt.id}>{$t(opt.labelKey)}</option>
                {/each}
              </select>
            </label>
            {#if geminiReady || openAIReady}
              {#if geminiReady && openAIReady}
                <select bind:value={aiProvider} class="w-full px-2 py-1 border border-gray-300 rounded bg-white">
                  <option value="gemini">Gemini</option>
                  <option value="openai">OpenAI / Custom</option>
                </select>
              {/if}
              {#if aiProvider === 'gemini'}
                <select bind:value={aiModel} class="w-full px-2 py-1 border border-gray-300 rounded bg-white">
                  {#each AI_MODELS as m}
                    <option value={m.id}>{m.name}</option>
                  {/each}
                </select>
              {/if}
              <input type="text" bind:value={aiExtra} placeholder={$t('presentation.aiExtra')} class="w-full px-2 py-1 border border-gray-300 rounded bg-white" />
              <div class="flex gap-1.5">
                <button
                  type="button"
                  disabled={aiRendering}
                  onclick={() => void generateAiRender()}
                  class="flex-1 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white font-semibold disabled:opacity-50"
                >{aiRendering ? $t('presentation.aiGenerating') : $t('presentation.aiGenerate')}</button>
                {#if aiRendering}
                  <button type="button" onclick={() => aiController?.abort()} class="px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white text-gray-700">{$t('presentation.aiCancel')}</button>
                {/if}
              </div>
            {:else}
              <p class="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">{$t('presentation.aiNeedKey')}</p>
            {/if}
            {#if aiError}
              <div role="alert" class="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded p-2 space-y-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  {#if aiErrorStatus}<span class="rounded bg-red-100 px-1.5 py-0.5 font-mono text-[10px]">HTTP {aiErrorStatus}</span>{/if}
                  <span class="leading-snug">{aiRenderMessage(aiError, $locale)}</span>
                </div>
                {#if aiErrorDetail}
                  <details class="text-[10px] text-red-600">
                    <summary class="cursor-pointer select-none">{$t('viewerAI.technicalDetails')}</summary>
                    <pre class="mt-1 max-h-32 overflow-y-auto whitespace-pre-wrap break-words rounded bg-red-100/60 p-1.5 font-mono select-all">{aiErrorDetail}</pre>
                  </details>
                {/if}
              </div>
            {/if}
          </div>
        </aside>

        <div class="flex-1 min-w-0 min-h-0 overflow-auto bg-slate-200/80 flex items-center justify-center p-4">
          {#if $currentProject}
            <canvas bind:this={canvas} class="max-w-full max-h-full shadow-2xl rounded bg-white" aria-label={$t('presentation.title')}></canvas>
          {:else}
            <p class="text-sm text-gray-500">{$t('presentation.emptyPlan')}</p>
          {/if}
        </div>
      </div>
    </div>
  </dialog>
{/if}
