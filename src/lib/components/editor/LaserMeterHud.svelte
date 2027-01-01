<script lang="ts">
  import { t, type TranslationKey } from '$lib/i18n';
  import { activeFloor, selectedElementId } from '$lib/stores/project';
  import { formatLengthPrecise, projectSettings } from '$lib/stores/settings';
  import {
    allowedFieldsForTarget,
    resolveEffectiveTargetField,
    resolveSelectedLineTarget,
    type LaserTargetKind,
  } from '$lib/utils/laserApply';
  import type { LaserTargetField } from '$lib/utils/laserSurvey';
  import { analyzeChainClosure } from '$lib/utils/laserWalkDraw';
  import { laserFixedEndpoint, laserState, selectedAuxiliaryLine } from '$lib/stores/laserMeter';
  import {
    closeWalkChain,
    setWalkHeading,
    startWalkAndDraw,
    stopWalkAndDraw,
    submitHidText,
    triggerLaserMeasurement,
    turnWalkHeading,
  } from '$lib/services/laserMeter';

  let hidQuickInput = $state('');
  let simQuickMeters = $state('3.50');

  let target = $derived(
    resolveSelectedLineTarget($activeFloor, $selectedElementId, $selectedAuxiliaryLine, $projectSettings.wallMeasureMode),
  );
  let fields = $derived(target ? allowedFieldsForTarget(target.kind) : []);
  let activeField = $derived(target ? resolveEffectiveTargetField(target.kind, $laserState.targetField) : 'length');
  let closure = $derived(
    $activeFloor && $laserState.walkDraw.wallIds.length >= 2
      ? analyzeChainClosure($activeFloor.walls, $laserState.walkDraw.wallIds)
      : null,
  );

  const FIELD_LABELS: Record<Exclude<LaserTargetField, 'auto'>, TranslationKey> = {
    length: 'laser.fieldLength',
    height: 'laser.fieldHeight',
    width: 'laser.fieldWidth',
    sillHeight: 'laser.fieldSill',
    distA: 'laser.fieldDistA',
    distB: 'laser.fieldDistB',
  };

  function targetLabel(kind: LaserTargetKind): string {
    if (kind === 'wall') return $t('laser.targetWall');
    if (kind === 'door') return $t('laser.targetDoor');
    if (kind === 'window') return $t('laser.targetWindow');
    if (kind === 'measurement') return $t('laser.targetMeasurement');
    return $t('laser.targetAnnotation');
  }

  function onQuickMeasure() {
    if ($laserState.mode === 'simulator') {
      const parsed = Number(simQuickMeters.replace(',', '.'));
      const cm = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 10000) / 100 : $laserState.simulatedLengthCm;
      laserState.update((state) => ({ ...state, simulatedLengthCm: cm }));
      void triggerLaserMeasurement(cm);
    } else {
      void triggerLaserMeasurement();
    }
  }

  function onHidEnter(e: Event) {
    e.preventDefault();
    if (!hidQuickInput.trim()) return;
    if (submitHidText(hidQuickInput)) hidQuickInput = '';
  }
</script>

