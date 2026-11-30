import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { PerspectiveCamera, Vector3 } from 'three';
import { activeFloor, addFloor, addFurniture, currentProject, loadProject, moveSelectionToFloor, redo, removeFloor, setActiveFloor, undo } from '$lib/stores/project';
import { projectSettings } from '$lib/stores/settings';
import { keepsPlanView, keepsViewpoint, raiseViewpoint } from '$lib/utils/floorViewKeeping';
import { framingContext, shouldFrameScene, type FramingContext } from '$lib/utils/sceneFraming';
import { floorElevations } from '$lib/utils/floors';
import { benchmarkProject } from './fixtures/render-benchmark';

// Issue #161: "Keep the view when changing floors".

const key = (project: string, floor: string) => JSON.stringify([project, floor]);
const home: FramingContext = { projectId: 'home', floorId: 'ground', stacked: false };

describe('the plan view', () => {
  it('is kept for another floor of the same project, only with the option on', () => {
    expect(keepsPlanView(true, key('home', 'ground'), key('home', 'upper'))).toBe(true);
    expect(keepsPlanView(false, key('home', 'ground'), key('home', 'upper'))).toBe(false);
    expect(keepsPlanView(undefined, key('home', 'ground'), key('home', 'upper'))).toBe(false);
  });

  it('is not carried into another project or onto the first floor shown', () => {
    expect(keepsPlanView(true, key('home', 'ground'), key('office', 'ground'))).toBe(false);
    expect(keepsPlanView(true, key('home', 'ground'), key('office', 'upper'))).toBe(false);
    expect(keepsPlanView(true, null, key('home', 'ground'))).toBe(false);
    expect(keepsPlanView(true, key('home', 'ground'), null)).toBe(false);
    expect(keepsPlanView(true, key('home', 'ground'), key('home', 'ground'))).toBe(false);
  });
});

describe('the 3D viewpoint', () => {
  it('is kept for another active floor, only with the option on', () => {
    expect(keepsViewpoint(true, home, { ...home, floorId: 'upper' })).toBe(true);
    expect(keepsViewpoint(true, { ...home, stacked: true }, { ...home, stacked: true, floorId: 'upper' })).toBe(true);
    expect(keepsViewpoint(false, home, { ...home, floorId: 'upper' })).toBe(false);
    expect(keepsViewpoint(undefined, home, { ...home, floorId: 'upper' })).toBe(false);
  });

  it('is still fitted for the first build, another project and the all-floors toggle', () => {
    for (const [previous, next] of [[null, home], [home, { ...home, projectId: 'copy' }], [home, { ...home, projectId: 'copy', floorId: 'upper' }],
      [home, { ...home, stacked: true }], [home, { ...home, stacked: true, floorId: 'upper' }]] as const) {
      expect(keepsViewpoint(true, previous, next)).toBe(false);
      expect(shouldFrameScene(previous, next)).toBe(true);
    }
    // The same floor rebuilding (an edit) is neither: the viewer leaves the camera alone.
    expect(keepsViewpoint(true, home, { ...home })).toBe(false);
    expect(shouldFrameScene(home, { ...home })).toBe(false);
  });

  it('rises with the floor and keeps its horizontal position and direction', () => {
    const camera = new PerspectiveCamera(), target = new Vector3(300, 120, -200);
    camera.position.set(900, 700, 650);
    camera.lookAt(target);
    const direction = camera.getWorldDirection(new Vector3()), distance = camera.position.distanceTo(target);
    raiseViewpoint(camera.position, target, 425.5);
    camera.lookAt(target); // what OrbitControls.update() does
    expect(camera.position.toArray()).toEqual([900, 1125.5, 650]);
    expect(target.toArray()).toEqual([300, 545.5, -200]);
    expect(camera.position.distanceTo(target)).toBeCloseTo(distance, 9);
    expect(camera.getWorldDirection(new Vector3()).distanceTo(direction)).toBeLessThan(1e-9);
    raiseViewpoint(camera.position, target, -425.5 - 350); // down past the ground floor to a basement
    expect([camera.position.y, target.y]).toEqual([350, -230]);
  });

  it('does not move when one floor is shown, where every floor is built at height 0', () => {
    const position = new Vector3(1, 2, 3), target = new Vector3(4, 5, 6);
    raiseViewpoint(position, target, 0);
    raiseViewpoint(position, target, NaN);
    expect([position.toArray(), target.toArray()]).toEqual([[1, 2, 3], [4, 5, 6]]);
  });
});

// Mirrors the two views: every way the active floor changes reaches them as an activeFloor emission,
// and what that emission's context is decides whether the view is kept, fitted or left alone.
it('covers the floor selector, adding and removing a floor, Move to floor and Undo/Redo', () => {
  for (const enabled of [true, false]) {
    let step = 'open', planKey: string | null = null, framed: FramingContext | null = null, elevation = 0;
    const kept2D: string[] = [], kept3D: string[] = [], fitted3D: string[] = [], rises: Record<string, number> = {};
    const stacked = true;
    const view = () => {
      const project = get(currentProject), floor = get(activeFloor);
      if (!project || !floor) return;
      const option = get(projectSettings).keepViewOnFloorChange;
      const nextKey = JSON.stringify([project.id, floor.id]);
      if (nextKey !== planKey && keepsPlanView(option, planKey, nextKey)) kept2D.push(step);
      planKey = nextKey;
      const context = framingContext(project, floor, stacked);
      const nextElevation = floorElevations(project.floors).find(entry => entry.floor.id === floor.id)!.elevation;
      if (keepsViewpoint(option, framed, context)) { kept3D.push(step); rises[step] = nextElevation - elevation; }
      else if (shouldFrameScene(framed, context)) fitted3D.push(step);
      framed = context; elevation = nextElevation;
    };
    const act = (name: string, action: () => void) => { step = name; action(); };
    projectSettings.update(settings => ({ ...settings, keepViewOnFloorChange: enabled }));
    loadProject(structuredClone(benchmarkProject('medium')));
    const stop = activeFloor.subscribe(floor => { if (floor) view(); });
    try {
      const ground = get(activeFloor)!.id;
      act('edit', () => addFurniture('armchair', { x: 200, y: 200 }));
      const chair = get(activeFloor)!.furniture.at(-1)!.id;
      act('selector', () => setActiveFloor('bench-medium-1'));
      act('selector back', () => setActiveFloor(ground));
      act('move to floor', () => { moveSelectionToFloor(new Set([chair]), 'bench-medium-1'); });
      act('undo move', undo);
      act('redo move', redo);
      act('add floor', () => addFloor());
      const added = get(activeFloor)!.id;
      act('undo add', undo);
      act('redo add', redo);
      act('remove floor', () => removeFloor(added));
      act('other project', () => loadProject(structuredClone(benchmarkProject('small'))));
      const changes = ['selector', 'selector back', 'move to floor', 'undo move', 'redo move', 'add floor', 'undo add', 'redo add', 'remove floor'];
      expect(kept2D).toEqual(enabled ? changes : []);
      expect(kept3D).toEqual(enabled ? changes : []);
      expect(fitted3D).toEqual(enabled ? ['open', 'other project'] : ['open', ...changes, 'other project']);
      if (enabled) {
        expect(rises.selector).toBeGreaterThan(0);
        expect(rises['selector back']).toBe(-rises.selector);
        expect(rises['add floor']).toBeGreaterThan(0);
      }
    } finally {
      stop(); projectSettings.reset();
    }
  }
});
