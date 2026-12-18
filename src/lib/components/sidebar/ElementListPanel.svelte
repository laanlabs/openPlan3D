<script lang="ts">
  import { t, locale } from '$lib/i18n';
  import { furnitureName, customModelName } from '$lib/i18n/furnitureNames';
  import { entourageLabels } from '$lib/i18n/entourageLabels';
  import { currentProject, activeFloor, selectedElementId, selectedElementIds, selectedRoomId, detectedRoomsStore, layerVisibility } from '$lib/stores/project';
  import { elementListOpenGroups } from '$lib/stores/panelState';
  import { roomPolygonsStore } from '$lib/stores/roomGeometry';
  import { formatLength, projectSettings } from '$lib/stores/settings';
  import { getCatalogItem } from '$lib/utils/furnitureCatalog';
  import { getEntourageDef } from '$lib/utils/entourageCatalog';
  import { getFloorBelow } from '$lib/utils/floors';
  import { plotBoundary } from '$lib/utils/plotSite';
  import { wallStatedLength } from '$lib/utils/wallClearSpan';
  import { openingPlace, placeText, pointPlace, roomLocator, wallPlace, whereNames, type NamedRow, type PlaceWords } from '$lib/utils/elementPlaces';

  // The one list of what is on the floor (issue #174): every element by kind, a checkbox per group
  // that shows or hides it on the plan and in the exports (`layerVisibility`, the same state the
  // Furniture buttons change), and the switches that are not groups under "Also show".
  let { onClose }: { onClose?: () => void } = $props();

  type GroupKey = 'walls' | 'doors' | 'windows' | 'furniture' | 'entourage' | 'stairs' | 'columns' | 'guides' | 'measurements' | 'annotations' | 'textAnnotations';
  interface Group { key: GroupKey; label: string; icon: string; items: { id: string; label: string; icon: string }[] }

  const floor = $derived($activeFloor);
  const vis = $derived($layerVisibility);
  const selId = $derived($selectedElementId);
  const open = $derived($elementListOpenGroups);
  const floorBelow = $derived(getFloorBelow($currentProject));
  // The plot's outline is offered only in a project file that has one (utils/plotSite.ts).
  const hasPlotBoundary = $derived(!!plotBoundary($currentProject));

  function setOpen(keys: Iterable<string>) { elementListOpenGroups.set(new Set(keys)); }
  function toggle(key: string) {
    const next = new Set(open);
    if (!next.delete(key)) next.add(key);
    setOpen(next);
  }
  function toggleVisibility(key: GroupKey | 'floorBelow' | 'roomLabels' | 'plotBoundary') {
    layerVisibility.update(v => ({ ...v, [key]: !v[key] }));
  }
  function select(id: string, group: GroupKey) {
    if (!vis[group]) layerVisibility.update(v => ({ ...v, [group]: true }));
    selectedElementIds.set(new Set());
    selectedRoomId.set(null);
    selectedElementId.set(id);
  }

  let rooms = $derived.by(() => {
    const result = new Map((floor?.rooms ?? []).map(room => [room.id, room]));
    for (const room of $detectedRoomsStore) result.set(room.id, room);
    return [...result.values()];
  });

  const words: PlaceWords = $derived({
    where: (item, place) => $t('layers.where', { item, place }),
    between: (a, b) => $t('layers.between', { a, b }),
    outside: $t('layers.outside'),
    numbered: (item, number) => $t('layers.numbered', { item, number }),
  });

  let groups: Group[] = $derived.by(() => {
    if (!floor) return [];
    const locate = roomLocator(rooms, $roomPolygonsStore);
    const wallsById = new Map(floor.walls.map(wall => [wall.id, wall]));
    const { units, wallMeasureMode } = $projectSettings;
    const named = (key: GroupKey, label: string, icon: string, rows: (NamedRow & { icon?: string })[]): Group => {
      const labels = whereNames(rows, words);
      return { key, label, icon, items: rows.map((row, i) => ({ id: row.id, label: labels[i], icon: row.icon ?? icon })) };
    };
    const result: Group[] = [];

    // A wall between two rooms is named by them; a wall of one room also by its length, which tells its walls apart.
    result.push(named('walls', $t('layers.walls'), '🧱', floor.walls.map((w, i) => {
      const place = wallPlace(w, locate), rooms = placeText(place, words);
      const where = rooms && place?.rooms.length === 1 ? words.where(rooms, formatLength(wallStatedLength(w, floor.walls, wallMeasureMode), units)) : rooms;
      return { id: w.id, item: $t('announce.wall'), place: where, fallback: $t('layers.wall', { number: i + 1 }), icon: '─' };
    })));
    result.push(named('doors', $t('layers.doors'), '🚪', floor.doors.map((d, i) => ({
      id: d.id, item: $t('announce.door'), place: placeText(openingPlace(d, wallsById.get(d.wallId), locate), words, true),
      fallback: $t('layers.door', { type: $t(`layers.value.${d.type}`), number: i + 1 }),
    }))));
    result.push(named('windows', $t('layers.windows'), '🪟', floor.windows.map((w, i) => ({
      id: w.id, item: $t('announce.window'), place: placeText(openingPlace(w, wallsById.get(w.wallId), locate), words),
      fallback: $t('layers.window', { type: $t(`layers.value.${w.type}`), number: i + 1 }),
    }))));
    result.push(named('furniture', $t('layers.furniture'), '🪑', floor.furniture.map(fi => {
      const name = customModelName(fi, $currentProject) ?? furnitureName(fi.catalogId, $locale);
      return { id: fi.id, item: name, place: placeText(pointPlace(fi.position, locate), words), fallback: name, icon: getCatalogItem(fi.catalogId)?.icon ?? '📦' };
    })));
    // Few plans use symbols: their group shows when the floor has any, or while it is hidden (so it can be shown again).
    if (floor.entourage?.length || !vis.entourage) {
      result.push(named('entourage', $t('layers.entourage'), '🌳', (floor.entourage ?? []).map((en, i) => {
        const name = entourageLabels[en.defId] ? $t(entourageLabels[en.defId]) : getEntourageDef(en.defId)?.name ?? $t('layers.custom', { number: i + 1 });
        return { id: en.id, item: name, place: placeText(pointPlace(en.position, locate), words), fallback: name };
      })));
    }
    result.push(named('stairs', $t('layers.stairs'), '🪜', (floor.stairs ?? []).map((s, i) => {
      const name = $t('layers.stair', { number: i + 1, direction: $t(`layers.value.${s.direction}`) });
      return { id: s.id, item: name, place: placeText(pointPlace(s.position, locate), words), fallback: name };
    })));
    result.push(named('columns', $t('layers.columns'), '🏛️', (floor.columns ?? []).map((c, i) => {
      const name = $t('layers.column', { shape: $t(`layers.value.${c.shape}`), number: i + 1 });
      return { id: c.id, item: name, place: placeText(pointPlace(c.position, locate), words), fallback: name };
    })));
    // Lines and notes are named by what they say, not by a room.
    const plain = (key: GroupKey, label: string, icon: string, items: Group['items']) => result.push({ key, label, icon, items });
    plain('guides', $t('layers.guides'), '📏', (floor.guides ?? []).map((g, i) => ({
      id: g.id, label: $t('layers.guide', { orientation: $t(`layers.value.${g.orientation}`), number: i + 1 }), icon: g.orientation === 'horizontal' ? '─' : '│',
    })));
    plain('measurements', $t('layers.measurements'), '📐', (floor.measurements ?? []).map((m, i) => ({
      id: m.id, label: $t('layers.measurement', { number: i + 1, distance: Math.round(Math.hypot(m.x2 - m.x1, m.y2 - m.y1)) }), icon: '📐',
    })));
    plain('annotations', $t('layers.annotations'), '📏', (floor.annotations ?? []).map((a, i) => ({
      id: a.id, label: $t('layers.annotation', { number: i + 1, label: a.label || `${Math.round(Math.hypot(a.x2 - a.x1, a.y2 - a.y1))} cm` }), icon: '📏',
    })));
    plain('textAnnotations', $t('layers.textAnnotations'), 'T', (floor.textAnnotations ?? []).map((note, i) => ({
      id: note.id, label: $t('layers.note', { number: i + 1, text: note.text.trim().replace(/\s+/g, ' ') || $t('layers.emptyNote') }), icon: 'T',
    })));
    return result;
  });

  const foldable = $derived([...groups.map(group => group.key as string), ...(rooms.length ? ['rooms'] : [])]);
  const allOpen = $derived(foldable.length > 0 && foldable.every(key => open.has(key)));
