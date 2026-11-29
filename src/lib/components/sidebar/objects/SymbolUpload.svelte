<script lang="ts">
  import { t } from '$lib/i18n';
  import { addCustomEntourage, placingEntourageId } from '$lib/stores/project';

  let input = $state<HTMLInputElement | null>(null);
  let error = $state<'tooLarge' | 'readFailed' | 'invalid' | null>(null);

  function upload(e: Event) {
    const field = e.target as HTMLInputElement;
    const file = field.files?.[0];
    field.value = '';
    if (!file) return;
    error = null;
    if (file.size > 2 * 1024 * 1024) { error = 'tooLarge'; return; }
    const reader = new FileReader();
    reader.onerror = () => { error = 'readFailed'; };
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => { error = 'invalid'; };
      img.onload = () => {
        const aspect = img.naturalHeight / img.naturalWidth || 1;
        const id = addCustomEntourage(file.name.replace(/\.[^.]+$/, ''), dataUrl, aspect);
        placingEntourageId.set(id);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }
</script>

<button
  type="button"
  class="w-full py-1.5 border border-dashed border-gray-300 rounded-lg text-xs text-gray-500 hover:border-blue-300 hover:text-blue-600 transition-colors"
  onclick={() => input?.click()}
>+ {$t('entourageLabels.upload')}</button>
{#if error}<p role="alert" class="text-xs text-red-700">{$t(`entourageLabels.${error}`)}</p>{/if}
<input type="file" accept="image/png,image/jpeg,image/webp" class="hidden" bind:this={input} onchange={upload} />
