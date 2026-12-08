import { writable, type Writable } from 'svelte/store';

/**
 * A store for "what the next click on the plan does": a tool, a thing to place, a pick mode.
 * Every write of an armed value calls `onArm`, also when the value did not change (picking the
 * same sofa again is still a choice). The editor uses it to switch "move the view" (the hand) off,
 * because with the hand on a click only moves the view (issue #173). The rule lives in the store
 * so that no panel, menu or shortcut can forget it.
 */
export function armingStore<T>(initial: T, armed: (value: T) => boolean, onArm: () => void): Writable<T> {
  const store = writable<T>(initial);
  const set = (value: T) => {
    if (armed(value)) onArm();
    store.set(value);
  };
  return {
    subscribe: store.subscribe,
    set,
    update: (updater) => store.update((current) => {
      const next = updater(current);
      if (armed(next)) onArm();
      return next;
    }),
  };
}
