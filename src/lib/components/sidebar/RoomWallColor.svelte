<script lang="ts">
  import { t } from '$lib/i18n';
  import { wallMaterialLabels } from '$lib/i18n/wallMaterialLabels';
  import type { Room } from '$lib/models/types';
  import { detectedRoomsStore, updateRoom } from '$lib/stores/project';
  import { colorInputValue } from '$lib/utils/doorStyle';
  import { wallColors } from '$lib/utils/materials';
  import { roomWallColor } from '$lib/utils/roomWallColors';

  /** The selected room. Its wall colour paints, in 3D, the wall faces that look into it (utils/roomWallColors.ts). */
  let { room }: { room: Room } = $props();
  const current = $derived(roomWallColor(room)?.toLowerCase());
  // The plain colours a single wall offers; a material stays a choice per wall.
  const presets = wallColors.filter(color => !color.texture);

  /** Stored like the room colour: on the saved room, and on the detected one so this panel follows at once. */
  function choose(wallColor: string | undefined) {
    if (room.wallColor === wallColor) return;
    updateRoom(room.id, { wallColor });
    detectedRoomsStore.update(rooms => rooms.map(r => r.id === room.id ? { ...r, wallColor } : r));
  }
</script>

<div role="group" aria-labelledby="room-wall-color-label" aria-describedby="room-wall-color-help" data-room-wall-color>
  <span id="room-wall-color-label" class="text-xs text-gray-500 mb-1.5 block">{$t('roomProperties.wallColor')}</span>
  <div class="grid grid-cols-6 gap-1.5 mb-2">
    {#each presets as preset}
      <button
        class="w-7 h-7 rounded-md border-2 hover:border-gray-300 transition-colors {current === preset.color ? 'border-blue-500 ring-1 ring-blue-200' : 'border-gray-200'}"
        style="background-color: {preset.color}"
        title={$t(wallMaterialLabels[preset.id])}
        aria-pressed={current === preset.color}
        onclick={() => choose(preset.color)}
      ></button>
    {/each}
  </div>
  <div class="flex items-center gap-2">
    <label class="flex items-center gap-2">
      <span class="text-xs text-gray-500">{$t('furnitureProperties.custom')}</span>
      <input type="color" value={colorInputValue(current ?? '#ffffff')} oninput={(e) => choose(e.currentTarget.value)} class="w-8 h-6 rounded border border-gray-200 cursor-pointer" />
    </label>
    <button
      class="ml-auto px-2 py-0.5 text-xs rounded border transition-colors {current ? 'border-gray-200 text-gray-600 hover:bg-gray-50' : 'bg-blue-100 border-blue-400 text-blue-700'}"
      aria-pressed={!current}
      onclick={() => choose(undefined)}
    >{$t('roomProperties.wallColorNone')}</button>
  </div>
  <p id="room-wall-color-help" class="mt-1.5 text-xs text-gray-500">{$t('roomProperties.wallColorHelp')}</p>
</div>
