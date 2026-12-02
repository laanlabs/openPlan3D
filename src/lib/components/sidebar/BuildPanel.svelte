<script lang="ts">
  import { furnitureName } from '$lib/i18n/furnitureNames';
  import { t, locale } from '$lib/i18n';
  import { entourageLabels } from '$lib/i18n/entourageLabels';
  import { catalogCategoryLabels, normalizeCatalogSearch } from '$lib/i18n/catalogCategories';
  import { roomPresetLabels, roomTemplateLabels } from '$lib/i18n/roomLabels';
  import { modalDialog } from '$lib/utils/modalDialog';
  import { openProject } from '$lib/services/projectOpening';
  import ImportError from '$lib/components/ImportError.svelte';
  import { onDestroy, tick } from 'svelte';
  import { get } from 'svelte/store';
  import { activateMeasurementTool, selectedTool, placingFurnitureId, placingDoorType, placingWindowType, placingStair, addStair, placingColumn, placingColumnShape, activeFloor, setBackgroundImage, canvasCamX, canvasCamY, placingEntourageId, addCustomEntourage } from '$lib/stores/project';
  import type { Tool } from '$lib/stores/project';
  import { toggleColumnPlacement, toggleStairPlacement } from '$lib/utils/placementArming';
  import type { Door, Window as Win, CustomEntourageDef } from '$lib/models/types';
  import { entourageCatalog, entourageCategories } from '$lib/utils/entourageCatalog';
  import { roomPresets, placePreset } from '$lib/utils/roomPresets';
  import { roomTemplates, placeRoomTemplate } from '$lib/utils/roomTemplates';
  import { furnitureCatalog, furnitureCategories } from '$lib/utils/furnitureCatalog';
  import type { FurnitureDef } from '$lib/utils/furnitureCatalog';
  import FurnitureThumbnail from './FurnitureThumbnail.svelte';
  import CustomModelPanel from './CustomModelPanel.svelte';
  import { createProjectFromRoomPlan, extractRoomJsonFromZip, importRoomPlanFloors, interchangeStateFromRoomPlan, roomPlanImportOptions, roomPlanStoryIndices, validateRoomPlan, ORTHO_VERSION } from '$lib/utils/roomplanImport';
  import { addRoomPlanFloorToFloor, addRoomPlanFloorsToProject, currentProject, selectImportedElements } from '$lib/stores/project';
  import { orderedFloors } from '$lib/utils/floors';
  import { selectableContentIds, type AddedContent } from '$lib/utils/roomplanMerge';
  import { interchangeProjectName } from '$lib/utils/interchange';

  const openingLifetime = new AbortController();
  onDestroy(() => openingLifetime.abort());

  let importError = $state<string | null>(null);
  let largeImageWarning = $state(false);
  let unsupportedImage = $state(false);

  // AreaSummaryPanel moved to top bar dialog
  let activeTab = $state<'draw' | 'rooms' | 'objects'>('draw');
  let constructionOpen = $state(true);
  let selectedCategory = $state<string>('All');
  // RoomPlan import dialog state
  let showImportDialog = $state(false);
  let importFileName = $state('');
  // Raw, not deep state: the import structured-clones parts of the scan, and a reactive proxy cannot be cloned.
  let importJsonData: any = $state.raw(null);
  let optStraighten = $state(true);
  let optOrthogonal = $state(true);
  let optMergeDistance = $state(15);
  /** 'add' stitches the scan into the open plan (issue #103); 'new' opens it as its own project. */
  let importTarget = $state<'new' | 'add'>('new');
  /** Floors in the capture: a single-storey scan goes onto the floor picked here, several go onto their matching levels. */
  let importStoreyCount = $state(1);
  let importFloorId = $state('');
  /** The open plan's floors, lowest first, as the floor switcher lists them. */
  const importFloors = $derived($currentProject ? orderedFloors($currentProject.floors).map(entry => entry.floor) : []);

  function setTool(tool: Tool) {
    if (tool === 'measure' || tool === 'annotate') activateMeasurementTool(tool);
    else selectedTool.set(tool);
    placingFurnitureId.set(null);
  }

  let currentTool = $state<Tool>('select');
  onDestroy(selectedTool.subscribe((t) => { currentTool = t; }));

  let currentPlacing = $state<string | null>(null);
  onDestroy(placingFurnitureId.subscribe((id) => { currentPlacing = id; }));

  function onPresetClick(presetId: string, templateName?: string) {
    const preset = roomPresets.find(p => p.id === presetId);
    if (preset) {
      let cx = 0, cy = 0;
      canvasCamX.subscribe(v => { cx = v; })();
      canvasCamY.subscribe(v => { cy = v; })();
      const template = templateName ? roomTemplates.find(t => t.name === templateName) ?? null : null;
      placeRoomTemplate(preset, { x: cx, y: cy }, template);
    }
  }

  function onFurnitureClick(item: FurnitureDef) {
    selectedTool.set('furniture');
    placingFurnitureId.set(item.id);
    addToRecent(item.id);
  }

  let withFurniture = $state(true);

  let search = $state('');

  // --- Recent Items (localStorage) ---
  const RECENT_KEY = 'o3d_recent_furniture';
  const MAX_RECENT = 10;
  let recentIds = $state<string[]>((() => {
    try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { return []; }
  })());

  function addToRecent(id: string) {
    recentIds = [id, ...recentIds.filter(r => r !== id)].slice(0, MAX_RECENT);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(recentIds)); } catch { /* Blocked or full storage: the list lasts for this session. */ }
  }

  let recentItems = $derived(
    recentIds.map(id => furnitureCatalog.find(f => f.id === id)).filter(Boolean) as FurnitureDef[]
  );

  // --- Favorites (localStorage) ---
  const FAV_KEY = 'o3d_favorite_furniture';
  let favoriteIds = $state<string[]>((() => {
    try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch { return []; }
  })());

  function toggleFavorite(id: string) {
    if (favoriteIds.includes(id)) {
      favoriteIds = favoriteIds.filter(f => f !== id);
    } else {
      favoriteIds = [...favoriteIds, id];
    }
    try { localStorage.setItem(FAV_KEY, JSON.stringify(favoriteIds)); } catch { /* Blocked or full storage: favorites last for this session. */ }
  }

  let favoriteItems = $derived(
    favoriteIds.map(id => furnitureCatalog.find(f => f.id === id)).filter(Boolean) as FurnitureDef[]
  );

  let filtered = $derived(
    (() => {
      const s = normalizeCatalogSearch(search);
      let items = selectedCategory === 'Favorites'
        ? favoriteItems
        : furnitureCatalog.filter((f) => {
            const matchCat = selectedCategory === 'All' || f.category === selectedCategory || f.extraCategories?.includes(selectedCategory);
            return matchCat;
          });
      if (s) {
        items = items.filter(f => [f.name, furnitureName(f.id, $locale), f.category, ...(f.extraCategories ?? []), catalogCategoryLabels[f.category] ? $t(catalogCategoryLabels[f.category]) : f.category]
          .some(value => normalizeCatalogSearch(value).includes(s)));
      }
      return items;
    })()
  );

  const doorCatalog: { type: Door['type']; name: string; desc: string; icon: string }[] = $derived([
    { type: 'single', name: $t('openingCatalog.single'), desc: $t('openingCatalog.singleDescription'), icon: 'M6 3h12v18H6z' },
    { type: 'double', name: $t('openingCatalog.double'), desc: $t('openingCatalog.doubleDescription'), icon: 'M3 3h8v18H3zM13 3h8v18h-8z' },
    { type: 'sliding', name: $t('openingCatalog.sliding'), desc: $t('openingCatalog.slidingDescription'), icon: 'M3 6h18v12H3z' },
    { type: 'french', name: $t('openingCatalog.french'), desc: $t('openingCatalog.frenchDescription'), icon: 'M3 3h8v18H3zM13 3h8v18h-8z' },
    { type: 'pocket', name: $t('openingCatalog.pocket'), desc: $t('openingCatalog.pocketDescription'), icon: 'M6 3h12v18H6z' },
    { type: 'bifold', name: $t('openingCatalog.bifold'), desc: $t('openingCatalog.bifoldDescription'), icon: 'M3 3h5v18H3zM9 3h6v18H9zM16 3h5v18h-5z' },
    { type: 'opening', name: $t('openingCatalog.doorway'), desc: $t('openingCatalog.doorwayDescription'), icon: 'M6 3h2v18H6zM16 3h2v18h-2z' },
    { type: 'garage', name: $t('openingCatalog.garage'), desc: $t('openingCatalog.garageDescription'), icon: 'M3 5h18v14H3zM5 9h14M5 13h14M5 17h14' },
  ]);

  const windowCatalog: { type: Win['type']; name: string; desc: string }[] = $derived([
    { type: 'standard', name: $t('openingCatalog.standard'), desc: '120×120cm' },
    { type: 'fixed', name: $t('openingCatalog.fixed'), desc: '100×100cm' },
    { type: 'casement', name: $t('openingCatalog.casement'), desc: '80×130cm' },
    { type: 'sliding', name: $t('openingCatalog.sliding'), desc: '180×120cm' },
    { type: 'bay', name: $t('openingCatalog.bay'), desc: '200×150cm' },
  ]);

  let selectedDoorType = $state<Door['type']>('single');
  let selectedWindowType = $state<Win['type']>('standard');

  function setDoorType(type: Door['type']) {
    selectedDoorType = type;
    placingDoorType.set(type);
    setTool('door');
  }

  function setWindowType(type: Win['type']) {
    selectedWindowType = type;
    placingWindowType.set(type);
    setTool('window');
  }

  let isPlacingStair = $state(false);
  onDestroy(placingStair.subscribe(v => { isPlacingStair = v; }));

  // Entourage (2D presentation symbols)
  let placingEntId = $state<string | null>(null);
  onDestroy(placingEntourageId.subscribe(v => { placingEntId = v; }));
  let customEntDefs = $state<CustomEntourageDef[]>([]);
  onDestroy(currentProject.subscribe(p => { customEntDefs = p?.customEntourage ?? []; }));
  let entourageFileInput = $state<HTMLInputElement | null>(null);

  function armEntourage(id: string) {
    placingEntourageId.set(placingEntId === id ? null : id);
    setTool('select');
  }

  let symbolUploadError = $state<'tooLarge' | 'readFailed' | 'invalid' | null>(null);

  function onEntourageUpload(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    symbolUploadError = null;
    if (file.size > 2 * 1024 * 1024) { symbolUploadError = 'tooLarge'; return; }
    const reader = new FileReader();
    reader.onerror = () => { symbolUploadError = 'readFailed'; };
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => { symbolUploadError = 'invalid'; };
      img.onload = () => {
        const aspect = img.naturalHeight / img.naturalWidth || 1;
        const id = addCustomEntourage(file.name.replace(/\.[^.]+$/, ''), dataUrl, aspect);
        placingEntourageId.set(id);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  let isPlacingColumn = $state(false);
  onDestroy(placingColumn.subscribe(v => { isPlacingColumn = v; }));
  let placingColShape = $state<'round' | 'square'>('round');
  onDestroy(placingColumnShape.subscribe(v => { placingColShape = v; }));
  const columnArmed = (shape: 'round' | 'square') => isPlacingColumn && placingColShape === shape;

  /** PNG, JPEG and GIF reach the iPhone package unchanged; any other decodable pick (WebP, BMP, …) is re-encoded as PNG so the package never drops it. */
  async function tracingImageDataUrl(file: File): Promise<string | undefined> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    if (/^data:image\/(?:png|jpeg|gif);base64,/.test(dataUrl)) return dataUrl;
    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    // Bound the canvas so a huge WebP or BMP cannot exhaust memory.
    const scale = Math.min(1, Math.sqrt(24_000_000 / (image.naturalWidth * image.naturalHeight)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale); canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) return undefined;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const png = canvas.toDataURL('image/png');
    return png.startsWith('data:image/png;base64,') ? png : undefined;
  }

  function onImportImage() {
    const input = document.createElement('input');
    input.type = 'file';
    // The formats a project package shares with iPhone, plus WebP, which is re-encoded as PNG.
    input.accept = 'image/png,image/jpeg,image/gif,image/webp';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      unsupportedImage = false;
      const dataUrl = await tracingImageDataUrl(file).catch(() => undefined);
      if (!dataUrl) { unsupportedImage = true; return; }
      // A large image still imports; the note under the button replaces the old blocking alert.
      largeImageWarning = dataUrl.length * 3 / 4 > 5 * 1024 * 1024;
      setBackgroundImage({ dataUrl, position: { x: 0, y: 0 }, scale: 1, opacity: 0.4, rotation: 0, locked: false });
    };
    input.click();
  }

  async function onImportRoomPlan() {
    importError = null;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.zip';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        let jsonData: any;
        if (/\.zip$/i.test(file.name)) {
          jsonData = await extractRoomJsonFromZip(file);
        } else {
          const text = await file.text();
          jsonData = JSON.parse(text);
        }
        validateRoomPlan(jsonData);
        const options = roomPlanImportOptions(jsonData);
        optStraighten = options.straighten ?? true;
        optOrthogonal = options.orthogonal ?? true;
        optMergeDistance = options.mergeDistance ?? 15;
        importJsonData = jsonData;
        importStoreyCount = roomPlanStoryIndices(jsonData).length;
        importFloorId = get(currentProject)?.activeFloorId ?? '';
        importFileName = file.name.replace(/\.(json|zip)$/, '');
        showImportDialog = true;
      } catch (e: any) {
        importError = e.message;
      }
    };
    input.click();
  }

  async function confirmImport() {
    if (!importJsonData) return;
    const input = importJsonData;
    importError = null;
    const options = { straighten: optStraighten, orthogonal: optOrthogonal, mergeDistance: optMergeDistance };
    let added: AddedContent[] = [];
    try {
      if (importTarget === 'add') {
        // Stitch the scan into the open plan beside its current content; one Undo removes it again.
        // The file's sibling block, attributes, defaults and notes travel with the scan.
        // A single-storey scan goes onto the floor picked in the dialog, whatever level it was scanned as.
        const floors = importRoomPlanFloors(input, options), interchange = interchangeStateFromRoomPlan(input);
        const onPickedFloor = floors.length === 1 && get(currentProject)?.floors.some(f => f.id === importFloorId);
        added = (onPickedFloor ? addRoomPlanFloorToFloor(floors[0], importFloorId, undefined, interchange)
          : addRoomPlanFloorsToProject(floors, undefined, interchange)).added;
        selectAddedContent(added);
      } else {
        // Create a new project for the imported data instead of merging into current
        const projectName = interchangeProjectName(input, importFileName ? importFileName.replace(/\.(json|zip)$/i, '') : 'RoomPlan Import');
        await openProject(() => createProjectFromRoomPlan(input, projectName, options), 'import', openingLifetime.signal);
      }
    } catch (e: any) {
      if (importJsonData === input) importError = e.message;
    }
    if (importJsonData === input) {
      showImportDialog = false;
      importJsonData = null;
      if (added.some(entry => entry.ids.length)) await revealPlan();
    }
  }

  /** Show the stitched scan on its floor and select it, so it can be moved or rotated into place. */
  function selectAddedContent(added: AddedContent[]) {
    const first = added.find(entry => entry.ids.length), project = get(currentProject);
    if (!first || !project) return;
    const floor = project.floors.find(f => f.id === first.floorId);
    // Switches floor when needed and always leaves the select tool active with nothing being placed.
    selectImportedElements(first.floorId, floor ? selectableContentIds(floor, first.ids) : []);
  }

  /** The canvas owns its camera; its Zoom to Fit shortcut shows the plan and the new scan together once the dialog is gone. */
  async function revealPlan() {
    await tick();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
  }

  function cancelImport() {
    showImportDialog = false;
    importJsonData = null;
  }

  // --- Hover Preview Tooltip ---
  let hoveredItem = $state<FurnitureDef | null>(null);
  let hoverTimeout = $state<ReturnType<typeof setTimeout> | null>(null);
  let hoverPos = $state<{ x: number; y: number }>({ x: 0, y: 0 });
  let showPreview = $state(false);

  function onItemMouseEnter(e: MouseEvent, item: FurnitureDef) {
    if (hoverTimeout) clearTimeout(hoverTimeout);
    hoveredItem = item;
    updateHoverPos(e);
    hoverTimeout = setTimeout(() => { showPreview = true; }, 300);
  }

  function onItemMouseMove(e: MouseEvent) {
    updateHoverPos(e);
  }

  function onItemMouseLeave() {
    if (hoverTimeout) clearTimeout(hoverTimeout);
    hoverTimeout = null;
    showPreview = false;
    hoveredItem = null;
  }

  function updateHoverPos(e: MouseEvent) {
    const sidebarRight = 256; // w-64 = 16rem = 256px
    const viewportW = window.innerWidth;
    const tooltipW = 220;
    // Position to the right of sidebar, or left if no space
    const x = (sidebarRight + tooltipW + 8) < viewportW ? sidebarRight + 8 : -tooltipW - 8;
    // Vertically align near the mouse, clamped to viewport
    const y = Math.min(Math.max(e.clientY - 40, 8), window.innerHeight - 200);
    hoverPos = { x, y };
  }

  const categoryColors: Record<string, string> = {
    'Living Room': '#a78bfa',
    'Bedroom': '#60a5fa',
    'Kitchen': '#f87171',
    'Bathroom': '#93c5fd',
    'Office': '#34d399',
    'Dining': '#f59e0b',
    'Decor': '#c2956b',
    'Lighting': '#fbbf24',
    'Outdoor Furniture': '#b45309',
    'Landscaping': '#16a34a',
    'Fencing': '#a16207',
    'Structures': '#6b7280',
    'Electrical': '#2563eb',
    'Plumbing': '#0ea5e9',
  };
