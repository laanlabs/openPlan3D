<script lang="ts">
  import { t } from '$lib/i18n';
  import { planNotice, dismissPlanNotice } from '$lib/stores/planNotice';
  import { projectSettings, formatLengthPrecise } from '$lib/stores/settings';
  import { undo } from '$lib/stores/project';
  import { setEditorMode } from '$lib/stores/viewOnly';

  let text = $derived($planNotice ? $t($planNotice.message, $planNotice.distanceCm === undefined ? {}
    : { distance: formatLengthPrecise($planNotice.distanceCm, $projectSettings.units) }) : '');
</script>

<!-- What a wall edit did (a room or several walls moved: how far, with Undo) or why it did nothing (a locked wall).
     Leaves by itself; sits below the clipboard notice's place so the two never cover each other. -->
{#if $planNotice}
  <div role="status" data-plan-notice={$planNotice.tone} class="absolute top-28 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-full bg-slate-800/90 text-white text-xs font-medium px-3.5 py-1.5 shadow-lg w-max max-w-[90%]">
    <span>{text}</span>
    {#if $planNotice.undo}
      <button class="shrink-0 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-white rounded" data-plan-notice-undo aria-label={`${$t('commandPalette.undo')}: ${text}`} onclick={() => { dismissPlanNotice(); undo(); }}>{$t('commandPalette.undo')}</button>
    {/if}
    {#if $planNotice.edit}
      <button class="shrink-0 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-white rounded" data-plan-notice-edit onclick={() => setEditorMode('edit')}>{$t('lookEdit.enable')}</button>
    {/if}
    <button class="shrink-0 opacity-80 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white rounded px-1" aria-label={$t('clipboard.dismiss')} title={$t('clipboard.dismiss')} onclick={dismissPlanNotice}>✕</button>
  </div>
{/if}
