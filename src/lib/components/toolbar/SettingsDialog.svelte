<script lang="ts">
  import { onDestroy } from 'svelte';
  import { languages, locale, t, type Locale, type TranslationKey } from '$lib/i18n';
  import { modalDialog } from '$lib/utils/modalDialog';
  import { projectSettings } from '$lib/stores/settings';
  import type { ProjectSettings } from '$lib/stores/settings';
  import NorthControls from '$lib/components/sidebar/NorthControls.svelte';
  import { currentProject, updateProjectDescription, updateProjectName } from '$lib/stores/project';
  import type { Project } from '$lib/models/types';
  import { themePreference, type ThemePreference } from '$lib/stores/theme';
  import { getGeminiKey, setGeminiKey } from '$lib/stores/aiKeys';
  import { mcpBridgeState } from '$lib/stores/mcpBridge';
  import { embedUi } from '$lib/embed/session';
  import OpenAISettings from '$lib/components/ai/OpenAISettings.svelte';
  import McpSettings from './McpSettings.svelte';
  import FloorHeights from './FloorHeights.svelte';
  import { viewOnly } from '$lib/stores/viewOnly';

  let { open = $bindable(false) }: { open: boolean } = $props();
  let projectName = $state('');
  let projectDescription = $state('');

  onDestroy(currentProject.subscribe((p) => {
    if (p) {
      projectName = p.name;
      projectDescription = p.description ?? '';
    }
  }));

  function onNameChange(e: Event) {
    projectName = (e.target as HTMLInputElement).value;
    updateProjectName(projectName);
  }

  function onDescriptionChange(e: Event) {
    projectDescription = (e.target as HTMLTextAreaElement).value;
    updateProjectDescription(projectDescription);
  }
  let activeTab = $state<'project' | 'dimensions' | 'appearance' | 'ai' | 'mcp'>('project');
  let contentEl = $state<HTMLDivElement>();
  // A tab starts at its top, even after scrolling another tab or reopening the dialog.
  $effect(() => {
    if (!open || !contentEl) return;
    contentEl.scrollTop = 0;
    contentEl.dataset.activeTab = activeTab;
  });
  let geminiKey = $state('');
  let geminiKeyVisible = $state(false);
  let geminiKeySaved = $state(false);
  let geminiKeyError = $state<TranslationKey | null>(null);

  // Load API keys from localStorage; the editor always mounts this dialog, so blocked storage must not throw.
  if (typeof window !== 'undefined') {
    geminiKey = getGeminiKey() ?? '';
  }

  // Blocked or full storage keeps nothing; say so instead of claiming the key was saved.
  function saveGeminiKey() {
    geminiKeyError = null;
    try { setGeminiKey(geminiKey); } catch { geminiKeyError = 'settings.geminiKeySaveFailed'; return; }
    geminiKeySaved = true;
    setTimeout(() => { geminiKeySaved = false; }, 2000);
  }

  function clearGeminiKey() {
    geminiKeyError = null;
    try { setGeminiKey(''); } catch { geminiKeyError = 'settings.geminiKeyRemoveFailed'; return; }
    geminiKey = '';
    geminiKeySaved = true;
    setTimeout(() => { geminiKeySaved = false; }, 2000);
  }

  // A language's text is fetched on first use. If that fails, the picker goes back to the language shown.
  let languageFailed = $state(false);
  async function chooseLanguage(event: Event) {
    const picker = event.currentTarget as HTMLSelectElement;
    languageFailed = false;
    if (await locale.set(picker.value as Locale)) return;
    if (picker.value !== $locale) { picker.value = $locale; languageFailed = true; }
  }

  let currentTheme = $state<ThemePreference>('system');
  onDestroy(themePreference.subscribe((t) => { currentTheme = t; }));
  let settings = $state<ProjectSettings>({
    units: 'metric',
    showDimensions: true,
    showExternalDimensions: true,
    showInternalDimensions: false,
    showExtensionLines: true,
    showObjectDistance: true,
    dimensionLineColor: '#1e293b',
    wallMeasureMode: 'centerline',
    snapToGrid: true,
    snapToWalls: true,
    gridSize: 25,
  });

  onDestroy(projectSettings.subscribe((s) => { settings = { ...s }; }));

  function updateSetting<K extends keyof ProjectSettings>(key: K, value: ProjectSettings[K]) {
    settings[key] = value;
    projectSettings.set({ ...settings });
  }

  function close() {
    open = false;
  }

  // The switches of the Dimensions tab: the setting, its name and the line that says what it shows.
  const dimensionSwitches = [
    ['showDimensions', 'settings.tabDimensions', 'settings.dimensionsHelp'],
    ['showExternalDimensions', 'settings.externalDimensions', 'settings.externalDimensionsHelp'],
    ['showInternalDimensions', 'settings.internalDimensions', 'settings.internalDimensionsHelp'],
    ['showExtensionLines', 'settings.extensionLines', 'settings.extensionLinesHelp'],
    ['showObjectDistance', 'settings.objectDistance', 'settings.objectDistanceHelp'],
  ] as const satisfies readonly (readonly [keyof ProjectSettings, TranslationKey, TranslationKey])[];
  // Every setting has one line saying what it is for: beside the control, never inside its label.
  const help = 'mt-1 text-xs text-gray-500 dark:text-gray-400';
