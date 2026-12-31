<script lang="ts">
  import { t } from '$lib/i18n';
  import {
    MAX_MAP_ZOOM,
    MIN_MAP_ZOOM,
    TILE_SIZE,
    googleMapsUrl,
    latLonToWorldPx,
    parseGoogleMapsOrCoords,
    searchAddressNominatim,
    visibleMapTiles,
    worldPxToLatLon,
    type GeocodingResult,
    type MapLayerMode,
  } from '$lib/utils/solarMapUtils';

  interface Props {
    latitude: number;
    longitude: number;
    azimuthDeg: number;
    isDaylight: boolean;
    onPick: (lat: number, lon: number) => void;
  }

  let { latitude, longitude, azimuthDeg, isDaylight, onPick }: Props = $props();

  let centerLat = $state(43.351);
  let centerLon = $state(-8.3378);
  let zoom = $state(14);
  let mode = $state<MapLayerMode>('osm');
  let containerEl = $state<HTMLDivElement | null>(null);
  let viewportW = $state(680);
  let viewportH = $state(240);

  let searchQuery = $state('');
  let searching = $state(false);
  let results = $state<GeocodingResult[]>([]);
  let noResults = $state(false);
  let locating = $state(false);

  let dragging = $state(false);
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragStartCenterPx = { x: 0, y: 0 };
  let lastPickedLat: number | null = null;
  let lastPickedLon: number | null = null;

  // Keep map centered when external props change (city presets, Lat/Lon inputs, initial mount)
  $effect(() => {
    const extLat = latitude;
    const extLon = longitude;
    const changedFromPick =
      lastPickedLat === null ||
      lastPickedLon === null ||
      Math.abs(extLat - lastPickedLat) > 0.0002 ||
      Math.abs(extLon - lastPickedLon) > 0.0002;
    if (changedFromPick) {
      centerLat = extLat;
      centerLon = extLon;
      lastPickedLat = extLat;
      lastPickedLon = extLon;
    }
  });

  // Track exact rendered width/height of the map viewport
  $effect(() => {
    const el = containerEl;
    if (!el) return;
    const measure = () => {
      viewportW = Math.max(200, el.clientWidth || 680);
      viewportH = Math.max(180, el.clientHeight || 240);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  });

  let tiles = $derived(visibleMapTiles(centerLat, centerLon, zoom, viewportW, viewportH, mode));

  let pinPos = $derived.by(() => {
    const c = latLonToWorldPx(centerLat, centerLon, zoom);
    const p = latLonToWorldPx(latitude, longitude, zoom);
    return {
      x: p.x - c.x + viewportW / 2,
      y: p.y - c.y + viewportH / 2,
    };
  });

  let sunRayEnd = $derived.by(() => {
    if (!isDaylight) return null;
    const rad = (azimuthDeg * Math.PI) / 180;
    const len = 52;
    return {
      x: pinPos.x + Math.sin(rad) * len,
      y: pinPos.y - Math.cos(rad) * len,
    };
  });

  let externalGoogleUrl = $derived(googleMapsUrl(latitude, longitude));

  function commitPick(lat: number, lon: number, nextZoom?: number) {
    const roundedLat = Math.round(lat * 100000) / 100000;
    const roundedLon = Math.round(lon * 100000) / 100000;
    lastPickedLat = roundedLat;
    lastPickedLon = roundedLon;
    if (nextZoom !== undefined) {
      zoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, nextZoom));
    }
    onPick(roundedLat, roundedLon);
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    const el = e.currentTarget as HTMLDivElement;
    el.setPointerCapture(e.pointerId);
    dragging = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragStartCenterPx = latLonToWorldPx(centerLat, centerLon, zoom);
  }

  function onPointerMove(e: PointerEvent) {
    if (!dragging) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (!dragMoved && Math.hypot(dx, dy) > 4) dragMoved = true;
    if (!dragMoved) return;
    const next = worldPxToLatLon(dragStartCenterPx.x - dx, dragStartCenterPx.y - dy, zoom);
    centerLat = next.latitude;
    centerLon = next.longitude;
  }

  function onPointerUp(e: PointerEvent) {
    if (!dragging) return;
    dragging = false;
    if (dragMoved) return;
    const el = e.currentTarget as HTMLDivElement;
    const rect = el.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const centerPx = latLonToWorldPx(centerLat, centerLon, zoom);
    const picked = worldPxToLatLon(centerPx.x + (clickX - viewportW / 2), centerPx.y + (clickY - viewportH / 2), zoom);
    commitPick(picked.latitude, picked.longitude);
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1 : -1;
    zoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, zoom + delta));
  }

  function stepZoom(delta: number) {
    zoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, zoom + delta));
  }

  async function handleSearchSubmit(e: SubmitEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    noResults = false;

    const direct = parseGoogleMapsOrCoords(q);
    if (direct) {
      results = [];
      centerLat = direct.latitude;
      centerLon = direct.longitude;
      commitPick(direct.latitude, direct.longitude, Math.max(zoom, 16));
      return;
    }

    searching = true;
    try {
      const found = await searchAddressNominatim(q);
      results = found;
      noResults = found.length === 0;
    } finally {
      searching = false;
    }
  }

  function selectResult(r: GeocodingResult) {
    results = [];
    noResults = false;
    centerLat = r.latitude;
    centerLon = r.longitude;
    commitPick(r.latitude, r.longitude, Math.max(zoom, 15));
  }

  function useMyLocation() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    locating = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        locating = false;
        centerLat = pos.coords.latitude;
        centerLon = pos.coords.longitude;
        commitPick(pos.coords.latitude, pos.coords.longitude, Math.max(zoom, 16));
      },
      () => {
        locating = false;
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }
</script>

