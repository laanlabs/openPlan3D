<script lang="ts">
  import type { Snippet } from 'svelte';

  // A top bar button that says what it is: a word under its icon. A tablet has no hover, so an icon alone
  // names nothing (#174). `name` is the full name, for the tooltip and screen readers; `word` is what stands
  // under the icon and must be part of the name, so that what is seen is also what is said. In the bar from
  // 1280 px; below that the same entry is in "More actions", in words already.
  let { name, word = name, onclick, children }: { name: string; word?: string; onclick: () => void; children: Snippet } = $props();
</script>

<button {onclick} title={name} aria-label={name}
  class="flex shrink-0 flex-col items-center gap-0.5 px-0.5 py-0.5 text-white/80 hover:text-white hover:bg-white/10 rounded transition-colors max-xl:hidden">
  {@render children()}
  <span class="text-[10px] leading-none">{word}</span>
</button>