</script>

<div class="w-64 bg-surface border-r border-border flex flex-col h-full overflow-hidden">
  <!-- Tabs -->
  <div class="flex border-b border-border">
    <button
      class="flex-1 py-2.5 text-xs font-semibold uppercase tracking-wide {activeTab === 'draw' ? 'text-text-primary border-b-2 border-primary bg-primary-soft' : 'text-text-secondary hover:text-text-primary'}"
      onclick={() => activeTab = 'draw'}
    >{$t('buildTools.build')}</button>
    <button
      class="flex-1 py-2.5 text-xs font-semibold uppercase tracking-wide {activeTab === 'rooms' ? 'text-text-primary border-b-2 border-primary bg-primary-soft' : 'text-text-secondary hover:text-text-primary'}"
      onclick={() => activeTab = 'rooms'}
    >{$t('buildTools.rooms')}</button>
    <button
      class="flex-1 py-2.5 text-xs font-semibold uppercase tracking-wide {activeTab === 'objects' ? 'text-text-primary border-b-2 border-primary bg-primary-soft' : 'text-text-secondary hover:text-text-primary'}"
      onclick={() => activeTab = 'objects'}
    >{$t('buildTools.objects')}</button>
  </div>

  <div class="flex-1 overflow-y-auto p-3">
    {#if activeTab === 'draw'}
      <div class="space-y-1">
        <h3 class="text-xs font-semibold text-text-tertiary uppercase mb-2">{$t('buildTools.tools')}</h3>
        <button
          class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors {currentTool === 'select' ? 'bg-primary-soft text-text-primary ring-1 ring-primary/30' : 'hover:bg-surface-muted text-text-primary'}"
          onclick={() => setTool('select')}
        >
          <div class="w-9 h-9 rounded-lg bg-surface-muted flex items-center justify-center {currentTool === 'select' ? 'bg-primary-soft' : ''}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/><path d="M13 13l6 6"/></svg>
          </div>
          <div class="text-left">
            <div class="font-medium">{$t('buildTools.select')} <span class="text-text-tertiary text-xs ml-1">V</span></div>
            <div class="text-xs text-text-tertiary">{$t('buildTools.selectHelp')}</div>
          </div>
        </button>
        <button
          class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors {currentTool === 'wall' ? 'bg-primary-soft text-text-primary ring-1 ring-primary/30' : 'hover:bg-surface-muted text-text-primary'}"
          onclick={() => setTool('wall')}
        >
          <div class="w-9 h-9 rounded-lg bg-surface-muted flex items-center justify-center {currentTool === 'wall' ? 'bg-primary-soft' : ''}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="8" rx="1"/><line x1="7" y1="8" x2="7" y2="16"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="17" y1="8" x2="17" y2="16"/></svg>
          </div>
          <div class="text-left">
            <div class="font-medium">{$t('buildTools.wall')} <span class="text-text-tertiary text-xs ml-1">W</span></div>
            <div class="text-xs text-text-tertiary">{$t('buildTools.wallHelp')}</div>
          </div>
        </button>

        <h3 class="text-xs font-semibold text-text-tertiary uppercase mb-2 mt-3">{$t('buildTools.structure')}</h3>
        <button
          class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors {isPlacingStair ? 'bg-primary-soft text-text-primary ring-1 ring-primary/30' : 'hover:bg-surface-muted text-text-primary'}"
          aria-pressed={isPlacingStair}
          onclick={toggleStairPlacement}
        >
          <div class="w-9 h-9 rounded-lg bg-surface-muted flex items-center justify-center {isPlacingStair ? 'bg-primary-soft' : ''}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 5h-5V2h-3v6h-4V5H7v6H2v3h5v3h3v-3h4v3h3v-6h5z"/></svg>
          </div>
          <div class="text-left">
            <div class="font-medium">{$t('buildTools.stairs')}</div>
            <div class="text-xs text-text-tertiary">{$t('buildTools.stairsHelp')}</div>
          </div>
        </button>

        <div class="flex gap-2">
          <button
            class="flex-1 flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm transition-colors {columnArmed('round') ? 'bg-primary-soft text-text-primary ring-1 ring-primary/30' : 'hover:bg-surface-muted text-text-primary'}"
            aria-pressed={columnArmed('round')}
            onclick={() => toggleColumnPlacement('round')}
          >
            <div class="w-9 h-9 rounded-lg bg-surface-muted flex items-center justify-center {columnArmed('round') ? 'bg-primary-soft' : ''}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="6"/><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>
            </div>
            <div class="text-left">
              <div class="font-medium text-xs">{$t('buildTools.round')}</div>
            </div>
          </button>
          <button
            class="flex-1 flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm transition-colors {columnArmed('square') ? 'bg-primary-soft text-text-primary ring-1 ring-primary/30' : 'hover:bg-surface-muted text-text-primary'}"
            aria-pressed={columnArmed('square')}
            onclick={() => toggleColumnPlacement('square')}
          >
            <div class="w-9 h-9 rounded-lg bg-surface-muted flex items-center justify-center {columnArmed('square') ? 'bg-primary-soft' : ''}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="6" width="12" height="12"/><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>
            </div>
            <div class="text-left">
              <div class="font-medium text-xs">{$t('buildTools.square')}</div>
            </div>
          </button>
        </div>

        <h3 class="text-xs font-semibold text-text-tertiary uppercase mb-2 mt-3">{$t('buildTools.annotate')}</h3>
        <button
          class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors {currentTool === 'text' ? 'bg-primary-soft text-text-primary ring-1 ring-primary/30' : 'hover:bg-surface-muted text-text-primary'}"
          onclick={() => setTool('text')}
        >
          <div class="w-9 h-9 rounded-lg bg-surface-muted flex items-center justify-center {currentTool === 'text' ? 'bg-primary-soft' : ''}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V4h16v3"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="8" y1="20" x2="16" y2="20"/></svg>
          </div>
          <div class="text-left">
            <div class="font-medium">{$t('buildTools.text')}</div>
            <div class="text-xs text-text-tertiary">{$t('buildTools.textHelp')}</div>
          </div>
        </button>

        <button
          class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors {currentTool === 'annotate' ? 'bg-primary-soft text-text-primary ring-1 ring-primary/30' : 'hover:bg-surface-muted text-text-primary'}"
          onclick={() => setTool('annotate')}
        >
          <div class="w-9 h-9 rounded-lg bg-surface-muted flex items-center justify-center {currentTool === 'annotate' ? 'bg-primary-soft' : ''}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><line x1="16" y1="5" x2="22" y2="5"/><line x1="19" y1="2" x2="19" y2="8"/><line x1="3" y1="12" x2="12" y2="12"/></svg>
          </div>
          <div class="text-left">
            <div class="font-medium">{$t('buildTools.dimension')}</div>
            <div class="text-xs text-text-tertiary">{$t('buildTools.dimensionHelp')}</div>
          </div>
        </button>
        <button
          class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors {currentTool === 'measure' ? 'bg-primary-soft text-text-primary ring-1 ring-primary/30' : 'hover:bg-surface-muted text-text-primary'}"
          onclick={() => setTool('measure')}
        >
          <div class="w-9 h-9 rounded-lg bg-surface-muted flex items-center justify-center {currentTool === 'measure' ? 'bg-primary-soft' : ''}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h5l2-7 4 14 2-7h7"/></svg>
          </div>
          <div class="text-left">
            <div class="font-medium">{$t('buildTools.measure')}</div>
            <div class="text-xs text-text-tertiary">{$t('buildTools.measureHelp')}</div>
          </div>
        </button>

        <h3 class="text-xs font-semibold text-text-tertiary uppercase mb-2 mt-3">{$t('buildTools.import')}</h3>
        <button
          class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors hover:bg-surface-muted text-text-primary"
          onclick={onImportImage}
        >
          <div class="w-9 h-9 rounded-lg bg-surface-muted flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
          </div>
          <div class="text-left">
            <div class="font-medium">{$t('buildTools.image')}</div>
            <div class="text-xs text-text-tertiary">{$t('buildTools.imageHelp')}</div>
          </div>
        </button>
        {#if largeImageWarning}
          <div role="status" class="mb-1 flex items-start justify-between gap-2 rounded-lg bg-error/10 px-3 py-2 text-xs text-error">
            <p><span class="font-semibold">{$t('buildTools.largeImageTitle')}</span> {$t('buildTools.largeImage')}</p>
            <button aria-label={$t('buildTools.largeImageDismiss')} class="rounded px-1 hover:bg-error/20" onclick={() => largeImageWarning = false}>✕</button>
          </div>
        {/if}
        {#if unsupportedImage}
          <div role="alert" class="mb-1 flex items-start justify-between gap-2 rounded-lg bg-error/10 px-3 py-2 text-xs text-error">
            <p>{$t('buildTools.imageUnsupported')}</p>
            <button aria-label={$t('buildTools.largeImageDismiss')} class="rounded px-1 hover:bg-error/20" onclick={() => unsupportedImage = false}>✕</button>
          </div>
        {/if}
        <button
          class="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors hover:bg-surface-muted text-text-primary"
          onclick={onImportRoomPlan}
        >
          <div class="w-9 h-9 rounded-lg bg-surface-muted flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          </div>
          <div class="text-left">
            <div class="font-medium">{$t('buildTools.roomplan')}</div>
            <div class="text-xs text-text-tertiary">{$t('buildTools.roomplanHelp')}</div>
          </div>
        </button>

        <button
          class="w-full flex items-center justify-between px-1 py-2 mt-3"
          onclick={() => constructionOpen = !constructionOpen}
        >
          <h3 class="text-xs font-semibold text-text-tertiary uppercase">{$t('layers.doors')}</h3>
          <span class="text-text-tertiary text-xs">{constructionOpen ? '▼' : '▶'}</span>
        </button>

        {#if constructionOpen}
          <div class="grid grid-cols-2 gap-2 mb-3">
            {#each doorCatalog as dc}
              <button
                class="flex flex-col items-center gap-1 p-2.5 rounded-lg border-2 transition-colors cursor-grab active:cursor-grabbing {currentTool === 'door' && selectedDoorType === dc.type ? 'border-primary bg-primary-soft' : 'border-border hover:border-border'}"
                onclick={() => setDoorType(dc.type)}
                draggable="true"
                ondragstart={(e) => { e.dataTransfer?.setData('application/o3d-type', 'door'); e.dataTransfer?.setData('application/o3d-id', dc.type); }}
              >
                <div class="w-9 h-9 rounded-lg bg-amber-50 flex items-center justify-center">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#92400e" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="{dc.icon}"/></svg>
                </div>
                <span class="text-xs font-medium text-text-secondary">{dc.name}</span>
                <span class="text-[10px] text-text-tertiary">{dc.desc}</span>
              </button>
            {/each}
          </div>

          <h3 class="text-xs font-semibold text-text-tertiary uppercase mb-2">{$t('layers.windows')}</h3>
          <div class="grid grid-cols-2 gap-2">
            {#each windowCatalog as wc}
              <button
                class="flex flex-col items-center gap-1 p-2.5 rounded-lg border-2 transition-colors cursor-grab active:cursor-grabbing {currentTool === 'window' && selectedWindowType === wc.type ? 'border-primary bg-primary-soft' : 'border-border hover:border-border'}"
                onclick={() => setWindowType(wc.type)}
                draggable="true"
                ondragstart={(e) => { e.dataTransfer?.setData('application/o3d-type', 'window'); e.dataTransfer?.setData('application/o3d-id', wc.type); }}
              >
                <div class="w-9 h-9 rounded-lg bg-cyan-50 flex items-center justify-center">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0e7490" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="1"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="3" y1="12" x2="21" y2="12"/></svg>
                </div>
                <span class="text-xs font-medium text-text-secondary">{wc.name}</span>
                <span class="text-[10px] text-text-tertiary">{wc.desc}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>

    {:else if activeTab === 'rooms'}
      <div class="space-y-2">
        <h3 class="text-xs font-semibold text-text-tertiary uppercase mb-2">{$t('roomChoices.presets')}</h3>
        <p class="text-xs text-text-tertiary mb-3">{$t('roomChoices.presetsHelp')}</p>
        <div class="grid grid-cols-2 gap-2">
          {#each roomPresets as preset}
            <button
              class="flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 border-border hover:border-primary/40 hover:bg-primary-soft transition-colors cursor-grab active:cursor-grabbing"
              onclick={() => onPresetClick(preset.id)}
              draggable="true"
              ondragstart={(e) => { e.dataTransfer?.setData('application/o3d-type', 'room'); e.dataTransfer?.setData('application/o3d-id', preset.id); }}
            >
              <div class="w-12 h-12 rounded-lg bg-surface-muted flex items-center justify-center text-2xl font-mono">{preset.icon}</div>
              <span class="text-xs font-medium text-text-secondary">{roomPresetLabels[preset.id] ? $t(roomPresetLabels[preset.id]) : preset.name}</span>
            </button>
          {/each}
        </div>

        <hr class="my-3 border-border" />

        <h3 class="text-xs font-semibold text-text-tertiary uppercase mb-2">{$t('roomChoices.templates')}</h3>
        <p class="text-xs text-text-tertiary mb-3">{$t('roomChoices.templatesHelp')}</p>
        <div class="grid grid-cols-2 gap-2">
          {#each roomTemplates as tmpl}
            <button
              class="flex flex-col items-center gap-1.5 p-3 rounded-lg border-2 border-border hover:border-primary/40 hover:bg-primary-soft transition-colors cursor-grab active:cursor-grabbing"
              onclick={() => onPresetClick(tmpl.presetId, tmpl.name)}
              draggable="true"
              ondragstart={(e) => { e.dataTransfer?.setData('application/o3d-type', 'room-template'); e.dataTransfer?.setData('application/o3d-id', tmpl.name); }}
            >
              <div class="w-12 h-12 rounded-lg bg-primary-soft flex items-center justify-center text-lg">
                {#if tmpl.name === 'Living Room'}🛋️
                {:else if tmpl.name === 'Bedroom'}🛏️
                {:else if tmpl.name === 'Kitchen'}🍳
                {:else if tmpl.name === 'Bathroom'}🛁
                {:else if tmpl.name === 'Office'}🖥️
                {:else if tmpl.name === 'Dining Room'}🍽️
                {:else}🏠
                {/if}
              </div>
              <span class="text-xs font-medium text-text-secondary">{roomTemplateLabels[tmpl.name] ? $t(roomTemplateLabels[tmpl.name]) : tmpl.name}</span>
              <span class="text-[10px] text-text-tertiary">{$t(tmpl.furniture.length === 1 ? 'roomChoices.item' : 'roomChoices.items', { count: tmpl.furniture.length })}</span>
            </button>
          {/each}
        </div>
      </div>

    {:else if activeTab === 'objects'}
      <div class="space-y-2">
        <CustomModelPanel />
        <!-- Search with clear button and result count -->
        <div class="relative">
          <input
            type="text"
            placeholder={$t('objectControls.search')} aria-label={$t('objectControls.search')}
            class="w-full px-3 py-2 pr-8 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none"
            bind:value={search}
          />
          {#if search}
            <button
              class="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-secondary w-5 h-5 flex items-center justify-center rounded-full hover:bg-surface-muted"
              onclick={() => search = ''}
              title={$t('objectControls.clear')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          {/if}
        </div>
        {#if search}
          <div class="text-[10px] text-text-tertiary px-1">{$t(filtered.length === 1 ? 'objectControls.result' : 'objectControls.results', { count: filtered.length, query: search })}</div>
        {/if}
        <!-- Category filter -->
        <div class="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
          <button
            class="px-2 py-0.5 rounded-full text-[10px] font-medium {selectedCategory === 'All' ? 'bg-primary text-on-primary' : 'bg-surface-muted text-text-secondary hover:bg-border'}"
            onclick={() => selectedCategory = 'All'}
          >{$t('objectControls.all')}</button>
          <button
            class="px-2 py-0.5 rounded-full text-[10px] font-medium {selectedCategory === 'Favorites' ? 'bg-rating text-text-primary' : 'bg-surface-muted text-text-secondary hover:bg-surface-muted'}"
            onclick={() => selectedCategory = 'Favorites'}
          >♥ {$t('objectControls.favorites')}{favoriteIds.length ? ` (${favoriteIds.length})` : ''}</button>
          {#each furnitureCategories as cat}
            <button
              class="px-2 py-0.5 rounded-full text-[10px] font-medium {selectedCategory === cat ? 'text-white' : 'text-text-secondary hover:bg-surface-muted'}"
              style={selectedCategory === cat ? `background-color: ${categoryColors[cat] ?? '#6b7280'}` : 'background-color: #f3f4f6'}
              onclick={() => selectedCategory = cat}
            >{catalogCategoryLabels[cat] ? $t(catalogCategoryLabels[cat]) : cat}</button>
          {/each}
        </div>

        <!-- Recent Items -->
        {#if !search && selectedCategory === 'All' && recentItems.length > 0}
          <div class="mt-1">
            <h4 class="text-[10px] font-semibold text-text-tertiary uppercase mb-1.5">{$t('objectControls.recent')}</h4>
            <div class="grid grid-cols-2 gap-2">
              {#each recentItems as item}
                <div class="relative">
                  <button
                    class="w-full h-full flex flex-col items-center gap-1 p-2.5 rounded-lg border-2 transition-colors cursor-grab active:cursor-grabbing {currentPlacing === item.id ? 'border-primary bg-primary-soft ring-1 ring-primary/30' : 'border-border hover:border-primary/40 hover:bg-primary-soft'}"
                    onclick={() => onFurnitureClick(item)}
                    draggable="true"
                    ondragstart={(e) => { e.dataTransfer?.setData('application/o3d-type', 'furniture'); e.dataTransfer?.setData('application/o3d-id', item.id); }}
                    onmouseenter={(e) => onItemMouseEnter(e, item)}
                    onmousemove={onItemMouseMove}
                    onmouseleave={onItemMouseLeave}
                  >
                    <div class="w-10 h-10"><FurnitureThumbnail catalogId={item.id} name={furnitureName(item.id, $locale)} color={item.color} /></div>
                    <span class="text-[10px] font-medium text-text-secondary leading-tight text-center">{furnitureName(item.id, $locale)}</span>
                  </button>
                  <button
                    class="absolute top-1 right-1 text-[12px] leading-none cursor-pointer {favoriteIds.includes(item.id) ? 'text-rating' : 'text-text-tertiary hover:text-rating'}"
                    onclick={() => toggleFavorite(item.id)}
                    aria-label={$t(favoriteIds.includes(item.id) ? 'objectControls.remove' : 'objectControls.add', { name: furnitureName(item.id, $locale) })}
                    aria-pressed={favoriteIds.includes(item.id)}
                    title={$t(favoriteIds.includes(item.id) ? 'objectControls.removeHint' : 'objectControls.addHint')}
                  >{favoriteIds.includes(item.id) ? '♥' : '♡'}</button>
                </div>
              {/each}
            </div>
          </div>
          <hr class="border-border" />
        {/if}

        <!-- Catalog grid -->
        <div class="grid grid-cols-2 gap-2 mt-2">
          {#each filtered as item}
            {@const s = search.toLowerCase()}
            <div class="relative">
              <button
                class="w-full h-full flex flex-col items-center gap-1 p-3 rounded-lg border-2 transition-colors cursor-grab active:cursor-grabbing {currentPlacing === item.id ? 'border-primary bg-primary-soft ring-1 ring-primary/30' : 'border-border hover:border-primary/40 hover:bg-primary-soft'}"
                onclick={() => onFurnitureClick(item)}
                draggable="true"
                ondragstart={(e) => { e.dataTransfer?.setData('application/o3d-type', 'furniture'); e.dataTransfer?.setData('application/o3d-id', item.id); }}
                onmouseenter={(e) => onItemMouseEnter(e, item)}
                onmousemove={onItemMouseMove}
                onmouseleave={onItemMouseLeave}
              >
                <div class="w-12 h-12"><FurnitureThumbnail catalogId={item.id} name={furnitureName(item.id, $locale)} color={item.color} /></div>
                {#if s && furnitureName(item.id, $locale).toLowerCase().includes(s)}
                  {@const idx = furnitureName(item.id, $locale).toLowerCase().indexOf(s)}
                  <span class="text-xs font-medium text-text-secondary">{furnitureName(item.id, $locale).slice(0, idx)}<mark class="bg-rating/30 text-text-primary rounded-sm px-0.5">{furnitureName(item.id, $locale).slice(idx, idx + s.length)}</mark>{furnitureName(item.id, $locale).slice(idx + s.length)}</span>
                {:else}
                  <span class="text-xs font-medium text-text-secondary">{furnitureName(item.id, $locale)}</span>
                {/if}
                <span class="text-[10px] text-text-tertiary">{item.width}×{item.depth}cm</span>
              </button>
              <button
                class="absolute top-1 right-1 text-[12px] leading-none cursor-pointer {favoriteIds.includes(item.id) ? 'text-rating' : 'text-text-tertiary hover:text-rating'}"
                onclick={() => toggleFavorite(item.id)}
                aria-label={$t(favoriteIds.includes(item.id) ? 'objectControls.remove' : 'objectControls.add', { name: furnitureName(item.id, $locale) })}
                aria-pressed={favoriteIds.includes(item.id)}
                title={$t(favoriteIds.includes(item.id) ? 'objectControls.removeHint' : 'objectControls.addHint')}
              >{favoriteIds.includes(item.id) ? '♥' : '♡'}</button>
            </div>
          {/each}
        </div>

        <!-- Entourage: 2D presentation symbols (people, cars, planting) -->
        <div class="pt-3 mt-2 border-t border-border">
          <h3 class="text-xs font-semibold text-text-tertiary uppercase mb-2">{$t('entourageLabels.title')}</h3>
          {#each entourageCategories as cat}
            {@const defs = entourageCatalog.filter(d => d.category === cat.key)}
            <div class="mb-2">
              <span class="text-[10px] font-medium text-text-secondary">{cat.icon} {$t(`entourageLabels.${cat.key}`)}</span>
              <div class="grid grid-cols-3 gap-1.5 mt-1">
                {#each defs as def}
                  {@const name = entourageLabels[def.id] ? $t(entourageLabels[def.id]) : def.name}
                  <button
                    class="p-1.5 rounded-lg border text-center hover:border-primary/40 hover:bg-primary-soft transition-colors {placingEntId === def.id ? 'border-primary bg-primary-soft ring-1 ring-primary/30' : 'border-border'}"
                    title={$t('entourageLabels.placeHint', { name, width: def.width })}
                    onclick={() => armEntourage(def.id)}
                  >
                    <svg viewBox="0 0 100 {Math.round(100 * def.aspect)}" class="w-full h-8 text-text-secondary" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
                      {#each def.paths as d}<path d={d} />{/each}
                    </svg>
                    <span class="text-[9px] text-text-secondary leading-tight block truncate">{name}</span>
                  </button>
                {/each}
              </div>
            </div>
          {/each}
          {#if customEntDefs.length}
            <div class="mb-2">
              <span class="text-[10px] font-medium text-text-secondary">🖼️ {$t('entourageLabels.custom')}</span>
              <div class="grid grid-cols-3 gap-1.5 mt-1">
                {#each customEntDefs as def}
                  <button
                    class="p-1.5 rounded-lg border text-center hover:border-primary/40 hover:bg-primary-soft transition-colors {placingEntId === def.id ? 'border-primary bg-primary-soft ring-1 ring-primary/30' : 'border-border'}"
                    title={def.name}
                    onclick={() => armEntourage(def.id)}
                  >
                    <img src={def.dataUrl} alt={def.name} class="w-full h-8 object-contain" />
                    <span class="text-[9px] text-text-secondary leading-tight block truncate">{def.name}</span>
                  </button>
                {/each}
              </div>
            </div>
          {/if}
          <button
            class="w-full py-1.5 border border-dashed border-border rounded-lg text-xs text-text-secondary hover:border-primary/40 hover:text-primary transition-colors"
            onclick={() => entourageFileInput?.click()}
          >+ {$t('entourageLabels.upload')}</button>
          {#if symbolUploadError}<p role="alert" class="text-xs text-error">{$t(`entourageLabels.${symbolUploadError}`)}</p>{/if}
          <input type="file" accept="image/png,image/jpeg,image/webp" class="hidden" bind:this={entourageFileInput} onchange={onEntourageUpload} />
        </div>
      </div>
    {/if}
  </div>
</div>

<!-- Furniture Hover Preview Tooltip -->
{#if showPreview && hoveredItem}
  {@const item = hoveredItem}
  <div
    class="fixed z-50 pointer-events-none"
    style="left: {hoverPos.x}px; top: {hoverPos.y}px;"
  >
    <div class="bg-surface rounded-xl shadow-2xl border border-border overflow-hidden" style="width: 220px;">
      <div class="w-full h-[120px] bg-surface-muted flex items-center justify-center p-3">
        <div class="w-full h-full"><FurnitureThumbnail catalogId={item.id} name={furnitureName(item.id, $locale)} color={item.color} /></div>
      </div>
      <div class="p-3 space-y-1.5">
        <div class="flex items-center gap-2">
          <span class="text-sm font-semibold text-text-primary">{furnitureName(item.id, $locale)}</span>
          <span
            class="px-1.5 py-0.5 rounded-full text-[9px] font-semibold text-white"
            style="background-color: {categoryColors[item.category] ?? '#6b7280'}"
          >{catalogCategoryLabels[item.category] ? $t(catalogCategoryLabels[item.category]) : item.category}</span>
        </div>
        <div class="text-xs text-text-secondary">
          {item.width} × {item.depth} × {item.height} cm
        </div>
      </div>
    </div>
  </div>
{/if}

<!-- RoomPlan Import Options Dialog -->
{#if showImportDialog}
  <dialog use:modalDialog class="modal-overlay fixed inset-0 bg-overlay z-50 flex items-center justify-center" aria-label={$t('roomPlanDialog.title')} onclick={(e) => { if (e.target === e.currentTarget) cancelImport(); }} oncancel={(e) => { e.preventDefault(); cancelImport(); }}>
    <div class="bg-surface rounded-xl shadow-2xl w-80 max-w-[calc(100vw-2rem)] max-h-[85vh] overflow-auto p-5">
      <h3 class="text-sm font-bold text-text-primary mb-1">{$t('roomPlanDialog.title')}</h3>
      <p class="text-xs text-text-tertiary mb-4">{importFileName}</p>

      <div class="space-y-3">
        <fieldset class="space-y-2 pb-3 border-b border-border">
          <legend class="text-xs text-text-secondary mb-1">{$t('roomPlanDialog.target')}</legend>
          <label class="flex items-start gap-2.5 cursor-pointer">
            <input type="radio" name="roomplan-target" value="new" bind:group={importTarget} class="accent-primary mt-0.5" />
            <div>
              <div class="text-sm font-medium text-text-primary">{$t('roomPlanDialog.newProject')}</div>
              <div class="text-xs text-text-tertiary">{$t('roomPlanDialog.newProjectHelp')}</div>
            </div>
          </label>
          <label class="flex items-start gap-2.5 cursor-pointer">
            <input type="radio" name="roomplan-target" value="add" bind:group={importTarget} class="accent-primary mt-0.5" />
            <div>
              <div class="text-sm font-medium text-text-primary">{$t('roomPlanDialog.addToPlan')}</div>
              <div class="text-xs text-text-tertiary">{$t('roomPlanDialog.addToPlanHelp')}</div>
            </div>
          </label>
          {#if importTarget === 'add'}
            {#if importStoreyCount === 1}
              <label class="block pl-6">
                <div class="text-xs text-text-secondary mb-1">{$t('roomPlanDialog.floor')}</div>
                <select bind:value={importFloorId} class="w-full px-2 py-1 border border-border rounded text-sm bg-surface">
                  {#each importFloors as floor (floor.id)}
                    <option value={floor.id}>{floor.id === $currentProject?.activeFloorId ? $t('roomPlanDialog.floorCurrent', { name: floor.name }) : floor.name}</option>
                  {/each}
                </select>
              </label>
            {:else}
              <p class="pl-6 text-xs text-text-tertiary">{$t('roomPlanDialog.floorsMatched', { count: importStoreyCount })}</p>
            {/if}
          {/if}
        </fieldset>

        <label class="flex items-start gap-2.5 cursor-pointer">
          <input type="checkbox" bind:checked={optStraighten} class="accent-primary mt-0.5" />
          <div>
            <div class="text-sm font-medium text-text-primary">{$t('roomPlanDialog.straighten')}</div>
            <div class="text-xs text-text-tertiary">{$t('roomPlanDialog.straightenHelp')}</div>
          </div>
        </label>

        <label class="flex items-start gap-2.5 cursor-pointer">
          <input type="checkbox" bind:checked={optOrthogonal} class="accent-primary mt-0.5" />
          <div>
            <div class="text-sm font-medium text-text-primary">{$t('roomPlanDialog.orthogonal')} <span class="text-xs text-secondary font-mono">{ORTHO_VERSION}</span></div>
            <div class="text-xs text-text-tertiary">{$t('roomPlanDialog.orthogonalHelp')}</div>
          </div>
        </label>

        <label class="block">
          <div class="text-xs text-text-secondary mb-1">{$t('roomPlanDialog.merge')}</div>
          <input type="number" bind:value={optMergeDistance} min="0" max="50" step="5" class="w-full px-2 py-1 border border-border rounded text-sm" />
        </label>
      </div>

      <div class="flex gap-2 mt-5">
        <button onclick={cancelImport} class="flex-1 px-3 py-2 border border-border rounded-lg text-sm text-text-secondary hover:bg-surface-muted transition-colors">{$t('roomPlanDialog.cancel')}</button>
        <button onclick={confirmImport} class="flex-1 px-3 py-2 bg-primary-strong text-on-primary rounded-lg text-sm font-medium hover:bg-primary-strong-hover transition-colors">{$t('roomPlanDialog.import')}</button>
      </div>
    </div>
  </dialog>
{/if}

{#if importError}
  <ImportError message={importError} onDismiss={() => importError = null} />
{/if}