<div class="space-y-1.5 min-w-0">
  <form onsubmit={handleSearchSubmit} class="flex flex-wrap items-center gap-1.5 min-w-0">
    <input
      type="text"
      bind:value={searchQuery}
      placeholder={$t('proSuite.mapSearchPlaceholder')}
      class="flex-1 min-w-[180px] px-2.5 py-1 border border-gray-300 rounded text-[11px] focus:outline-none focus:ring-1 focus:ring-blue-500"
    />
    <button
      type="submit"
      disabled={searching}
      class="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-medium disabled:opacity-50 shrink-0"
    >{searching ? '…' : $t('proSuite.mapSearch')}</button>
    <button
      type="button"
      onclick={useMyLocation}
      disabled={locating}
      title={$t('proSuite.mapMyLocation')}
      class="px-2 py-1 rounded border border-gray-300 hover:bg-gray-50 text-gray-700 text-[11px] font-medium disabled:opacity-50 shrink-0"
    >{locating ? '…' : `◎ ${$t('proSuite.mapMyLocation')}`}</button>
    <a
      href={externalGoogleUrl}
      target="_blank"
      rel="noopener noreferrer"
      class="px-2 py-1 rounded border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-[11px] font-medium shrink-0"
    >{$t('proSuite.mapOpenGoogle')}</a>
  </form>

  {#if results.length > 0}
    <div class="border border-gray-200 rounded-md bg-white divide-y divide-gray-100 max-h-32 overflow-y-auto shadow-sm">
      {#each results as r}
        <button
          type="button"
          onclick={() => selectResult(r)}
          class="w-full text-left px-2.5 py-1.5 text-[11px] text-gray-700 hover:bg-blue-50 truncate block"
        >{r.displayName}</button>
      {/each}
    </div>
  {:else if noResults}
    <p class="text-[11px] text-amber-700">{$t('proSuite.mapNoResults')}</p>
  {/if}

  <div
    bind:this={containerEl}
    role="application"
    aria-label={$t('proSuite.mapClickHint')}
    class="h-[240px] w-full relative overflow-hidden rounded-lg border border-gray-300 select-none bg-slate-100 touch-none {dragging ? 'cursor-grabbing' : 'cursor-crosshair'}"
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
    onwheel={onWheel}
  >
    {#each tiles as tile (tile.key)}
      <img
        src={tile.url}
        alt=""
        width={TILE_SIZE}
        height={TILE_SIZE}
        draggable="false"
        class="absolute pointer-events-none max-w-none"
        style="left:{tile.left}px; top:{tile.top}px; width:{TILE_SIZE}px; height:{TILE_SIZE}px;"
      />
    {/each}

    <svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 {viewportW} {viewportH}">
      {#if sunRayEnd}
        <line
          x1={pinPos.x}
          y1={pinPos.y}
          x2={sunRayEnd.x}
          y2={sunRayEnd.y}
          stroke="#f59e0b"
          stroke-width="3"
          stroke-linecap="round"
          stroke-dasharray="6 4"
        />
        <circle cx={sunRayEnd.x} cy={sunRayEnd.y} r="6" fill="#fbbf24" stroke="#92400e" stroke-width="1.5" />
      {/if}
      <g transform="translate({pinPos.x},{pinPos.y})">
        <path d="M0 0 C-7 -10 -10 -16 -10 -21 A10 10 0 1 1 10 -21 C10 -16 7 -10 0 0 Z" fill="#dc2626" stroke="#ffffff" stroke-width="2" />
        <circle cx="0" cy="-21" r="3.5" fill="#ffffff" />
      </g>
    </svg>

    <div class="absolute top-2 left-2 flex rounded-md overflow-hidden shadow border border-gray-300 bg-white/95 text-[10px] font-medium">
      <button
        type="button"
        onpointerdown={(e) => e.stopPropagation()}
        onpointerup={(e) => e.stopPropagation()}
        onclick={(e) => { e.stopPropagation(); mode = 'osm'; }}
        class="px-2 py-1 {mode === 'osm' ? 'bg-slate-900 text-white' : 'text-gray-700 hover:bg-gray-100'}"
      >{$t('proSuite.mapModeMap')}</button>
      <button
        type="button"
        onpointerdown={(e) => e.stopPropagation()}
        onpointerup={(e) => e.stopPropagation()}
        onclick={(e) => { e.stopPropagation(); mode = 'satellite'; }}
        class="px-2 py-1 {mode === 'satellite' ? 'bg-slate-900 text-white' : 'text-gray-700 hover:bg-gray-100'}"
      >{$t('proSuite.mapModeSatellite')}</button>
    </div>

    <div class="absolute top-2 right-2 flex flex-col rounded-md overflow-hidden shadow border border-gray-300 bg-white/95 text-xs font-bold">
      <button
        type="button"
        aria-label="Zoom in"
        onpointerdown={(e) => e.stopPropagation()}
        onpointerup={(e) => e.stopPropagation()}
        onclick={(e) => { e.stopPropagation(); stepZoom(1); }}
        class="w-6 h-6 leading-none text-gray-800 hover:bg-gray-100 border-b border-gray-200"
      >+</button>
      <button
        type="button"
        aria-label="Zoom out"
        onpointerdown={(e) => e.stopPropagation()}
        onpointerup={(e) => e.stopPropagation()}
        onclick={(e) => { e.stopPropagation(); stepZoom(-1); }}
        class="w-6 h-6 leading-none text-gray-800 hover:bg-gray-100"
      >−</button>
    </div>

    <div class="absolute bottom-1.5 left-2 px-1.5 py-0.5 rounded bg-black/55 text-white text-[10px] pointer-events-none">
      {$t('proSuite.mapClickHint')}
    </div>
    <div class="absolute bottom-1.5 right-2 px-1.5 py-0.5 rounded bg-white/85 text-gray-700 text-[9px] pointer-events-none">
      {mode === 'osm' ? '© OpenStreetMap' : '© Esri World Imagery'}
    </div>
  </div>
</div>
