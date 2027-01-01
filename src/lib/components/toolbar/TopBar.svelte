<script lang="ts">
  import { t, locale, languageTag } from '$lib/i18n';
  import { projectServiceMessage } from '$lib/i18n/projectServiceMessages';
  let { onToggleLayers, layersOpen = false, onToggleHistory, historyOpen = false, onHelp }: { onToggleLayers?: () => void; layersOpen?: boolean; onToggleHistory?: (trigger: HTMLButtonElement) => void; historyOpen?: boolean; onHelp?: () => void } = $props();
  import { captureMain3DPNG } from '$lib/utils/captureMain3D';
  import ExportNotice from '$lib/components/ExportNotice.svelte';
  import { exportNotice, exportPNGWithFeedback, exportPDFWithFeedback as exportPDF, exportSVGWithFeedback, exportDXFWithFeedback, exportDWGWithFeedback, downloadInterchangeJson, openInSiblingPlanner, USER_GUIDE_URL } from '$lib/stores/exportNotice';
  import { SIBLING_PLANNERS, type SiblingPlannerId } from '$lib/utils/transferLink';
  import { interchangeProjectName } from '$lib/utils/interchange';
  import { modalDialog, hasOpenModal } from '$lib/utils/modalDialog';
  import { focusInlineEditor } from '$lib/utils/inlineEditorFocus';
  import { MAX_FLOOR_NAME_LENGTH } from '$lib/utils/floors';
  import { openProject, openStoredProject } from '$lib/services/projectOpening';
  import { saveConflict, savingCopy, saveCurrentAsCopy } from '$lib/stores/saveStatus';
  import ImportError from '$lib/components/ImportError.svelte';
  import ProjectPackageDialog from '$lib/components/ProjectPackageDialog.svelte';
  import LibraryRestoreDialog from '$lib/components/LibraryRestoreDialog.svelte';
  import { isLibraryBackup, LibraryBackupFileError } from '$lib/services/libraryRestore';
  import AssistantShareDialog from '$lib/components/AssistantShareDialog.svelte';
  import { onMount, onDestroy } from 'svelte';
  import { resolve } from '$app/paths';
  import { orderedFloors } from '$lib/utils/floors';
  import type { FloorPosition, FloorSeed } from '$lib/stores/project';
  import LookEditSwitch from './LookEditSwitch.svelte';
  import BarWordButton from './BarWordButton.svelte';
  import ProToolsBar from './ProToolsBar.svelte';
  import BuildingSwitcher from './BuildingSwitcher.svelte';
  import { floorsOfBuilding } from '$lib/utils/buildings';
  import { buildingSwitcher } from '$lib/stores/buildings';
  import { viewOnly } from '$lib/stores/viewOnly';
  import { currentProject, viewMode, undo, redo, addFloor, removeFloor, renameFloor, setActiveFloor, updateProjectName, createDefaultProject, snapEnabled, panMode, showFurnitureStore, layerVisibility, activeFloor, selectedElementId, elevationWallId, elevationPickMode } from '$lib/stores/project';
  import { get } from 'svelte/store';
  import type { Floor } from '$lib/models/types';
  import { exportAsJSON } from '$lib/utils/export';
  import { createProjectFromRoomPlan, extractRoomJsonFromZip, isRoomPlanJson } from '$lib/utils/roomplanImport';
  import SettingsDialog from './SettingsDialog.svelte';
  import { projectSettings } from '$lib/stores/settings';
  import { snapStatus, snapStepLabel } from '$lib/utils/snapStep';
  import { SNAP } from '$lib/utils/canvasInteraction';
  import AreaSummaryPanel from '$lib/components/sidebar/AreaSummaryPanel.svelte';
  import { saveState, saveError, lastSavedAt, manualSave, autoSave, initAutoSave } from '$lib/stores/saveStatus';
  import { initVersionHistory, stopVersionHistory, snapshotOnAction } from '$lib/stores/versionHistory';
  import VersionHistoryPanel from './VersionHistoryPanel.svelte'; import { embedUi, requestEmbedDone } from '$lib/embed/session';

  const openingLifetime = new AbortController();
  onDestroy(() => openingLifetime.abort());

  let importError = $state<string | null>(null);
  let packageError = $state<string | null>(null);
  let packageOpen = $state(false);
  /** A library backup given to Import JSON opens in Restore library backup instead. */
  let restoreFile = $state.raw<File | null>(null);
  let assistantShareProject = $state<import('$lib/models/types').Project | null>(null);

  let settingsOpen = $state(false), areaOpen = $state(false), versionHistoryOpen = $state(false);

  let projectName = $state(''), mode = $state<'2d' | '3d'>('2d');
  let floors: Floor[] = $state([]);
  let activeFloorId = $state('');
  let editingName = $state(false);
  let exportOpen = $state(false);
  /** Several buildings: the building switcher is shown. */
  const multi = $derived($buildingSwitcher.groups.length > 0);
  import { triggerTip } from '$lib/stores/onboarding.svelte';
  let exportRef: HTMLDivElement;
  // Mobile (< md) overflow menu for secondary actions
  let moreOpen = $state(false);
  let moreRef: HTMLDivElement | undefined = $state();
  let moreButton: HTMLButtonElement;
  // Floor-seed menu on the desktop + button
  let floorMenuOpen = $state(false);
  let floorMenuRef: HTMLDivElement | undefined = $state();
  // Inline rename of the current floor (the desktop selector, or the mobile overflow menu)
  let editingFloorName = $state(false);
  let floorName = $state('');

  onDestroy(currentProject.subscribe((p) => {
    if (p) {
      projectName = p.name;
      // With several buildings, the floors of the building being shown; otherwise all of them.
      floors = orderedFloors(floorsOfBuilding(p, p.activeFloorId)).map(entry => entry.floor);
      activeFloorId = p.activeFloorId;
    }
  }));
  onDestroy(viewMode.subscribe((m) => { mode = m; }));

  function setMode(m: '2d' | '3d') {
    viewMode.set(m);
  }

  /** Switch the 2D canvas area to the integrated elevation view.
   *  With a wall selected it opens that wall; otherwise it stays in Plan and
   *  arms pick mode — the next wall clicked in the canvas opens its elevation.
   *  In 3D this switches back to 2D first. */
  function enterElevation() {
    if (mode === '3d') viewMode.set('2d');
    const floor = get(activeFloor);
    const selId = get(selectedElementId);
    const wall = selId ? floor?.walls.find((w) => w.id === selId) : undefined;
    if (wall) {
      elevationPickMode.set(false);
      selectedElementId.set(wall.id);
      elevationWallId.set(wall.id);
    } else {
      // No wall selected — prompt the user to pick one on the plan canvas
      elevationPickMode.update((v) => !v); // pressing again cancels
    }
    moreOpen = false;
  }

  /** Return the 2D canvas area to the plan view */
  function exitElevation() {
    elevationWallId.set(null);
    elevationPickMode.set(false);
    moreOpen = false;
  }

  /** Mobile overflow item: toggle between plan and elevation */
  function toggleElevationView() {
    if (get(elevationWallId)) exitElevation();
    else enterElevation();
  }

  function onNameBlur() {
    editingName = false;
    updateProjectName(projectName);
    projectName = get(currentProject)?.name ?? projectName; // a refused rename (Look, a host's name) shows the kept name
  }

  function onNameKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
    else if (e.key === 'Escape') {
      // Cancel: restore the saved name, so the blur's commit changes nothing. The Escape stays
      // with the field, so the 3D viewer does not also leave its edit mode.
      e.stopPropagation();
      projectName = get(currentProject)?.name ?? projectName;
      (e.target as HTMLInputElement).blur();
    }
  }

  function onAddFloor(seed: FloorSeed = 'outer', position: FloorPosition = 'top') {
    addFloor(undefined, seed, position);
    floorMenuOpen = false;
    moreOpen = false;
  }

  function startFloorRename() {
    floorName = floors.find(f => f.id === activeFloorId)?.name ?? '';
    editingFloorName = true;
  }

  /** Blank names are ignored by the store, so clearing the field and leaving it keeps the old name. */
  function onFloorNameBlur() {
    editingFloorName = false;
    renameFloor(activeFloorId, floorName);
    // Like the overflow menu's other items, renaming there closes it.
    moreOpen = false;
  }

  function onFloorNameKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
    else if (e.key === 'Escape') {
      // Cancel: restore the saved name so the blur's commit changes nothing; keep the Escape here.
      e.stopPropagation();
      floorName = floors.find(f => f.id === activeFloorId)?.name ?? floorName;
      (e.target as HTMLInputElement).blur();
    }
  }

  function onRemoveFloor(id: string) {
    if (floors.length <= 1) return;
    removeFloor(id);
  }

  async function save() {
    await manualSave();
  }

  // Relative time for tooltip
  let secondsSinceSave = $state<number | null>(null);
  let lastSavedTime: Date | null = $state(null);
  onDestroy(lastSavedAt.subscribe(v => { lastSavedTime = v; updateLastSavedText(); }));
  const lastSavedText = $derived(secondsSinceSave === null ? $t('saveControls.never')
    : secondsSinceSave < 5 ? $t('saveControls.now')
    : secondsSinceSave < 60 ? $t('saveControls.seconds', { count: secondsSinceSave })
    : secondsSinceSave < 3600 ? $t('saveControls.minutes', { count: Math.floor(secondsSinceSave / 60) })
    : $t('saveControls.hours', { count: Math.floor(secondsSinceSave / 3600) }));

  // The save state reads "Saved ✓ 14:32": the clock time of the last save in this session.
  const clockTime = (date: Date) => date.toLocaleTimeString(languageTag($locale), { hour: '2-digit', minute: '2-digit' });
  const savedClock = $derived(lastSavedTime ? clockTime(lastSavedTime) : '');
  const widestClock = $derived(clockTime(new Date(2000, 0, 1, 22, 48)));

  // The step snapping rounds to (S), shown beside the Snap to Grid switch; "Snap off" while the switch is off.
  const snapControl = $derived(snapStatus($t, { enabled: $snapEnabled, snapToGrid: $projectSettings.snapToGrid, gridSize: $projectSettings.gridSize }, $projectSettings.units));
  function toggleSnapStep() {
    projectSettings.update(s => ({ ...s, snapToGrid: !s.snapToGrid }));
  }

  function updateLastSavedText() {
    secondsSinceSave = lastSavedTime ? Math.floor((Date.now() - lastSavedTime.getTime()) / 1000) : null;
  }

  function onExport2DPNG() {
    const p = get(currentProject);
    if (p) void exportPNGWithFeedback(p);
    exportOpen = false;
  }

  let exporting3D = $state(false);
  async function onExport3DPNG() {
    if (exporting3D) return;
    const project = get(currentProject);
    const oldMode = mode;
    exporting3D = true; exportOpen = false; exportNotice.set(null);
    viewMode.set('3d');
    try {
      const blob = await captureMain3DPNG(openingLifetime.signal);
      const current = get(currentProject);
      if (current?.id !== project?.id || current?.activeFloorId !== project?.activeFloorId) return;
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url; link.download = `${project?.name || 'floorplan'}-3d.png`; link.click();
      } finally { URL.revokeObjectURL(url); }
    } catch {
      if (!openingLifetime.signal.aborted) exportNotice.set({ title: 'exportNotice.png3DTitle', message: 'exportNotice.png3DFailed' });
    } finally {
      exporting3D = false;
      if (!openingLifetime.signal.aborted && oldMode === '2d' && get(viewMode) === '3d') viewMode.set('2d');
    }
  }

  function onExportJSON() {
    const p = get(currentProject);
    if (p) exportAsJSON(p);
    exportOpen = false;
  }

  async function onExportPackage() {
    const project = get(currentProject);
    exportOpen = false; packageError = null;
    if (!project) return;
    const snapshot = structuredClone(project);
    try {
      const { downloadProjectPackage } = await import('$lib/services/projectPackage');
      if (!openingLifetime.signal.aborted) downloadProjectPackage(snapshot);
    } catch (error) { packageError = error instanceof Error ? error.message : 'Could not export this project package.'; }
  }

  function onShareWithAssistant() {
    const project = $embedUi.active ? null : get(currentProject);
    exportOpen = false;
    if (project) assistantShareProject = structuredClone(project);
  }

  function onExportInterchange() {
    const project = get(currentProject);
    exportOpen = false;
    if (project) downloadInterchangeJson(structuredClone(project));
  }

  /** The helper opens the tab synchronously, inside this click, before building the link. */
  function onOpenInPlanner(id: SiblingPlannerId) {
    const project = get(currentProject);
    exportOpen = false;
    if (project) void openInSiblingPlanner(structuredClone(project), id);
  }

  function onExportSVG() {
    const p = get(currentProject);
    if (p) exportSVGWithFeedback(p, get(locale));
    exportOpen = false;
  }

  function onExportDXF() {
    const p = get(currentProject);
    if (p) exportDXFWithFeedback(p, get(locale));
    exportOpen = false;
  }

  function onExportDWG() {
    const p = get(currentProject);
    exportOpen = false;
    if (p) exportDWGWithFeedback(p, get(locale));
  }

  function onExportPDF() {
    const p = get(currentProject);
    if (p) exportPDF(p, get(locale));
    exportOpen = false;
  }

  function onShareProject() {
    const p = get(currentProject);
    if (!p) return;
    const json = JSON.stringify(p, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${p.name || 'floorplan'}.openplan.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function newProject() {
    importError = null;
    exportOpen = false;
    try { await openProject(() => createDefaultProject(), 'new', openingLifetime.signal); }
    catch (error) { importError = error instanceof Error ? error.message : 'Could not open a new project.'; }
  }

  onMount(() => {
    const stopAutoSave = initAutoSave();
    initVersionHistory();
    const openSettings = () => { if (!hasOpenModal()) settingsOpen = true; };
    window.addEventListener('open-settings', openSettings);

    // Update relative timestamp every 15s
    const interval = setInterval(updateLastSavedText, 15000);

    function handleClickOutside(e: MouseEvent) {
      if (exportOpen && exportRef && !exportRef.contains(e.target as Node)) {
        exportOpen = false;
      }
      if (moreOpen && moreRef && !moreRef.contains(e.target as Node)) {
        moreOpen = false;
      }
      if (floorMenuOpen && floorMenuRef && !floorMenuRef.contains(e.target as Node)) {
        floorMenuOpen = false;
      }
    }
    function handleKeydown(e: KeyboardEvent) {
      if (hasOpenModal()) return;
      if (e.key !== 'Escape') return;
      if (exportOpen) exportOpen = false;
      if (e.key === 'Escape' && moreOpen) moreOpen = false;
      if (e.key === 'Escape' && floorMenuOpen) floorMenuOpen = false;
      if (e.key === 'Escape' && versionHistoryOpen) versionHistoryOpen = false;
      if (e.key === 'Escape' && areaOpen) areaOpen = false;
    }
    document.addEventListener('click', handleClickOutside, true);
    document.addEventListener('keydown', handleKeydown, true);
    return () => {
      window.removeEventListener('open-settings', openSettings);
      if (get(saveState) === 'unsaved') void autoSave();
      stopAutoSave();
      stopVersionHistory();
      document.removeEventListener('click', handleClickOutside, true);
      document.removeEventListener('keydown', handleKeydown, true);
      clearInterval(interval);
    };
  });

  function onImportJSON() {
    importError = null;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.zip';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        await openProject(async () => {
          const data = /\.zip$/i.test(file.name)
            ? await extractRoomJsonFromZip(file)
            : JSON.parse(await file.text());
          if (isLibraryBackup(data)) throw new LibraryBackupFileError();
          return isRoomPlanJson(data)
            ? createProjectFromRoomPlan(data, interchangeProjectName(data, file.name.replace(/\.(json|zip)$/i, '')))
            : data;
        }, 'import', openingLifetime.signal);
      } catch (e: any) {
        if (e instanceof LibraryBackupFileError) { restoreFile = file; return; }
        const message = e?.message ?? 'Could not read this file.';
        importError = message.includes('No project was imported.') ? message : `${message} No project was imported.`;
      }
    };
    input.click();
    exportOpen = false;
  }

  function onImportPackage() {
    exportOpen = false; importError = null; packageOpen = true;
  }

  /** The imported copy is already in the library; switch the editor to it (the current plan is saved first). */
  async function openImportedPackage(id: string) {
    try {
      if (await openStoredProject(id, openingLifetime.signal)) packageOpen = false;
    } catch (error) {
      // The dialog stays on its "imported" message (the copy is in the library); this explains why it did not open here.
      importError = error instanceof Error ? error.message : 'Could not open the imported project.';
    }
  }
