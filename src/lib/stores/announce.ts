import { writable } from 'svelte/store';

/**
 * What the editor says to screen readers through its one polite live region (LiveAnnouncer.svelte).
 * Kept free of the project store so the store itself can announce (Undo, Redo).
 *
 * One user action often changes several things at once: placing a door adds it, selects nothing and
 * returns to the Select tool. Everything announced in the same turn of the event loop is spoken as
 * one short message (composeAnnouncement), so a later announcement never cuts off an earlier one.
 */
export type AnnouncementKind =
  /** The plan changed, or the user asked where something is: always spoken. */
  | 'change'
  /** The active tool changed: spoken after the change that caused it, or alone. */
  | 'tool'
  /** The selection changed: spoken only when nothing else happened. */
  | 'selection';

export interface PendingAnnouncement { text: string; kind: AnnouncementKind }

/** `turn` tells two identical messages apart, so the second is read out as well. */
export const announcement = writable<{ text: string; turn: number }>({ text: '', turn: 0 });

/** How long a message stays in the page for a screen reader to find before the region empties. */
const KEEP_MS = 8000;

let pending: PendingAnnouncement[] = [];
let scheduled = false;
let muted = 0;
let turn = 0;
let clearTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * The one message for everything announced in a turn: the changes in order (repeats dropped), then
 * the tool now active. A selection change is only worth saying when it is all that happened.
 */
export function composeAnnouncement(batch: readonly PendingAnnouncement[], gap = ' '): string {
  const changes = [...new Set(batch.filter(item => item.kind === 'change').map(item => item.text))];
  const tool = batch.findLast(item => item.kind === 'tool')?.text;
  const selection = batch.findLast(item => item.kind === 'selection')?.text;
  const parts = [...changes, ...(tool ? [tool] : [])];
  if (!parts.length) return selection ?? '';
  // Each part is a short phrase without a full stop.
  return parts.length === 1 ? parts[0] : parts.map(part => /[.!?。！？]$/.test(part) ? part : part + (gap ? '.' : '。')).join(gap);
}

let sentenceGap = ' ';
/** The space between two sentences in the interface language (none in Japanese and Chinese). */
export function setAnnouncementGap(gap: string) { sentenceGap = gap; }

/** Say `text` politely. Empty text and anything said inside `quietly` is dropped. */
export function announce(text: string, kind: AnnouncementKind = 'change') {
  if (!text || muted) return;
  pending.push({ text, kind });
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(flushAnnouncements);
}

/** Publish what was announced so far; runs by itself at the end of the turn. */
export function flushAnnouncements() {
  scheduled = false;
  const batch = pending;
  pending = [];
  const text = composeAnnouncement(batch, sentenceGap);
  if (!text) return;
  clearTimeout(clearTimer);
  announcement.set({ text, turn: ++turn });
  clearTimer = setTimeout(() => announcement.set({ text: '', turn }), KEEP_MS);
}

/** Run `action` without its announcements: the caller says what happened in its own words afterwards. */
export function quietly<T>(action: () => T): T {
  muted++;
  try { return action(); } finally { muted--; }
}
