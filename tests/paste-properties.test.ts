import { get } from 'svelte/store';
import { expect, it } from 'vitest';
import type { Floor } from '$lib/models/types';
import { createDefaultProject, currentProject, loadProject, pasteProperties, undo, undoHistoryStore } from '$lib/stores/project';
import { applyCopiedProperties, fields, propertiesApply, PROPERTY_RULES } from '$lib/utils/pasteProperties';

const wall = (id: string, extra: object = {}) => ({ id, start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, thickness: 15, height: 250, startHeight: 250, endHeight: 250, color: '#444444', ...extra });
function floor(parts: Partial<Record<keyof Floor, unknown[]>>): Floor {
  return { id: 'f', name: 'Floor', level: 0, walls: [], rooms: [], doors: [], windows: [], furniture: [], stairs: [], columns: [], guides: [],
    measurements: [], annotations: [], textAnnotations: [], groups: [], entourage: [], ...parts } as unknown as Floor;
}

it('never lists identity, place, facing, attachment, lock or notes as a property, and lists no field twice', () => {
  const never = ['id', 'wallId', 'position', 'rotation', 'start', 'end', 'curvePoint', 'x', 'y', 'x1', 'y1', 'x2', 'y2',
    'locked', 'details', 'elevation', 'swingDirection', 'flipSide', 'catalogId', 'customModelId', 'defId', 'text', 'label'];
  for (const [kind, rule] of Object.entries(PROPERTY_RULES)) {
    const carried = [...rule.copied, ...rule.alike];
    expect(carried.filter(key => never.includes(key)), kind).toEqual([]);
    expect(new Set([...carried, ...rule.kept]).size, kind).toBe(carried.length + rule.kept.length);
    expect(rule.kept, kind).toContain('id');
  }
  expect(PROPERTY_RULES.window.copied).toEqual(['type', 'width', 'height', 'sillHeight']);
  // A field in no list does not compile; this is what makes a new model field a decision.
  // @ts-expect-error `b` is unlisted
  fields<{ a: number; b: number }>()({ copied: ['a'], kept: [] });
  fields<{ a: number; b: number }>()({ copied: ['a'], kept: ['b'] });
});

it('gives selected windows the copied window’s type and sizes, and leaves their wall, position and notes alone', () => {
  const source = floor({ walls: [wall('w')], windows: [{ id: 'src', wallId: 'w', position: .2, width: 180, height: 150, sillHeight: 60, type: 'casement', details: { price: 900 } }] });
  const target = floor({ walls: [wall('w'), wall('v')], windows: [
    { id: 'src', wallId: 'w', position: .2, width: 180, height: 150, sillHeight: 60, type: 'casement', details: { price: 900 } },
    { id: 'a', wallId: 'w', position: .7, width: 100, height: 120, sillHeight: 90, type: 'standard', details: { price: 300 } },
    { id: 'b', wallId: 'v', position: .5, width: 60, height: 60, sillHeight: 150, type: 'fixed' }] });
  expect(applyCopiedProperties(source, ['src'], target, ['a', 'b'])).toEqual({ applied: 2, skipped: 0, hasSource: true });
  expect(target.windows[1]).toEqual({ id: 'a', wallId: 'w', position: .7, width: 180, height: 150, sillHeight: 60, type: 'casement', details: { price: 300 } });
  expect(target.windows[2]).toEqual({ id: 'b', wallId: 'v', position: .5, width: 180, height: 150, sillHeight: 60, type: 'casement' });
});

it('copies a door’s type, size and finish but not which way it swings; a setting the copied door lacks is cleared', () => {
  const source = floor({ doors: [
    { id: 'src', wallId: 'w', position: .5, width: 150, height: 220, type: 'double', swingDirection: 'right', flipSide: true, leafStyle: 'glazed' }] });
  const target = floor({ walls: [wall('w')], doors: [
    { id: 'a', wallId: 'w', position: .3, width: 90, height: 210, type: 'single', swingDirection: 'left', flipSide: false, frameColor: '#112233', details: { price: 5 } }] });
  applyCopiedProperties(source, ['src'], target, ['a']);
  expect(target.doors[0]).toEqual({ id: 'a', wallId: 'w', position: .3, width: 150, height: 220, type: 'double', swingDirection: 'left', flipSide: false, leafStyle: 'glazed', details: { price: 5 } });
  expect('frameColor' in target.doors[0]).toBe(false);
});

