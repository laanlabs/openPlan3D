<script lang="ts">
  import { t } from '$lib/i18n';
  import { clipboardNotice, dismissClipboardNotice } from '$lib/stores/planClipboard';
</script>

<!-- What the last copy/paste action did (a pill that leaves by itself) or could not do (a banner to dismiss).
     Below the multi-selection toolbar, which is usually showing after a paste.
     w-max: centred with left-1/2, a box would otherwise wrap at half the canvas width. -->
{#if $clipboardNotice?.tone === 'done'}
  <div role="status" data-clipboard-notice class="absolute top-16 left-1/2 -translate-x-1/2 z-30 bg-slate-800/90 text-white text-xs font-medium px-3.5 py-1.5 rounded-full shadow-lg pointer-events-none w-max max-w-[90%]">
    {$t($clipboardNotice.message, $clipboardNotice.values)}
  </div>
{:else if $clipboardNotice}
  <div role="status" data-clipboard-notice class="absolute top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 shadow-md w-max max-w-[90%]">
    <span>{$t($clipboardNotice.message, $clipboardNotice.values)}</span>
    <button class="shrink-0 underline" onclick={dismissClipboardNotice}>{$t('clipboard.dismiss')}</button>
  </div>
{/if}
