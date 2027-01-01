<script lang="ts">
  import { t } from '$lib/i18n';
  import BarWordButton from './BarWordButton.svelte';
  import LaserMeterDialog from './LaserMeterDialog.svelte';
  import PresentationPlanDialog from './PresentationPlanDialog.svelte';
  import ProSuiteDialog from './ProSuiteDialog.svelte';
  import LaserMeterHud from '$lib/components/editor/LaserMeterHud.svelte';
  import { laserState } from '$lib/stores/laserMeter';
  import { presentationDialogOpen } from '$lib/stores/presentationPlan';
  import { proSuiteDialogOpen } from '$lib/stores/proSuite';

  let { variant = 'bar', onpick }: { variant?: 'bar' | 'menu'; onpick?: () => void } = $props();

  function openLaser() {
    laserState.update((state) => ({ ...state, dialogOpen: true }));
    onpick?.();
  }

  function openPresentation() {
    presentationDialogOpen.set(true);
    onpick?.();
  }

  function openProSuite() {
    proSuiteDialogOpen.set(true);
    onpick?.();
  }
</script>

{#if variant === 'bar'}
  <BarWordButton name={$t('laser.title')} word={$t('laser.short')} onclick={openLaser}>
    <span class="relative inline-flex">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h4"/><path d="M18 12h4"/><circle cx="12" cy="12" r="3"/><path d="M12 2v4"/><path d="M12 18v4"/></svg>
      {#if $laserState.mode !== 'disconnected'}
        <span class="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-1 ring-slate-900"></span>
      {/if}
    </span>
  </BarWordButton>
  <BarWordButton name={$t('presentation.title')} word={$t('presentation.short')} onclick={openPresentation}>
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 16h18"/><path d="M13 16v4"/><circle cx="17" cy="9" r="2"/></svg>
  </BarWordButton>
  <BarWordButton name={$t('proSuite.title')} word={$t('proSuite.short')} onclick={openProSuite}>
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3 7h7l-5.5 4 2 7L12 16l-6.5 4 2-7L2 9h7z"/></svg>
  </BarWordButton>
  <LaserMeterDialog />
  <PresentationPlanDialog />
  <ProSuiteDialog />
  <LaserMeterHud />
{:else}
  <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={openLaser}>
    <span class="w-2 h-2 rounded-full {$laserState.mode !== 'disconnected' ? 'bg-emerald-500' : 'bg-gray-300'}"></span>
    {$t('laser.title')}
  </button>
  <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={openPresentation}>
    <span class="w-2 h-2 rounded-full bg-amber-500"></span>
    {$t('presentation.title')}
  </button>
  <button class="w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 text-left flex items-center gap-2" onclick={openProSuite}>
    <span class="w-2 h-2 rounded-full bg-indigo-500"></span>
    {$t('proSuite.title')}
  </button>
{/if}
