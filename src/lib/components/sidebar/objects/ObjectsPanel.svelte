<script module lang="ts">
  import type { ObjectSetId } from '$lib/utils/objectSets';
  import type { ObjectGrouping } from '$lib/utils/objectTaxonomy';

  type View = ObjectGrouping | 'mine';
  const noHeading = (): Record<ObjectGrouping, string | null> => ({ kind: null, room: null });

  // Shared by every mount, so the panel reopens where it was after a visit to the Build or Rooms tab.
  // Each set remembers its own type and room, so a search or a look at another set returns to them.
  const session = $state({ query: '', view: 'kind' as View, set: 'general' as ObjectSetId,
    heading: { general: noHeading(), commercial: noHeading(), scientific: noHeading() } as Record<ObjectSetId, Record<ObjectGrouping, string | null>> });
</script>

<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { t, locale, translate, type TranslationKey } from '$lib/i18n';
  import { catalogCategoryLabels } from '$lib/i18n/catalogCategories';
  import { customModelError } from '$lib/i18n/customModelMessages';
  import { entourageLabels } from '$lib/i18n/entourageLabels';
  import { furnitureName } from '$lib/i18n/furnitureNames';
  import type { CustomEntourageDef } from '$lib/models/types';
  import { favoriteFurnitureIds, noteRecentFurniture, recentFurnitureIds, toggleFavoriteFurniture } from '$lib/stores/objectShelf';
  import { currentProject, placingEntourageId, placingFurnitureId, selectedTool } from '$lib/stores/project';
  import { placeCustomModelAtViewCenter } from '$lib/utils/customModelPlacement';
  import { entourageCatalog, entourageCategories, type EntourageDef } from '$lib/utils/entourageCatalog';
  import { furnitureCatalog, type FurnitureDef } from '$lib/utils/furnitureCatalog';
  import { gridNeighbor, isGridKey } from '$lib/utils/gridNavigation';
  import { searchObjects, type SearchFields } from '$lib/utils/objectSearch';
  import { objectSetIds, objectSetLabels } from '$lib/utils/objectSets';
  import { headingFurniture, headingSymbols, headingsOfFurniture, objectSetHeadings } from '$lib/utils/objectTaxonomy';
  import CustomModelPanel from '../CustomModelPanel.svelte';
  import FurnitureThumbnail from '../FurnitureThumbnail.svelte';
  import ObjectCard from './ObjectCard.svelte';
  import SymbolTile from './SymbolTile.svelte';
  import SymbolUpload from './SymbolUpload.svelte';

  const views: { id: View; label: TranslationKey }[] = [
    { id: 'kind', label: 'objectBrowse.byKind' },
    { id: 'room', label: 'objectBrowse.byRoom' },
    { id: 'mine', label: 'objectBrowse.mine' },
  ];
  /** The recent strip above the catalog is one row; My items lists them all. */
  const RECENT_STRIP = 3;

  let panel: HTMLDivElement;
  let searchInput: HTMLInputElement;

  const catalogById = new Map(furnitureCatalog.map(item => [item.id, item]));
  const known = (ids: string[]) => ids.map(id => catalogById.get(id)).filter((item): item is FurnitureDef => !!item);
  const favoriteItems = $derived(known($favoriteFurnitureIds));
  const recentItems = $derived(known($recentFurnitureIds));
  const favorites = $derived(new Set($favoriteFurnitureIds));
  const customSymbols = $derived($currentProject?.customEntourage ?? []);
  const customModels = $derived($currentProject?.customModels ?? []);

  const grouping = $derived(session.view === 'mine' ? null : session.view);
  const headings = $derived(grouping ? objectSetHeadings[session.set][grouping] : []);
  const heading = $derived(grouping ? session.heading[session.set][grouping] : null);
  const shownHeadings = $derived(heading ? headings.filter(entry => entry.id === heading) : headings);

  function place(item: FurnitureDef) {
    selectedTool.set('furniture');
    placingFurnitureId.set(item.id);
    noteRecentFurniture(item.id);
  }

  function armSymbol(id: string) {
    placingEntourageId.set($placingEntourageId === id ? null : id);
    selectedTool.set('select');
    placingFurnitureId.set(null);
  }

  async function toggleFavorite(id: string) {
    const active = document.activeElement;
    const button = active instanceof HTMLElement && active.matches('[data-object-favorite]') ? active : null;
    const section = button?.closest('section');
    const index = section ? [...section.querySelectorAll('[data-object-favorite]')].indexOf(button!) : -1;
    toggleFavoriteFurniture(id);
    await tick();
    // Under My items the card leaves the list with its favorite: keep the keyboard in the list instead of dropping focus.
    if (button && section && !button.isConnected) {
      const rest = section.querySelectorAll<HTMLElement>('[data-object-favorite]');
      (rest[Math.min(index, rest.length - 1)] ?? document.getElementById('objects-view-mine'))?.focus();
    }
  }

  const symbolName = (def: EntourageDef) => entourageLabels[def.id] ? $t(entourageLabels[def.id]) : def.name;

  // --- Search: everything the tab can place, by its name here and in English, and by the headings it sits under ---
  const query = $derived(session.query.trim());
  const both = (key: TranslationKey) => [$t(key), translate('en', key)];
  const furnitureFields = $derived(new Map<string, SearchFields>(furnitureCatalog.map(item => [item.id, {
    names: [furnitureName(item.id, $locale), item.name],
    labels: [...headingsOfFurniture(item.id).flatMap(entry => both(entry.label)), item.category,
      ...(catalogCategoryLabels[item.category] ? [$t(catalogCategoryLabels[item.category])] : [])],
  }])));
  const results = $derived.by(() => {
    if (!query) return null;
    const entourage = both('entourageLabels.title');
    const furniture = searchObjects(query, furnitureCatalog, item => furnitureFields.get(item.id)!);
    const symbols = searchObjects(query, entourageCatalog, def => ({ names: [symbolName(def), def.name], labels: [...entourage, ...both(`entourageLabels.${def.category}`)] }));
    const ownSymbols = searchObjects(query, customSymbols, def => ({ names: [def.name], labels: [...entourage, ...both('entourageLabels.custom')] }));
    const models = searchObjects(query, customModels, model => ({ names: [model.name], labels: both('customModel.heading') }));
    const groups = [furniture.length, symbols.length + ownSymbols.length, models.length].filter(Boolean).length;
    return { furniture, symbols, ownSymbols, models, groups, count: furniture.length + symbols.length + ownSymbols.length + models.length };
  });

  function clearSearch() {
    session.query = '';
    searchInput.focus();
  }

  // --- The project's own 3D models are placed at the view center, as in their list under My items ---
  let modelStatus = $state(''), modelError = $state('');
  function placeModel(id: string) {
    modelStatus = ''; modelError = '';
    try {
      if (placeCustomModelAtViewCenter(id)) modelStatus = $t('customModel.placed');
    } catch (e) { modelError = e instanceof Error ? e.message : $t('customModel.failed'); }
  }
  $effect(() => { void query; modelStatus = ''; modelError = ''; });

  // --- Keyboard: arrows walk the cards from the search box, Enter places, Escape clears the search ---
  const cards = () => [...panel.querySelectorAll<HTMLElement>('[data-object-card]')];

  function onKeydown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target as HTMLElement;
    // The model import and removal dialogs are rendered inside the panel and own their keys.
    if (target.closest('dialog')) return;
    if (e.key === 'Escape' && session.query) {
      // One Escape clears the search; it must not also drop the plan's selection.
      e.preventDefault(); e.stopPropagation();
      clearSearch();
      return;
    }
    if (target === searchInput) {
      if (e.shiftKey || (e.key !== 'ArrowDown' && !(e.key === 'Enter' && query))) return;
      const first = cards()[0];
      if (!first) return;
      e.preventDefault();
      if (e.key === 'Enter') first.click(); else first.focus();
      return;
    }
    const current = target.matches('[data-object-card]') ? target
      : target.matches('[data-object-favorite]') ? target.previousElementSibling as HTMLElement | null : null;
    if (!current || !isGridKey(e.key) || e.shiftKey) return;
    e.preventDefault();
    const all = cards();
    const next = gridNeighbor(all.map(card => card.getBoundingClientRect()), all.indexOf(current), e.key);
    if (next >= 0) all[next].focus();
    else if (e.key === 'ArrowUp') searchInput.focus();
  }
  $effect(() => {
    panel.addEventListener('keydown', onKeydown);
    return () => panel.removeEventListener('keydown', onKeydown);
  });

  function onSetKeydown(e: KeyboardEvent, index: number) {
    const count = objectSetIds.length;
    const next = e.key === 'ArrowRight' ? (index + 1) % count : e.key === 'ArrowLeft' ? (index + count - 1) % count
      : e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    session.set = objectSetIds[next];
    document.getElementById(`objects-set-${objectSetIds[next]}`)?.focus();
  }

  function onViewKeydown(e: KeyboardEvent, index: number) {
    const next = e.key === 'ArrowRight' ? (index + 1) % views.length : e.key === 'ArrowLeft' ? (index + views.length - 1) % views.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? views.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    session.view = views[next].id;
    document.getElementById(`objects-view-${views[next].id}`)?.focus();
  }

  // --- Hover preview: a larger thumbnail with the item's full size, beside the sidebar ---
  let hoveredItem = $state<FurnitureDef | null>(null);
  let hoverTimeout: ReturnType<typeof setTimeout> | null = null;
  let hoverPos = $state<{ x: number; y: number }>({ x: 0, y: 0 });
  let showPreview = $state(false);

  function preview(e: MouseEvent | null, item: FurnitureDef) {
    if (!e) {
      if (hoverTimeout) clearTimeout(hoverTimeout);
      hoverTimeout = null; showPreview = false; hoveredItem = null;
      return;
    }
    if (hoveredItem !== item) {
      if (hoverTimeout) clearTimeout(hoverTimeout);
      hoveredItem = item;
      hoverTimeout = setTimeout(() => { showPreview = true; }, 300);
    }
    const sidebarRight = 256; // w-64 = 16rem = 256px
    const tooltipW = 220;
    // To the right of the sidebar, or to its left when the window is too narrow.
    const x = (sidebarRight + tooltipW + 8) < window.innerWidth ? sidebarRight + 8 : -tooltipW - 8;
    hoverPos = { x, y: Math.min(Math.max(e.clientY - 40, 8), window.innerHeight - 200) };
  }
  onDestroy(() => { if (hoverTimeout) clearTimeout(hoverTimeout); });

  const categoryColors: Record<string, string> = {
    'Living Room': '#a78bfa',
    'Bedroom': '#60a5fa',
    'Nursery': '#f472b6',
    'Entry': '#f59e0b',
    'Laundry': '#0d9488',
    'Pets': '#d97706',
    'Safety & accessibility': '#dc2626',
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
    'HVAC': '#ea580c',
    'Telecom & Security': '#7c3aed',
  };

  const sectionTitle = 'text-xs font-semibold text-gray-400 uppercase';
  const chip = (on: boolean) => `px-2 py-1 rounded-full border text-[11px] font-medium leading-none ${on
    ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-100'}`;
