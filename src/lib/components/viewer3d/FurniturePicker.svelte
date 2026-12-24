<script module lang="ts">
  import type { ObjectSetId } from '$lib/utils/objectSets';

  // Shared by every mount, so the picker reopens on the set and category it was left on.
  const session = $state({ set: 'general' as ObjectSetId, category: { general: 'Living Room' } as Partial<Record<ObjectSetId, string>> });
</script>

<script lang="ts">
  import { t, locale } from '$lib/i18n';
  import { catalogCategoryLabels } from '$lib/i18n/catalogCategories';
  import { furnitureName } from '$lib/i18n/furnitureNames';
  import { furnitureCatalog } from '$lib/utils/furnitureCatalog';
  import { objectSetIds, objectSetLabels } from '$lib/utils/objectSets';

  let { selected, onpick, onclose }: { selected: string | null; onpick: (catalogId: string) => void; onclose: () => void } = $props();

  // What can stand in the 3D view: the plan-only electrical and plumbing symbols are left out.
  const placeable = furnitureCatalog.filter(item => !item.symbol);
  const categories = $derived([...new Set(placeable.filter(item => (item.set ?? 'general') === session.set).map(item => item.category))]);
  const category = $derived(session.category[session.set] ?? categories[0]);
  const tab = (on: boolean) => `px-2 py-0.5 rounded text-[10px] transition-colors ${on ? 'bg-green-600 text-white' : 'bg-white/10 hover:bg-white/20 text-white/70'}`;
</script>

<div data-furniture-picker class="absolute top-4 left-4 z-50 bg-black/85 text-white rounded-lg backdrop-blur-sm w-56 max-h-[70vh] flex flex-col overflow-hidden select-none">
  <div class="p-2 border-b border-white/10 flex items-center justify-between">
    <span class="font-semibold text-sm">{$t('viewerFurniture.title')}</span>
    <button onclick={onclose} aria-label={$t('viewerFurniture.close')} class="text-white/50 hover:text-white text-lg leading-none">&times;</button>
  </div>
  <div role="group" aria-label={$t('objectSets.label')} class="flex gap-1 px-2 pt-2">
    {#each objectSetIds as id (id)}
      <button onclick={() => { session.set = id; }} aria-pressed={session.set === id} class="flex-auto {tab(session.set === id)}">{$t(objectSetLabels[id])}</button>
    {/each}
  </div>
  <!-- Category tabs -->
  <div class="flex flex-wrap gap-1 p-2 border-b border-white/10">
    {#each categories as cat (cat)}
      <button onclick={() => { session.category[session.set] = cat; }} aria-pressed={category === cat} class={tab(category === cat)}
      >{catalogCategoryLabels[cat] ? $t(catalogCategoryLabels[cat]) : cat}</button>
    {/each}
  </div>
  <!-- Items -->
  <div class="overflow-y-auto p-1 flex-1">
    {#each placeable.filter(item => item.category === category) as item (item.id)}
      <button
        onclick={() => onpick(item.id)} aria-pressed={selected === item.id}
        class="w-full text-left px-2 py-1.5 rounded text-xs flex items-center gap-2 transition-colors {selected === item.id ? 'bg-green-600/80 text-white' : 'hover:bg-white/10 text-white/80'}"
      >
        <span class="text-base">{item.icon}</span>
        <span>{furnitureName(item.id, $locale)}</span>
        <span class="ml-auto text-[10px] text-white/40">{item.width}×{item.depth}</span>
      </button>
    {/each}
  </div>
</div>
