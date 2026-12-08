import { beforeEach, describe, expect, it } from 'vitest';
import { get, type Writable } from 'svelte/store';
import {
  activateMeasurementTool, calibrationMode, chooseTool, doorJoinMode, elevationPickMode, panMode, placingColumn,
  placingColumnShape, placingDoorType, placingEntourageId, placingFurnitureId, placingRotation, placingStair,
  placingWindowType, selectedTool, type Tool,
} from '$lib/stores/project';
import { armingStore } from '$lib/utils/armingStore';
import { toggleColumnPlacement, toggleStairPlacement } from '$lib/utils/placementArming';

// Issue #173: with "move the view" (the hand) on, a click on the plan only moves the view, so
// choosing anything that needs a click on the plan has to switch the hand off.

function reset() {
  selectedTool.set('select'); placingFurnitureId.set(null); placingEntourageId.set(null); placingStair.set(false);
  placingColumn.set(false); calibrationMode.set(false); doorJoinMode.set(null); elevationPickMode.set(false);
  panMode.set(false);
}
beforeEach(reset);

describe('armingStore', () => {
  it('reports every armed write, repeated ones too, and no idle write', () => {
    let arms = 0;
    const store = armingStore<string | null>(null, (value) => value !== null, () => { arms += 1; });
    store.set(null);
    expect(arms).toBe(0);
    store.set('sofa');
    store.set('sofa');
    expect(arms).toBe(2);
    store.update(() => null);
    expect(arms).toBe(2);
    store.update(() => 'bed');
    expect(arms).toBe(3);
    expect(get(store)).toBe('bed');
  });

  it('tells subscribers once per change, like a plain store', () => {
    const store = armingStore<boolean>(false, Boolean, () => {});
    const seen: boolean[] = [];
    const stop = store.subscribe((value) => seen.push(value));
    store.set(true); store.set(true); store.set(false);
    stop();
    expect(seen).toEqual([false, true, false]);
  });
});

describe('the hand goes off when something is chosen to draw or place', () => {
  const arming: [string, () => void][] = [
    ...(['wall', 'door', 'window', 'furniture', 'text', 'measure', 'annotate'] as Tool[])
      .map((tool): [string, () => void] => [`the ${tool} tool`, () => selectedTool.set(tool)]),
    ['furniture from the Objects panel', () => { selectedTool.set('furniture'); placingFurnitureId.set('sofa'); }],
    ['the same furniture picked again', () => { placingFurnitureId.set('sofa'); panMode.set(true); placingFurnitureId.set('sofa'); }],
    ['a symbol', () => placingEntourageId.set('car-sedan')],
    ['stairs', () => toggleStairPlacement()],
    ['a round column', () => toggleColumnPlacement('round')],
    ['a stair through the store', () => placingStair.update(() => true)],
    ['Fit to Plan', () => calibrationMode.set(true)],
    ['joining scan doors', () => doorJoinMode.set({ firstDoorId: 'door' })],
    ['picking a wall for the elevation view', () => elevationPickMode.update((on) => !on)],
    ['a measuring tool', () => activateMeasurementTool('measure')],
    ['the Select tool picked by name', () => chooseTool('select')],
  ];
  for (const [name, arm] of arming) {
    it(name, () => {
      panMode.set(true);
      arm();
      expect(get(panMode)).toBe(false);
    });
  }
});

describe('the hand stays on', () => {
  it('when a tool or placement is put down', () => {
    selectedTool.set('wall'); placingFurnitureId.set('sofa'); placingStair.set(true); calibrationMode.set(true);
    panMode.set(true);
    selectedTool.set('select'); placingFurnitureId.set(null); placingEntourageId.set(null); placingStair.set(false);
    placingColumn.set(false); calibrationMode.set(false); doorJoinMode.set(null); elevationPickMode.set(false);
    expect(get(panMode)).toBe(true);
  });

  it('when only a setting of the next placement changes', () => {
    panMode.set(true);
    placingRotation.set(90); placingDoorType.set('double'); placingWindowType.set('bay'); placingColumnShape.set('square');
    expect(get(panMode)).toBe(true);
  });

  it('when it is switched on after something was picked, and the pick is kept for later', () => {
    selectedTool.set('furniture'); placingFurnitureId.set('sofa');
    panMode.set(true);
    expect(get(panMode)).toBe(true);
    expect([get(selectedTool), get(placingFurnitureId)]).toEqual(['furniture', 'sofa']);
  });
});

it('every store that arms a click on the plan is an arming store', () => {
  // A new "what the next click does" store belongs in this list and must be made with armingStore.
  const stores: [Writable<any>, unknown][] = [
    [selectedTool, 'wall'], [placingFurnitureId, 'sofa'], [placingEntourageId, 'tree'], [placingStair, true],
    [placingColumn, true], [calibrationMode, true], [doorJoinMode, { firstDoorId: 'door' }], [elevationPickMode, true],
  ];
  for (const [store, armed] of stores) {
    reset();
    panMode.set(true);
    store.set(armed);
    expect(get(panMode)).toBe(false);
  }
});
