<script lang="ts">
  // Saved views (issue #182): the button in the 3D toolbar and its list. Saving, renaming, updating and
  // deleting are edits to the project (stores/savedViews.ts), so they are hidden in Look; showing a view
  // changes nothing in the plan and stays. Every way of opening a view, this list included, goes through
  // openSavedView(), and the request it leaves is carried out here, where the viewer's camera is.
  import { tick, untrack } from 'svelte';
  import { get } from 'svelte/store';
  import { t } from '$lib/i18n';
  import type { SavedView } from '$lib/models/types';
  import { currentProject } from '$lib/stores/project';
  import { announce } from '$lib/stores/announce';
  import { refusedInLook, viewOnly } from '$lib/stores/viewOnly';
  import { addSavedView, deleteSavedView, openSavedView, renameSavedView, savedViewRequest, savedViews, updateSavedView } from '$lib/stores/savedViews';
  import { floorLabeller } from '$lib/utils/buildings';
  import { MAX_SAVED_VIEWS, MAX_VIEW_NAME_LENGTH, cleanViewName, defaultViewName } from '$lib/utils/savedViews';
  import { captureViewPose, showSavedView, type SavedViewHost } from '$lib/utils/viewer3d/savedViewCamera';

  let { host }: { host: SavedViewHost } = $props();

  let open = $state(false);
  let draft = $state('');
  let renamingId = $state<string | null>(null);
  let renameDraft = $state('');
  /** What just happened, for people who see the list; screen readers hear it through announce(). */
  let status = $state('');
  let toggle = $state<HTMLButtonElement>();
  let panel = $state<HTMLDivElement>();

  const suggestedName = $derived(defaultViewName($savedViews, n => $t('savedViews.defaultName', { n })));
  const full = $derived($savedViews.length >= MAX_SAVED_VIEWS);
  // With several buildings the floor is named with its building ("Garage · Ground Floor").
  const floorNames = $derived.by(() => {
    const label = floorLabeller($currentProject, $t);
    return new Map(($currentProject?.floors ?? []).map(floor => [floor.id, label(floor)]));
  });

  function say(text: string) {
    status = text;
    announce(text);
  }

  // A request to show a view (openSavedView): the project is already on the view's floor and the scene is built.
  $effect(() => {
    const request = $savedViewRequest;
    if (!request) return;
    untrack(() => {
      savedViewRequest.set(null);
      const view = get(savedViews).find(view => view.id === request.id);
      if (!view || get(currentProject)?.activeFloorId !== view.floorId) return;
      showSavedView(host, view);
      say($t('savedViews.shown', { name: view.name }));
    });
  });

  async function setOpen(next: boolean, toSave = false) {
    // A walkthrough that holds the mouse lets go of it, and goes on: the list needs the pointer.
    if (next) host.freePointer();
    open = next;
    renamingId = null;
    status = '';
    await tick();
    if (!next) toggle?.focus();
    else ((toSave ? panel?.querySelector<HTMLElement>('[data-testid="saved-view-name"]') : null) ?? panel)?.focus();
  }

  /** Open the list ready to type a name for the view on screen: the V key and the button of the Walkthrough Controls. */
  export function openToSave() {
    if (refusedInLook()) return; // saving is an edit
    void setOpen(true, true);
  }

  function save(event: SubmitEvent) {
    event.preventDefault();
    const name = cleanViewName(draft) || suggestedName;
    if (!addSavedView(name, captureViewPose(host))) return;
    draft = '';
    say($t('savedViews.saved', { name }));
  }

  function update(view: SavedView) {
    if (updateSavedView(view.id, captureViewPose(host))) say($t('savedViews.updated', { name: view.name }));
  }

  async function remove(view: SavedView, index: number) {
    if (!deleteSavedView(view.id)) return;
    say($t('savedViews.deleted', { name: view.name }));
    await tick();
    // Focus goes to the view that took the deleted one's place, else the one before, else the list itself.
    const rows = panel?.querySelectorAll<HTMLElement>('[data-view-open]') ?? [];
    (rows[Math.min(index, rows.length - 1)] ?? panel)?.focus();
  }

  async function startRename(view: SavedView) {
    renamingId = view.id;
    renameDraft = view.name;
    await tick();
    const field = panel?.querySelector<HTMLInputElement>('[data-view-rename-field]');
    field?.focus();
    field?.select();
  }

  async function finishRename(commit: boolean, refocus: boolean) {
    const id = renamingId;
    if (!id) return;
    renamingId = null;
    if (commit && renameSavedView(id, renameDraft)) say($t('savedViews.renamed', { name: cleanViewName(renameDraft) }));
    if (!refocus) return;
    await tick();
    panel?.querySelector<HTMLElement>(`[data-view-rename="${CSS.escape(id)}"]`)?.focus();
  }

  function onPanelKey(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.isComposing) return;
    // Escape belongs to this list while focus is in it: it must not also leave Walkthrough or 3D Edit Mode.
    event.stopPropagation();
    if (renamingId) void finishRename(false, true); else void setOpen(false);
  }

  const iconButton = 'flex h-9 w-9 shrink-0 items-center justify-center rounded text-white/80 hover:bg-white/15 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300';
