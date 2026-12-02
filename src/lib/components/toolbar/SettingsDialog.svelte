<script lang="ts">
  import { onDestroy } from 'svelte';
  import { locale, t, type Locale, type TranslationKey } from '$lib/i18n';
  import { modalDialog } from '$lib/utils/modalDialog';
  import { projectSettings } from '$lib/stores/settings';
  import type { ProjectSettings } from '$lib/stores/settings';
  import { currentProject, updateProjectDescription, updateProjectName } from '$lib/stores/project';
  import type { Project } from '$lib/models/types';
  import { themePreference, type ThemePreference } from '$lib/stores/theme';
  import { getGeminiKey, setGeminiKey } from '$lib/stores/aiKeys';
  import OpenAISettings from '$lib/components/ai/OpenAISettings.svelte';
  import FloorElevations from './FloorElevations.svelte';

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
  let activeTab = $state<'project' | 'dimensions' | 'appearance' | 'ai'>('project');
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
</script>

{#if open}
  <dialog use:modalDialog class="modal-overlay fixed inset-0 bg-overlay z-50 flex items-center justify-center" onclick={(e) => { if (e.target === e.currentTarget) close(); }} oncancel={(e) => { e.preventDefault(); close(); }} aria-label={$t('settings.title')}>
    <div class="bg-surface rounded-xl shadow-2xl w-[420px] max-w-[calc(100vw-1rem)] max-h-[80vh] flex flex-col">
      <!-- Header -->
      <div class="flex items-center justify-between px-5 pt-4 pb-2">
        <h2 class="text-lg font-bold text-text-primary">{$t('settings.title')}</h2>
        <button class="text-text-tertiary hover:text-text-secondary text-xl leading-none" onclick={close} aria-label={$t('settings.close')}>✕</button>
      </div>

      <!-- Tabs -->
      <div class="flex shrink-0 overflow-x-auto border-b border-border px-5">
        <button
          class="px-4 py-2 text-sm font-medium transition-colors relative {activeTab === 'project' ? 'text-text-primary' : 'text-text-secondary hover:text-text-primary'}"
          onclick={() => activeTab = 'project'}
        >
          {$t('settings.tabProject')}
          {#if activeTab === 'project'}<div class="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-strong rounded-t"></div>{/if}
        </button>
        <button
          class="px-4 py-2 text-sm font-medium transition-colors relative {activeTab === 'dimensions' ? 'text-text-primary' : 'text-text-secondary hover:text-text-primary'}"
          onclick={() => activeTab = 'dimensions'}
        >
          {$t('settings.tabDimensions')}
          {#if activeTab === 'dimensions'}<div class="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-strong rounded-t"></div>{/if}
        </button>
        <button
          class="px-4 py-2 text-sm font-medium transition-colors relative {activeTab === 'appearance' ? 'text-text-primary' : 'text-text-secondary hover:text-text-primary'}"
          onclick={() => activeTab = 'appearance'}
        >
          {$t('settings.tabAppearance')}
          {#if activeTab === 'appearance'}<div class="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-strong rounded-t"></div>{/if}
        </button>
        <button
          class="px-4 py-2 text-sm font-medium transition-colors relative {activeTab === 'ai' ? 'text-text-primary' : 'text-text-secondary hover:text-text-primary'}"
          onclick={() => activeTab = 'ai'}
        >
          {$t('settings.tabAi')}
          {#if activeTab === 'ai'}<div class="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-strong rounded-t"></div>{/if}
        </button>
      </div>

      <!-- Content -->
      <div class="p-5 overflow-y-auto">
        {#if activeTab === 'project'}
          <div class="space-y-4">
            <label class="block">
              <span class="text-sm font-medium text-text-primary">{$t('settings.projectName')}</span>
              <input
                type="text"
                value={projectName}
                oninput={onNameChange}
                class="mt-1 w-full px-3 py-2 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-border-strong outline-none bg-input"
                placeholder={$t('settings.projectNamePlaceholder')}
              />
            </label>
            <label class="block">
              <span class="text-sm font-medium text-text-primary">{$t('settings.description')}</span>
              <textarea
                value={projectDescription}
                oninput={onDescriptionChange}
                rows="3"
                class="mt-1 w-full px-3 py-2 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-border-strong outline-none resize-none bg-input"
                placeholder={$t('settings.descriptionPlaceholder')}
              ></textarea>
            </label>
            <FloorElevations />
          </div>

        {:else if activeTab === 'dimensions'}
          <!-- Snapping controls -->
          <div class="bg-surface-muted rounded-xl divide-y divide-border mb-5">
            <label class="flex items-center justify-between px-4 py-3.5 cursor-pointer">
              <span class="text-sm text-text-primary" title={$t('settings.wallSnapHelp')}>{$t('settings.wallSnap')}</span>
              <input
                type="checkbox"
                checked={settings.snapToWalls}
                onchange={(e) => updateSetting('snapToWalls', (e.target as HTMLInputElement).checked)}
                class="w-10 h-5 rounded-full appearance-none cursor-pointer bg-border checked:bg-primary-strong relative transition-colors
                  before:content-[''] before:absolute before:w-4 before:h-4 before:rounded-full before:bg-white before:top-0.5 before:left-0.5 before:transition-transform checked:before:translate-x-5"
              />
            </label>
          </div>

          <!-- Metrics Unit Toggle -->
          <div class="flex items-center justify-between mb-5">
            <span class="text-sm font-medium text-text-primary">{$t('settings.metricsUnit')}</span>
            <div class="flex rounded-lg border border-border overflow-hidden">
              <button
                class="px-3 py-1.5 text-sm font-medium transition-colors {settings.units === 'metric' ? 'bg-primary-strong text-on-primary' : 'bg-surface text-text-secondary hover:bg-surface-muted'}"
                onclick={() => updateSetting('units', 'metric')}
              >{$t('settings.metric')}</button>
              <button
                class="px-3 py-1.5 text-sm font-medium transition-colors {settings.units === 'imperial' ? 'bg-primary-strong text-on-primary' : 'bg-surface text-text-secondary hover:bg-surface-muted'}"
                onclick={() => updateSetting('units', 'imperial')}
              >{$t('settings.imperial')}</button>
            </div>
          </div>

          <!-- Wall measurement mode (centerline vs edge-to-edge clear span) -->
          <div class="flex items-center justify-between mb-5">
            <span class="text-sm font-medium text-text-primary" title={$t('settings.measureWallsTooltip')}>{$t('settings.measureWalls')}</span>
            <div class="flex rounded-lg border border-border overflow-hidden">
              <button
                class="px-3 py-1.5 text-sm font-medium transition-colors {settings.wallMeasureMode !== 'edge' ? 'bg-primary-strong text-on-primary' : 'bg-surface text-text-secondary hover:bg-surface-muted'}"
                onclick={() => updateSetting('wallMeasureMode', 'centerline')}
              >{$t('settings.centerline')}</button>
              <button
                class="px-3 py-1.5 text-sm font-medium transition-colors {settings.wallMeasureMode === 'edge' ? 'bg-primary-strong text-on-primary' : 'bg-surface text-text-secondary hover:bg-surface-muted'}"
                onclick={() => updateSetting('wallMeasureMode', 'edge')}
              >{$t('settings.edgeToEdge')}</button>
            </div>
          </div>

          <!-- Toggle options -->
          <div class="bg-surface-muted rounded-xl divide-y divide-border">
            <label class="flex items-center justify-between px-4 py-3.5 cursor-pointer">
              <span class="text-sm text-text-primary">{$t('settings.tabDimensions')}</span>
              <input
                type="checkbox"
                checked={settings.showDimensions}
                onchange={(e) => updateSetting('showDimensions', (e.target as HTMLInputElement).checked)}
                class="w-10 h-5 rounded-full appearance-none cursor-pointer bg-border checked:bg-primary-strong relative transition-colors
                  before:content-[''] before:absolute before:w-4 before:h-4 before:rounded-full before:bg-white before:top-0.5 before:left-0.5 before:transition-transform checked:before:translate-x-5"
              />
            </label>
            <label class="flex items-center justify-between px-4 py-3.5 cursor-pointer">
              <span class="text-sm text-text-primary">{$t('settings.externalDimensions')}</span>
              <input
                type="checkbox"
                checked={settings.showExternalDimensions}
                onchange={(e) => updateSetting('showExternalDimensions', (e.target as HTMLInputElement).checked)}
                class="w-10 h-5 rounded-full appearance-none cursor-pointer bg-border checked:bg-primary-strong relative transition-colors
                  before:content-[''] before:absolute before:w-4 before:h-4 before:rounded-full before:bg-white before:top-0.5 before:left-0.5 before:transition-transform checked:before:translate-x-5"
              />
            </label>
            <label class="flex items-center justify-between px-4 py-3.5 cursor-pointer">
              <span class="text-sm text-text-primary">{$t('settings.internalDimensions')}</span>
              <input
                type="checkbox"
                checked={settings.showInternalDimensions}
                onchange={(e) => updateSetting('showInternalDimensions', (e.target as HTMLInputElement).checked)}
                class="w-10 h-5 rounded-full appearance-none cursor-pointer bg-border checked:bg-primary-strong relative transition-colors
                  before:content-[''] before:absolute before:w-4 before:h-4 before:rounded-full before:bg-white before:top-0.5 before:left-0.5 before:transition-transform checked:before:translate-x-5"
              />
            </label>
            <label class="flex items-center justify-between px-4 py-3.5 cursor-pointer">
              <span class="text-sm text-text-primary">{$t('settings.extensionLines')}</span>
              <input
                type="checkbox"
                checked={settings.showExtensionLines}
                onchange={(e) => updateSetting('showExtensionLines', (e.target as HTMLInputElement).checked)}
                class="w-10 h-5 rounded-full appearance-none cursor-pointer bg-border checked:bg-primary-strong relative transition-colors
                  before:content-[''] before:absolute before:w-4 before:h-4 before:rounded-full before:bg-white before:top-0.5 before:left-0.5 before:transition-transform checked:before:translate-x-5"
              />
            </label>
            <label class="flex items-center justify-between px-4 py-3.5 cursor-pointer">
              <span class="text-sm text-text-primary">{$t('settings.objectDistance')}</span>
              <input
                type="checkbox"
                checked={settings.showObjectDistance}
                onchange={(e) => updateSetting('showObjectDistance', (e.target as HTMLInputElement).checked)}
                class="w-10 h-5 rounded-full appearance-none cursor-pointer bg-border checked:bg-primary-strong relative transition-colors
                  before:content-[''] before:absolute before:w-4 before:h-4 before:rounded-full before:bg-white before:top-0.5 before:left-0.5 before:transition-transform checked:before:translate-x-5"
              />
            </label>
            <div class="flex items-center justify-between px-4 py-3.5">
              <span class="text-sm text-text-primary">{$t('settings.lineColor')}</span>
              <div class="flex items-center gap-2">
                <button
                  class="w-8 h-8 rounded border-2 transition-colors {settings.dimensionLineColor === '#ffffff' ? 'border-border-strong' : 'border-border'}"
                  style="background-color: #ffffff"
                  onclick={() => updateSetting('dimensionLineColor', '#ffffff')}
                  aria-label={$t('settings.whiteLineColor')}
                ></button>
                <span class="text-text-tertiary">|</span>
                <button
                  class="w-8 h-8 rounded border-2 transition-colors {settings.dimensionLineColor === '#1e293b' ? 'border-border-strong' : 'border-border'}"
                  style="background-color: #1e293b"
                  onclick={() => updateSetting('dimensionLineColor', '#1e293b')}
                  aria-label={$t('settings.darkLineColor')}
                ></button>
              </div>
            </div>
          </div>
        {:else if activeTab === 'appearance'}
          <label class="block mb-4 text-sm font-medium text-text-primary">
            {$t('settings.language')}
            <select value={$locale} onchange={(e) => locale.set(e.currentTarget.value as Locale)} class="mt-2 block w-full rounded-lg border border-border p-2 bg-input">
              <option value="en" lang="en">English</option>
              <option value="pt" lang="pt">Português</option>
            </select>
          </label>
          <div class="space-y-4">
            <div>
              <span class="text-sm font-medium text-text-primary block mb-3">{$t('settings.theme')}</span>
              <div class="flex gap-3">
                {#each [['light', '☀️', $t('settings.themeLight')], ['dark', '🌙', $t('settings.themeDark')], ['system', '💻', $t('settings.themeSystem')]] as [value, icon, label]}
                  <button
                    class="flex-1 flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all {currentTheme === value ? 'border-primary bg-primary-soft' : 'border-border hover:border-border'}"
                    onclick={() => themePreference.set(value as ThemePreference)}
                  >
                    <span class="text-2xl">{icon}</span>
                    <span class="text-xs font-medium text-text-primary">{label}</span>
                  </button>
                {/each}
              </div>
            </div>
          </div>
        {:else if activeTab === 'ai'}
          <div class="space-y-4">
            <div>
              <span class="text-sm font-medium text-text-primary block mb-1">{$t('settings.geminiApiKey')}</span>
              <p class="text-xs text-text-secondary mb-3">{$t('settings.geminiApiKeyDesc')}</p>
              <div class="flex gap-2">
                <div class="relative flex-1">
                  <input
                    type={geminiKeyVisible ? 'text' : 'password'}
                    value={geminiKey}
                    oninput={(e) => { geminiKey = (e.target as HTMLInputElement).value; geminiKeyError = null; }}
                    class="w-full px-3 py-2 pr-10 border border-border rounded-lg text-sm font-mono focus:ring-2 focus:ring-primary/30 focus:border-border-strong outline-none bg-input"
                    placeholder="AIza..."
                  />
                  <button
                    class="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-secondary text-sm"
                    onclick={() => geminiKeyVisible = !geminiKeyVisible}
                    aria-label={geminiKeyVisible ? $t('settings.hideKey') : $t('settings.showKey')}
                  >
                    {geminiKeyVisible ? '🙈' : '👁️'}
                  </button>
                </div>
              </div>
              <div class="flex gap-2 mt-3">
                <button
                  class="px-4 py-2 text-sm font-medium bg-primary-strong text-on-primary rounded-lg hover:bg-primary-strong-hover transition-colors"
                  onclick={saveGeminiKey}
                >
                  {geminiKeySaved ? $t('settings.saved') : $t('settings.saveKey')}
                </button>
                {#if geminiKey}
                  <button
                    class="px-4 py-2 text-sm font-medium text-error border border-error/30 rounded-lg hover:bg-error/10 transition-colors"
                    onclick={clearGeminiKey}
                  >
                    {$t('settings.remove')}
                  </button>
                {/if}
              </div>
              {#if geminiKeyError}<p role="alert" class="mt-2 text-xs text-error">{$t(geminiKeyError)}</p>{/if}
            </div>
            <div class="border-t border-border pt-4">
              <span class="text-sm font-medium text-text-primary block mb-2">{$t('settings.howToGetGeminiKey')}</span>
              <ol class="text-xs text-text-secondary space-y-1 list-decimal list-inside">
                <li>{$t('settings.goTo')} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" class="text-link hover:underline">{$t('settings.goToGoogleAiStudio')}</a></li>
                <li>{$t('settings.createApiKeyStep')}</li>
                <li>{$t('settings.copyPasteAbove')}</li>
              </ol>
            </div>

            <OpenAISettings />
          </div>
        {/if}
      </div>
    </div>
  </dialog>
{/if}