it('copies a wall’s thickness, heights and finishes without moving or curving the target', () => {
  const source = floor({ walls: [wall('src', { thickness: 30, height: 300, startHeight: 300, endHeight: 180, color: '#aa0000', texture: 'brick', interiorColor: '#00aa00', curvePoint: { x: 200, y: 90 } })] });
  const target = floor({ walls: [wall('a', { start: { x: 10, y: 20 }, end: { x: 10, y: 320 }, exteriorTexture: 'stone', details: { note: 'load-bearing' } })] });
  applyCopiedProperties(source, ['src'], target, ['a']);
  expect(target.walls[0]).toEqual({ id: 'a', start: { x: 10, y: 20 }, end: { x: 10, y: 320 }, thickness: 30, height: 300, startHeight: 300, endHeight: 180,
    color: '#aa0000', texture: 'brick', interiorColor: '#00aa00', details: { note: 'load-bearing' } });
  // A legacy wall that only has `height` makes the target that height at both ends.
  const legacy = floor({ walls: [{ id: 'old', start: { x: 0, y: 0 }, end: { x: 1, y: 0 }, thickness: 15, height: 120, color: '#444444' }] });
  applyCopiedProperties(legacy, ['old'], target, ['a']);
  expect(target.walls[0]).toMatchObject({ height: 120, thickness: 15 });
  expect(target.walls[0].startHeight).toBeUndefined();
  expect(target.walls[0].endHeight).toBeUndefined();
});

