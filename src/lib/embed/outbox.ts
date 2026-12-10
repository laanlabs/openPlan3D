/**
 * When the editor tells the host about the plan (docs/embedding-v1.md): `changed` after a completed save, at
 * most one per `interval`, always ending with the latest plan; never for a plan equal to the last one sent or
 * to the one just loaded; `revision` starts at 1 after each load and grows by one with every `changed` or
 * `done`. Pure: the clock, the timer and the sending are handed in.
 */
export const CHANGED_INTERVAL_MS = 1000;

export interface OutboxOptions {
  /** `content` is what `saved()` or `done()` was given; the caller turns it into the message. */
  send(kind: 'changed' | 'done', revision: number, content: string): void;
  interval?: number;
  now?: () => number;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}

export interface Outbox {
  /** A plan was loaded from the host. `content` is that plan, which is never reported back as a change. */
  reset(content: string): void;
  /** A save completed with this content. */
  saved(content: string): void;
  /** The user chose Done: sent at once, also when nothing changed. */
  done(content: string): void;
  /** Send what is waiting now: the plan is about to be replaced by another one. */
  flush(): void;
  /** Hold back what is waiting (a load for the same plan is in progress) until resume() or reset(). */
  pause(): void;
  resume(): void;
  /** Stop: nothing more is sent, also not what was waiting. */
  stop(): void;
  readonly revision: number;
}

/** `content` is compared as text; the caller decides what counts as the same plan (see planContent). */
export function createOutbox(options: OutboxOptions): Outbox {
  const interval = options.interval ?? CHANGED_INTERVAL_MS;
  const now = options.now ?? (() => Date.now());
  const setTimer = options.setTimer ?? ((run, ms) => setTimeout(run, ms));
  const clearTimer = options.clearTimer ?? (timer => clearTimeout(timer as ReturnType<typeof setTimeout>));
  let loaded = false, stopped = false;
  let revision = 0;
  let lastSent: string | null = null;      // what the host has: the loaded plan, or the last one sent
  let lastChangedAt = -Infinity;           // when the last `changed` went out
  let waiting: string | null = null;       // the latest saved plan not yet sent
  let timer: unknown = null;
  let paused = false;

  const cancel = () => { if (timer !== null) clearTimer(timer); timer = null; };
  const schedule = () => {
    if (paused || timer !== null || waiting === null) return;
    const wait = lastChangedAt + interval - now();
    if (wait <= 0) flush(); else timer = setTimer(flush, wait);
  };
  const flush = () => {
    timer = null;
    if (stopped || paused || waiting === null) return;
    const content = waiting;
    waiting = null;
    lastSent = content;
    lastChangedAt = now();
    options.send('changed', ++revision, content);
  };

  return {
    get revision() { return revision; },
    reset(content) {
      cancel();
      paused = false; loaded = true; revision = 0; waiting = null; lastSent = content; lastChangedAt = -Infinity;
    },
    saved(content) {
      if (stopped || !loaded) return;
      if (content === lastSent) { waiting = null; cancel(); return; } // back to what the host has
      waiting = content;
      schedule(); // a pending send will carry this newer plan
    },
    done(content) {
      if (stopped || !loaded) return;
      cancel();
      waiting = null;
      lastSent = content;
      options.send('done', ++revision, content);
    },
    flush() { cancel(); flush(); },
    pause() { paused = true; cancel(); },
    resume() { if (!paused) return; paused = false; schedule(); },
    stop() { stopped = true; cancel(); waiting = null; },
  };
}

/**
 * A plan as text for comparing and sending: the JSON that File → Download JSON writes, without the time of the
 * last edit, so drawing a wall and undoing it is not a change.
 */
export function planContent(project: object): string {
  return JSON.stringify({ ...project, updatedAt: null });
}