</script>

{#snippet card(item: FurnitureDef, compact: boolean, marked: string)}
  <ObjectCard
    {item} {compact} query={marked} name={furnitureName(item.id, $locale)}
    armed={$placingFurnitureId === item.id} favorite={favorites.has(item.id)}
    onplace={() => place(item)} onfavorite={() => toggleFavorite(item.id)}
    onplaced={() => noteRecentFurniture(item.id)} onpreview={(e) => preview(e, item)}
  />
{/snippet}

{#snippet symbol(def: EntourageDef)}
  {@const name = symbolName(def)}
  <SymbolTile {name} title={$t('entourageLabels.placeHint', { name, width: def.width })} armed={$placingEntourageId === def.id} onclick={() => armSymbol(def.id)}>
    <svg viewBox="0 0 100 {Math.round(100 * def.aspect)}" class="w-full h-8 text-gray-600" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
      {#each def.paths as d}<path d={d} />{/each}
    </svg>
  </SymbolTile>
{/snippet}

{#snippet ownSymbol(def: CustomEntourageDef)}
  <SymbolTile name={def.name} title={def.name} armed={$placingEntourageId === def.id} onclick={() => armSymbol(def.id)}>
    <img src={def.dataUrl} alt={def.name} class="w-full h-8 object-contain" />
  </SymbolTile>
{/snippet}

<!-- data-arrow-keys: the arrows move between the search box and the results here, so they do not nudge the plan's selection. -->
<div bind:this={panel} data-arrow-keys class="space-y-3 pb-14">
  <!-- Stays in view while the list scrolls; the negative margins cover the scroller's padding. -->
  <div class="sticky top-0 z-10 -mx-3 -mt-3 px-3 pt-3 pb-2 bg-white space-y-2">
    <div class="relative">
      <input
        bind:this={searchInput}
        type="text" autocomplete="off" spellcheck="false" enterkeyhint="go"
        placeholder={$t('objectControls.search')} aria-label={$t('objectControls.search')}
        aria-describedby={results?.count ? 'objects-search-keys' : undefined}
        class="w-full px-3 py-2 pr-8 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-200 focus:border-blue-400 outline-none"
        bind:value={session.query}
      />
      {#if session.query}
        <button
          type="button"
          class="absolute right-1.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 w-6 h-6 flex items-center justify-center rounded-full hover:bg-gray-100"
          onclick={clearSearch}
          title={$t('objectControls.clear')}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      {/if}
    </div>
    {#if !results}
      <!-- Which set of objects the two catalog views list. A search looks through every set. -->
      <div role="radiogroup" aria-label={$t('objectSets.label')} class="flex gap-1 {session.view === 'mine' ? 'opacity-50' : ''}">
        {#each objectSetIds as id, index (id)}
          <button
            type="button" role="radio" id="objects-set-{id}" aria-checked={session.set === id} tabindex={session.set === id ? 0 : -1}
            class="flex-auto px-1 py-1 rounded-md border text-[11px] font-semibold leading-none whitespace-nowrap {session.set === id
              ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-100'}"
            onclick={() => { session.set = id; if (session.view === 'mine') session.view = 'kind'; }}
            onkeydown={(e) => onSetKeydown(e, index)}
          >{$t(objectSetLabels[id])}</button>
        {/each}
      </div>
      <div role="tablist" aria-label={$t('objectBrowse.views')} class="flex gap-0.5 rounded-lg bg-gray-200 p-0.5">
        {#each views as view, index (view.id)}
          <button
            type="button" role="tab" id="objects-view-{view.id}" aria-controls="objects-browse"
            aria-selected={session.view === view.id} tabindex={session.view === view.id ? 0 : -1}
            class="flex-auto px-1 py-1.5 rounded-md text-[11px] font-semibold leading-none whitespace-nowrap {session.view === view.id ? 'bg-white text-slate-800 shadow-sm' : 'text-gray-600 hover:text-gray-800'}"
            onclick={() => session.view = view.id}
            onkeydown={(e) => onViewKeydown(e, index)}
          >{$t(view.label)}</button>
        {/each}
      </div>
    {/if}
  </div>

  {#if results}
    <div role="region" aria-label={$t('objectBrowse.results')} class="space-y-3">
      <div>
        <div role="status" class="text-xs text-gray-500 px-1">{$t(results.count === 1 ? 'objectControls.result' : 'objectControls.results', { count: results.count, query })}</div>
        {#if results.count}<p id="objects-search-keys" class="max-md:hidden text-[10px] text-gray-400 px-1">{$t('objectControls.keys')}</p>{/if}
      </div>
      {#if !results.count}
        <div class="rounded-lg border border-dashed border-gray-300 px-3 py-4 text-center space-y-2">
          <p class="text-sm font-medium text-gray-700">{$t('objectControls.empty')}</p>
          <p class="text-xs text-gray-500">{$t('objectControls.emptyHint')}</p>
          <button type="button" class="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-600 hover:bg-gray-100" onclick={clearSearch}>{$t('objectControls.clear')}</button>
        </div>
      {/if}
      {#if results.furniture.length}
        <section aria-label={$t('objectBrowse.catalog')}>
          {#if results.groups > 1}<h3 class="{sectionTitle} mb-1.5">{$t('objectBrowse.catalog')}</h3>{/if}
          <div class="grid grid-cols-2 gap-2">
            {#each results.furniture as item (item.id)}{@render card(item, false, query)}{/each}
          </div>
        </section>
      {/if}
      {#if results.symbols.length || results.ownSymbols.length}
        <section aria-labelledby="objects-found-symbols">
          <h3 id="objects-found-symbols" class="{sectionTitle} mb-1.5">{$t('entourageLabels.title')}</h3>
          <div class="grid grid-cols-3 gap-1.5">
            {#each results.symbols as def (def.id)}{@render symbol(def)}{/each}
            {#each results.ownSymbols as def (def.id)}{@render ownSymbol(def)}{/each}
          </div>
        </section>
      {/if}
      {#if results.models.length}
        <section aria-labelledby="objects-found-models" class="space-y-1.5">
          <h3 id="objects-found-models" class={sectionTitle}>{$t('customModel.heading')}</h3>
          {#each results.models as model (model.id)}
            <button
              type="button" data-object-card
              class="w-full text-left rounded-lg border border-gray-200 p-2 hover:border-blue-300 hover:bg-blue-50 transition-colors scroll-mt-28 scroll-mb-16"
              onclick={() => placeModel(model.id)}
            >
              <span class="block text-xs font-medium text-gray-700 break-words">{model.name}</span>
              <span class="block text-[10px] text-gray-400">{model.width.toFixed(1)} × {model.depth.toFixed(1)} × {model.height.toFixed(1)} cm</span>
              <span class="block text-[10px] text-blue-600">{$t('customModel.place')}</span>
            </button>
          {/each}
          {#if modelError}<p role="alert" class="text-xs text-red-700">{customModelError(modelError, $locale)}</p>{/if}
          {#if modelStatus}<p role="status" class="text-xs text-gray-600">{modelStatus}</p>{/if}
        </section>
      {/if}
    </div>
  {:else}
    <div id="objects-browse" role="tabpanel" aria-labelledby="objects-view-{session.view}" class="space-y-3">
      {#if grouping}
        <div role="group" aria-label={$t(grouping === 'kind' ? 'objectBrowse.filterKind' : 'objectBrowse.filterRoom')} class="flex flex-wrap gap-1">
          <button type="button" class={chip(!heading)} aria-pressed={!heading} onclick={() => session.heading[session.set][grouping] = null}>{$t('objectControls.all')}</button>
          {#each headings as entry (entry.id)}
            <button type="button" class={chip(heading === entry.id)} aria-pressed={heading === entry.id}
              onclick={() => session.heading[session.set][grouping] = heading === entry.id ? null : entry.id}>{$t(entry.label)}</button>
          {/each}
        </div>

        {#if !heading && recentItems.length}
          <section aria-labelledby="objects-recent">
            <h3 id="objects-recent" class="{sectionTitle} mb-1.5">{$t('objectControls.recent')}</h3>
            <div class="grid grid-cols-3 gap-1.5">
              {#each recentItems.slice(0, RECENT_STRIP) as item (item.id)}{@render card(item, true, '')}{/each}
            </div>
          </section>
        {/if}

        {#each shownHeadings as entry (entry.id)}
          {@const items = headingFurniture(entry)}
          {@const symbols = headingSymbols(entry)}
          <section aria-labelledby="objects-heading-{entry.id}">
            <div class="flex items-baseline justify-between gap-2 mb-1.5">
              <h3 id="objects-heading-{entry.id}" class={sectionTitle}>{$t(entry.label)}</h3>
              <span class="text-[10px] text-gray-400">{items.length + symbols.length + (symbols.length ? customSymbols.length : 0)}</span>
            </div>
            {#if items.length}
              <div class="grid grid-cols-2 gap-2">
                {#each items as item (item.id)}{@render card(item, false, '')}{/each}
              </div>
            {/if}
            {#if symbols.length}
              <!-- Entourage: 2D presentation symbols (people, cars, planting) -->
              {#each entourageCategories as cat (cat.key)}
                {@const defs = symbols.filter(def => def.category === cat.key)}
                {#if defs.length}
                  <div class="mb-2">
                    <h4 class="text-[10px] font-medium text-gray-500">{cat.icon} {$t(`entourageLabels.${cat.key}`)}</h4>
                    <div class="grid grid-cols-3 gap-1.5 mt-1">
                      {#each defs as def (def.id)}{@render symbol(def)}{/each}
                    </div>
                  </div>
                {/if}
              {/each}
              {#if customSymbols.length}
                <div class="mb-2">
                  <h4 class="text-[10px] font-medium text-gray-500">🖼️ {$t('entourageLabels.custom')}</h4>
                  <div class="grid grid-cols-3 gap-1.5 mt-1">
                    {#each customSymbols as def (def.id)}{@render ownSymbol(def)}{/each}
                  </div>
                </div>
              {/if}
              <SymbolUpload />
            {/if}
          </section>
        {/each}
      {:else}
        <section aria-labelledby="objects-favorites">
          <h3 id="objects-favorites" class="{sectionTitle} mb-1.5">{$t('objectControls.favorites')}</h3>
          {#if favoriteItems.length}
            <div class="grid grid-cols-2 gap-2">
              {#each favoriteItems as item (item.id)}{@render card(item, false, '')}{/each}
            </div>
          {:else}
            <p class="text-xs text-gray-500">{$t('objectBrowse.favoritesEmpty')}</p>
          {/if}
        </section>
        <section aria-labelledby="objects-recent">
          <h3 id="objects-recent" class="{sectionTitle} mb-1.5">{$t('objectControls.recent')}</h3>
          {#if recentItems.length}
            <div class="grid grid-cols-2 gap-2">
              {#each recentItems as item (item.id)}{@render card(item, false, '')}{/each}
            </div>
          {:else}
            <p class="text-xs text-gray-500">{$t('objectBrowse.recentEmpty')}</p>
          {/if}
        </section>
        <CustomModelPanel />
        <section aria-labelledby="objects-own-symbols" class="space-y-1.5">
          <h3 id="objects-own-symbols" class={sectionTitle}>{$t('objectBrowse.mySymbols')}</h3>
          {#if customSymbols.length}
            <div class="grid grid-cols-3 gap-1.5">
              {#each customSymbols as def (def.id)}{@render ownSymbol(def)}{/each}
            </div>
          {/if}
          <SymbolUpload />
        </section>
      {/if}
    </div>
  {/if}
</div>

<!-- Furniture Hover Preview Tooltip -->
{#if showPreview && hoveredItem}
  {@const item = hoveredItem}
  <div
    class="fixed z-50 pointer-events-none"
    style="left: {hoverPos.x}px; top: {hoverPos.y}px;"
  >
    <div class="bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden" style="width: 220px;">
      <div class="w-full h-[120px] bg-gray-50 flex items-center justify-center p-3">
        <div class="w-full h-full"><FurnitureThumbnail catalogId={item.id} name={furnitureName(item.id, $locale)} color={item.color} /></div>
      </div>
      <div class="p-3 space-y-1.5">
        <div class="flex items-center gap-2">
          <span class="text-sm font-semibold text-gray-800">{furnitureName(item.id, $locale)}</span>
          <span
            class="px-1.5 py-0.5 rounded-full text-[9px] font-semibold text-white"
            style="background-color: {categoryColors[item.category] ?? '#6b7280'}"
          >{catalogCategoryLabels[item.category] ? $t(catalogCategoryLabels[item.category]) : item.category}</span>
        </div>
        <div class="text-xs text-gray-500">
          {item.width} × {item.depth} × {item.height} cm
        </div>
      </div>
    </div>
  </div>
{/if}