it('copies finish between any furniture, and size only onto the same model, keeping the target’s place, turn, mirroring, lock and notes', () => {
  const item = (id: string, extra: object = {}) => ({ id, catalogId: 'chair', position: { x: 1, y: 2 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, ...extra });
  const source = floor({ furniture: [item('src', { color: '#ff0000', material: 'oak', width: 70, depth: 65, scale: { x: 1.5, y: -2, z: 1 }, elevation: 40, rotation: 45, locked: true, details: { note: 'mine' } })] });
  const target = floor({ furniture: [
    item('same', { position: { x: 500, y: 600 }, rotation: 90, scale: { x: -1, y: 1, z: 1 }, height: 99, color: '#0000ff', elevation: 10, details: { note: 'theirs' } }),
    item('table', { catalogId: 'table', width: 160, depth: 90, color: '#0000ff', scale: { x: 1, y: 1, z: 1 } }),
    item('model', { catalogId: 'chair', customModelId: 'm1', width: 50 }),
    item('scanned', { sourceCategory: 'stove', width: 50 })] });
  expect(applyCopiedProperties(source, ['src'], target, ['same', 'table', 'model', 'scanned']).applied).toBe(4);
  // Same model: size overrides and handle scale come too (height, unset on the copied chair, is cleared); mirroring stays.
  expect(target.furniture[0]).toEqual({ id: 'same', catalogId: 'chair', position: { x: 500, y: 600 }, rotation: 90, scale: { x: -1.5, y: 2, z: 1 },
    width: 70, depth: 65, color: '#ff0000', material: 'oak', elevation: 10, details: { note: 'theirs' } });
  expect(target.furniture[1]).toEqual(item('table', { catalogId: 'table', width: 160, depth: 90, color: '#ff0000', material: 'oak' }));
  // A custom model on the same catalog fallback is a different model.
  expect(target.furniture[2]).toEqual(item('model', { customModelId: 'm1', width: 50, color: '#ff0000', material: 'oak' }));
  // So is an imported object of another scanned category.
  expect(target.furniture[3]).toEqual(item('scanned', { sourceCategory: 'stove', width: 50, color: '#ff0000', material: 'oak' }));
  expect(target.furniture[0].scale).not.toBe(source.furniture[0].scale);
});

it('copies stair, column, note and symbol properties, each without its place or content', () => {
  const source = floor({
    stairs: [{ id: 's0', position: { x: 0, y: 0 }, rotation: 0, width: 120, depth: 360, riserCount: 18, direction: 'down', stairType: 'u-shaped' }],
    columns: [{ id: 'c0', position: { x: 0, y: 0 }, rotation: 0, shape: 'round', diameter: 45, height: 320, color: '#abcdef' }],
    textAnnotations: [{ id: 't0', x: 0, y: 0, text: 'Source', fontSize: 28, color: '#ff00ff', rotation: 0 }],
    entourage: [{ id: 'e0', defId: 'person', position: { x: 0, y: 0 }, width: 80, rotation: 0, opacity: .4 }],
  });
  const target = floor({
    stairs: [{ id: 's1', position: { x: 9, y: 9 }, rotation: 90, width: 100, depth: 300, riserCount: 14, direction: 'up', stairType: 'straight' }],
    columns: [{ id: 'c1', position: { x: 9, y: 9 }, rotation: 30, shape: 'square', diameter: 30, height: 280, color: '#cccccc' }],
    textAnnotations: [{ id: 't1', x: 9, y: 9, text: 'Keep me', fontSize: 16, color: '#000000', rotation: 15 }],
    entourage: [{ id: 'e1', defId: 'person', position: { x: 9, y: 9 }, width: 50, rotation: 20, locked: true },
      { id: 'e2', defId: 'car', position: { x: 9, y: 9 }, width: 450, rotation: 0 }],
  });
  expect(applyCopiedProperties(source, ['s0', 'c0', 't0', 'e0'], target, ['s1', 'c1', 't1', 'e1', 'e2'])).toEqual({ applied: 5, skipped: 0, hasSource: true });
  expect(target.stairs[0]).toEqual({ id: 's1', position: { x: 9, y: 9 }, rotation: 90, width: 120, depth: 360, riserCount: 18, direction: 'down', stairType: 'u-shaped' });
  expect(target.columns[0]).toEqual({ id: 'c1', position: { x: 9, y: 9 }, rotation: 30, shape: 'round', diameter: 45, height: 320, color: '#abcdef' });
  expect(target.textAnnotations[0]).toEqual({ id: 't1', x: 9, y: 9, text: 'Keep me', fontSize: 28, color: '#ff00ff', rotation: 15 });
  expect(target.entourage![0]).toEqual({ id: 'e1', defId: 'person', position: { x: 9, y: 9 }, width: 80, rotation: 20, locked: true, opacity: .4 });
  // A different symbol takes the opacity but keeps its own width.
  expect(target.entourage![1]).toEqual({ id: 'e2', defId: 'car', position: { x: 9, y: 9 }, width: 450, rotation: 0, opacity: .4 });
});

it('does nothing across kinds and reports it; with several items copied, each kind uses the first copied of that kind', () => {
  const source = floor({ walls: [wall('w')],
    doors: [{ id: 'd0', wallId: 'w', position: .5, width: 100, height: 200, type: 'pocket', swingDirection: 'left', flipSide: false }],
    windows: [{ id: 'n0', wallId: 'w', position: .5, width: 200, height: 100, sillHeight: 50, type: 'bay' }, { id: 'n1', wallId: 'w', position: .5, width: 10, height: 10, sillHeight: 10, type: 'fixed' }],
    measurements: [{ id: 'm0', x1: 0, y1: 0, x2: 100, y2: 0 }], annotations: [{ id: 'a0', x1: 0, y1: 0, x2: 100, y2: 0, offset: 40, label: 'L' }] });
  const make = () => floor({ walls: [wall('w')],
    doors: [{ id: 'd1', wallId: 'w', position: .2, width: 90, height: 210, type: 'single', swingDirection: 'left', flipSide: false }],
    windows: [{ id: 'n2', wallId: 'w', position: .8, width: 120, height: 120, sillHeight: 90, type: 'standard' }],
    measurements: [{ id: 'm1', x1: 5, y1: 5, x2: 50, y2: 5 }], annotations: [{ id: 'a1', x1: 5, y1: 5, x2: 50, y2: 5, offset: 10 }] });

  // A copied door onto a window, a wall and a measurement: nothing changes.
  let target = make(); const before = structuredClone(target);
  expect(applyCopiedProperties(source, ['d0'], target, ['n2', 'w', 'm1', 'gone'])).toEqual({ applied: 0, skipped: 3, hasSource: true });
  expect(target).toEqual(before);
  expect(propertiesApply(source, ['d0'], target, ['n2', 'w'])).toBe(false);
  expect(propertiesApply(source, ['d0'], target, ['n2', 'd1'])).toBe(true);

  // Measurements and dimensions have no properties.
  expect(applyCopiedProperties(source, ['m0', 'a0'], target, ['m1', 'a1'])).toEqual({ applied: 0, skipped: 2, hasSource: false });
  expect(target).toEqual(before);

  target = make();
  expect(applyCopiedProperties(source, ['n0', 'n1', 'd0'], target, ['n2', 'd1', 'w'])).toEqual({ applied: 2, skipped: 1, hasSource: true });
  expect(target.windows[0]).toMatchObject({ type: 'bay', width: 200, position: .8 });
  expect(target.doors[0]).toMatchObject({ type: 'pocket', width: 100, position: .2 });
});

it('the store pastes properties onto several items as one Undo step and records nothing when no item fits', () => {
  const project = createDefaultProject(), ground = project.floors[0];
  ground.walls = [wall('w')];
  ground.windows = [{ id: 'src', wallId: 'w', position: .2, width: 180, height: 150, sillHeight: 60, type: 'casement' },
    { id: 'a', wallId: 'w', position: .5, width: 100, height: 120, sillHeight: 90, type: 'standard' },
    { id: 'b', wallId: 'w', position: .8, width: 60, height: 60, sillHeight: 150, type: 'fixed' }];
  loadProject(project);
  const copied = structuredClone(get(currentProject)!.floors[0]);
  expect(pasteProperties(copied, ['src'], new Set(['w']))).toMatchObject({ applied: 0, skipped: 1 });
  expect(get(undoHistoryStore).entries).toEqual([]);
  expect(pasteProperties(copied, ['src'], new Set(['a', 'b']))).toMatchObject({ applied: 2 });
  expect(get(currentProject)!.floors[0].windows.map(w => [w.type, w.width, w.position])).toEqual([['casement', 180, .2], ['casement', 180, .5], ['casement', 180, .8]]);
  expect(get(undoHistoryStore).entries.map(entry => entry.description)).toEqual(['Pasted properties']);
  undo();
  expect(get(currentProject)!.floors[0].windows.map(w => [w.type, w.width])).toEqual([['casement', 180], ['standard', 100], ['fixed', 60]]);
});
