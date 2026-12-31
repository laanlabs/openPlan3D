<script lang="ts">
  import { t } from '$lib/i18n';
  import {
    currentProject,
    selectedElementId,
    setActiveFloor,
    updateItemDetails,
  } from '$lib/stores/project';
  import { proSuiteTab } from '$lib/stores/proSuite';
  import { formatMoney, type BudgetRates } from '$lib/utils/budgetEngine';
  import { ITEM_LINK_ERROR, normalizeItemLink } from '$lib/utils/itemLink';
  import {
    buildShoppingList,
    downloadShoppingListCsv,
    type ShoppingItemRow,
  } from '$lib/utils/shoppingList';

  let { currency }: { currency: BudgetRates['currency'] } = $props();

  let includeOpenings = $state(false);
  let onlyPricedOrLinked = $state(false);
  let searchQuery = $state('');
  let editingLinkKey = $state<string | null>(null);
  let linkDraft = $state('');
  let linkError = $state<string | null>(null);

  let rawSummary = $derived(
    $currentProject
      ? buildShoppingList($currentProject, {
          includeOpenings,
          unassignedLabel: $t('proSuite.shoppingUnassigned'),
        })
      : null,
  );

  let filteredGroups = $derived.by(() => {
    if (!rawSummary) return [];
    const q = searchQuery.trim().toLowerCase();
    return rawSummary.groups
      .map((group) => {
        const items = group.items.filter((item) => {
          if (onlyPricedOrLinked && item.price === null && !item.link) return false;
          if (!q) return true;
          return `${item.name} ${item.category} ${group.roomName} ${item.linkHost ?? ''}`.toLowerCase().includes(q);
        });
        const subtotal = Math.round(items.reduce((s, i) => s + (i.price ?? 0), 0) * 100) / 100;
        return { ...group, items, subtotal };
      })
      .filter((group) => group.items.length > 0);
  });

  function rowKey(row: ShoppingItemRow): string {
    return `${row.floorId}:${row.kind}:${row.id}`;
  }

  function focusItem(row: ShoppingItemRow) {
    if (!$currentProject) return;
    if ($currentProject.activeFloorId !== row.floorId) setActiveFloor(row.floorId);
    selectedElementId.set(row.id);
  }

  function commitPrice(row: ShoppingItemRow, rawValue: string) {
    if (!$currentProject) return;
    if ($currentProject.activeFloorId !== row.floorId) setActiveFloor(row.floorId);
    const trimmed = rawValue.trim();
    if (!trimmed) {
      updateItemDetails({ floorId: row.floorId, kind: row.kind, id: row.id }, { price: null });
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    updateItemDetails({ floorId: row.floorId, kind: row.kind, id: row.id }, { price: parsed === 0 ? null : parsed });
  }

  function startEditLink(row: ShoppingItemRow) {
    editingLinkKey = rowKey(row);
    linkDraft = row.link ?? '';
    linkError = null;
  }

  function saveLink(row: ShoppingItemRow) {
    if (!$currentProject) return;
    const trimmed = linkDraft.trim();
    if (!trimmed) {
      if ($currentProject.activeFloorId !== row.floorId) setActiveFloor(row.floorId);
      updateItemDetails({ floorId: row.floorId, kind: row.kind, id: row.id }, { link: null });
      editingLinkKey = null;
      linkError = null;
      return;
    }
    const normalized = normalizeItemLink(trimmed);
    if (!normalized) {
      linkError = ITEM_LINK_ERROR;
      return;
    }
    if ($currentProject.activeFloorId !== row.floorId) setActiveFloor(row.floorId);
    updateItemDetails({ floorId: row.floorId, kind: row.kind, id: row.id }, { link: normalized });
    editingLinkKey = null;
    linkError = null;
  }
</script>

{#if !rawSummary || rawSummary.totalItems === 0}
  <div class="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-6 text-center space-y-3">
    <p class="text-gray-500">{$t('proSuite.shoppingEmpty')}</p>
    <button
      type="button"
      onclick={() => proSuiteTab.set('furnish')}
      class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
    >
      {$t('proSuite.shoppingGoFurnish')}
    </button>
  </div>
{:else}
  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
    <div class="rounded-lg border border-gray-200 bg-gray-50 p-2.5">
      <p class="text-[10px] text-gray-500">{$t('proSuite.shoppingTotalItems')}</p>
      <p class="text-sm font-bold text-slate-900 tabular-nums">{rawSummary.totalItems}</p>
    </div>
    <div class="rounded-lg border border-gray-200 bg-gray-50 p-2.5">
      <p class="text-[10px] text-gray-500">{$t('proSuite.shoppingPriced')}</p>
      <p class="text-sm font-bold text-slate-900 tabular-nums">{rawSummary.pricedItems} / {rawSummary.totalItems}</p>
    </div>
    <div class="rounded-lg border border-sky-200 bg-sky-50 p-2.5">
      <p class="text-[10px] text-sky-700">{$t('proSuite.shoppingLinked')}</p>
      <p class="text-sm font-bold text-sky-900 tabular-nums">{rawSummary.linkedItems}</p>
    </div>
    <div class="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5">
      <p class="text-[10px] text-emerald-700">{$t('proSuite.shoppingTotal')}</p>
      <p class="text-sm font-bold text-emerald-950 tabular-nums">{formatMoney(rawSummary.grandTotal, currency)}</p>
    </div>
  </div>

  <div class="flex flex-wrap items-center gap-2 justify-between">
    <div class="flex flex-wrap items-center gap-3 text-[11px] text-gray-700">
      <label class="flex items-center gap-1.5">
        <input type="checkbox" bind:checked={includeOpenings} />
        <span>{$t('proSuite.shoppingIncludeOpenings')}</span>
      </label>
      <label class="flex items-center gap-1.5">
        <input type="checkbox" bind:checked={onlyPricedOrLinked} />
        <span>{$t('proSuite.shoppingOnlyPriced')}</span>
      </label>
    </div>
    <div class="flex items-center gap-2 w-full sm:w-auto">
      <input
        type="search"
        bind:value={searchQuery}
        placeholder={$t('proSuite.shoppingSearch')}
        class="flex-1 sm:w-44 min-w-0 px-2.5 py-1 border border-gray-300 rounded-lg text-[11px]"
      />
      <button
        type="button"
        onclick={() => $currentProject && downloadShoppingListCsv(rawSummary, currency, $currentProject.name)}
        class="px-2.5 py-1 rounded-lg border border-gray-300 hover:bg-gray-50 font-medium shrink-0"
      >
        {$t('proSuite.shoppingExportCsv')}
      </button>
    </div>
  </div>

  <div class="space-y-3">
    {#each filteredGroups as group (group.key)}
      <div class="rounded-xl border border-gray-200 overflow-hidden bg-white">
        <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 border-b border-gray-200">
          <div class="min-w-0">
            <span class="font-semibold text-slate-900">{group.roomName}</span>
            <span class="text-[11px] text-gray-500 ml-1.5">{group.floorName} · {group.items.length}</span>
          </div>
          <span class="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-0.5 tabular-nums">
            {$t('proSuite.shoppingSubtotal')}: {formatMoney(group.subtotal, currency)}
          </span>
        </div>

        <div class="divide-y divide-gray-100">
          {#each group.items as row (rowKey(row))}
            {@const key = rowKey(row)}
            <div class="px-3 py-2 space-y-1.5">
              <div class="flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0">
                <button
                  type="button"
                  onclick={() => focusItem(row)}
                  class="flex-1 min-w-0 text-left hover:text-blue-700"
                >
                  <p class="font-medium text-gray-900 truncate">{row.name}</p>
                  <p class="text-[10px] text-gray-500 tabular-nums">{row.dimensionsLabel} · {row.category}</p>
                  {#if row.note}
                    <p class="text-[10px] text-slate-600 truncate">{row.note}</p>
                  {/if}
                </button>

                <div class="flex items-center gap-1.5 shrink-0">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={row.price ?? ''}
                    placeholder={$t('proSuite.shoppingPricePlaceholder')}
                    onchange={(e) => commitPrice(row, e.currentTarget.value)}
                    class="w-24 px-2 py-1 border border-gray-300 rounded text-[11px] text-right tabular-nums"
                  />

                  {#if row.link}
                    <a
                      href={row.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="px-2 py-1 rounded bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 text-[10px] font-medium max-w-[120px] truncate"
                      title={row.link}
                    >
                      ↗ {row.linkHost ?? 'link'}
                    </a>
                    <button
                      type="button"
                      onclick={() => startEditLink(row)}
                      class="px-1.5 py-1 rounded border border-gray-200 hover:bg-gray-50 text-gray-500 text-[10px]"
                      aria-label="Edit link"
                    >✎</button>
                  {:else}
                    <button
                      type="button"
                      onclick={() => startEditLink(row)}
                      class="px-2 py-1 rounded border border-dashed border-gray-300 hover:bg-gray-50 text-gray-600 text-[10px]"
                    >
                      {$t('proSuite.shoppingAddLink')}
                    </button>
                  {/if}
                </div>
              </div>

              {#if editingLinkKey === key}
                <div class="flex flex-wrap items-center gap-1.5 pt-1">
                  <input
                    type="url"
                    bind:value={linkDraft}
                    placeholder="https://store.example/item"
                    class="flex-1 min-w-0 px-2 py-1 border border-gray-300 rounded text-[11px]"
                    onkeydown={(e) => { if (e.key === 'Enter') saveLink(row); if (e.key === 'Escape') { editingLinkKey = null; linkError = null; } }}
                  />
                  <button type="button" onclick={() => saveLink(row)} class="px-2.5 py-1 rounded bg-blue-600 text-white text-[11px] font-medium">
                    {$t('proSuite.shoppingSaveLink')}
                  </button>
                  <button type="button" onclick={() => { editingLinkKey = null; linkError = null; }} class="px-2 py-1 rounded border border-gray-200 text-[11px]">
                    {$t('proSuite.close')}
                  </button>
                  {#if linkError}
                    <p class="w-full text-[10px] text-red-600">{linkError}</p>
                  {/if}
                </div>
              {/if}
            </div>
          {/each}
        </div>
      </div>
    {/each}
  </div>
{/if}
