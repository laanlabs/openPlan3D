<script lang="ts">
  import { t } from '$lib/i18n';
  import { templateLabels } from '$lib/i18n/templateLabels';
  import { onDestroy } from 'svelte';
  import { isRoomPlanJson } from '$lib/utils/roomplanValidation';
  import { openProject } from '$lib/services/projectOpening';
  import { isLibraryBackup, LibraryBackupFileError } from '$lib/services/libraryRestore';
  import ImportError from '$lib/components/ImportError.svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { createDefaultProject } from '$lib/stores/project';
  import { houseTemplates } from '$lib/utils/houseTemplates';
  import { modalDialog, reconcileNativeClose } from '$lib/utils/modalDialog';

  const openingLifetime = new AbortController();
  onDestroy(() => openingLifetime.abort());

  /** `onRestoreLibrary` receives the file when Import a Plan was given a library backup. */
  let { onDismiss, onRestoreLibrary, onImportPackage }: { onDismiss: () => void; onRestoreLibrary?: (file?: File) => void; onImportPackage?: () => void } = $props();

  let importError = $state<string | null>(null);
  let showTour = $state(false);
  let tourStep = $state(0);

  const tourSteps = $derived([
    { title: $t('welcome.tourLeftSidebarTitle'), desc: $t('welcome.tourLeftSidebarDesc'), icon: '📦' },
    { title: $t('welcome.tourCanvasTitle'), desc: $t('welcome.tourCanvasDesc'), icon: '✏️' },
    { title: $t('welcome.tourTopBarTitle'), desc: $t('welcome.tourTopBarDesc'), icon: '🔄' },
    { title: $t('welcome.tourStatusBarTitle'), desc: $t('welcome.tourStatusBarDesc'), icon: '⚙️' },
  ]);

  function markSeen() {
    try { localStorage.setItem('hasSeenWelcome', 'true'); } catch {}
    onDismiss();
  }

  async function createProject(create: () => unknown) {
    importError = null;
    try {
      const project = await openProject(create, 'new', openingLifetime.signal);
      if (!project) return;
      markSeen();
      goto(resolve(`/editor?id=${encodeURIComponent(project.id)}`));
    } catch (error) { importError = error instanceof Error ? error.message : $t('welcome.projectFailed'); }
  }

  function startFromScratch() { return createProject(() => createDefaultProject('Untitled Project')); }
  function useHouseTemplate(index: number) { return createProject(houseTemplates[index].create); }

  let showTemplates = $state(false);
  let showImport = $state(false);

  let fileInput: HTMLInputElement;

  async function handleImport() {
    fileInput.click();
  }

  async function onFileSelected(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    importError = null;
    try {
      const project = await openProject(async () => {
        const data = JSON.parse(await file.text());
        // A library backup holds every project: Restore previews it and adds them as copies.
        if (isLibraryBackup(data)) throw new LibraryBackupFileError();
        return isRoomPlanJson(data)
          ? (await import('$lib/utils/roomplanImport')).createProjectFromRoomPlan(data, (await import('$lib/utils/interchange')).interchangeProjectName(data, file.name.replace(/\.json$/i, '')))
          : data;
      }, 'import', openingLifetime.signal);
      if (!project) return;
      markSeen();
      goto(resolve(`/editor?id=${encodeURIComponent(project.id)}`));
    } catch (error) {
      if (error instanceof LibraryBackupFileError && onRestoreLibrary) { onRestoreLibrary(file); return; }
      const message = error instanceof Error ? error.message : $t('welcome.fileFailed');
      importError = message.includes('No project was imported.') ? message : `${message} ${$t('welcome.noImport')}`;
    } finally {
      input.value = '';
    }
  }

  function startTour() {
    showTour = true;
    tourStep = 0;
  }

  function nextTourStep() {
    if (tourStep < tourSteps.length - 1) {
      tourStep++;
    } else {
      showTour = false;
      markSeen();
    }
  }

  /** Escape goes back from the tour and the templates. The main card has no dismiss
   * control, so Escape is refused there. */
  function goBack(event: Event) {
    event.preventDefault();
    if (showTour) showTour = false;
    else if (showTemplates) showTemplates = false;
  }
</script>

<!-- Backdrop: a native modal keeps focus here and the library behind it inert. A close the
     browser forces anyway (a repeated Escape, or Back on Android) dismisses the welcome for
     this visit without marking it seen; reopening it would trap those close requests. -->
