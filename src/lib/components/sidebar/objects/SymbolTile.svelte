<script lang="ts">
  import type { Snippet } from 'svelte';

  let { name, title, armed, onclick, children }: {
    name: string;
    title: string;
    /** This symbol is the one the next click on the plan places. */
    armed: boolean;
    onclick: () => void;
    children: Snippet;
  } = $props();
</script>

<button
  type="button"
  data-object-card
  class="p-1.5 rounded-lg border text-center hover:border-blue-300 hover:bg-blue-50 transition-colors scroll-mt-28 scroll-mb-16 {armed ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-200' : 'border-gray-200'}"
  {title}
  aria-pressed={armed}
  {onclick}
>
  {@render children()}
  <span class="text-[9px] text-gray-500 leading-tight block truncate">{name}</span>
</button>