{#if $laserState.hudOpen}
  <div
    data-testid="laser-hud"
    class="fixed bottom-4 left-4 z-40 max-w-[calc(100vw-2rem)] bg-slate-900/95 text-white rounded-xl shadow-xl border border-white/15 px-3 py-2 flex flex-wrap items-center gap-2 text-xs backdrop-blur whitespace-normal text-left"
  >
    <div class="flex items-center gap-1.5 pr-1 border-r border-white/15">
      <span class="w-2 h-2 rounded-full {$laserState.status === 'measuring' ? 'bg-amber-400 animate-pulse' : $laserState.mode !== 'disconnected' ? 'bg-emerald-400' : 'bg-slate-400'}"></span>
      <span class="font-semibold max-w-36 truncate">{$laserState.deviceName ?? $t('laser.title')}</span>
    </div>

    <button
      type="button"
      aria-pressed={$laserState.walkDraw.active}
      onclick={() => ($laserState.walkDraw.active ? stopWalkAndDraw() : startWalkAndDraw())}
      class="px-2 py-0.5 rounded text-[11px] font-medium border {$laserState.walkDraw.active ? 'bg-sky-600 border-sky-300 text-white' : 'bg-white/5 border-white/20 text-white/80 hover:text-white'}"
    >{$t('laser.walkDraw')}</button>

    {#if $laserState.walkDraw.active}
      <div class="flex items-center gap-1 bg-white/10 rounded p-0.5">
        <button type="button" onclick={() => setWalkHeading(180)} class="px-1.5 py-0.5 rounded {$laserState.walkDraw.headingDeg === 180 ? 'bg-sky-500 text-white' : 'text-white/75 hover:text-white'}" title="180°">←</button>
        <button type="button" onclick={() => setWalkHeading(270)} class="px-1.5 py-0.5 rounded {$laserState.walkDraw.headingDeg === 270 ? 'bg-sky-500 text-white' : 'text-white/75 hover:text-white'}" title="270°">↑</button>
        <button type="button" onclick={() => setWalkHeading(90)} class="px-1.5 py-0.5 rounded {$laserState.walkDraw.headingDeg === 90 ? 'bg-sky-500 text-white' : 'text-white/75 hover:text-white'}" title="90°">↓</button>
        <button type="button" onclick={() => setWalkHeading(0)} class="px-1.5 py-0.5 rounded {$laserState.walkDraw.headingDeg === 0 ? 'bg-sky-500 text-white' : 'text-white/75 hover:text-white'}" title="0°">→</button>
        <button type="button" onclick={() => turnWalkHeading(-90)} class="px-1 py-0.5 rounded text-[10px] text-white/70 hover:text-white">-90°</button>
        <button type="button" onclick={() => turnWalkHeading(90)} class="px-1 py-0.5 rounded text-[10px] text-white/70 hover:text-white">+90°</button>
      </div>
      {#if closure && closure.wallCount >= 3 && !closure.isClosed}
        <button
          type="button"
          onclick={() => closeWalkChain('distribute')}
          class="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-[11px] tabular-nums"
        >{$t('laser.closeRoom')} ({formatLengthPrecise(closure.gapCm, $projectSettings.units)})</button>
      {/if}
    {:else if target}
      <span class="px-2 py-0.5 rounded bg-white/10 text-white/90 tabular-nums">
        {targetLabel(target.kind)} · {formatLengthPrecise(target.currentLengthCm, $projectSettings.units)}
      </span>
      {#if fields.length > 1}
        <div class="flex items-center gap-0.5 bg-white/10 rounded p-0.5">
          {#each fields as f}
            <button
              type="button"
              onclick={() => laserState.update((s) => ({ ...s, targetField: f }))}
              class="px-1.5 py-0.5 rounded text-[11px] transition-colors {activeField === f ? 'bg-blue-500 text-white font-semibold' : 'text-white/70 hover:text-white'}"
            >{$t(FIELD_LABELS[f])}</button>
          {/each}
        </div>
      {/if}
      {#if (target.kind === 'wall' && activeField === 'length') || target.kind === 'measurement' || target.kind === 'annotation'}
        <button
          type="button"
          onclick={() => laserFixedEndpoint.update((v) => (v === 'start' ? 'end' : 'start'))}
          class="px-2 py-0.5 rounded bg-emerald-600/40 hover:bg-emerald-600/60 text-emerald-100 border border-emerald-400/30"
          title={$t('laser.fixedEndpoint')}
        >
          {$laserFixedEndpoint === 'start' ? $t('wallProperties.start') : $t('wallProperties.end')}
        </button>
      {/if}
      {#if target.kind === 'wall' && activeField === 'length'}
        <button
          type="button"
          aria-pressed={$laserState.autoAdvance}
          onclick={() => laserState.update((s) => ({ ...s, autoAdvance: !s.autoAdvance }))}
          class="px-1.5 py-0.5 rounded text-[11px] border {$laserState.autoAdvance ? 'bg-indigo-500/70 border-indigo-300/60 text-white' : 'bg-white/5 border-white/15 text-white/60 hover:text-white'}"
        >{$t('laser.autoAdvance')}</button>
      {/if}
    {:else}
      <span class="text-amber-300/90">{$t('laser.selectLineHint')}</span>
    {/if}

    {#if $laserState.mode === 'ble'}
      <button
        type="button"
        aria-pressed={$laserState.horizontalProjection}
        onclick={() => laserState.update((s) => ({ ...s, horizontalProjection: !s.horizontalProjection }))}
        class="px-1.5 py-0.5 rounded text-[11px] border {$laserState.horizontalProjection ? 'bg-sky-500/70 border-sky-300/60 text-white' : 'bg-white/5 border-white/15 text-white/60 hover:text-white'}"
      >{$t('laser.horizontalProjection')}</button>
    {/if}

    {#if $laserState.mode === 'hid'}
      <form onsubmit={onHidEnter} class="flex items-center gap-1">
        <input
          type="text"
          bind:value={hidQuickInput}
          placeholder="3.45"
          aria-label={$t('laser.hidInput')}
          class="w-20 px-2 py-1 rounded bg-white/10 border border-white/20 text-white placeholder-white/40 text-xs tabular-nums focus:outline-none focus:border-blue-400"
        />
        <button type="submit" class="px-2 py-1 rounded bg-blue-600 hover:bg-blue-500 font-semibold">{$t('laser.send')}</button>
      </form>
    {:else if $laserState.mode === 'simulator'}
      <input
        type="text"
        bind:value={simQuickMeters}
        aria-label={$t('laser.simDistance')}
        class="w-16 px-2 py-1 rounded bg-white/10 border border-white/20 text-white text-xs tabular-nums focus:outline-none focus:border-emerald-400"
      />
      <button onclick={onQuickMeasure} class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 font-semibold">
        {$t('laser.measure')}
      </button>
    {:else if $laserState.mode === 'ble'}
      <button
        onclick={onQuickMeasure}
        disabled={$laserState.status === 'measuring'}
        class="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 font-semibold disabled:opacity-50"
      >{$laserState.status === 'measuring' ? $t('laser.measuring') : $t('laser.measure')}</button>
    {/if}

    {#if $laserState.lastReading}
      <span class="font-mono text-emerald-300 tabular-nums">
        {formatLengthPrecise($laserState.lastReading.lengthCm, $projectSettings.units)}
      </span>
    {/if}

    {#if $laserState.feedback}
      <span class="text-[11px] max-w-44 truncate {$laserState.feedback.kind === 'error' ? 'text-rose-300' : $laserState.feedback.kind === 'success' ? 'text-emerald-300' : 'text-sky-200'}">
        {$laserState.feedback.message}
      </span>
    {/if}

    <button
      onclick={() => laserState.update((state) => ({ ...state, dialogOpen: true }))}
      class="px-1.5 py-1 rounded hover:bg-white/15 text-white/75 hover:text-white"
      title={$t('laser.settings')}
      aria-label={$t('laser.settings')}
    >⚙</button>
    <button
      onclick={() => laserState.update((state) => ({ ...state, hudOpen: false }))}
      class="px-1.5 py-1 rounded hover:bg-white/15 text-white/75 hover:text-white"
      title={$t('laser.close')}
      aria-label={$t('laser.close')}
    >&times;</button>
  </div>
{/if}
