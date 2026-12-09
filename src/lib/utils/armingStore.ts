import { get, writable, type Writable } from 'svelte/store';

/**
 * A store for "what the next click on the plan does": a tool, a thing to place, a pick mode.
 * Every write of an armed value calls `onArm`, also when the value did not change (picking the
 * same sofa again is still a choice). The editor uses it to switch "move the view" (the hand) off,
 * because with the hand on a click only moves the view (issue #173). The rule lives in the store
 * so that no panel, menu or shortcut can forget it.
 * An `onArm` that returns false refuses: the value is not armed and the store keeps what it had. That
 * is how Look (stores/viewOnly.ts) keeps every drawing and placing tool off.
 */
export function armingStore<T>(initial: T, armed: (value: T) => boolean, onArm: () => void | boolean): Writable<T> {
  const store = writable<T>(initial);
  const set = (value: T) => {
    if (armed(value) && onArm() === false) return;
    store.set(value);
  };
  return {
    subscribe: store.subscribe,
    set,
    update: (updater) => set(updater(get(store))),
  };
}
