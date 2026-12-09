<script lang="ts">
  import { t } from '$lib/i18n';
  import { viewOnly, setEditorMode } from '$lib/stores/viewOnly';
</script>

<!-- Look / Edit (issue #174): view only, or today's editing. One switch, always in the bar right after 2D/3D
     at every width, so it never moves. On is Look (an eye on amber: nothing can be changed); off is Edit (a pencil).
     It is as narrow as Undo: the bar has no room for two labelled halves on a phone, where the switch matters most. -->
<button
  role="switch" aria-checked={$viewOnly} aria-label={$t('lookEdit.switch')} data-testid="look-edit"
  title={$t($viewOnly ? 'lookEdit.lookHint' : 'lookEdit.editHint')}
  onclick={() => setEditorMode($viewOnly ? 'edit' : 'look')}
  class="shrink-0 p-1.5 rounded-full transition-colors {$viewOnly ? 'bg-amber-300 text-slate-900 hover:bg-amber-200' : 'bg-white/20 text-white hover:bg-white/30'}"
>
  {#if $viewOnly}
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>
  {:else}
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
  {/if}
</button>
