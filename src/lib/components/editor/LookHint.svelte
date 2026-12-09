<script lang="ts">
  import { t } from '$lib/i18n';
  import { lookHint, setEditorMode } from '$lib/stores/viewOnly';
</script>

<!-- Shown once, on a phone or tablet that opened in Look by itself: what Look is and the one way into editing.
     Either button is a choice, which is remembered, so the hint does not come back. -->
{#if $lookHint}
  <div role="region" aria-label={$t('lookEdit.switch')} data-look-hint class="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-2xl bg-slate-800/95 text-white text-xs px-3.5 py-2 shadow-lg w-max max-w-[calc(100%-1.5rem)]">
    <span class="min-w-0">{$t('lookEdit.hint')}</span>
    <span class="flex shrink-0 items-center gap-2">
      <button class="rounded-lg bg-blue-500 hover:bg-blue-400 px-3 py-1.5 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" onclick={() => setEditorMode('edit')}>{$t('lookEdit.enable')}</button>
      <button class="rounded-lg px-2 py-1.5 underline opacity-90 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" onclick={() => setEditorMode('look')}>{$t('lookEdit.stay')}</button>
    </span>
  </div>
{/if}
