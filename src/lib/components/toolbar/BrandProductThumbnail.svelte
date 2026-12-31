<script lang="ts">
  import { resolveBrandVisualKind, type BrandProduct } from '$lib/utils/brandCatalog';

  let { product }: { product: BrandProduct } = $props();
  let kind = $derived(resolveBrandVisualKind(product));
  let fill = $derived(product.color || '#94a3b8');
</script>

<div class="w-full h-24 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center p-2 overflow-hidden">
  <svg viewBox="0 0 120 80" class="w-full h-full" aria-label={product.name}>
    {#if kind === 'sofa_kivik' || kind === 'sofa_nordic'}
      {@const arm = kind === 'sofa_kivik' ? 18 : 9}
      <rect x="14" y="20" width="92" height="34" rx="4" fill={fill} stroke="#1e293b" stroke-width="2" />
      <rect x="14" y="34" width={arm} height="24" rx="2" fill={fill} stroke="#1e293b" stroke-width="2" />
      <rect x={106 - arm} y="34" width={arm} height="24" rx="2" fill={fill} stroke="#1e293b" stroke-width="2" />
      <line x1="45" y1="22" x2="45" y2="54" stroke="#1e293b" stroke-width="1.2" opacity="0.5" />
      <line x1="75" y1="22" x2="75" y2="54" stroke="#1e293b" stroke-width="1.2" opacity="0.5" />
      <rect x={14 + arm} y="42" width={92 - arm * 2} height="16" rx="2" fill={fill} stroke="#1e293b" stroke-width="1.6" />
      <rect x="20" y="58" width="5" height={kind === 'sofa_kivik' ? 4 : 9} fill="#5c4033" />
      <rect x="95" y="58" width="5" height={kind === 'sofa_kivik' ? 4 : 9} fill="#5c4033" />
    {:else if kind === 'sofa_l_chaise'}
      <path d="M12 24 H108 V62 H74 V50 H12 Z" fill={fill} stroke="#1e293b" stroke-width="2" stroke-linejoin="round" />
      <rect x="12" y="24" width="96" height="14" rx="2" fill={fill} stroke="#1e293b" stroke-width="1.6" />
      <line x1="44" y1="24" x2="44" y2="50" stroke="#1e293b" stroke-width="1.2" opacity="0.5" />
      <line x1="74" y1="24" x2="74" y2="62" stroke="#1e293b" stroke-width="1.4" opacity="0.6" />
    {:else if kind === 'chair_wingback'}
      <path d="M36 14 Q60 8 84 14 L88 32 Q90 42 82 48 V56 H38 V48 Q30 42 32 32 Z" fill={fill} stroke="#1e293b" stroke-width="2" />
      <rect x="38" y="42" width="44" height="14" rx="3" fill={fill} stroke="#1e293b" stroke-width="1.6" />
      <circle cx="52" cy="26" r="1.4" fill="#1e293b" opacity="0.4" />
      <circle cx="68" cy="26" r="1.4" fill="#1e293b" opacity="0.4" />
      <line x1="42" y1="56" x2="39" y2="70" stroke="#5c4033" stroke-width="3.5" stroke-linecap="round" />
      <line x1="78" y1="56" x2="81" y2="70" stroke="#5c4033" stroke-width="3.5" stroke-linecap="round" />
    {:else if kind === 'chair_poang'}
      <path d="M34 68 H82 L76 46 Q46 44 36 18" fill="none" stroke="#c4a47c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M40 20 L54 46 H84" fill="none" stroke={fill} stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />
      <rect x="33" y="13" width="14" height="9" rx="3" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.4" />
    {:else if kind === 'chair_boucle'}
      <path d="M30 44 C30 22 90 22 90 44 V56 H30 Z" fill={fill} stroke="#1e293b" stroke-width="2" />
      <ellipse cx="60" cy="48" rx="26" ry="7" fill="#f8fafc" stroke="#1e293b" stroke-width="1.5" />
      <line x1="40" y1="56" x2="36" y2="69" stroke="#b08968" stroke-width="3.5" stroke-linecap="round" />
      <line x1="80" y1="56" x2="84" y2="69" stroke="#b08968" stroke-width="3.5" stroke-linecap="round" />
    {:else if kind === 'shelf_kallax'}
      <rect x="28" y="8" width="64" height="64" fill={fill} stroke="#1e293b" stroke-width="2.2" />
      {#each [0, 1, 2, 3] as r}
        {#each [0, 1, 2, 3] as c}
          <rect x={33 + c * 14} y={13 + r * 14} width="11" height="11" fill="#e2e8f0" stroke="#475569" stroke-width="0.9" />
        {/each}
      {/each}
    {:else if kind === 'bookshelf_billy'}
      <rect x="38" y="6" width="44" height="68" fill={fill} stroke="#1e293b" stroke-width="2" />
      {#each [18, 30, 42, 54, 65] as y}
        <line x1="40" y1={y} x2="80" y2={y} stroke="#475569" stroke-width="1.8" />
      {/each}
    {:else if kind === 'wardrobe_tall'}
      <rect x="26" y="8" width="68" height="64" fill={fill} stroke="#1e293b" stroke-width="2" />
      <line x1="49" y1="8" x2="49" y2="72" stroke="#334155" stroke-width="1.4" />
      <line x1="72" y1="8" x2="72" y2="72" stroke="#334155" stroke-width="1.4" />
      <line x1="46" y1="36" x2="46" y2="44" stroke="#64748b" stroke-width="2" />
      <line x1="52" y1="36" x2="52" y2="44" stroke="#64748b" stroke-width="2" />
      <line x1="75" y1="36" x2="75" y2="44" stroke="#64748b" stroke-width="2" />
    {:else if kind === 'office_chair_mesh'}
      <path d="M44 10 H76 V40 H44 Z" rx="6" fill="#334155" stroke="#0f172a" stroke-width="2" />
      <rect x="38" y="42" width="44" height="9" rx="4" fill={fill} stroke="#0f172a" stroke-width="1.6" />
      <line x1="60" y1="51" x2="60" y2="66" stroke="#64748b" stroke-width="4" />
      <line x1="40" y1="68" x2="80" y2="68" stroke="#334155" stroke-width="3" stroke-linecap="round" />
      <circle cx="42" cy="71" r="3" fill="#0f172a" />
      <circle cx="78" cy="71" r="3" fill="#0f172a" />
    {:else if kind === 'bath_shower'}
      <rect x="28" y="6" width="64" height="64" fill="#e0f2fe" stroke="#0284c7" stroke-width="2" />
      <line x1="68" y1="6" x2="68" y2="70" stroke="#0284c7" stroke-width="1.8" />
      <line x1="48" y1="14" x2="48" y2="56" stroke="#64748b" stroke-width="2.5" />
      <line x1="42" y1="14" x2="58" y2="14" stroke="#334155" stroke-width="2.5" />
      <rect x="26" y="66" width="68" height="7" fill="#f8fafc" stroke="#334155" stroke-width="1.5" />
    {:else if kind === 'bath_vanity'}
      <rect x="24" y="28" width="72" height="34" fill={fill} stroke="#1e293b" stroke-width="2" />
      <rect x="22" y="23" width="76" height="6" fill="#ffffff" stroke="#334155" stroke-width="1.5" />
      <line x1="24" y1="45" x2="96" y2="45" stroke="#475569" stroke-width="1.4" />
      <path d="M60 23 V14 Q60 11 54 13" fill="none" stroke="#64748b" stroke-width="2.2" stroke-linecap="round" />
    {:else if kind === 'bath_wc'}
      <rect x="44" y="10" width="32" height="24" rx="2" fill="#ffffff" stroke="#334155" stroke-width="2" />
      <rect x="55" y="10" width="10" height="3" fill="#94a3b8" />
      <path d="M38 38 H82 Q80 62 60 66 Q40 62 38 38 Z" fill="#ffffff" stroke="#334155" stroke-width="2" />
    {:else if kind === 'mirror_arch'}
      <path d="M40 70 V26 A20 20 0 0 1 80 26 V70 Z" fill="#e2e8f0" stroke="#ca8a04" stroke-width="3.5" />
      <line x1="48" y1="46" x2="66" y2="20" stroke="#ffffff" stroke-width="3" opacity="0.8" />
    {:else if kind === 'pergola_slatted'}
      <rect x="18" y="16" width="84" height="8" fill="#334155" />
      <rect x="20" y="24" width="6" height="46" fill="#334155" />
      <rect x="94" y="24" width="6" height="46" fill="#334155" />
      {#each [28, 40, 52, 64, 76, 88] as x}
        <line x1={x} y1="16" x2={x + 6} y2="24" stroke="#94a3b8" stroke-width="1.5" />
      {/each}
    {:else if kind === 'lamp_hektar'}
      <line x1="60" y1="26" x2="60" y2="68" stroke="#334155" stroke-width="3" />
      <ellipse cx="60" cy="69" rx="16" ry="4" fill="#334155" />
      <path d="M48 12 H72 L78 28 H42 Z" fill={fill} stroke="#1e293b" stroke-width="2" />
    {:else if kind === 'bed_platform' || kind === 'bed_panel'}
      <rect x="18" y="16" width="84" height="24" rx="2" fill={fill} stroke="#1e293b" stroke-width="2" />
      <rect x="18" y="38" width="84" height="22" rx="2" fill="#ffffff" stroke="#1e293b" stroke-width="1.8" />
      <rect x="24" y="31" width="32" height="10" rx="3" fill="#f1f5f9" stroke="#475569" stroke-width="1.4" />
      <rect x="64" y="31" width="32" height="10" rx="3" fill="#f1f5f9" stroke="#475569" stroke-width="1.4" />
      <rect x="16" y="54" width="88" height="12" fill={fill} stroke="#1e293b" stroke-width="2" />
    {:else if kind === 'tv_unit_modern' || kind === 'sideboard_doors' || kind === 'dresser_wide' || kind === 'nightstand_drawers'}
      <rect x="18" y="28" width="84" height="32" fill={fill} stroke="#1e293b" stroke-width="2" />
      <line x1="46" y1="28" x2="46" y2="60" stroke="#334155" stroke-width="1.4" />
      <line x1="74" y1="28" x2="74" y2="60" stroke="#334155" stroke-width="1.4" />
      <line x1="22" y1="60" x2="22" y2="70" stroke="#475569" stroke-width="3" />
      <line x1="98" y1="60" x2="98" y2="70" stroke="#475569" stroke-width="3" />
    {:else if kind === 'table_coffee_oval'}
      <ellipse cx="60" cy="36" rx="44" ry="8" fill={fill} stroke="#1e293b" stroke-width="2" />
      <line x1="30" y1="42" x2="26" y2="66" stroke="#92400e" stroke-width="3.5" stroke-linecap="round" />
      <line x1="90" y1="42" x2="94" y2="66" stroke="#92400e" stroke-width="3.5" stroke-linecap="round" />
    {:else}
      <rect x="18" y="26" width="84" height="8" rx="1" fill={fill} stroke="#1e293b" stroke-width="2" />
      <line x1="24" y1="34" x2="24" y2="66" stroke="#475569" stroke-width="4" />
      <line x1="96" y1="34" x2="96" y2="66" stroke="#475569" stroke-width="4" />
    {/if}
  </svg>
</div>