</script>

{#if open}
  <dialog use:modalDialog class="modal-overlay fixed inset-0 bg-black/50 z-50 flex items-center justify-center" onclick={(e) => { if (e.target === e.currentTarget) close(); }} oncancel={(e) => { e.preventDefault(); close(); }} aria-label={$t('settings.title')}>
    <div data-settings-dialog class="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-[900px] max-w-[calc(100vw-1rem)] max-h-[90vh] flex flex-col overflow-hidden">
      <!-- Header -->
      <div class="flex items-center justify-between px-5 pt-4 pb-2">
        <h2 class="text-lg font-bold text-gray-800 dark:text-gray-100">{$t('settings.title')}</h2>
        <button class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 text-xl leading-none" onclick={close} aria-label={$t('settings.close')}>✕</button>
      </div>

      <!-- Tabs -->
      <div class="flex shrink-0 overflow-x-auto border-b border-gray-200 dark:border-gray-700 px-5">
        <button
          class="px-4 py-2 text-sm font-medium transition-colors relative {activeTab === 'project' ? 'text-slate-800 dark:text-slate-200' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'}"
          onclick={() => activeTab = 'project'}
        >
          {$t('settings.tabProject')}
          {#if activeTab === 'project'}<div class="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-700 dark:bg-slate-300 rounded-t"></div>{/if}
        </button>
        <button
          class="px-4 py-2 text-sm font-medium transition-colors relative {activeTab === 'dimensions' ? 'text-slate-800 dark:text-slate-200' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'}"
          onclick={() => activeTab = 'dimensions'}
        >
          {$t('settings.tabDimensions')}
          {#if activeTab === 'dimensions'}<div class="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-700 dark:bg-slate-300 rounded-t"></div>{/if}
        </button>
        <button
          class="px-4 py-2 text-sm font-medium transition-colors relative {activeTab === 'appearance' ? 'text-slate-800 dark:text-slate-200' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'}"
          onclick={() => activeTab = 'appearance'}
        >
          {$t('settings.tabAppearance')}
          {#if activeTab === 'appearance'}<div class="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-700 dark:bg-slate-300 rounded-t"></div>{/if}
        </button>
        <!-- AI images call an outside service: off while embedded (docs/embedding-v1.md). -->
        {#if !$embedUi.active}<button
          class="px-4 py-2 text-sm font-medium transition-colors relative {activeTab === 'ai' ? 'text-slate-800 dark:text-slate-200' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'}"
          onclick={() => activeTab = 'ai'}
        >
          {$t('settings.tabAi')}
          {#if activeTab === 'ai'}<div class="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-700 dark:bg-slate-300 rounded-t"></div>{/if}
        </button>{/if}
        <button
          class="px-4 py-2 text-sm font-medium transition-colors relative {activeTab === 'mcp' ? 'text-slate-800 dark:text-slate-200' : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'}"
          onclick={() => activeTab = 'mcp'}
        >
          {$t('mcpPanel.short')}
          <span class="ml-1.5 inline-block w-1.5 h-1.5 rounded-full align-middle {$mcpBridgeState.connected ? 'bg-emerald-500' : $mcpBridgeState.enabled ? 'bg-amber-400' : 'bg-gray-300'}" aria-hidden="true"></span>
          {#if activeTab === 'mcp'}<div class="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-700 dark:bg-slate-300 rounded-t"></div>{/if}
        </button>
      </div>

      <!-- Content -->
      <div bind:this={contentEl} data-settings-content class="p-5 overflow-y-auto">
        {#if activeTab === 'project'}
          <!-- Look (stores/viewOnly.ts): the name, description, floor heights and north belong to the plan and are read-only. -->
          {#if $viewOnly}<p data-look-note class="mb-3 rounded bg-gray-100 px-2 py-1 text-xs text-gray-600">{$t('lookEdit.readOnly')}</p>{/if}
          <fieldset disabled={$viewOnly} class="m-0 min-w-0 border-0 p-0">
          <div class="space-y-4">
            <div>
              <label class="block">
                <span class="text-sm font-medium text-gray-700 dark:text-gray-300">{$t('settings.projectName')}</span>
                <input
                  type="text"
                  value={projectName}
                  oninput={onNameChange}
                  disabled={$embedUi.nameLocked}
                  aria-describedby="settings-project-name-help"
                  class="mt-1 w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm focus:ring-2 focus:ring-slate-500 focus:border-slate-500 outline-none bg-white dark:bg-gray-700 dark:text-gray-100"
                  placeholder={$t('settings.projectNamePlaceholder')}
                />
              </label>
              <p id="settings-project-name-help" class={help}>{$t('settings.projectNameHelp')}</p>
            </div>
            <div>
              <label class="block">
                <span class="text-sm font-medium text-gray-700 dark:text-gray-300">{$t('settings.description')}</span>
                <textarea
                  value={projectDescription}
                  oninput={onDescriptionChange}
                  rows="3"
                  aria-describedby="settings-description-help"
                  class="mt-1 w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg text-sm focus:ring-2 focus:ring-slate-500 focus:border-slate-500 outline-none resize-none bg-white dark:bg-gray-700 dark:text-gray-100"
                  placeholder={$t('settings.descriptionPlaceholder')}
                ></textarea>
              </label>
              <p id="settings-description-help" class="text-xs text-gray-500 dark:text-gray-400">{$t('settings.descriptionHelp')}</p>
            </div>
            <FloorHeights />
            <section aria-labelledby="settings-north-heading" aria-describedby="settings-north-help" class="pt-3 border-t border-gray-200 dark:border-gray-700">
              <h3 id="settings-north-heading" class="text-sm font-medium text-gray-700 dark:text-gray-300">{$t('north.heading')}</h3>
              <p id="settings-north-help" class="mb-2 text-xs text-gray-500 dark:text-gray-400">{$t('north.purpose')}</p>
              <NorthControls idPrefix="settings-north" />
            </section>
          </div>
          </fieldset>

        {:else if activeTab === 'dimensions'}
          <!-- Snapping controls -->
          <div class="bg-gray-50 dark:bg-gray-700/50 rounded-xl divide-y divide-gray-200 dark:divide-gray-600 mb-5">
            <div class="px-4 py-3.5">
              <label class="flex items-center justify-between gap-3 cursor-pointer">
                <span class="text-sm text-gray-700 dark:text-gray-300">{$t('settings.wallSnap')}</span>
                <input
                  type="checkbox"
                  aria-describedby="settings-wall-snap-help"
                  checked={settings.snapToWalls}
                  onchange={(e) => updateSetting('snapToWalls', (e.target as HTMLInputElement).checked)}
                  class="w-10 h-5 shrink-0 rounded-full appearance-none cursor-pointer bg-gray-300 checked:bg-slate-700 relative transition-colors
                    before:content-[''] before:absolute before:w-4 before:h-4 before:rounded-full before:bg-white before:top-0.5 before:left-0.5 before:transition-transform checked:before:translate-x-5"
                />
              </label>
              <p id="settings-wall-snap-help" class={help}>{$t('settings.wallSnapHelp')}</p>
            </div>
          </div>

          <!-- Metrics Unit Toggle -->
          <div class="mb-5">
            <div class="flex items-center justify-between">
              <span id="settings-units-label" class="text-sm font-medium text-gray-700 dark:text-gray-300">{$t('settings.metricsUnit')}</span>
              <div role="group" aria-labelledby="settings-units-label" aria-describedby="settings-units-help" class="flex rounded-lg border border-gray-300 dark:border-gray-600 overflow-hidden">
                <button
                  class="px-3 py-1.5 text-sm font-medium transition-colors {settings.units === 'metric' ? 'bg-slate-700 text-white' : 'bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-600'}"
                  onclick={() => updateSetting('units', 'metric')}
                >{$t('settings.metric')}</button>
                <button
                  class="px-3 py-1.5 text-sm font-medium transition-colors {settings.units === 'imperial' ? 'bg-slate-700 text-white' : 'bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-600'}"
                  onclick={() => updateSetting('units', 'imperial')}
                >{$t('settings.imperial')}</button>
              </div>
            </div>
            <p id="settings-units-help" class={help}>{$t('settings.metricsUnitHelp')}</p>
          </div>

          <!-- Wall measurement mode (centerline vs edge-to-edge clear span) -->
          <div class="mb-5">
            <div class="flex items-center justify-between">
              <span id="settings-measure-walls-label" class="text-sm font-medium text-gray-700 dark:text-gray-300" title={$t('settings.measureWallsTooltip')}>{$t('settings.measureWalls')}</span>
              <div role="group" aria-labelledby="settings-measure-walls-label" aria-describedby="settings-measure-walls-help" class="flex rounded-lg border border-gray-300 dark:border-gray-600 overflow-hidden">
                <button
                  class="px-3 py-1.5 text-sm font-medium transition-colors {settings.wallMeasureMode !== 'edge' ? 'bg-slate-700 text-white' : 'bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-600'}"
                  onclick={() => updateSetting('wallMeasureMode', 'centerline')}
                >{$t('settings.centerline')}</button>
                <button
                  class="px-3 py-1.5 text-sm font-medium transition-colors {settings.wallMeasureMode === 'edge' ? 'bg-slate-700 text-white' : 'bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-600'}"
                  onclick={() => updateSetting('wallMeasureMode', 'edge')}
                >{$t('settings.edgeToEdge')}</button>
              </div>
            </div>
            <p id="settings-measure-walls-help" class={help}>{$t('settings.measureWallsHelp')}</p>
          </div>

          <!-- Toggle options -->
          <div class="bg-gray-50 dark:bg-gray-700/50 rounded-xl divide-y divide-gray-200 dark:divide-gray-600">
            {#each dimensionSwitches as [key, label, line] (key)}
              <div class="px-4 py-3.5">
                <label class="flex items-center justify-between gap-3 cursor-pointer">
                  <span class="text-sm text-gray-700">{$t(label)}</span>
                  <input
                    type="checkbox"
                    aria-describedby="settings-{key}-help"
                    checked={settings[key]}
                    onchange={(e) => updateSetting(key, e.currentTarget.checked)}
                    class="w-10 h-5 shrink-0 rounded-full appearance-none cursor-pointer bg-gray-300 checked:bg-slate-700 relative transition-colors
                      before:content-[''] before:absolute before:w-4 before:h-4 before:rounded-full before:bg-white before:top-0.5 before:left-0.5 before:transition-transform checked:before:translate-x-5"
                  />
                </label>
                <p id="settings-{key}-help" class={help}>{$t(line)}</p>
              </div>
            {/each}
            <div class="px-4 py-3.5">
              <div class="flex items-center justify-between">
                <span id="settings-line-color-label" class="text-sm text-gray-700">{$t('settings.lineColor')}</span>
                <div role="group" aria-labelledby="settings-line-color-label" aria-describedby="settings-line-color-help" class="flex items-center gap-2">
                  <button
                    class="w-8 h-8 rounded border-2 transition-colors {settings.dimensionLineColor === '#ffffff' ? 'border-slate-600' : 'border-gray-200'}"
                    style="background-color: #ffffff"
                    onclick={() => updateSetting('dimensionLineColor', '#ffffff')}
                    aria-label={$t('settings.whiteLineColor')}
                  ></button>
                  <span class="text-gray-300">|</span>
                  <button
                    class="w-8 h-8 rounded border-2 transition-colors {settings.dimensionLineColor === '#1e293b' ? 'border-slate-600' : 'border-gray-200'}"
                    style="background-color: #1e293b"
                    onclick={() => updateSetting('dimensionLineColor', '#1e293b')}
                    aria-label={$t('settings.darkLineColor')}
                  ></button>
                </div>
              </div>
              <p id="settings-line-color-help" class={help}>{$t('settings.lineColorHelp')}</p>
            </div>
          </div>
        {:else if activeTab === 'appearance'}
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-300">
            {$t('settings.language')}
            <select value={$locale} onchange={chooseLanguage} aria-describedby="settings-language-help" class="mt-2 block w-full rounded-lg border border-gray-300 p-2 bg-white dark:bg-gray-700 dark:border-gray-600">
              {#each languages as language (language.code)}<option value={language.code} lang={language.tag}>{language.name}</option>{/each}
            </select>
          </label>
          <p id="settings-language-help" class="mt-1 mb-4 text-xs text-gray-500 dark:text-gray-400">{$t('settings.languageHelp')}</p>
          {#if languageFailed}<p role="alert" class="-mt-2 mb-4 text-xs text-red-600 dark:text-red-400">{$t('settings.languageFailed')}</p>{/if}
          <div class="space-y-4">
            <div>
              <span id="settings-theme-label" class="text-sm font-medium text-gray-700 dark:text-gray-300 block mb-3">{$t('settings.theme')}</span>
              <div role="group" aria-labelledby="settings-theme-label" aria-describedby="settings-theme-help" class="flex gap-3">
                {#each [['light', '☀️', $t('settings.themeLight')], ['dark', '🌙', $t('settings.themeDark')], ['system', '💻', $t('settings.themeSystem')]] as [value, icon, label]}
                  <button
                    class="flex-1 flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all {currentTheme === value ? 'border-slate-600 bg-slate-50 dark:border-slate-400 dark:bg-slate-700' : 'border-gray-200 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500'}"
                    onclick={() => themePreference.set(value as ThemePreference)}
                  >
                    <span class="text-2xl">{icon}</span>
                    <span class="text-xs font-medium text-gray-700 dark:text-gray-300">{label}</span>
                  </button>
                {/each}
              </div>
              <p id="settings-theme-help" class="mt-2 text-xs text-gray-500 dark:text-gray-400">{$t('settings.themeHelp')}</p>
            </div>
            <!-- Navigation preferences: kept in this browser, not in the project file -->
            <div>
              <span class="text-sm font-medium text-gray-700 dark:text-gray-300 block mb-3">{$t('settings.navigation')}</span>
              <div class="bg-gray-50 dark:bg-gray-700/50 rounded-xl divide-y divide-gray-200 dark:divide-gray-600">
                <div class="px-4 py-3.5">
                  <label class="flex items-center justify-between gap-3 cursor-pointer">
                    <span class="text-sm text-gray-700 dark:text-gray-300">{$t('settings.swapMouseButtons')}</span>
                    <input
                      type="checkbox"
                      aria-describedby="settings-swap-mouse-buttons-help"
                      checked={!!settings.swap3dMouseButtons}
                      onchange={(e) => updateSetting('swap3dMouseButtons', (e.target as HTMLInputElement).checked)}
                      class="w-10 h-5 shrink-0 rounded-full appearance-none cursor-pointer bg-gray-300 checked:bg-slate-700 relative transition-colors
                        before:content-[''] before:absolute before:w-4 before:h-4 before:rounded-full before:bg-white before:top-0.5 before:left-0.5 before:transition-transform checked:before:translate-x-5"
                    />
                  </label>
                  <p id="settings-swap-mouse-buttons-help" class="mt-1 text-xs text-gray-500 dark:text-gray-400">{$t('settings.swapMouseButtonsHelp')}</p>
                </div>
                <div class="px-4 py-3.5">
                  <label class="flex items-center justify-between gap-3 cursor-pointer">
                    <span class="text-sm text-gray-700 dark:text-gray-300">{$t('settings.keepFloorView')}</span>
                    <input
                      type="checkbox"
                      aria-describedby="settings-keep-floor-view-help"
                      checked={!!settings.keepViewOnFloorChange}
                      onchange={(e) => updateSetting('keepViewOnFloorChange', (e.target as HTMLInputElement).checked)}
                      class="w-10 h-5 shrink-0 rounded-full appearance-none cursor-pointer bg-gray-300 checked:bg-slate-700 relative transition-colors
                        before:content-[''] before:absolute before:w-4 before:h-4 before:rounded-full before:bg-white before:top-0.5 before:left-0.5 before:transition-transform checked:before:translate-x-5"
                    />
                  </label>
                  <p id="settings-keep-floor-view-help" class="mt-1 text-xs text-gray-500 dark:text-gray-400">{$t('settings.keepFloorViewHelp')}</p>
                </div>
              </div>
            </div>
          </div>
        {:else if activeTab === 'ai' && !$embedUi.active}
          <div class="grid gap-6 md:grid-cols-2">
            <div class="min-w-0 space-y-4">
              <div>
                <span class="text-sm font-medium text-gray-700 dark:text-gray-300 block mb-1">{$t('settings.geminiApiKey')}</span>
                <p class="text-xs text-gray-500 dark:text-gray-400 mb-3">{$t('settings.geminiApiKeyDesc')}</p>
                <div class="flex gap-2">
                  <div class="relative flex-1">
                    <input
                      type={geminiKeyVisible ? 'text' : 'password'}
                      value={geminiKey}
                      oninput={(e) => { geminiKey = (e.target as HTMLInputElement).value; geminiKeyError = null; }}
                      class="w-full px-3 py-2 pr-10 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-mono focus:ring-2 focus:ring-slate-500 focus:border-slate-500 outline-none bg-white dark:bg-gray-700 dark:text-gray-100"
                      placeholder="AIza..."
                    />
                    <button
                      class="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 text-sm"
                      onclick={() => geminiKeyVisible = !geminiKeyVisible}
                      aria-label={geminiKeyVisible ? $t('settings.hideKey') : $t('settings.showKey')}
                    >
                      {geminiKeyVisible ? '🙈' : '👁️'}
                    </button>
                  </div>
                </div>
                <div class="flex gap-2 mt-3">
                  <button
                    class="px-4 py-2 text-sm font-medium bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-colors"
                    onclick={saveGeminiKey}
                  >
                    {geminiKeySaved ? $t('settings.saved') : $t('settings.saveKey')}
                  </button>
                  {#if geminiKey}
                    <button
                      class="px-4 py-2 text-sm font-medium text-red-600 dark:text-red-400 border border-red-300 dark:border-red-600 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                      onclick={clearGeminiKey}
                    >
                      {$t('settings.remove')}
                    </button>
                  {/if}
                </div>
                {#if geminiKeyError}<p role="alert" class="mt-2 text-xs text-red-600 dark:text-red-400">{$t(geminiKeyError)}</p>{/if}
              </div>
              <div class="border-t border-gray-200 dark:border-gray-700 pt-4">
                <span class="text-sm font-medium text-gray-700 dark:text-gray-300 block mb-2">{$t('settings.howToGetGeminiKey')}</span>
                <ol class="text-xs text-gray-500 dark:text-gray-400 space-y-1 list-decimal list-inside">
                  <li>{$t('settings.goTo')} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" class="text-blue-500 hover:underline">{$t('settings.goToGoogleAiStudio')}</a></li>
                  <li>{$t('settings.createApiKeyStep')}</li>
                  <li>{$t('settings.copyPasteAbove')}</li>
                </ol>
              </div>
            </div>
            <div class="min-w-0">
              <OpenAISettings />
            </div>
          </div>
        {:else if activeTab === 'mcp'}
          <McpSettings />
        {/if}
      </div>
    </div>
  </dialog>
{/if}
