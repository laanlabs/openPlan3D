<script lang="ts">
  import { t } from '$lib/i18n';
  import { activeFloor, updateWall } from '$lib/stores/project';
  import { formatLengthPrecise, projectSettings } from '$lib/stores/settings';
  import { laserFixedEndpoint, laserState, setLaserFeedback } from '$lib/stores/laserMeter';
  import { applyLaserMeasurementToSelection, triggerLaserMeasurement } from '$lib/services/laserMeter';
  import { effectivePhase } from '$lib/utils/renovationPhase';
  import type { RenovationPhase } from '$lib/models/types';
  import type { WallEndpoint } from '$lib/utils/wallEditing';

  let { wallId, fixedEndpoint, disabled = false }: { wallId: string; fixedEndpoint: WallEndpoint; disabled?: boolean } = $props();

  let wallPhase = $derived.by<RenovationPhase>(() => {
    const w = $activeFloor?.walls.find((item) => item.id === wallId);
    return w ? effectivePhase(w) : 'existing';
  });

  function openDialog() {
    laserState.update((state) => ({ ...state, dialogOpen: true }));
  }

  function onMeasure() {
    laserFixedEndpoint.set(fixedEndpoint);
    void triggerLaserMeasurement();
  }

  function onApplyLast() {
    const reading = $laserState.lastReading;
    if (!reading) return;
    laserFixedEndpoint.set(fixedEndpoint);
    const result = applyLaserMeasurementToSelection(reading.lengthCm, fixedEndpoint);
    if (result.ok) {
      setLaserFeedback({
        kind: 'success',
        message: `${formatLengthPrecise(reading.lengthCm, $projectSettings.units)} → ${result.kind}`,
      });
    } else {
      setLaserFeedback({ kind: 'error', message: result.error });
    }
  }

  function setPhase(phase: RenovationPhase) {
    updateWall(wallId, { phase });
  }
</script>

<div class="pt-0.5 space-y-2" data-wall-laser={wallId}>
  {#if $laserState.mode === 'disconnected'}
    <button
      type="button"
      onclick={openDialog}
      class="w-full py-1 px-2 text-xs rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50 flex items-center justify-center gap-1.5"
    >
      <span class="w-1.5 h-1.5 rounded-full bg-gray-300"></span>
      {$t('laser.connectShort')}
    </button>
  {:else}
    <div class="flex gap-1.5">
      <button
        type="button"
        {disabled}
        onclick={onMeasure}
        class="flex-1 py-1 px-2 text-xs font-medium rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-40"
      >
        {$t('laser.measure')}
      </button>
      {#if $laserState.lastReading}
        <button
          type="button"
          {disabled}
          onclick={onApplyLast}
          class="flex-1 py-1 px-2 text-xs font-medium rounded-md bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 disabled:opacity-40 tabular-nums truncate"
          title={$t('laser.applyLast')}
        >
          {formatLengthPrecise($laserState.lastReading.lengthCm, $projectSettings.units)}
        </button>
      {/if}
    </div>
  {/if}

  <div class="space-y-1">
    <span class="block text-[11px] text-gray-500">{$t('phase.label')}</span>
    <div class="grid grid-cols-3 gap-1 text-[11px]">
      <button type="button" onclick={() => setPhase('existing')} class="py-1 px-1 rounded border transition-colors {wallPhase === 'existing' ? 'bg-slate-800 border-slate-800 text-white font-semibold' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}">{$t('phase.existing')}</button>
      <button type="button" onclick={() => setPhase('demolish')} class="py-1 px-1 rounded border transition-colors {wallPhase === 'demolish' ? 'bg-red-600 border-red-600 text-white font-semibold' : 'bg-white border-gray-200 text-red-700 hover:bg-red-50'}">{$t('phase.demolish')}</button>
      <button type="button" onclick={() => setPhase('new')} class="py-1 px-1 rounded border transition-colors {wallPhase === 'new' ? 'bg-blue-600 border-blue-600 text-white font-semibold' : 'bg-white border-gray-200 text-blue-700 hover:bg-blue-50'}">{$t('phase.new')}</button>
    </div>
  </div>
</div>
