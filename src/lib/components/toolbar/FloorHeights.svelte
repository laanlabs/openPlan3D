<script lang="ts">
  import { t } from '$lib/i18n';
  import { currentProject, setFloorWallHeight, updateFloorElevation, updateFloorSlabThickness } from '$lib/stores/project';
  import { floorElevations, DEFAULT_FLOOR_SPACING } from '$lib/utils/floors';
  import { floorWallHeights } from '$lib/utils/floorHeights';
  import { floorLabeller } from '$lib/utils/buildings';

  // Settings → Project → Heights: the one place for the heights of a floor. Per floor: how high its surface
  // lies above the ground (Floor.elevation), how high its walls are, and how thick its slab is, in centimetres.
  const entries = $derived(floorElevations($currentProject?.floors ?? []));

  const label = $derived(floorLabeller($currentProject, $t));
  /** A height as the fields show it: no rounding noise from unit conversion. */
  const shown = (cm: number) => Math.round(cm * 1000) / 1000;
  const wallsOf = (floorId: string) => floorWallHeights(entries.find(entry => entry.floor.id === floorId)?.floor.walls ?? []);

  function editElevation(event: Event, floorId: string) {
    const input = event.currentTarget as HTMLInputElement;
    if (input.value.trim() !== '' && Number.isFinite(input.valueAsNumber)) {
      updateFloorElevation(floorId, input.valueAsNumber);
    } else if (event.type === 'blur') {
      input.value = String(entries.find(entry => entry.floor.id === floorId)?.elevation ?? 0);
    }
  }
  /** Taken when the field is left or Enter is pressed, not per keystroke: every wall of the floor changes,
   *  in one Undo step. An empty or invalid entry changes nothing and the field shows the walls' height again. */
  function editWallHeight(event: Event, floorId: string) {
    const input = event.currentTarget as HTMLInputElement;
    if (input.value.trim() !== '' && Number.isFinite(input.valueAsNumber) && input.valueAsNumber > 0) setFloorWallHeight(floorId, input.valueAsNumber);
    const level = wallsOf(floorId)?.level;
    input.value = level == null ? '' : String(shown(level));
  }
  function editThickness(event: Event, floorId: string) {
    const input = event.currentTarget as HTMLInputElement;
    if (Number.isFinite(input.valueAsNumber) && input.valueAsNumber > 0) {
      updateFloorSlabThickness(floorId, input.valueAsNumber);
    } else if (event.type === 'blur') {
      input.value = String(entries.find(entry => entry.floor.id === floorId)?.floor.slabThickness ?? 5);
    }
  }

  const field = 'mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:text-gray-100';
  const help = 'text-xs text-gray-500 dark:text-gray-400';
  const reset = 'text-xs text-blue-700 dark:text-blue-300 underline disabled:text-gray-400 disabled:no-underline';
</script>

<section aria-label={$t('floors.title')} class="space-y-3 border-t border-gray-200 dark:border-gray-700 pt-4">
  <h3 class="text-sm font-semibold text-gray-800 dark:text-gray-100">{$t('floors.title')}</h3>
  <p class={help}>{$t('floors.help')}</p>
  {#each entries as { floor, level, elevation }, index (floor.id)}
    <!-- With several buildings every floor is listed with its building: "Garage · Ground Floor". -->
    {@const name = label(floor)}
    {@const walls = floorWallHeights(floor.walls)}
    <fieldset class="m-0 min-w-0 space-y-1 border-0 p-0 [&+fieldset]:pt-2">
      <legend class="mb-1 p-0 text-sm font-medium text-gray-800 dark:text-gray-200">{name}</legend>
      <label class="block text-sm text-gray-700 dark:text-gray-300">
        {$t('floors.elevation')}
        <input type="number" step="any" value={elevation} aria-describedby="floor-level-help-{index}"
          oninput={(event) => editElevation(event, floor.id)} onblur={(event) => editElevation(event, floor.id)}
          class={field} />
      </label>
      <p id="floor-level-help-{index}" class={help}>{$t('floors.levelHelp')}</p>
      <button type="button" disabled={floor.elevation === undefined}
        aria-label={$t('floors.resetElevation', { name })}
        onclick={() => updateFloorElevation(floor.id)}
        class={reset}>
        {$t('floors.default', { value: level * DEFAULT_FLOOR_SPACING })}
      </button>
      <label class="block pt-1 text-sm text-gray-700 dark:text-gray-300">
        {$t('floors.wallHeight')}
        <input type="number" min="0.01" step="any" value={walls?.level == null ? '' : shown(walls.level)} disabled={!walls}
          placeholder={walls && walls.level === null ? `${shown(walls.min)}–${shown(walls.max)}` : ''}
          aria-describedby="floor-wall-height-help-{index} floor-wall-height-note-{index}"
          onchange={(event) => editWallHeight(event, floor.id)}
          class="{field} disabled:opacity-60" />
      </label>
      <p id="floor-wall-height-help-{index}" class={help}>{$t('floors.wallHeightHelp')}</p>
      {#if !walls}
        <p id="floor-wall-height-note-{index}" class={help}>{$t('floors.wallHeightNone')}</p>
      {:else if walls.level === null}
        <p id="floor-wall-height-note-{index}" class="text-xs text-gray-700 dark:text-gray-200">{$t('floors.wallHeightDiffer', { min: shown(walls.min), max: shown(walls.max) })}</p>
      {/if}
      <label class="block pt-1 text-sm text-gray-700 dark:text-gray-300">
        {$t('floors.thickness')}
        <input type="number" min="0.01" step="any" value={floor.slabThickness ?? 5} aria-describedby="floor-slab-help-{index}"
          oninput={(event) => editThickness(event, floor.id)} onblur={(event) => editThickness(event, floor.id)}
          class={field} />
      </label>
      <p id="floor-slab-help-{index}" class={help}>{$t('floors.slabHelp')}</p>
      <button type="button" disabled={floor.slabThickness === undefined}
        aria-label={$t('floors.resetThickness', { name })}
        onclick={() => updateFloorSlabThickness(floor.id)}
        class={reset}>
        {$t('floors.default', { value: 5 })}
      </button>
    </fieldset>
  {/each}
</section>
