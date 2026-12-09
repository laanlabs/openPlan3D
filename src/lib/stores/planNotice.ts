import { get, writable } from 'svelte/store';
import type { TranslationKey } from '$lib/i18n';

/**
 * A short message over the plan about what an edit did or why it did nothing (PlanNotice.svelte).
 * `distanceCm` is formatted in the project's units when shown; `undo` offers an Undo button and `edit`
 * an Enable editing button (the edit was refused because the editor is in Look, stores/viewOnly.ts).
 * Kept free of the project store so the store itself can raise a notice.
 */
export interface PlanNotice { message: TranslationKey; tone: 'done' | 'blocked'; distanceCm?: number; undo?: boolean; edit?: boolean }

export const planNotice = writable<PlanNotice | null>(null);

let timer: ReturnType<typeof setTimeout> | undefined;
export function showPlanNotice(notice: PlanNotice | null) {
  clearTimeout(timer);
  planNotice.set(notice);
  // Long enough to read and reach Undo; the notice also leaves on the next edit that raises one.
  if (notice) timer = setTimeout(() => planNotice.set(null), notice.undo ? 10_000 : 5_000);
}
export function dismissPlanNotice() { showPlanNotice(null); }
/** An Undo offer is for the edit that raised it: the store withdraws it at the next history change. */
export function withdrawUndoNotice() { if (get(planNotice)?.undo) showPlanNotice(null); }

/** Why an edit of a locked wall did nothing. */
export function noticeWallLocked(message: TranslationKey = 'wallLock.blocked') {
  showPlanNotice({ message, tone: 'blocked' });
}
