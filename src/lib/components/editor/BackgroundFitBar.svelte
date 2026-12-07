<script lang="ts">
  import { t } from '$lib/i18n';
  import { activeFloor, calibrationMode, calibrationPoints, updateBackgroundImage } from '$lib/stores/project';
  import { projectSettings, parseLengthInput } from '$lib/stores/settings';
  import { scaleForDistance } from '$lib/utils/backgroundImageFit';

  // Fit to plan, shown over the canvas while it runs: which point to click next, and after the
  // two image points a field for the real distance between them (scale only, no plan points).
  // The canvas takes the clicks; Escape there, Cancel here or losing the image ends the fit.
  let distance = $state('');
  let invalid = $state(false);
  let step = $derived(Math.min($calibrationPoints.length, 3) + 1);
  let unit = $derived($projectSettings.units === 'imperial' ? 'in' : 'cm');

  function cancel() {
    calibrationMode.set(false);
    calibrationPoints.set([]);
  }
  $effect(() => { if (!$activeFloor?.backgroundImage) cancel(); });

  function applyDistance(e: Event) {
    e.preventDefault();
    const bg = $activeFloor?.backgroundImage, points = $calibrationPoints;
    const cm = parseLengthInput(distance, $projectSettings.units);
    const scale = bg && points.length >= 2 && cm !== null ? scaleForDistance(bg, [points[0], points[1]], cm) : null;
    invalid = scale === null;
    if (scale === null) return;
    cancel();
    updateBackgroundImage({ scale });
  }
</script>

<!-- w-max: centred with left-1/2, the box would otherwise wrap at half the canvas width. -->
<div data-background-fit role="group" aria-label={$t('backgroundProperties.fit')}
  class="absolute top-3 left-1/2 -translate-x-1/2 z-30 w-max max-w-[calc(100%-1rem)] rounded-lg bg-slate-800/95 text-white text-xs shadow-lg px-3.5 py-2 flex flex-wrap items-center gap-x-3 gap-y-2">
  <span role="status" class="font-medium">{$t(`backgroundFit.step${step as 1 | 2 | 3 | 4}`)}</span>
  {#if step === 3}
    <form class="flex items-center gap-1.5" onsubmit={applyDistance}>
      <label class="flex items-center gap-1.5">
        <span>{$t('backgroundFit.distance', { unit })}</span>
        <input type="text" inputmode="decimal" autocomplete="off" bind:value={distance}
          oninput={() => { invalid = false; }}
          onkeydown={(e) => { if (e.key === 'Escape') { e.preventDefault(); cancel(); } }}
          aria-invalid={invalid} aria-describedby={invalid ? 'background-fit-error' : undefined}
          class="w-20 rounded border bg-slate-700 px-1.5 py-1 text-white {invalid ? 'border-red-400' : 'border-slate-500'}" />
      </label>
      <button type="submit" class="rounded bg-blue-600 px-2 py-1 font-medium hover:bg-blue-500">{$t('backgroundFit.apply')}</button>
    </form>
  {/if}
  <button type="button" class="rounded border border-slate-500 px-2 py-1 hover:bg-slate-700" onclick={cancel}>{$t('transfer.cancel')}</button>
  {#if invalid && step === 3}<span id="background-fit-error" role="alert" class="basis-full text-red-300">{$t('backgroundFit.invalid')}</span>{/if}
</div>