<dialog use:modalDialog aria-label={$t('welcome.title')} oncancel={goBack} onclose={(event) => reconcileNativeClose(event, false, onDismiss)}
  class="modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-overlay backdrop-blur-sm">
  <!-- Inside the dialog: everything outside an open modal is inert. -->
  <input type="file" accept=".json" class="hidden" bind:this={fileInput} onchange={onFileSelected} />

  {#if importError}<ImportError title={$t('welcome.openFailed')} message={importError} onDismiss={() => importError = null} />{/if}

  {#if showTour}
    <!-- Tour overlay -->
    <div class="bg-surface rounded-2xl shadow-2xl p-8 max-w-md w-full mx-4 text-center">
      <div class="text-5xl mb-4">{tourSteps[tourStep].icon}</div>
      <h2 class="text-xl font-bold text-text-primary mb-2">{tourSteps[tourStep].title}</h2>
      <p class="text-text-secondary mb-6">{tourSteps[tourStep].desc}</p>
      <div class="flex items-center justify-between">
        <div class="flex gap-1.5">
          {#each tourSteps as _, i}
            <div class="w-2 h-2 rounded-full {i === tourStep ? 'bg-primary' : 'bg-border'}"></div>
          {/each}
        </div>
        <button
          onclick={nextTourStep}
          class="px-5 py-2 bg-primary-strong text-on-primary rounded-lg hover:bg-primary-strong-hover font-medium"
        >
          {tourStep < tourSteps.length - 1 ? $t('welcome.next') : $t('welcome.getStarted')}
        </button>
      </div>
    </div>
  {:else if showTemplates}
    <!-- Template grid -->
    <div class="bg-surface rounded-2xl shadow-2xl p-8 max-w-xl w-full mx-4">
      <button onclick={() => showTemplates = false} class="text-text-tertiary hover:text-text-secondary mb-4 text-sm">{$t('welcome.back')}</button>
      <h2 class="text-2xl font-bold text-text-primary mb-2 text-center">{$t('welcome.templatesTitle')}</h2>
      <p class="text-sm text-text-tertiary text-center mb-6">{$t('welcome.templatesSubtitle')}</p>
      <div class="space-y-3">
        {#each houseTemplates as template, i}
          <button
            onclick={() => useHouseTemplate(i)}
            class="w-full flex items-center gap-4 p-4 rounded-xl border-2 border-border hover:border-primary/40 hover:bg-primary-soft transition-all text-left"
          >
            <span class="text-3xl">{template.icon}</span>
            <div class="flex-1 min-w-0">
              <div class="font-semibold text-text-primary">{templateLabels[template.name] ? $t(templateLabels[template.name].name) : template.name}</div>
              <div class="text-xs text-text-tertiary">{templateLabels[template.name] ? $t(templateLabels[template.name].description) : template.description}</div>
            </div>
            <span class="text-xs font-medium text-primary bg-primary-soft px-2 py-1 rounded-lg shrink-0">{template.area}</span>
          </button>
        {/each}
      </div>
    </div>
  {:else}
    <!-- Main welcome card -->
    <div class="bg-surface rounded-2xl shadow-2xl p-10 max-w-md w-full mx-4 text-center">
      <div class="text-5xl mb-4">🏠</div>
      <h1 class="text-3xl font-bold text-text-primary mb-2">{$t('welcome.title')}</h1>
      <p class="text-text-secondary mb-8">{$t('welcome.subtitle')}</p>

      <div class="space-y-3">
        <button
          onclick={startFromScratch}
          class="w-full flex items-center gap-3 px-5 py-3.5 rounded-xl border-2 border-border hover:border-primary/40 hover:bg-primary-soft transition-all text-left"
        >
          <span class="text-2xl">✨</span>
          <div>
            <div class="font-semibold text-text-primary">{$t('welcome.startFromScratch')}</div>
            <div class="text-xs text-text-tertiary">{$t('welcome.startFromScratchDesc')}</div>
          </div>
        </button>

        <button
          onclick={() => showTemplates = true}
          class="w-full flex items-center gap-3 px-5 py-3.5 rounded-xl border-2 border-border hover:border-primary/40 hover:bg-primary-soft transition-all text-left"
        >
          <span class="text-2xl">📐</span>
          <div>
            <div class="font-semibold text-text-primary">{$t('welcome.useTemplate')}</div>
            <div class="text-xs text-text-tertiary">{$t('welcome.useTemplateDesc')}</div>
          </div>
        </button>

        <button
          onclick={handleImport}
          class="w-full flex items-center gap-3 px-5 py-3.5 rounded-xl border-2 border-border hover:border-primary/40 hover:bg-primary-soft transition-all text-left"
        >
          <span class="text-2xl">📂</span>
          <div>
            <div class="font-semibold text-text-primary">{$t('welcome.importPlan')}</div>
            <div class="text-xs text-text-tertiary">{$t('welcome.importPlanDesc')}</div>
          </div>
        </button>

        <button
          onclick={startTour}
          class="w-full flex items-center gap-3 px-5 py-3.5 rounded-xl border-2 border-border hover:border-primary/40 hover:bg-primary-soft transition-all text-left"
        >
          <span class="text-2xl">🎓</span>
          <div>
            <div class="font-semibold text-text-primary">{$t('welcome.quickTour')}</div>
            <div class="text-xs text-text-tertiary">{$t('welcome.quickTourDesc')}</div>
          </div>
        </button>
      </div>
      {#if onRestoreLibrary}
        <button onclick={() => onRestoreLibrary?.()} class="mt-5 text-sm font-semibold text-link underline">{$t('welcome.restore')}</button>
      {/if}
      {#if onImportPackage}
        <button onclick={onImportPackage} class="mt-3 block w-full text-sm font-semibold text-link underline">{$t('welcome.package')}</button>
      {/if}
    </div>
  {/if}
</dialog>
