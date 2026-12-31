<script lang="ts">
  import { t } from '$lib/i18n';
  import {
    activeFloor,
    applyExternalProject,
    currentProject,
    selectedRoomId,
    undo,
  } from '$lib/stores/project';
  import { resolveRoomGeometry } from '$lib/utils/roomDetection';
  import {
    autoFurnishRoomOp,
    proposeRoomLayouts,
    type AutoFurnishProposalResult,
    type FurnishBrandOption,
    type FurnishRoomPreset,
  } from '$lib/utils/autoFurnish';
  import { BRANDS } from '$lib/utils/brandCatalog';
  import { formatMoney, type BudgetRates } from '$lib/utils/budgetEngine';

  let { currency = 'EUR' }: { currency?: BudgetRates['currency'] } = $props();

  let roomType = $state<FurnishRoomPreset>('auto');
  let brand = $state<FurnishBrandOption>('mixed');
  let replaceExisting = $state(true);
  let chosenRoomId = $state<string>('');
  let feedback = $state<{ message: string; canUndo: boolean } | null>(null);
  let errorMsg = $state<string | null>(null);

  let rooms = $derived.by(() => {
    const f = $activeFloor;
    if (!f) return [];
    return resolveRoomGeometry(f)
      .filter((face) => !face.room.floorOpening && face.polygon.length >= 3)
      .map((face) => ({ id: face.room.id, name: face.room.name, areaM2: face.room.area }));
  });

  $effect(() => {
    if (!rooms.length) {
      chosenRoomId = '';
      return;
    }
    if ($selectedRoomId && rooms.some((r) => r.id === $selectedRoomId)) {
      chosenRoomId = $selectedRoomId;
    } else if (!chosenRoomId || !rooms.some((r) => r.id === chosenRoomId)) {
      chosenRoomId = rooms[0].id;
    }
  });

  let proposal = $derived.by<AutoFurnishProposalResult | null>(() => {
    const f = $activeFloor;
    if (!f || !chosenRoomId) return null;
    try {
      return proposeRoomLayouts(f, chosenRoomId, { roomType, brand });
    } catch {
      return null;
    }
  });

  function svgViewBox(poly: Array<{ x: number; y: number }>): string {
    if (!poly.length) return '0 0 100 100';
    const xs = poly.map((p) => p.x);
    const ys = poly.map((p) => p.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const pad = 30;
    return `${minX - pad} ${minY - pad} ${Math.max(60, maxX - minX + pad * 2)} ${Math.max(60, maxY - minY + pad * 2)}`;
  }

  function applyVariant(variantIndex: number) {
    if (!$currentProject || !$activeFloor || !chosenRoomId) return;
    errorMsg = null;
    try {
      const result = autoFurnishRoomOp($currentProject, {
        floorId: $activeFloor.id,
        roomId: chosenRoomId,
        roomType,
        brand,
        variantIndex,
        replaceExisting,
      });
      if (!result.applied) return;
      const changed = applyExternalProject(result.project, `Auto-furnished ${result.roomName} (${result.variantLabel})`);
      feedback = {
        message: `${result.variantLabel} · ${result.addedIds.length} items placed${changed ? '' : ' (unchanged)'}`,
        canUndo: changed,
      };
    } catch (error) {
      errorMsg = error instanceof Error ? error.message : 'Could not apply layout.';
    }
  }

  function handleUndo() {
    undo();
    feedback = null;
  }

  const PRESETS: Array<{ id: FurnishRoomPreset; key: 'proSuite.furnishAuto' | 'proSuite.furnishLiving' | 'proSuite.furnishBedroom' | 'proSuite.furnishDining' | 'proSuite.furnishOffice' | 'proSuite.furnishKitchen' | 'proSuite.furnishBathroom' }> = [
    { id: 'auto', key: 'proSuite.furnishAuto' },
    { id: 'living', key: 'proSuite.furnishLiving' },
    { id: 'bedroom', key: 'proSuite.furnishBedroom' },
    { id: 'dining', key: 'proSuite.furnishDining' },
    { id: 'office', key: 'proSuite.furnishOffice' },
    { id: 'kitchen', key: 'proSuite.furnishKitchen' },
    { id: 'bathroom', key: 'proSuite.furnishBathroom' },
  ];
</script>

{#if !rooms.length}
  <div class="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-6 text-center text-gray-500">
    {$t('proSuite.furnishNoRooms')}
  </div>
{:else}
  <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
    <label class="block min-w-0">
      <span class="block text-[11px] font-medium text-gray-600">{$t('proSuite.furnishRoom')}</span>
      <select
        bind:value={chosenRoomId}
        onchange={() => { feedback = null; errorMsg = null; }}
        class="mt-0.5 w-full min-w-0 px-2.5 py-1.5 border border-gray-300 rounded-lg bg-white"
      >
        {#each rooms as room (room.id)}
          <option value={room.id}>{room.name} ({room.areaM2.toFixed(1)} m²)</option>
        {/each}
      </select>
    </label>

    <label class="block min-w-0">
      <span class="block text-[11px] font-medium text-gray-600">{$t('proSuite.furnishStyle')}</span>
      <select
        bind:value={roomType}
        onchange={() => { feedback = null; errorMsg = null; }}
        class="mt-0.5 w-full min-w-0 px-2.5 py-1.5 border border-gray-300 rounded-lg bg-white"
      >
        {#each PRESETS as p (p.id)}
          <option value={p.id}>{$t(p.key)}</option>
        {/each}
      </select>
    </label>

    <label class="block min-w-0">
      <span class="block text-[11px] font-medium text-gray-600">{$t('proSuite.furnishBrand')}</span>
      <select
        bind:value={brand}
        onchange={() => { feedback = null; errorMsg = null; }}
        class="mt-0.5 w-full min-w-0 px-2.5 py-1.5 border border-gray-300 rounded-lg bg-white"
      >
        <option value="mixed">{$t('proSuite.brandMixed')}</option>
        <option value="generic">{$t('proSuite.brandGeneric')}</option>
        {#each BRANDS as b (b.id)}
          <option value={b.id}>{b.name}</option>
        {/each}
      </select>
    </label>
  </div>

  <div class="flex flex-wrap items-center justify-between gap-2">
    <label class="flex items-center gap-2 text-gray-700">
      <input type="checkbox" bind:checked={replaceExisting} />
      <span>{$t('proSuite.furnishReplace')}</span>
    </label>
    {#if proposal}
      <span class="text-[11px] text-gray-500">
        {proposal.preset.toUpperCase()} · {proposal.areaM2.toFixed(1)} m² · {proposal.doorKeepOuts.length}D / {proposal.windowZones.length}W
      </span>
    {/if}
  </div>

  {#if feedback}
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-900">
      <span>{feedback.message}</span>
      {#if feedback.canUndo}
        <button type="button" onclick={handleUndo} class="px-2 py-0.5 rounded border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100 font-medium">
          {$t('proSuite.furnishUndo')}
        </button>
      {/if}
    </div>
  {/if}

  {#if errorMsg}
    <div class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700">{errorMsg}</div>
  {/if}

  {#if proposal}
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {#each proposal.variants as variant (variant.id)}
        <div class="rounded-xl border border-gray-200 bg-white p-3 flex flex-col gap-2 min-w-0 shadow-sm">
          <div class="flex items-start justify-between gap-1.5 min-w-0">
            <div class="min-w-0">
              <p class="font-semibold text-gray-900 truncate">{variant.label}</p>
              <p class="text-[10px] text-gray-500 leading-tight">{variant.strategy}</p>
            </div>
            <span class="shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums {variant.score >= 85 ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'}">
              {variant.score}
            </span>
          </div>

          <div class="rounded-lg border border-gray-100 bg-slate-50 aspect-[4/3] overflow-hidden">
            <svg viewBox={svgViewBox(proposal.polygon)} class="w-full h-full" aria-label={variant.label}>
              <polygon
                points={proposal.polygon.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="#f8fafc"
                stroke="#334155"
                stroke-width="6"
              />
              {#each proposal.windowZones as wz}
                <line x1={wz.x1} y1={wz.y1} x2={wz.x2} y2={wz.y2} stroke="#0ea5e9" stroke-width="10" stroke-linecap="round" />
              {/each}
              {#each proposal.doorKeepOuts as ko}
                <circle cx={ko.x} cy={ko.y} r={ko.radius * 0.65} fill="rgba(220,38,38,0.08)" stroke="#dc2626" stroke-width="3" stroke-dasharray="10 6" />
              {/each}
              {#each variant.items as item}
                <g transform="translate({item.position.x} {item.position.y}) rotate({item.rotation})">
                  <rect
                    x={-item.width / 2}
                    y={-item.depth / 2}
                    width={item.width}
                    height={item.depth}
                    rx="4"
                    fill={item.height <= 5 ? 'rgba(194,149,107,0.35)' : '#2563eb'}
                    fill-opacity={item.height <= 5 ? 0.5 : 0.72}
                    stroke={item.height <= 5 ? '#92400e' : '#1e3a8a'}
                    stroke-width="3"
                  />
                </g>
              {/each}
            </svg>
          </div>

          <div class="flex flex-wrap gap-1 text-[10px]">
            <span class="px-1.5 py-0.5 rounded {variant.doorClearanceOk ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}">
              {$t('proSuite.furnishDoorOk')}
            </span>
            <span class="px-1.5 py-0.5 rounded {variant.windowLightPreserved ? 'bg-sky-50 text-sky-700' : 'bg-amber-50 text-amber-700'}">
              {$t('proSuite.furnishWindowOk')}
            </span>
            <span class="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 tabular-nums">
              {$t('proSuite.furnishWalkway')}: {variant.minWalkwayCm} cm
            </span>
          </div>

          <p class="text-[10px] text-gray-500 line-clamp-2 flex-1">
            {variant.items.map((i) => i.name).join(' · ')}
          </p>

          {#if variant.estimatedCostEur > 0}
            <p class="text-[11px] font-semibold text-emerald-800 tabular-nums">
              {$t('proSuite.brandEstCost')}: ~{formatMoney(variant.estimatedCostEur, currency)}
            </p>
          {/if}

          <button
            type="button"
            onclick={() => applyVariant(variant.index)}
            class="w-full py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
          >
            {$t('proSuite.furnishApply')} ({variant.itemCount})
          </button>
        </div>
      {/each}
    </div>
  {/if}
{/if}