</script>

<!-- Sorted by task, in reading and Tab order: where you are (project, floor, 2D/3D, plan/elevation),
     then the tools (undo and recent steps, select/pan, snapping, furniture, layers), then the file
     (File menu, Save, versions, areas), Settings and Help, and the save state at the right end.
     The full row is used from 1280 px. Below 1600 px Plan and Elevation show icons only, and below
     1440 px so do Projects and File (names kept for tooltips and screen readers). Spacing is tighter
     below 1680 px and on phones: fonts on Linux and Windows run wider than on a Mac, and the project
     name is what gets squeezed. From 1280 to 1679 px the gaps are 2 px, as on a phone: that is the room
     the words under Area Summary and Settings take in German, Spanish and French. Labels never wrap: a
     squeezed Japanese, Korean or Chinese label would otherwise break into two lines taller than the bar. -->
<div data-testid="top-bar" class="h-12 bg-gradient-to-r from-slate-800 to-slate-700 flex items-center px-4 gap-1.5 xl:max-[1680px]:gap-0.5 max-xl:px-2 max-xl:gap-1 max-sm:px-1 max-sm:gap-0.5 shrink-0 shadow-sm whitespace-nowrap">
  <!-- Back to Projects (an embedded editor has no library: docs/embedding-v1.md) -->
  {#if !$embedUi.active}<a
    href={resolve('/')}
    class="flex shrink-0 items-center gap-1 text-white/70 hover:text-white text-sm transition-colors"
    title={$t('projectToolbar.back')}
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
    <span class="hidden sm:inline xl:max-[1439px]:sr-only">{$t('projectToolbar.projects')}</span>
  </a>

  <div class="h-5 w-px bg-white/20 max-xl:hidden"></div>{/if}

  {#if $embedUi.nameLocked}<span class="font-semibold text-white text-sm px-2 py-0.5 max-w-[12rem] truncate max-xl:max-w-[4rem] max-[359px]:max-w-[3rem]!" title={projectName}>{projectName}</span>{:else if editingName}
    <input
      use:focusInlineEditor={{ select: true }}
      type="text"
      aria-label={$t('projectToolbar.name')}
      bind:value={projectName}
      onblur={onNameBlur}
      onkeydown={onNameKeydown}
      class="bg-white/20 text-white font-semibold px-2 py-0.5 rounded border border-white/30 outline-none text-sm w-40"
    />
  {:else}
    <button
      class="font-semibold text-white text-sm hover:bg-white/10 px-2 py-0.5 rounded transition-colors max-w-[12rem] truncate max-xl:max-w-[4rem]{$embedUi.active ? ' max-[359px]:max-w-[3rem]!' : ''}"
      onclick={() => { if (!$viewOnly) editingName = true; }}
      title={$t('projectToolbar.rename')}
    >{projectName}</button>
  {/if}

  <div class="h-5 w-px bg-white/20 max-xl:hidden"></div>

  <!-- Floor selector as buttons (in overflow menu on mobile) -->
  <!-- With several buildings (utils/buildings.ts) a second selector stands before the floors. Only then, both are
       narrower below 1760 px and the floor count waits for 1760 px, so the project name keeps its room. -->
  <div class="flex items-center gap-1 max-xl:hidden">
    <BuildingSwitcher />
    {#if editingFloorName && !moreOpen}
      <input
        use:focusInlineEditor={{ select: true }}
        type="text"
        maxlength={MAX_FLOOR_NAME_LENGTH}
        aria-label={$t('floorControls.name')}
        bind:value={floorName}
        onblur={onFloorNameBlur}
        onkeydown={onFloorNameKeydown}
        class="w-32 rounded bg-white/20 px-2 py-1 text-xs text-white border border-white/30 outline-none"
      />
    {:else}
      <select aria-label={$t('floorControls.current')} value={activeFloorId} onchange={(e) => setActiveFloor(e.currentTarget.value)}
        class="{multi ? 'w-32 max-[1759px]:w-20' : 'w-32 max-[1439px]:w-28'} rounded bg-slate-700 px-2 py-1 text-xs text-white" title={$t('floorControls.switch')}>
        {#each floors as fl}<option value={fl.id}>{fl.name}</option>{/each}
      </select>
      <button
        disabled={$viewOnly} onclick={startFloorRename}
        class="p-1 text-white/60 hover:text-white hover:bg-white/10 rounded transition-colors"
        title={$t('floorControls.rename')}
        aria-label={$t('floorControls.rename')}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
      </button>
    {/if}
    <div class="relative" bind:this={floorMenuRef}>
      <button
        onclick={() => floorMenuOpen = !floorMenuOpen}
        class="text-white/80 hover:text-white text-xs hover:bg-white/10 px-1.5 py-0.5 rounded transition-colors"
        title={$t('floorControls.add')}
        aria-label={$t('floorControls.add')}
        aria-expanded={floorMenuOpen}
      >+</button>
      {#if floorMenuOpen}
        <div data-popup="menu" class="whitespace-normal absolute left-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-64 z-50">
          <div class="px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{$t('floorControls.top')}</div>
          <button class="disabled:opacity-40 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" disabled={$viewOnly} onclick={() => onAddFloor('outer')}>
            {$t('floorControls.exterior')} <span class="text-gray-400">{$t('floorControls.footprint')}</span>
          </button>
          <button class="disabled:opacity-40 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" disabled={$viewOnly} onclick={() => onAddFloor('copy')}>
            {$t('floorControls.all')} <span class="text-gray-400">{$t('floorControls.partitions')}</span>
          </button>
          <button class="disabled:opacity-40 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" disabled={$viewOnly} onclick={() => onAddFloor('empty')}>
            {$t('floorControls.empty')}
          </button>
          <hr class="my-1 border-gray-100" />
          <div class="px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{$t('floorControls.below')}</div>
          <button class="disabled:opacity-40 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" aria-label={$t('floorControls.belowChoice', { action: $t('floorControls.below'), choice: $t('floorControls.exterior') })} disabled={$viewOnly} onclick={() => onAddFloor('outer', 'below')}>
            {$t('floorControls.exterior')} <span class="text-gray-400">{$t('floorControls.footprint')}</span>
          </button>
          <button class="disabled:opacity-40 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" aria-label={$t('floorControls.belowChoice', { action: $t('floorControls.below'), choice: $t('floorControls.all') })} disabled={$viewOnly} onclick={() => onAddFloor('copy', 'below')}>
            {$t('floorControls.all')} <span class="text-gray-400">{$t('floorControls.partitions')}</span>
          </button>
          <button class="disabled:opacity-40 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" aria-label={$t('floorControls.belowChoice', { action: $t('floorControls.below'), choice: $t('floorControls.empty') })} disabled={$viewOnly} onclick={() => onAddFloor('empty', 'below')}>
            {$t('floorControls.empty')}
          </button>
          <hr class="my-1 border-gray-100" />
          <button class="w-full px-3 py-2 text-sm text-red-700 hover:bg-gray-100 text-left disabled:opacity-40" disabled={floors.length <= 1 || $viewOnly}
            onclick={() => { onRemoveFloor(activeFloorId); floorMenuOpen = false; }}>{$t('floorControls.remove')}</button>
        </div>
      {/if}
    </div>
    <!-- How many floors the plan has: a stack and the number, spelled out ("Floors: 3") for the tooltip and screen readers. -->
    <span class="ml-1 inline-flex {multi ? 'max-[1759px]:hidden' : 'max-[1439px]:hidden'} items-center gap-0.5 whitespace-nowrap text-[10px] text-white/50" title={$t('floorControls.count', { count: floors.length })}>
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>
      <span aria-hidden="true">{floors.length}</span>
      <span class="sr-only">{$t('floorControls.count', { count: floors.length })}</span>
    </span>
  </div>
  <div class="h-5 w-px bg-white/20 max-xl:hidden"></div>
  <!-- Which view: 2D/3D stays in the same place in every mode and at every width. -->
  <div class="flex bg-white/15 rounded-full p-0.5">
    <button
      onclick={() => setMode('2d')}
      class="px-3 max-xl:px-2 max-sm:px-1.5 py-1 text-xs font-semibold rounded-full transition-colors {mode === '2d' ? 'bg-white text-slate-800' : 'text-white/80 hover:text-white'}"
    >2D</button>
    <button
      onclick={() => setMode('3d')}
      class="px-3 max-xl:px-2 max-sm:px-1.5 py-1 text-xs font-semibold rounded-full transition-colors {mode === '3d' ? 'bg-white text-slate-800' : 'text-white/80 hover:text-white'}"
    >3D</button>
  </div>
  <LookEditSwitch />
  <!-- Plan / Elevation (2D only) follows 2D/3D, so 2D/3D never moves when this pair comes and goes.
       Below 1600 px the two show icons only; below 1280 px they are in the overflow menu. -->
  {#if mode === '2d'}
    <div data-view-switch class="flex bg-white/15 rounded-full p-0.5 max-xl:hidden">
      <button
        onclick={exitElevation}
        class="px-3 max-[1599px]:px-2 py-1 text-xs font-semibold rounded-full transition-colors flex items-center gap-1.5 {!$elevationWallId ? 'bg-white text-slate-800' : 'text-white/80 hover:text-white'}"
        title={$t('toolbarView.planHint')}
        aria-pressed={!$elevationWallId}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="1"/><path d="M3 12h8"/><path d="M11 12v9"/><path d="M15 3v6"/></svg>
        <span class="max-[1599px]:sr-only">{$t('toolbarView.plan')}</span>
      </button>
      <button
        onclick={enterElevation}
        class="px-3 max-[1599px]:px-2 py-1 text-xs font-semibold rounded-full transition-colors flex items-center gap-1.5 {$elevationWallId ? 'bg-white text-slate-800' : $elevationPickMode ? 'bg-blue-500 text-white' : 'text-white/80 hover:text-white'}"
        title={$elevationPickMode ? $t('toolbarView.pickHint') : $t('toolbarView.elevationHint')}
        aria-pressed={!!$elevationWallId || $elevationPickMode}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9H3z"/><rect x="10" y="14" width="4" height="6"/><rect x="5.5" y="13" width="3" height="3"/></svg>
        <span class="max-[1599px]:sr-only">{$t('toolbarView.elevation')}</span>
      </button>
    </div>
  {/if}
  <div class="flex-1"></div>

  <button onclick={undo} disabled={$viewOnly} class="p-1.5 max-sm:px-1 text-white/80 hover:text-white hover:bg-white/10 rounded transition-colors disabled:opacity-40 disabled:pointer-events-none" title={$t('projectToolbar.undoHint')} aria-label={$t('projectToolbar.undo')}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
  </button>
  <!-- Recent steps open under the Undo arrow (from 768 px; on a phone the entry is in the overflow menu). -->
  {#if onToggleHistory}
    <button
      onclick={(event) => onToggleHistory?.(event.currentTarget)}
      class="max-md:hidden -ml-1 xl:max-[1680px]:-ml-0.5 max-xl:ml-0 px-0.5 py-1.5 rounded transition-colors {historyOpen ? 'text-white bg-white/20' : 'text-white/60 hover:text-white hover:bg-white/10'}"
      title={$t('undoHistory.title')}
      aria-label={$t('editorPanels.history')}
      aria-expanded={historyOpen}
    >
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
    </button>
  {/if}
  <button onclick={redo} disabled={$viewOnly} class="p-1.5 max-sm:px-1 text-white/80 hover:text-white hover:bg-white/10 rounded transition-colors disabled:opacity-40 disabled:pointer-events-none" title={$t('projectToolbar.redoHint')} aria-label={$t('projectToolbar.redo')}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.13-9.36L23 10"/></svg>
  </button>
  <div class="h-5 w-px bg-white/20 max-xl:hidden"></div>
  <!-- Select / Pan toggle (mobile pans with two fingers; toggle lives in overflow menu). In Look a drag
       always moves the view: the pair stays where it is, so nothing in the bar shifts, and shows Pan. -->
  {#if mode === '2d'}
  <div class="flex bg-white/15 rounded-full p-0.5 max-xl:hidden">
    <button
      onclick={() => panMode.set(false)} disabled={$viewOnly}
      class="px-2 py-1 text-xs font-semibold rounded-full transition-colors disabled:opacity-50 {!$panMode && !$viewOnly ? 'bg-white text-slate-800' : 'text-white/80 hover:text-white'}"
      title={$t('toolbarView.selectHint')}
      aria-label={$t('toolbarView.selectLabel')}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/><path d="M13 13l6 6"/></svg>
    </button>
    <button
      onclick={() => panMode.set(true)} disabled={$viewOnly}
      class="px-2 py-1 text-xs font-semibold rounded-full transition-colors disabled:opacity-50 {$panMode || $viewOnly ? 'bg-white text-slate-800' : 'text-white/80 hover:text-white'}"
      title={$t('toolbarView.panHint')}
      aria-label={$t('toolbarView.panLabel')}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-4 0v1"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>
    </button>
  </div>
  {/if}
  <!-- Snapping in one place: the switch (also in the Command Palette) and, beside it, the step it rounds to (S). -->
  <button
    onclick={() => snapEnabled.update(v => !v)}
    class="p-1.5 rounded transition-colors max-xl:hidden {$snapEnabled ? 'text-white bg-white/20' : 'text-white/40 hover:text-white/70 hover:bg-white/10'}"
    title={`${$t('toolbarView.snap')} (${$snapEnabled ? $t('toolbarView.on') : $t('toolbarView.off')})`}
    aria-label={$t('toolbarView.snap')}
    aria-pressed={$snapEnabled}
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>
    </svg>
  </button>
  <button
    onclick={toggleSnapStep}
    class="-ml-1 xl:max-[1680px]:-ml-0.5 min-w-11 px-1.5 py-1 text-center text-xs tabular-nums rounded transition-colors max-xl:hidden {$snapEnabled ? 'text-white/90 hover:text-white hover:bg-white/10' : 'text-white/40 hover:text-white/70 hover:bg-white/10'}"
    title={snapControl.title}
    aria-label={snapControl.label}
    aria-pressed={snapControl.pressed}
  >{$snapEnabled ? snapStepLabel($projectSettings.snapToGrid ? $projectSettings.gridSize : SNAP, $projectSettings.units) : $t('toolbarView.off')}</button>
  <!-- Furniture visibility toggle -->
  <button
    onclick={() => layerVisibility.update(v => ({ ...v, furniture: !v.furniture }))}
    class="p-1.5 rounded transition-colors max-xl:hidden {$showFurnitureStore ? 'text-white bg-white/20' : 'text-white/40 hover:text-white/70 hover:bg-white/10'}"
    title={`${$t('toolbarView.toggleFurniture')} (${$showFurnitureStore ? $t('toolbarView.visible') : $t('toolbarView.hidden')})`}
    aria-label={$t('toolbarView.toggleFurniture')}
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="2" y="12" width="20" height="8" rx="1"/><path d="M4 12V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5"/><line x1="12" y1="12" x2="12" y2="20"/>
    </svg>
  </button>
  <!-- Element List (L): everything on this floor by kind, with the show/hide checkbox of each kind. -->
  {#if onToggleLayers && mode === '2d'}
    <button
      onclick={() => onToggleLayers?.()} data-element-list-toggle
      class="p-1.5 rounded transition-colors max-xl:hidden {layersOpen ? 'text-white bg-white/20' : 'text-white/80 hover:text-white hover:bg-white/10'}"
      title={$t('editorPanels.layersTitle')}
      aria-label={$t('editorPanels.layers')}
      aria-expanded={layersOpen}
    >
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/><path d="m3 18 9 5 9-5" opacity=".55"/></svg>
    </button>
  {/if}
  <div class="flex-1"></div>
  <!-- Overflow menu (below 1280 px): what the condensed bar leaves out -->
  <div class="relative xl:hidden" bind:this={moreRef}>
    <button
      bind:this={moreButton}
      onclick={() => moreOpen = !moreOpen}
      class="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded transition-colors"
      title={$t('toolbarView.more')}
      aria-label={$t('toolbarView.moreActions')}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
    </button>
    {#if moreOpen}
      <div data-popup="menu" class="whitespace-normal absolute right-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-56 z-50 max-h-[70vh] overflow-y-auto">
        <BuildingSwitcher variant="menu" onpick={() => moreOpen = false} />
        {#if floors.length > 1 || mode === '2d'}
          <div class="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{$t('floorControls.floors')}</div>
          {#each floors as fl}
            <button class="w-full px-3 py-2 text-sm hover:bg-gray-100 text-left flex items-center gap-2 {fl.id === activeFloorId ? 'text-blue-600 font-semibold' : 'text-gray-700'}" onclick={() => { setActiveFloor(fl.id); moreOpen = false; }}>
              {fl.name}{fl.id === activeFloorId ? ' ✓' : ''}
            </button>
          {/each}
          <button class="disabled:opacity-40 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" disabled={$viewOnly} onclick={() => { onAddFloor('outer'); }}>+ {$t('floorControls.add')} <span class="text-gray-400">{$t('floorControls.outerHint')}</span></button>
          <button class="disabled:opacity-40 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" disabled={$viewOnly} onclick={() => { onAddFloor('copy'); }}>+ {$t('floorControls.add')} <span class="text-gray-400">{$t('floorControls.allHint')}</span></button>
          <button class="disabled:opacity-40 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" disabled={$viewOnly} onclick={() => { onAddFloor('empty'); }}>+ {$t('floorControls.add')} <span class="text-gray-400">{$t('floorControls.emptyHint')}</span></button>
          <button class="disabled:opacity-40 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" disabled={$viewOnly} onclick={() => { onAddFloor('outer', 'below'); }}>+ {$t('floorControls.below')} <span class="text-gray-400">{$t('floorControls.outerHint')}</span></button>
          <button class="disabled:opacity-40 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" disabled={$viewOnly} onclick={() => { onAddFloor('empty', 'below'); }}>+ {$t('floorControls.below')} <span class="text-gray-400">{$t('floorControls.emptyHint')}</span></button>
          {#if editingFloorName}
            <input
              use:focusInlineEditor={{ select: true }}
              type="text"
              maxlength={MAX_FLOOR_NAME_LENGTH}
              aria-label={$t('floorControls.name')}
              bind:value={floorName}
              onblur={onFloorNameBlur}
              onkeydown={onFloorNameKeydown}
              class="mx-3 my-1 w-[calc(100%-1.5rem)] rounded border border-gray-300 px-2 py-1 text-sm text-gray-800 outline-none focus:border-blue-400"
            />
          {:else}
            <button class="disabled:opacity-40 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" disabled={$viewOnly} onclick={startFloorRename}>{$t('floorControls.rename')}</button>
          {/if}
          <button class="w-full px-3 py-2 text-sm text-red-700 hover:bg-gray-100 text-left disabled:opacity-40" disabled={floors.length <= 1 || $viewOnly}
            onclick={() => { onRemoveFloor(activeFloorId); moreOpen = false; }}>{$t('floorControls.remove')}</button>
          <div class="h-px bg-gray-100 my-1"></div>
        {/if}
        {#if mode === '2d'}
          <div class="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{$t('toolbarView.view')}</div>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => panMode.update(v => !v)}>{$panMode ? '✓ ' : ''}{$t('toolbarView.pan')}</button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" aria-pressed={$snapEnabled} onclick={() => snapEnabled.update(v => !v)}>{$snapEnabled ? '✓ ' : ''}{$t('toolbarView.snap')}</button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" title={snapControl.title} aria-pressed={snapControl.pressed} onclick={toggleSnapStep}>{snapControl.label}</button>
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => layerVisibility.update(v => ({ ...v, furniture: !v.furniture }))}>{$showFurnitureStore ? '✓ ' : ''}{$t('toolbarView.showFurniture')}</button>
          {#if onToggleLayers}
            <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" aria-pressed={layersOpen} onclick={() => { onToggleLayers?.(); moreOpen = false; }}>{$t('layers.listTitle')}</button>
          {/if}
          <div class="h-px bg-gray-100 my-1"></div>
        {/if}
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={toggleElevationView}>{$elevationWallId ? '✓ ' : ''}{$t('toolbarView.elevationView')}</button>
        {#if onToggleHistory}
          <button class="md:hidden w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" aria-expanded={historyOpen} aria-label={$t('editorPanels.history')} onclick={() => { onToggleHistory?.(moreButton); moreOpen = false; }}>{$t('undoHistory.title')}</button>
        {/if}
        {#if $embedUi.showDone}<button class="sm:hidden w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { void save(); moreOpen = false; }}>{$t('saveControls.save')}</button>{/if}
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { versionHistoryOpen = true; moreOpen = false; }}>{$t('versions.title')}</button>
        <ProToolsBar variant="menu" onpick={() => moreOpen = false} />
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { areaOpen = true; moreOpen = false; }}>{$t('areaSummary.title')}</button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { settingsOpen = true; moreOpen = false; }}>{$t('settings.title')}</button>
        {#if onHelp}
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { onHelp?.(); moreOpen = false; }}>{$t('shortcuts.title')}</button>
        {/if}
        <a href={USER_GUIDE_URL} target="_blank" rel="noopener" class="block w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => { moreOpen = false; }}>{$t('help.userGuide')}</a>
      </div>
    {/if}
  </div>
  <!-- File menu: open, back up, print and export, send to another app -->
  <div class="relative" bind:this={exportRef}>
    <button
      onclick={() => { exportOpen = !exportOpen; if (exportOpen) triggerTip('first-export', 300, 60); }}
      class="px-3 py-1.5 max-xl:px-2 max-sm:px-1.5 text-sm text-white/90 hover:text-white hover:bg-white/10 rounded transition-colors flex items-center gap-1.5"
      title={$t('fileMenu.title')}
      aria-label={$t('fileMenu.title')}
      aria-expanded={exportOpen}
    >
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-8l-2-3H4a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1Z"/></svg>
      <span class="max-[1439px]:hidden">{$t('fileMenu.title')}</span>
      <svg aria-hidden="true" class="max-[1439px]:hidden" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
    </button>
    {#if exportOpen}
      <div data-popup="menu" class="whitespace-normal absolute right-0 top-full mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 w-56 z-50 max-h-[70vh] overflow-y-auto">
        {#if !$embedUi.active}<div class="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{$t('fileMenu.open')}</div>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={newProject}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          {$t('library.new')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onImportJSON}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          {$t('exportMenu.import')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onImportPackage}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          {$t('exportMenu.importPackage')}
        </button>
        <div class="h-px bg-gray-100 my-1"></div>{/if}
        <div class="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{$t('fileMenu.backup')}</div>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExportJSON}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>
          {$t('exportMenu.json')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={onExportPackage}>{$t('exportMenu.package')}</button>
        <p class="px-3 pb-2 text-xs text-gray-500">{$t('exportMenu.packageHelp')}</p>
        <div class="h-px bg-gray-100 my-1"></div>
        <div class="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{$t('fileMenu.export')}</div>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={() => { exportOpen = false; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', ctrlKey: true })); }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
          {$t('print.entry')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExport2DPNG}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
          {$t('exportMenu.png2d')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExport3DPNG} disabled={exporting3D}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
          {$t('exportMenu.png3d')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExportSVG}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>
          {$t('exportMenu.svg')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExportDXF}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 16h2"/><path d="M14 16h2"/></svg>
          {$t('exportMenu.dxf')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExportDWG}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 16h6"/></svg>
          {$t('exportMenu.dwg')}
        </button>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={onExportPDF}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 11v6"/><path d="M8 11v6"/><path d="M12 11v6"/></svg>
          {$t('exportMenu.pdf')}
        </button>
        <p class="px-3 pb-2 text-xs text-gray-500">{$t('exportMenu.planHelp')}</p>
        <div class="h-px bg-gray-100 my-1"></div>
        {#if !$embedUi.active}<p class="px-3 pt-1 pb-1 text-xs text-gray-500">{$t('exportMenu.plannersTitle')}</p>{/if}
        {#each $embedUi.active ? [] : SIBLING_PLANNERS as planner (planner.id)}
          <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={() => onOpenInPlanner(planner.id)}>{$t('exportMenu.openIn', { name: planner.name })}</button>
        {/each}
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={onExportInterchange}>{$t('exportMenu.interchange')}</button>
        <p class="px-3 pb-2 text-xs text-gray-500">{$t('exportMenu.interchangeHelp')}</p>
        {#if !$embedUi.active}<div class="h-px bg-gray-100 my-1"></div>
        <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left" onclick={onShareWithAssistant}>{$t('exportMenu.assistant')}</button>{/if}
      </div>
    {/if}
  </div>
  <!-- Autosave does the saving; this button saves at once and keeps a version (Ctrl+S). It is quiet
       while autosave works and takes the warning colour when a save failed. -->
  <button onclick={save} title={$t('saveControls.saveHint')} class="{$embedUi.showDone ? 'max-sm:hidden ' : ''}shrink-0 whitespace-nowrap px-3 py-1 max-xl:px-2.5 max-sm:px-1.5 text-sm rounded-lg transition-colors {$saveError ? 'bg-amber-300 text-slate-900 font-semibold hover:bg-amber-200 shadow-sm' : 'border border-white/30 text-white/90 hover:text-white hover:bg-white/10'}">
    {$t('saveControls.save')}
  </button><!-- Embedded only: Done hands the plan back to the host page, which closes the frame; the editor stays as it is. -->{#if $embedUi.showDone}<button onclick={requestEmbedDone} title={$t('embed.doneHint')} class="shrink-0 whitespace-nowrap px-3 py-1 max-xl:px-2.5 max-sm:px-1.5 text-sm font-semibold rounded-lg bg-white text-slate-800 hover:bg-slate-100 transition-colors"><svg aria-hidden="true" class="sm:hidden" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg><span class="max-sm:sr-only">{$t('embed.done')}</span></button>{/if}
  <div class="h-5 w-px bg-white/20 max-xl:hidden"></div>
  <!-- Version History button -->
  <button
    onclick={() => versionHistoryOpen = true}
    class="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded transition-colors max-xl:hidden"
    title={$t('versions.title')}
    aria-label={$t('versions.title')}
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
  </button>

  <ProToolsBar />
  <!-- Area summary and Settings say what they are in a word under the icon: a tablet has no hover (BarWordButton). -->
  <BarWordButton name={$t('areaSummary.title')} word={$t('areaSummary.short')} onclick={() => areaOpen = true}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 3v18"/></svg></BarWordButton>
  <BarWordButton name={$t('settings.title')} onclick={() => settingsOpen = true}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></BarWordButton>
  <!-- Help (?) beside Settings: keyboard shortcuts, with the link to the user guide -->
  {#if onHelp}
    <button
      onclick={() => onHelp?.()}
      class="px-2 py-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded transition-colors max-xl:hidden"
      title={`${$t('shortcuts.title')} (?)`}
      aria-label={$t('shortcuts.title')}
    >
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4"/><path d="M12 17h.01"/></svg>
    </button>
  {/if}
  <!-- Save state: quiet text at the right end, not a control. The widest wording and a clock time are
       reserved (a pixel wider than they measure, as the shown text is two runs) so autosave cannot move the buttons beside it. Warning colour only when a save failed. -->
  <span data-testid="save-state" class="inline-grid shrink-0 justify-items-end pl-1 text-[11px] tabular-nums max-md:hidden">
    {#each (['saveControls.saving', 'saveControls.saved', 'saveControls.unsaved', 'saveControls.failed'] as const) as key}
      <span aria-hidden="true" data-save-label={key === 'saveControls.saved' ? `${$t(key)} ${widestClock}` : $t(key)} class="invisible col-start-1 row-start-1 whitespace-nowrap px-px before:content-[attr(data-save-label)]"></span>
    {/each}
    <span class="col-start-1 row-start-1 whitespace-nowrap transition-colors duration-300 {$saveError ? 'text-amber-300 font-medium' : 'text-white/50'}">
    {#if $saveError}
      <span title={lastSavedText}>{$t('saveControls.failed')}</span>
    {:else if $saveState === 'saving'}
      <span title={lastSavedText}>{$t('saveControls.saving')}</span>
    {:else if $saveState === 'saved'}
      <span title={lastSavedText}>{$t('saveControls.saved')}</span>{#if lastSavedTime}{' '}<time datetime={lastSavedTime.toISOString()}>{savedClock}</time>{/if}
    {:else}
      <span title={lastSavedText}>{$t('saveControls.unsaved')}</span>
    {/if}
    </span>
  </span>
</div>

{#if $saveError}
  <div role="alert" class="flex flex-wrap items-center gap-3 bg-red-50 border-b border-red-200 px-4 py-3 text-sm text-red-900">
    <span class="flex-1 min-w-48">{$t('saveControls.error')} {projectServiceMessage($saveError, $locale)}</span>
    {#if $saveConflict}
      <button class="font-semibold underline disabled:opacity-50" hidden={$embedUi.active} disabled={$savingCopy} onclick={saveCurrentAsCopy}>{$savingCopy ? $t('saveControls.savingCopy') : $t('saveControls.copy')}</button>
    {:else}
      <button class="font-semibold underline" onclick={save}>{$t('saveControls.retry')}</button>
    {/if}
    <button class="font-semibold underline" onclick={onExportJSON}>{$t('saveControls.backup')}</button>
  </div>
{/if}

<SettingsDialog bind:open={settingsOpen} />
<VersionHistoryPanel bind:open={versionHistoryOpen} />

{#if areaOpen}
<dialog use:modalDialog class="modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/40" aria-label={$t('areaSummary.title')} onclick={(e) => { if (e.target === e.currentTarget) areaOpen = false; }} oncancel={(e) => { e.preventDefault(); areaOpen = false; }}>
  <div class="bg-white rounded-xl shadow-2xl w-[420px] max-w-[calc(100vw-2rem)] max-h-[80vh] overflow-hidden">
    <div class="flex items-center justify-between px-5 py-3 border-b border-gray-200">
      <h2 class="text-base font-semibold text-gray-800">📐 {$t('areaSummary.title')}</h2>
      <button aria-label={$t('areaSummary.close')} onclick={() => areaOpen = false} class="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
    </div>
    <div class="overflow-y-auto max-h-[calc(80vh-52px)] p-1">
      <AreaSummaryPanel />
    </div>
  </div>
</dialog>
{/if}

{#if importError}
  <ImportError title={$t('projectToolbar.openError')} message={importError} onDismiss={() => importError = null} />
{/if}
{#if packageError}<ImportError title={$t('projectToolbar.packageError')} message={packageError} onDismiss={() => packageError = null} />{/if}
{#if packageOpen}<ProjectPackageDialog onclose={() => packageOpen = false} onimported={openImportedPackage} />{/if}
{#if restoreFile}<LibraryRestoreDialog file={restoreFile} onclose={() => restoreFile = null} onrestored={async () => {}} />{/if}
{#if assistantShareProject}<AssistantShareDialog project={assistantShareProject} onclose={() => assistantShareProject = null} />{/if}

<ExportNotice />