</script>

<button
  bind:this={toggle} type="button" data-testid="saved-views-toggle"
  onclick={() => setOpen(!open)}
  class="p-2 rounded-lg transition-colors {open ? 'bg-blue-600 text-white ring-2 ring-blue-300' : 'bg-black/70 text-white hover:bg-black/80'}"
  title={$t('savedViews.button')} aria-label={$t('savedViews.button')} aria-expanded={open} aria-controls="saved-views-panel"
>
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
    <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1z"/>
  </svg>
</button>

{#if open}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    bind:this={panel} id="saved-views-panel" data-testid="saved-views-panel" role="group" aria-label={$t('savedViews.title')} tabindex="-1"
    onkeydown={onPanelKey}
    class="absolute right-0 top-full mt-2 flex max-h-[min(70vh,28rem)] w-80 max-w-[calc(100vw-2rem)] flex-col rounded-lg bg-black/85 text-sm text-white shadow-2xl backdrop-blur-sm focus:outline-none"
  >
    <div class="flex items-center justify-between border-b border-white/10 py-1 pl-3 pr-1">
      <span class="font-semibold">{$t('savedViews.title')}</span>
      <button type="button" class={iconButton} onclick={() => setOpen(false)} aria-label={$t('savedViews.close')} title={$t('savedViews.close')}>
        <span aria-hidden="true" class="text-lg leading-none">&times;</span>
      </button>
    </div>

    {#if !$viewOnly}
      {#if full}
        <p class="border-b border-white/10 px-3 py-2 text-xs text-amber-200">{$t('savedViews.full', { count: MAX_SAVED_VIEWS })}</p>
      {:else}
        <form class="flex gap-2 border-b border-white/10 p-2" onsubmit={save}>
          <input
            type="text" bind:value={draft} maxlength={MAX_VIEW_NAME_LENGTH} placeholder={suggestedName} aria-label={$t('savedViews.newName')}
            data-testid="saved-view-name" autocomplete="off" enterkeyhint="done"
            class="min-w-0 flex-1 rounded border border-white/20 bg-white/10 px-2 py-1.5 text-sm text-white placeholder:text-white/50 focus:border-blue-300 focus:outline-none"
          />
          <button type="submit" class="shrink-0 rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300">{$t('savedViews.save')}</button>
        </form>
      {/if}
    {/if}

    {#if $savedViews.length === 0}
      <p class="px-3 py-3 text-xs text-white/70">{$t('savedViews.empty')}</p>
    {:else}
      <ul class="min-h-0 flex-1 overflow-y-auto p-1" data-testid="saved-views-list">
        {#each $savedViews as view, index (view.id)}
          <li class="flex items-center gap-0.5 rounded hover:bg-white/5" data-view-id={view.id}>
            {#if renamingId === view.id}
              <input
                type="text" bind:value={renameDraft} maxlength={MAX_VIEW_NAME_LENGTH} aria-label={$t('savedViews.nameField')} data-view-rename-field
                autocomplete="off" enterkeyhint="done"
                onkeydown={(event) => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); void finishRename(true, true); } }}
                onblur={() => finishRename(true, false)}
                class="m-1 min-w-0 flex-1 rounded border border-blue-300 bg-white/10 px-2 py-1.5 text-sm text-white focus:outline-none"
              />
            {:else}
              <button
                type="button" data-view-open onclick={() => openSavedView(view.id)}
                class="min-w-0 flex-1 rounded px-2 py-1.5 text-left hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-300"
              >
                <span class="block truncate">{view.name}</span>
                <span class="block truncate text-[11px] text-white/60">{floorNames.get(view.floorId) ?? ''} · {$t(view.mode === 'walk' ? 'savedViews.walk' : 'savedViews.orbit')}</span>
              </button>
              {#if !$viewOnly}
                <button type="button" class={iconButton} data-view-rename={view.id} onclick={() => startRename(view)}
                  aria-label={$t('savedViews.rename', { name: view.name })} title={$t('savedViews.rename', { name: view.name })}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
                </button>
                <button type="button" class={iconButton} onclick={() => update(view)}
                  aria-label={$t('savedViews.update', { name: view.name })} title={$t('savedViews.update', { name: view.name })}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>
                </button>
                <button type="button" class={iconButton} onclick={() => remove(view, index)}
                  aria-label={$t('savedViews.delete', { name: view.name })} title={$t('savedViews.delete', { name: view.name })}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 14h10l1-14"/></svg>
                </button>
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if status}<p aria-hidden="true" data-testid="saved-views-status" class="truncate border-t border-white/10 px-3 py-1.5 text-xs text-white/70">{status}</p>{/if}
  </div>
{/if}