</script>

<!-- Keep the list above the 45vh phone properties sheet, with room for the 3rem toolbar. -->
<aside data-element-list aria-label={$t('layers.listTitle')} class="w-56 bg-white border-l border-gray-200 flex flex-col overflow-hidden text-xs select-none {(selId || $selectedRoomId || floor?.backgroundImage) ? 'max-md:max-h-[calc(55vh-3rem)]' : ''}">
  <div class="shrink-0 pl-3 pr-1 py-1.5 border-b border-gray-100 flex items-center gap-1">
    <div class="flex-1 min-w-0 truncate font-semibold text-gray-700 text-sm">🗂 {$t('layers.listTitle')}</div>
    {#if foldable.length}
      {@const foldLabel = $t(allOpen ? 'layers.foldAll' : 'layers.unfoldAll')}
      <button data-unfold-all={allOpen ? undefined : ''} class="shrink-0 w-6 h-6 rounded flex items-center justify-center text-gray-500 hover:bg-gray-100 hover:text-gray-700" title={foldLabel} aria-label={foldLabel} onclick={() => setOpen(allOpen ? [] : foldable)}>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{#if allOpen}<path d="m7 20 5-5 5 5"/><path d="m7 4 5 5 5-5"/>{:else}<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>{/if}</svg>
      </button>
    {/if}
    {#if onClose}
      <button class="shrink-0 w-6 h-6 rounded text-gray-500 hover:bg-gray-100 hover:text-gray-700" title={$t('layers.close')} aria-label={$t('layers.close')} onclick={onClose}>✕</button>
    {/if}
  </div>
  <div class="flex-1 min-h-0 overflow-y-auto">
    {#if groups.length}
      <p class="px-3 py-1 text-[11px] leading-snug text-gray-500 border-b border-gray-50">{$t('layers.showHint')}</p>
    {/if}
    {#each groups as group (group.key)}
      {@const shown = vis[group.key]}
      {@const unfolded = open.has(group.key)}
      <div data-element-group={group.key} data-hidden={shown ? undefined : ''} class="border-b border-gray-50">
        <div class="flex items-center hover:bg-gray-50">
          <!-- The checkbox is named after its group; the tooltip says what a click does. -->
          <input type="checkbox" class="accent-blue-500 ml-2 shrink-0 cursor-pointer" checked={shown} onchange={() => toggleVisibility(group.key)}
            aria-label={group.label} title={shown ? $t('layers.hide', { category: group.label }) : $t('layers.show', { category: group.label })} />
          <button class="flex-1 min-w-0 flex items-center gap-1.5 pl-1.5 pr-2 py-1.5 text-left" aria-expanded={unfolded} aria-controls="element-group-{group.key}" onclick={() => toggle(group.key)}>
            <span class="text-[10px] text-gray-400 w-3" aria-hidden="true">{unfolded ? '▾' : '▸'}</span>
            <span aria-hidden="true">{group.icon}</span>
            <span class="font-medium flex-1 truncate {shown ? 'text-gray-700' : 'text-gray-400 line-through'} {selId && group.items.some(item => item.id === selId) ? 'underline decoration-blue-500 decoration-2 underline-offset-2' : ''}">{group.label}</span>
            {#if !shown}<span class="shrink-0 rounded bg-gray-200 px-1 text-[10px] text-gray-600">{$t('layers.hidden')}</span>{/if}
            <span class="text-gray-400">{group.items.length}</span>
          </button>
        </div>
        {#if unfolded}
          <div id="element-group-{group.key}">
            {#each group.items as item (item.id)}
              <button
                data-element-row={item.id}
                class="w-full flex items-start gap-1.5 pl-7 pr-2 py-1 hover:bg-blue-50 text-left transition-colors"
                class:bg-blue-100={selId === item.id}
                class:text-blue-700={selId === item.id}
                class:opacity-40={!shown}
                title={item.label}
                onclick={() => select(item.id, group.key)}
              >
                <span class="text-[10px] leading-4">{item.icon}</span>
                <!-- A long name ("Wall 1, Kitchen & Dining, 6 m") takes a second line; its end tells look-alikes apart. -->
                <span class="flex-1 min-w-0 line-clamp-2 break-words">{item.label}</span>
              </button>
            {/each}
            {#if group.items.length === 0}
              <div class="pl-7 pr-2 py-1 text-gray-400 italic">{$t('layers.empty')}</div>
            {/if}
          </div>
        {/if}
      </div>
    {/each}
    {#if rooms.length}
      <div data-element-group="rooms" class="border-b border-gray-100">
        <button onclick={() => toggle('rooms')} aria-expanded={open.has('rooms')} aria-controls="element-group-rooms" class="flex w-full items-center gap-1.5 pl-[1.6rem] pr-2 py-1.5 text-left hover:bg-gray-50">
          <span class="w-3 text-[10px] text-gray-400" aria-hidden="true">{open.has('rooms') ? '▾' : '▸'}</span>
          <span aria-hidden="true">🏠</span><span class="flex-1 font-medium text-gray-700">{$t('layers.rooms')}</span><span class="text-gray-400">{rooms.length}</span>
        </button>
        {#if open.has('rooms')}
          <div id="element-group-rooms">
            {#each rooms as room (room.id)}
              <button aria-label={$t('layers.selectRoom', { name: room.name || $t('layers.unnamed') })} onclick={() => { selectedElementId.set(null); selectedElementIds.set(new Set()); selectedRoomId.set(room.id); }} class="w-full truncate py-1 pl-7 pr-2 text-left hover:bg-blue-50" class:bg-blue-100={$selectedRoomId === room.id}>{room.name || $t('layers.unnamed')}</button>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
    {#if groups.length === 0}
      <div class="p-4 text-gray-400 text-center">{$t('layers.none')}</div>
    {/if}
  </div>
  <!-- What the plan also draws that is not a group of elements. Always in view, below the list. -->
  <fieldset data-also-show class="shrink-0 border-t border-gray-200 px-2 py-1.5">
    <legend class="sr-only">{$t('layers.alsoShow')}</legend>
    <div class="px-1 pb-0.5 font-semibold text-gray-700" aria-hidden="true">{$t('layers.alsoShow')}</div>
    <label class="flex items-center gap-2 py-0.5 px-1 rounded cursor-pointer hover:bg-gray-50">
      <input type="checkbox" class="accent-blue-500" checked={vis.roomLabels} onchange={() => toggleVisibility('roomLabels')} />
      <span>{$t('layerVisibility.roomLabels')}</span>
    </label>
    <label class="flex items-center gap-2 py-0.5 px-1 rounded cursor-pointer hover:bg-gray-50">
      <input type="checkbox" class="accent-blue-500" checked={$projectSettings.showDimensions} onchange={() => projectSettings.update(s => ({ ...s, showDimensions: !s.showDimensions }))} />
      <span>{$t('layerVisibility.automaticDimensions')}</span>
    </label>
    <label class="flex items-center gap-2 py-0.5 px-1 rounded cursor-pointer hover:bg-gray-50" class:opacity-40={!floorBelow}>
      <input type="checkbox" class="accent-blue-500" checked={vis.floorBelow} disabled={!floorBelow} onchange={() => toggleVisibility('floorBelow')} />
      <span>{floorBelow ? $t('layerVisibility.belowNamed', { name: floorBelow.name }) : $t('layerVisibility.below')}</span>
    </label>
    {#if hasPlotBoundary}
      <label class="flex items-center gap-2 py-0.5 px-1 rounded cursor-pointer hover:bg-gray-50">
        <input type="checkbox" class="accent-blue-500" checked={vis.plotBoundary} onchange={() => toggleVisibility('plotBoundary')} />
        <span>{$t('layerVisibility.plotBoundary')}</span>
      </label>
    {/if}
  </fieldset>
</aside>
