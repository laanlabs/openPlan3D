<script lang="ts">
  import { t } from '$lib/i18n';
  import { buildingSwitcher, setActiveBuilding } from '$lib/stores/buildings';
  import { buildingGroupName } from '$lib/utils/buildings';

  /** `bar`: a select beside the floor selector. `menu`: a list at the top of the narrow bar's overflow menu. */
  let { variant = 'bar', onpick }: { variant?: 'bar' | 'menu'; onpick?: () => void } = $props();

  // Shown only for a project with several buildings (utils/buildings.ts); every other project has no such control.
  const entries = $derived($buildingSwitcher.groups.map(group => {
    const name = buildingGroupName(group, $t);
    return { key: group.key, empty: !group.floors.length, label: group.floors.length ? name : $t('buildings.empty', { name }) };
  }));
  const activeKey = $derived($buildingSwitcher.active?.key ?? '');
</script>

{#if entries.length && variant === 'bar'}
  <select data-testid="building-switcher" aria-label={$t('buildings.current')} title={$t('buildings.switch')} value={activeKey}
    onchange={(e) => setActiveBuilding(e.currentTarget.value)}
    class="w-28 max-[1759px]:w-20 rounded bg-slate-700 px-2 py-1 text-xs text-white">
    {#each entries as entry (entry.key)}<option value={entry.key} disabled={entry.empty}>{entry.label}</option>{/each}
  </select>
{:else if entries.length}
  <div role="group" aria-label={$t('buildings.title')}>
    <div class="px-3 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">{$t('buildings.title')}</div>
    {#each entries as entry (entry.key)}
      <button class="w-full px-3 py-2 text-sm hover:bg-gray-100 text-left disabled:opacity-40 {entry.key === activeKey ? 'text-blue-600 font-semibold' : 'text-gray-700'}"
        disabled={entry.empty} aria-current={entry.key === activeKey ? 'true' : undefined}
        onclick={() => { setActiveBuilding(entry.key); onpick?.(); }}>
        {entry.label}{entry.key === activeKey ? ' ✓' : ''}
      </button>
    {/each}
    <div class="h-px bg-gray-100 my-1"></div>
  </div>
{/if}
