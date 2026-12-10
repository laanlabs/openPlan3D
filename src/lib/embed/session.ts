import { writable } from 'svelte/store';

/**
 * Whether this page is an embedded editor (docs/embedding-v1.md), and the little the interface needs to know
 * about the visit. Small and free of imports from the app: stores and services ask `isEmbedded()` before they
 * write a setting or open another project. The message handling itself is in controller.ts, loaded only when
 * embed mode is on.
 */
export interface EmbedUi {
  /** Embed mode is on for this page. */
  active: boolean;
  /** No plan has arrived from the host yet. */
  waiting: boolean;
  /** The host named the plan, so the name is not editable. */
  nameLocked: boolean;
  /** The Done button is shown (the host can hide it). */
  showDone: boolean;
}

const off: EmbedUi = { active: false, waiting: false, nameLocked: false, showDone: false };
let active = false;
let origins: string[] = [];
let done: (() => void | Promise<void>) | null = null;

export const embedUi = writable<EmbedUi>(off);

/** All three must hold: `embed=1` in the address, the page is in a frame, and the server allows an origin. */
export function shouldEmbed(search: string, framed: boolean, allowedOrigins: readonly string[]): boolean {
  return framed && allowedOrigins.length > 0 && new URLSearchParams(search).get('embed') === '1';
}

/** Decide once, as the page starts and before anything is saved or loaded. Returns the decision. */
export function startEmbedSession(search: string, framed: boolean, allowedOrigins: readonly string[]): boolean {
  active = shouldEmbed(search, framed, allowedOrigins);
  origins = active ? [...allowedOrigins] : [];
  embedUi.set(active ? { active: true, waiting: true, nameLocked: false, showDone: false } : off);
  return active;
}

export const isEmbedded = () => active;
export const embedOrigins = (): readonly string[] => origins;

export function updateEmbedUi(change: Partial<Omit<EmbedUi, 'active'>>) {
  if (active) embedUi.update(ui => ({ ...ui, ...change }));
}

/** The controller registers what Done does; the button in the top bar calls it. */
export function onEmbedDone(handler: (() => void | Promise<void>) | null) { done = handler; }
export function requestEmbedDone() { return done?.(); }

/** Thrown by an action that is switched off while embedded, when something calls it anyway. */
export class EmbeddedActionError extends Error {
  constructor() {
    super('This is switched off while the editor is embedded in another page.');
    this.name = 'EmbeddedActionError';
  }
}
export function refuseWhenEmbedded() { if (active) throw new EmbeddedActionError(); }
