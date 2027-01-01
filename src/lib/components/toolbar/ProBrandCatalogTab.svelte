<script lang="ts">
  import { t } from '$lib/i18n';
  import {
    activeFloor,
    applyExternalProject,
    currentProject,
    selectedElementId,
    selectedRoomId,
    updateFurniture,
    updateItemDetails,
  } from '$lib/stores/project';
  import {
    BRANDS,
    buildBrandItemDetails,
    getBrandMeta,
    searchBrandCatalog,
    type BrandId,
    type BrandProduct,
  } from '$lib/utils/brandCatalog';
  import { placeFurnitureOp } from '$lib/utils/agentHighLevelOps';
  import { formatMoney, type BudgetRates } from '$lib/utils/budgetEngine';
  import { resolveRoomGeometry } from '$lib/utils/roomDetection';
  import BrandProductThumbnail from './BrandProductThumbnail.svelte';

  let { currency }: { currency: BudgetRates['currency'] } = $props();

  let brandFilter = $state<BrandId | 'all'>('all');
  let categoryFilter = $state('');
  let query = $state('');
  let targetRoomId = $state('');
  let statusMsg = $state<string | null>(null);
  let errorMsg = $state<string | null>(null);

  let rooms = $derived.by(() => {
    const f = $activeFloor;
    if (!f) return [];
    return resolveRoomGeometry(f)
      .filter((face) => !face.room.floorOpening && face.polygon.length >= 3)
      .map((face) => ({ id: face.room.id, name: face.room.name }));
  });

  $effect(() => {
    if ($selectedRoomId && rooms.some((r) => r.id === $selectedRoomId)) {
      targetRoomId = $selectedRoomId;
    } else if (targetRoomId && !rooms.some((r) => r.id === targetRoomId)) {
      targetRoomId = '';
    }
  });

  let selectedFurniture = $derived.by(() => {
    const f = $activeFloor;
    const id = $selectedElementId;
    if (!f || !id) return null;
    return f.furniture.find((item) => item.id === id) ?? null;
  });

  let catalogResult = $derived(
    searchBrandCatalog({
      brand: brandFilter,
      category: categoryFilter || undefined,
      query,
      limit: 120,
    }),
  );

  function placeProduct(product: BrandProduct) {
    if (!$currentProject || !$activeFloor) return;
    errorMsg = null;
    try {
      const res = placeFurnitureOp($currentProject, {
        floorId: $activeFloor.id,
        sku: product.sku,
        ...(targetRoomId ? { roomId: targetRoomId } : { x: 200, y: 200 }),
      });
      applyExternalProject(res.project, `Placed ${product.name}`);
      selectedElementId.set(res.id);
      statusMsg = `${$t('proSuite.brandPlaced')}: ${product.name} (${product.sku})`;
    } catch (error) {
      errorMsg = error instanceof Error ? error.message : 'Could not place item.';
    }
  }

  function applyToSelected(product: BrandProduct) {
    if (!$currentProject || !$activeFloor || !selectedFurniture) return;
    errorMsg = null;
    updateFurniture(selectedFurniture.id, {
      width: product.width,
      depth: product.depth,
      height: product.height,
      color: product.color,
    });
    updateItemDetails(
      { floorId: $activeFloor.id, kind: 'furniture', id: selectedFurniture.id },
      buildBrandItemDetails(product),
    );
    statusMsg = `${product.name} (${product.sku}) → ${selectedFurniture.id}`;
  }
</script>

<div class="space-y-3">
  <div class="flex flex-wrap gap-1.5">
    <button
      type="button"
      onclick={() => brandFilter = 'all'}
      class="px-2.5 py-1 rounded-full border text-[11px] font-medium {brandFilter === 'all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}"
    >{$t('proSuite.brandAll')}</button>
    {#each BRANDS as b (b.id)}
      <button
        type="button"
        onclick={() => brandFilter = b.id}
        class="px-2.5 py-1 rounded-full border text-[11px] font-medium {brandFilter === b.id ? 'text-white border-transparent' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}"
        style={brandFilter === b.id ? `background-color: ${b.color}` : ''}
      >{b.name}</button>
    {/each}
  </div>

  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
    <input
      type="search"
      bind:value={query}
      placeholder={$t('proSuite.brandSearch')}
      class="min-w-0 px-2.5 py-1.5 border border-gray-300 rounded-lg text-[11px]"
    />
    <select bind:value={categoryFilter} class="min-w-0 px-2 py-1.5 border border-gray-300 rounded-lg bg-white text-[11px]">
      <option value="">{$t('proSuite.brandAll')}</option>
      {#each catalogResult.categories as cat (cat)}
        <option value={cat}>{cat}</option>
      {/each}
    </select>
    <select bind:value={targetRoomId} class="min-w-0 px-2 py-1.5 border border-gray-300 rounded-lg bg-white text-[11px]">
      <option value="">{$t('proSuite.furnishRoom')} (auto)</option>
      {#each rooms as room (room.id)}
        <option value={room.id}>{room.name}</option>
      {/each}
    </select>
  </div>

  {#if statusMsg}
    <div class="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] text-emerald-900">{statusMsg}</div>
  {/if}
  {#if errorMsg}
    <div class="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] text-red-700">{errorMsg}</div>
  {/if}

  <div class="text-[11px] text-gray-500 tabular-nums">{catalogResult.count} SKUs</div>

  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
    {#each catalogResult.items as product (product.sku)}
      {@const meta = getBrandMeta(product.brand)}
      <div class="rounded-xl border border-gray-200 bg-white p-3 flex flex-col gap-2 min-w-0 shadow-sm">
        <BrandProductThumbnail {product} />
        <div class="flex items-start justify-between gap-2 min-w-0">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="px-1.5 py-0.5 rounded text-[9px] font-bold text-white shrink-0" style="background-color: {meta.color}">{meta.name}</span>
              <code class="text-[10px] text-gray-400 font-mono">{product.sku}</code>
            </div>
            <p class="font-semibold text-gray-900 truncate mt-1">{product.name}</p>
            <p class="text-[10px] text-gray-500 tabular-nums">{product.width}×{product.depth}×{product.height} cm · {product.category}</p>
          </div>
          <div class="text-right shrink-0">
            <p class="text-xs font-bold text-slate-900 tabular-nums">{formatMoney(product.priceEur, currency)}</p>
            <a href={product.link} target="_blank" rel="noopener noreferrer" class="text-[10px] text-sky-600 hover:text-sky-800">↗ Web</a>
          </div>
        </div>
        <div class="flex gap-1.5 mt-auto">
          <button
            type="button"
            disabled={!$currentProject}
            onclick={() => placeProduct(product)}
            class="flex-1 py-1 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold disabled:opacity-40"
          >{$t('proSuite.brandPlace')}</button>
          {#if selectedFurniture}
            <button
              type="button"
              onclick={() => applyToSelected(product)}
              class="flex-1 py-1 px-2 rounded-lg border border-gray-300 hover:bg-gray-50 text-gray-700 text-[11px] font-medium"
            >{$t('proSuite.brandApplySelected')}</button>
          {/if}
        </div>
      </div>
    {/each}
  </div>
</div>
