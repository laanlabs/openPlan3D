<script lang="ts">
  import { t } from '$lib/i18n';
  import { currentProject, setNorthAngle, setNorthArrowShown, moveNorthArrow, clearNorth } from '$lib/stores/project';
  import { NORTH_SNAP_DEGREES, parseNorthAngle } from '$lib/utils/northArrow';

  // The project's north direction and its arrow: Settings → Project, and Properties while the arrow is selected.
  let { idPrefix = 'north' }: { idPrefix?: string } = $props();

  const north = $derived($currentProject?.north);
  const shown = $derived(!!north && north.showArrow !== false);
  let invalid = $state(false);

  function commitAngle(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    // An untouched empty field on a project without north sets nothing.
    if (!north && !input.value.trim()) { invalid = false; return; }
    const angle = parseNorthAngle(input.value);
    invalid = angle === null;
    if (angle === null) return;
    setNorthAngle(angle);
    input.value = String(angle);
  }

  function turn(degrees: number) {
    invalid = false;
    setNorthAngle((north?.angle ?? 0) + degrees);
  }
</script>

<div class="space-y-2" data-north-controls>
  <label class="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
    <input type="checkbox" data-north-show checked={shown} onchange={(e) => setNorthArrowShown(e.currentTarget.checked)} class="rounded border-gray-300" />
    <span>{$t('north.show')}</span>
  </label>
  <div>
    <label for="{idPrefix}-angle" class="text-xs text-gray-500 dark:text-gray-400">{$t('north.angle')}</label>
    <div class="mt-0.5 flex items-center gap-1">
      <input
        id="{idPrefix}-angle" data-north-angle type="text" inputmode="decimal" autocomplete="off"
        value={north ? String(north.angle) : ''} placeholder="0"
        aria-invalid={invalid} aria-describedby="{idPrefix}-angle-help"
        onchange={commitAngle}
        onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
        class="w-full min-w-0 px-2 py-1 border rounded text-sm bg-white dark:bg-gray-700 dark:text-gray-100 {invalid ? 'border-red-500' : 'border-gray-200 dark:border-gray-600'}"
      />
      <button type="button" data-north-turn-left onclick={() => turn(-NORTH_SNAP_DEGREES)} title={$t('north.turnLeft')} aria-label={$t('north.turnLeft')}
        class="shrink-0 w-8 h-8 flex items-center justify-center rounded border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><polyline points="3 4 3 9 8 9"/></svg>
      </button>
      <button type="button" data-north-turn-right onclick={() => turn(NORTH_SNAP_DEGREES)} title={$t('north.turnRight')} aria-label={$t('north.turnRight')}
        class="shrink-0 w-8 h-8 flex items-center justify-center rounded border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7"/><polyline points="21 4 21 9 16 9"/></svg>
      </button>
    </div>
    {#if invalid}<p role="alert" class="mt-1 text-xs text-red-600 dark:text-red-400">{$t('north.invalid')}</p>{/if}
    <p id="{idPrefix}-angle-help" class="mt-1 text-xs text-gray-500 dark:text-gray-400">{$t('north.angleHelp')}</p>
  </div>
  {#if shown}<p class="text-xs text-gray-500 dark:text-gray-400">{$t('north.help')}</p>{/if}
  {#if north}
    <div class="flex flex-wrap gap-x-3 gap-y-1">
      {#if north.position}
        <button type="button" data-north-auto class="text-xs text-blue-600 dark:text-blue-400 hover:underline" onclick={() => moveNorthArrow(null)}>{$t('north.autoPosition')}</button>
      {/if}
      <button type="button" data-north-remove class="text-xs text-red-600 dark:text-red-400 hover:underline" onclick={() => { invalid = false; clearNorth(); }}>{$t('north.remove')}</button>
    </div>
  {/if}
</div>
