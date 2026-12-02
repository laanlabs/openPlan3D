<script lang="ts">
  import { t, locale } from '$lib/i18n';
  import { projectServiceMessage } from '$lib/i18n/projectServiceMessages';
  let { message, onDismiss, title }: { message: string; onDismiss: () => void; title?: string } = $props();
</script>

<div role="alert" class="fixed top-16 left-1/2 -translate-x-1/2 z-[60] w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-error/30 bg-surface p-4 shadow-xl">
  <div class="flex items-start justify-between gap-3">
    <div>
      <p class="font-semibold text-error">{title ?? $t('importError.title')}</p>
      <p class="mt-1 text-sm text-text-primary">{projectServiceMessage(message, $locale)}</p>
      <p class="mt-2 text-xs text-text-secondary">{$t('importError.help')}</p>
    </div>
    <button aria-label={$t('importError.dismiss')} class="rounded px-2 py-1 text-text-secondary hover:bg-surface-muted" onclick={onDismiss}>✕</button>
  </div>
</div>
