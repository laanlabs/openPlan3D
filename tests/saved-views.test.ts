import { beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import * as THREE from 'three';
import type { Project, SavedView } from '$lib/models/types';
import { readProject } from '$lib/utils/projectValidation';
import {
  MAX_SAVED_VIEWS, MAX_VIEW_NAME_LENGTH, cleanViewName, defaultViewName, newViewId, normalizedPose, pruneSavedViews, scenePointToView,
  validViewPose, viewPointToScene, walkTarget, withAddedView, withRenamedView, withUpdatedView, withoutView, type ViewPose,
} from '$lib/utils/savedViews';
import { captureViewPose, showSavedView, type SavedViewHost, type ViewerLook } from '$lib/utils/viewer3d/savedViewCamera';
import { addFloor, currentProject, loadProject, redo, removeFloor, setActiveFloor, undo, undoHistoryStore, viewMode } from '$lib/stores/project';
import { addSavedView, deleteSavedView, openSavedView, renameSavedView, savedViewRequest, savedViews, updateSavedView } from '$lib/stores/savedViews';
import { setEditorMode } from '$lib/stores/viewOnly';
import { dismissPlanNotice, planNotice } from '$lib/stores/planNotice';
import { projectToPreparedRoomPlan } from '$lib/utils/interchange';
import { projectPackageBytes, readProjectPackage } from '$lib/services/projectPackage';
import { webToNative } from '$lib/utils/projectPackageBridge';
import { sceneSignature } from '$lib/utils/sceneSignature';
import { undoMessage } from '$lib/i18n/undoMessages';
import { projectValidationMessage } from '$lib/i18n/projectValidationMessages';
import { roomProject } from './fixtures/project';

const walk: ViewPose = { mode: 'walk', position: { x: 200, y: 150, z: 160 }, target: { x: 200, y: 50, z: 160 }, fov: 50 };
const orbit: ViewPose = { mode: 'orbit', position: { x: 900, y: 800, z: 600 }, target: { x: 200, y: 150, z: 125 }, fov: 50, allFloors: true, otherFloors: 'solid', seeThroughWalls: true };
const saved = (floorId: string, extra: Partial<SavedView> = {}): SavedView => ({ id: 'view-kitchen', name: 'Kitchen', floorId, ...walk, ...extra });
const withViews = (views: (floorId: string) => unknown): any => { const project = roomProject(); return { ...project, savedViews: views(project.floors[0].id) }; };

describe('saved view names and ids', () => {
  it('cleans names to one trimmed, capped line', () => {
    expect(cleanViewName('  Kitchen \n from   the door ')).toBe('Kitchen from the door');
    expect(cleanViewName(' \t ')).toBe('');
    expect(cleanViewName('x'.repeat(200))).toHaveLength(MAX_VIEW_NAME_LENGTH);
  });

  it('suggests the first free numbered name', () => {
    const label = (n: number) => `View ${n}`;
    expect(defaultViewName([], label)).toBe('View 1');
    expect(defaultViewName([{ name: 'Hall' }, { name: 'View 3' }], label)).toBe('View 4');
    expect(defaultViewName([{ name: 'View 2' }], label)).toBe('View 3');
  });

  it('never hands out an id that is taken', () => {
    const rolls = [0.5, 0.5, 0.25];
    const first = newViewId([], () => 0.5);
    expect(first).toMatch(/^view-[0-9a-z]{8}$/);
    expect(newViewId([{ id: first }], () => rolls.shift()!)).not.toBe(first);
    expect(rolls).toEqual([]);
  });
});

describe('the list of saved views', () => {
  it('adds a view with a new id and only the settings that are on', () => {
    const added = withAddedView([], 'f1', '  Kitchen ', { ...walk, allFloors: false, otherFloors: 'solid', seeThroughWalls: false })!;
    expect(added.views).toEqual([{ id: added.id, name: 'Kitchen', floorId: 'f1', ...walk }]);
    expect(withAddedView(added.views, 'f1', 'Outside', orbit)!.views[1]).toMatchObject({ allFloors: true, otherFloors: 'solid', seeThroughWalls: true });
    // The other floors' style means nothing while they are hidden, and translucent is the default.
    expect(normalizedPose({ ...orbit, allFloors: false })).not.toHaveProperty('otherFloors');
    expect(normalizedPose({ ...orbit, otherFloors: 'translucent' })).not.toHaveProperty('otherFloors');
  });

  it('refuses a blank name, a missing floor, an unusable pose and a full list', () => {
    expect(withAddedView([], 'f1', '   ', walk)).toBeNull();
    expect(withAddedView([], '', 'Kitchen', walk)).toBeNull();
    for (const pose of [
      { ...walk, target: { ...walk.position } }, { ...walk, fov: 5 }, { ...walk, fov: 121 }, { ...walk, fov: Number.NaN },
      { ...walk, position: { x: Number.POSITIVE_INFINITY, y: 0, z: 0 } }, { ...walk, position: { x: 2e6, y: 0, z: 0 } },
      { ...walk, mode: 'fly' as any }, { ...walk, otherFloors: 'glass' as any }, { ...walk, target: { x: 1, y: 2 } as any },
    ]) {
      expect(validViewPose(pose)).toBe(false);
      expect(withAddedView([], 'f1', 'Kitchen', pose)).toBeNull();
    }
    const many = Array.from({ length: MAX_SAVED_VIEWS }, (_, i) => saved('f1', { id: `v${i}` }));
    expect(withAddedView(many, 'f1', 'One more', walk)).toBeNull();
  });

  it('keeps the id through renaming and updating, and keeps the place in the list', () => {
    const views = [saved('f1'), saved('f1', { id: 'view-hall', name: 'Hall' })];
    const renamed = withRenamedView(views, 'view-kitchen', ' Kitchen, from the door ')!;
    expect(renamed.map(view => [view.id, view.name])).toEqual([['view-kitchen', 'Kitchen, from the door'], ['view-hall', 'Hall']]);
    expect(withRenamedView(views, 'view-kitchen', 'Kitchen')).toBeNull();
    expect(withRenamedView(views, 'view-kitchen', '  ')).toBeNull();
    expect(withRenamedView(views, 'nobody', 'x')).toBeNull();

    const updated = withUpdatedView(renamed, 'view-kitchen', 'f2', orbit)!;
    expect(updated[0]).toEqual({ id: 'view-kitchen', name: 'Kitchen, from the door', floorId: 'f2', ...orbit });
    expect(updated[1]).toBe(renamed[1]);
    // Back to a walking view: the settings that were on are gone, not left behind.
    expect(withUpdatedView(updated, 'view-kitchen', 'f2', walk)![0]).toEqual({ id: 'view-kitchen', name: 'Kitchen, from the door', floorId: 'f2', ...walk });
    expect(withUpdatedView(views, 'view-kitchen', 'f1', walk)).toBeNull();
    expect(withUpdatedView(views, 'view-kitchen', 'f1', { ...walk, fov: 0 })).toBeNull();
    // A field written by a later version stays on the view.
    expect(withUpdatedView([{ ...saved('f1'), note: 'keep me' } as SavedView], 'view-kitchen', 'f1', orbit)![0]).toMatchObject({ note: 'keep me', mode: 'orbit' });

    expect(withoutView(views, 'view-kitchen')).toEqual([views[1]]);
    expect(withoutView(views, 'nobody')).toBeNull();
  });

  it('drops the views of floors that are gone', () => {
    const project = { floors: [{ id: 'f1' }], savedViews: [saved('f1'), saved('gone', { id: 'b' })] } as unknown as Project;
    expect(pruneSavedViews(project)).toBe(true);
    expect(project.savedViews).toEqual([saved('f1')]);
    expect(pruneSavedViews(project)).toBe(false);
    project.floors = [];
    expect(pruneSavedViews(project)).toBe(true);
    expect(project).not.toHaveProperty('savedViews');
    expect(pruneSavedViews(project)).toBe(false);
  });
});

describe('saved views in the project file', () => {
  it('accepts valid views and leaves projects without any untouched', () => {
    expect('savedViews' in readProject(roomProject())).toBe(false);
    const project = withViews(floor => [saved(floor), { id: 'b', name: 'Outside', floorId: floor, ...orbit, madeBy: 'a later version' }]);
    expect(readProject(project).savedViews).toEqual(project.savedViews);
    expect(readProject(withViews(() => []))).not.toHaveProperty('savedViews');
  });

  it.each([
    ['document.savedViews', () => ({})], ['document.savedViews', () => 'none'],
    ['savedViews[0]', () => ['Kitchen']],
    ['savedViews[0].id', (f: string) => [saved(f, { id: '' })]], ['savedViews[0].id', (f: string) => [saved(f, { id: 7 as any })]],
    ['savedViews[1].id', (f: string) => [saved(f), saved(f)]],
    ['savedViews[0].name', (f: string) => [saved(f, { name: ' ' })]], ['savedViews[0].name', (f: string) => [saved(f, { name: undefined as any })]],
    ['savedViews[0].floorId', (f: string) => [saved(f, { floorId: '' })]],
    ['savedViews[0].mode', (f: string) => [saved(f, { mode: 'fly' as any })]],
    ['savedViews[0].position', (f: string) => [saved(f, { position: [1, 2, 3] as any })]],
    ['savedViews[0].position.z', (f: string) => [saved(f, { position: { x: 1, y: 2 } as any })]],
    ['savedViews[0].position.x', (f: string) => [saved(f, { position: { x: 1e7, y: 0, z: 0 } })]],
    ['savedViews[0].target.y', (f: string) => [saved(f, { target: { x: 0, y: '5' as any, z: 0 } })]],
    ['savedViews[0].target', (f: string) => [saved(f, { target: { ...walk.position } })]],
    ['savedViews[0].fov', (f: string) => [saved(f, { fov: 9 })]], ['savedViews[0].fov', (f: string) => [saved(f, { fov: 121 })]],
    ['savedViews[0].fov', (f: string) => [saved(f, { fov: undefined as any })]],
    ['savedViews[0].allFloors', (f: string) => [saved(f, { allFloors: 1 as any })]],
    ['savedViews[0].seeThroughWalls', (f: string) => [saved(f, { seeThroughWalls: 'yes' as any })]],
    ['savedViews[0].otherFloors', (f: string) => [saved(f, { otherFloors: 'glass' as any })]],
  ])('rejects an invalid %s', (path, views) => {
    expect(() => readProject(withViews(views as (floor: string) => unknown))).toThrow(`Invalid project: ${path} `);
  });

  it('drops a view whose floor is not in the file instead of refusing the file', () => {
    const project = withViews(floor => [saved('deleted-on-the-phone'), saved(floor, { id: 'b' })]);
    expect(readProject(project).savedViews!.map(view => view.id)).toEqual(['b']);
    expect(readProject(withViews(() => [saved('deleted-on-the-phone')]))).not.toHaveProperty('savedViews');
  });

  it('reads null as no views, cleans names and keeps the first hundred, without refusing the file', () => {
    expect(readProject(withViews(() => null))).not.toHaveProperty('savedViews');
    const messy = readProject(withViews(floor => [saved(floor, { name: ' a\nb ' }), saved(floor, { id: 'long', name: 'x'.repeat(1000) })])).savedViews!;
    expect(messy.map(view => view.name)).toEqual(['a b', 'x'.repeat(MAX_VIEW_NAME_LENGTH)]);
    const many = readProject(withViews(floor => Array.from({ length: 50_000 }, (_, i) => saved(i % 2 ? floor : 'gone', { id: `v${i}`, name: 'n'.repeat(1000) })))).savedViews!;
    // Views of missing floors go first; of the rest, the first hundred in file order stay.
    expect(many).toHaveLength(MAX_SAVED_VIEWS);
    expect(many.slice(0, 3).map(view => view.id)).toEqual(['v1', 'v3', 'v5']);
    expect(many.at(-1)!.id).toBe('v199');
    expect(many[0].name).toHaveLength(MAX_VIEW_NAME_LENGTH);
    // An entry beyond the limit is still checked: a broken file is not accepted because it is long.
    expect(() => readProject(withViews(floor => [...Array.from({ length: 150 }, (_, i) => saved(floor, { id: `v${i}` })), saved(floor, { id: 'bad', fov: 500 })])))
      .toThrow('Invalid project: savedViews[150].fov ');
  });

  it('explains its own two refusals in every language', () => {
    const errors = [() => readProject(withViews(f => [saved(f), saved(f)])), () => readProject(withViews(f => [saved(f, { target: { ...walk.position } })]))].map(read => {
      try { read(); return ''; } catch (error) { return (error as Error).message; }
    });
    expect(errors).toEqual(['Invalid project: savedViews[1].id duplicates another saved view.', 'Invalid project: savedViews[0].target must differ from the position.']);
    for (const language of ['pt', 'de', 'fr', 'es', 'ja', 'ko', 'zh', 'lt'] as const) for (const [i, message] of errors.entries()) {
      const shown = projectValidationMessage(message, language);
      expect(shown, language).toContain(i ? 'savedViews[0].target' : 'savedViews[1].id');
      expect(shown, language).not.toMatch(/duplicates another|must differ/);
    }
    expect(projectValidationMessage(errors[0], 'de')).toBe('Ungültiges Projekt: savedViews[1].id ist ein Duplikat einer anderen gespeicherten Ansicht.');
  });

  it('survives JSON and the project package, and stays out of the family formats', () => {
    const project = withViews(floor => [saved(floor, { name: 'Küche „Tür“ 台所' }), { id: 'b', name: 'Outside', floorId: floor, ...orbit, position: { x: 987.6543, y: -0.0001, z: 600 } }]);
    expect(readProject(JSON.parse(JSON.stringify(project))).savedViews).toEqual(project.savedViews);
    expect(readProjectPackage(projectPackageBytes(project)).project.savedViews).toEqual(project.savedViews);
    // Native plan.json and the interchange file know nothing about them.
    expect(JSON.stringify(webToNative(project, undefined).plan)).not.toMatch(/savedViews|view-kitchen|987\.6543/);
    expect(JSON.stringify(projectToPreparedRoomPlan(project))).not.toMatch(/savedViews|view-kitchen|987\.6543/);
  });

  it('does not rebuild the 3D scene', () => {
    const project = roomProject(), before = sceneSignature(project, project.floors[0], true, 'metric');
    expect(sceneSignature({ ...project, savedViews: [saved(project.floors[0].id)] }, project.floors[0], true, 'metric')).toBe(before);
  });
});

describe('saved views in the store', () => {
  beforeEach(() => { setEditorMode('edit'); loadProject(roomProject()); viewMode.set('2d'); savedViewRequest.set(null); });
  const views = () => get(currentProject)!.savedViews;
  const steps = () => get(undoHistoryStore).entries.map(entry => entry.description);
  const ground = () => get(currentProject)!.floors[0].id;

  it('records one Undo step per change and none for a change that changes nothing', () => {
    const id = addSavedView('Kitchen', walk)!;
    expect(views()).toEqual([{ id, name: 'Kitchen', floorId: ground(), ...walk }]);
    expect(get(savedViews)).toEqual(views());
    expect(renameSavedView(id, 'Kitchen')).toBe(false);
    expect(renameSavedView(id, 'Kitchen from the door')).toBe(true);
    expect(updateSavedView(id, walk)).toBe(false);
    expect(updateSavedView(id, orbit)).toBe(true);
    expect(deleteSavedView('nobody')).toBe(false);
    expect(addSavedView('', walk)).toBeNull();
    expect(addSavedView('Bad', { ...walk, fov: 500 })).toBeNull();
    expect(deleteSavedView(id)).toBe(true);
    expect(get(currentProject)).not.toHaveProperty('savedViews');
    expect(steps()).toEqual(['Saved view', 'Renamed view', 'Updated view', 'Deleted view']);
  });

  it('keeps a view\'s id through rename, update, Undo and Redo', () => {
    const id = addSavedView('Kitchen', walk)!, other = addSavedView('Hall', orbit)!;
    expect(other).not.toBe(id);
    renameSavedView(id, 'Cooking');
    updateSavedView(id, orbit);
    expect(views()!.map(view => view.id)).toEqual([id, other]);
    undo(); undo();
    expect(views()![0]).toEqual({ id, name: 'Kitchen', floorId: ground(), ...walk });
    undo(); undo();
    expect(get(currentProject)).not.toHaveProperty('savedViews');
    redo(); redo(); redo(); redo();
    expect(views()![0]).toEqual({ id, name: 'Cooking', floorId: ground(), ...orbit });
    expect(views()![1].id).toBe(other);
  });

  it('saves a view on the active floor, and updating moves it to the active floor', () => {
    addFloor('Upstairs');
    const upstairs = get(currentProject)!.activeFloorId;
    const id = addSavedView('Bedroom', walk)!;
    expect(views()![0].floorId).toBe(upstairs);
    setActiveFloor(ground());
    updateSavedView(id, orbit);
    expect(views()![0]).toMatchObject({ id, floorId: ground(), mode: 'orbit' });
  });

  it('removes a floor\'s views with the floor, in the same Undo step', () => {
    const downstairs = addSavedView('Kitchen', walk)!;
    addFloor('Upstairs');
    const upstairs = get(currentProject)!.activeFloorId;
    const bedroom = addSavedView('Bedroom', walk)!, landing = addSavedView('Landing', orbit)!;
    const before = steps().length;
    removeFloor(upstairs);
    expect(views()!.map(view => view.id)).toEqual([downstairs]);
    expect(steps().slice(before)).toEqual(['Removed floor']);
    undo();
    expect(views()!.map(view => view.id)).toEqual([downstairs, bedroom, landing]);
    expect(get(currentProject)!.floors.some(floor => floor.id === upstairs)).toBe(true);
    redo();
    expect(views()!.map(view => view.id)).toEqual([downstairs]);
    // The last view going with its floor leaves no empty list behind.
    undo();
    deleteSavedView(downstairs);
    removeFloor(upstairs);
    expect(get(currentProject)).not.toHaveProperty('savedViews');
  });

  it('refuses every edit in Look and still opens a view', () => {
    const id = addSavedView('Kitchen', walk)!;
    addFloor('Upstairs');
    const plan = () => JSON.stringify(get(currentProject)), history = () => steps().length;
    setEditorMode('look');
    const before = plan(), count = history();
    const edits: [string, () => unknown, unknown][] = [
      ['save', () => addSavedView('Hall', orbit), null],
      ['rename', () => renameSavedView(id, 'Cooking'), false],
      ['rename to the same name', () => renameSavedView(id, 'Kitchen'), false],
      ['update', () => updateSavedView(id, orbit), false],
      ['delete', () => deleteSavedView(id), false],
    ];
    for (const [name, edit, refused] of edits) {
      dismissPlanNotice();
      expect(edit(), name).toBe(refused);
      expect(plan(), name).toBe(before);
      expect(history(), name).toBe(count);
      expect(get(planNotice), name).toMatchObject({ message: 'lookEdit.blocked', tone: 'blocked', edit: true });
    }
    dismissPlanNotice();
    expect(openSavedView(id)).toBe(true);
    expect(get(planNotice)).toBeNull();
    expect(get(viewMode)).toBe('3d');
    expect(get(currentProject)!.activeFloorId).toBe(ground());
    expect(get(savedViewRequest)).toMatchObject({ id });
    expect(history()).toBe(count);
    expect(views()).toEqual(JSON.parse(before).savedViews);
    setEditorMode('edit');
  });

  it('opens a view by id: 3D, the view\'s floor, and a request for the viewer', () => {
    const id = addSavedView('Kitchen', walk)!;
    addFloor('Upstairs');
    expect(openSavedView('nobody')).toBe(false);
    expect(get(viewMode)).toBe('2d');
    expect(get(savedViewRequest)).toBeNull();
    const before = steps();
    expect(openSavedView(id)).toBe(true);
    expect(get(viewMode)).toBe('3d');
    expect(get(currentProject)!.activeFloorId).toBe(ground());
    const first = get(savedViewRequest)!;
    expect(first.id).toBe(id);
    // Asking again for the same view is a new request, so the viewer shows it again after the camera moved.
    openSavedView(id);
    expect(get(savedViewRequest)!.turn).not.toBe(first.turn);
    expect(steps()).toEqual(before);
  });

  it('translates its history entries', () => {
    const entries = ['Saved view', 'Renamed view', 'Updated view', 'Deleted view'];
    for (const language of ['pt', 'de', 'fr', 'es', 'ja', 'ko', 'zh', 'lt'] as const) {
      const translated = entries.map(entry => undoMessage(entry, language));
      expect(translated.filter((value, i) => value === entries[i])).toEqual([]);
      expect(new Set(translated).size).toBe(4);
    }
  });
});

describe('the camera of a saved view', () => {
  /** A viewer reduced to what the module uses: a real camera, a target the camera is turned to, and the settings. */
  function viewer(floorHeights = { single: 0, stacked: 300 }) {
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, 5, 20000);
    const target = new THREE.Vector3(0, 100, 0);
    const state: ViewerLook & { eyeHeight: number; frames: number; updates: number } =
      { walk: false, allFloors: false, otherFloors: 'translucent', seeThroughWalls: false, eyeHeight: 160, frames: 0, updates: 0 };
    const host: SavedViewHost = {
      camera: () => camera,
      controls: () => ({ target, enableDamping: true, update() { state.updates++; camera.lookAt(target); } }),
      floorY: () => state.allFloors ? floorHeights.stacked : floorHeights.single,
      look: () => ({ walk: state.walk, allFloors: state.allFloors, otherFloors: state.otherFloors, seeThroughWalls: state.seeThroughWalls }),
      setLook(look, eyeHeight) { Object.assign(state, look); if (look.walk) state.eyeHeight = eyeHeight; },
      render() { state.frames++; },
      freePointer() {},
    };
    return { camera, target, state, host };
  }
  const pose = (camera: THREE.Camera) => ({ position: camera.position.toArray(), direction: camera.getWorldDirection(new THREE.Vector3()).toArray() });
  const close = (a: number[], b: number[], digits = 6) => a.forEach((value, i) => expect(value).toBeCloseTo(b[i], digits));

  it('converts between plan and scene coordinates', () => {
    // Plan y is the scene's z; a view's z is the height above its floor, which stands at floorY in the scene.
    expect(viewPointToScene({ x: 10, y: 20, z: 160 }, 300)).toEqual({ x: 10, y: 460, z: 20 });
    expect(scenePointToView({ x: 10, y: 460, z: 20 }, 300)).toEqual({ x: 10, y: 20, z: 160 });
    expect(walkTarget({ x: 1, y: 2, z: 3 }, { x: 0, y: 0, z: -4 })).toEqual({ x: 1, y: 2, z: -97 });
  });

  it('restores a walking view exactly after the camera moved away', () => {
    const { camera, state, host } = viewer();
    state.walk = true;
    camera.position.set(120, 172, 240);
    camera.rotation.set(-0.3, 2.1, 0, 'YXZ');
    const saved = normalizedPose(captureViewPose(host)), before = pose(camera);
    expect(saved).toMatchObject({ mode: 'walk', position: { x: 120, y: 240, z: 172 }, fov: 50 });
    expect(Math.hypot(saved.target.x - 120, saved.target.y - 240, saved.target.z - 172)).toBeCloseTo(100, 3);

    state.walk = false;
    camera.position.set(900, 700, -400);
    camera.lookAt(0, 0, 0);
    camera.fov = 75;
    showSavedView(host, saved);
    close(pose(camera).position, before.position);
    close(pose(camera).direction, before.direction);
    expect(camera.rotation.reorder('YXZ').z).toBeCloseTo(0, 6); // no roll
    expect(state).toMatchObject({ walk: true, eyeHeight: 172, allFloors: false, seeThroughWalls: false });
    expect(camera.fov).toBe(50);
    expect(state.frames).toBe(1);
  });

  it('restores an orbit view with the point it turns around and its settings', () => {
    const { camera, target, state, host } = viewer();
    Object.assign(state, { allFloors: true, otherFloors: 'solid', seeThroughWalls: true });
    camera.position.set(800, 900, 700);
    target.set(200, 425, 150);
    camera.lookAt(target);
    const saved = normalizedPose(captureViewPose(host)), before = pose(camera);
    // Stacked, the active floor stands 300 cm up: heights are saved from its surface.
    expect(saved).toEqual({ mode: 'orbit', position: { x: 800, y: 700, z: 600 }, target: { x: 200, y: 150, z: 125 }, fov: 50,
      allFloors: true, otherFloors: 'solid', seeThroughWalls: true });

    Object.assign(state, { walk: true, allFloors: false, otherFloors: 'translucent', seeThroughWalls: false });
    camera.position.set(0, 160, 0);
    target.set(0, 0, 0);
    showSavedView(host, saved);
    expect(state).toMatchObject({ walk: false, allFloors: true, otherFloors: 'solid', seeThroughWalls: true });
    close(pose(camera).position, before.position);
    close(pose(camera).direction, before.direction);
    close(target.toArray(), [200, 425, 150]);
    // Pending damping is used up before the pose is set, and the controls take the new pose once.
    expect(state.updates).toBe(2);
  });

  it('follows the floor when its height in the scene changes, and leaves the other floors\' style alone when they are hidden', () => {
    const { camera, state, host } = viewer({ single: 0, stacked: 560 });
    state.otherFloors = 'solid';
    showSavedView(host, walk);
    expect(camera.position.toArray()).toEqual([200, 160, 150]);
    expect(state.otherFloors).toBe('solid');
    showSavedView(host, { ...walk, allFloors: true });
    expect(camera.position.toArray()).toEqual([200, 720, 150]);
    expect(state.otherFloors).toBe('translucent');
    // The camera looks along the plan's −y: the scene's −z.
    close(pose(camera).direction, [0, 0, -1]);
  });

  it('shows a walking view from a file at a height the Eye Height slider has, looking the same way', () => {
    const { camera, state, host } = viewer({ single: 40, stacked: 300 });
    const high: ViewPose = { mode: 'walk', position: { x: 10, y: 20, z: 5000 }, target: { x: 10, y: -80, z: 5000 }, fov: 120 };
    showSavedView(host, high);
    expect(state.eyeHeight).toBe(220);
    expect(camera.position.toArray()).toEqual([10, 260, 20]);
    close(pose(camera).direction, [0, 0, -1]);
    showSavedView(host, { ...high, position: { ...high.position, z: 3 }, target: { ...high.target, z: 3 } });
    expect(state.eyeHeight).toBe(80);
    expect(camera.position.y).toBe(120);
    // The outside view may be anywhere.
    showSavedView(host, { ...high, mode: 'orbit' });
    expect(camera.position.y).toBe(5040);
  });

  it('applies a field of view written by hand', () => {
    const { camera, host } = viewer();
    showSavedView(host, { ...orbit, fov: 35 });
    expect(camera.fov).toBe(35);
    expect(camera.projectionMatrix.elements[5]).toBeCloseTo(1 / Math.tan(35 * Math.PI / 360), 6);
  });
});
