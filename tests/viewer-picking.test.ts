// What a click in the 3D view selects.
import { expect, it } from 'vitest';
import { pickKindOf, pickTag, pickedElement, roomPickId } from '$lib/utils/viewerPicking';
import { roomProject } from './fixtures/project';

type Node = { userData: Record<string, unknown>; parent?: Node | null; visible?: boolean };
const node = (userData: Record<string, unknown> = {}, parent: Node | null = null, visible = true): Node => ({ userData, parent, visible });
const hit = (distance: number, object: Node) => ({ distance, object });
const sofa = node({ pick: { kind: 'furniture', id: 'sofa' } });
const wall = node({ wallId: 'w1' });
const floor = node({ pick: { kind: 'room', id: 'a|b' } });
const style = 'translucent' as const;

it('finds the element a mesh belongs to on the mesh or any ancestor', () => {
  const cushion = node({}, node({}, sofa));
  expect(pickTag(cushion)).toEqual({ kind: 'furniture', id: 'sofa' });
  expect(pickTag(wall)).toEqual({ kind: 'wall', id: 'w1' });
  expect(pickTag(node({ xray: true }))).toBeNull(); // a baseboard or ceiling
});

it('never picks another floor of the stack, or anything hidden', () => {
  expect(pickTag(node({ stackedFloor: true, pick: { kind: 'stair', id: 's' } }))).toBeNull();
  expect(pickTag(node({}, node({ pick: { kind: 'furniture', id: 'sofa' } }, null, false)))).toBeNull();
});

it('picks the nearest selectable element and looks through parts that belong to nothing', () => {
  const picked = pickedElement([hit(100, node({ xray: true })), hit(120, node({}, sofa)), hit(300, wall)], { style });
  expect(picked?.tag).toEqual({ kind: 'furniture', id: 'sofa' });
  expect(picked?.hit.distance).toBe(120);
  expect(pickedElement([hit(100, wall), hit(120, sofa)], { style })?.tag.kind).toBe('wall');
  expect(pickedElement([hit(100, floor)], { style })?.tag).toEqual({ kind: 'room', id: 'a|b' });
  expect(pickedElement([hit(100, node())], { style })).toBeNull();
  expect(pickedElement([], { style })).toBeNull();
});

it('stops at a solid floor of the stack and sees through a translucent one', () => {
  const upper = node({ stackedFloor: true });
  expect(pickedElement([hit(50, upper), hit(120, sofa)], { style: 'solid' })).toBeNull();
  expect(pickedElement([hit(50, upper), hit(120, sofa)], { style: 'translucent' })?.tag.id).toBe('sofa');
  // In front of the solid floor the element is still picked.
  expect(pickedElement([hit(50, sofa), hit(120, upper)], { style: 'solid' })?.tag.id).toBe('sofa');
});

it('reaches an object behind a see-through wall, but not the room floor behind it', () => {
  const options = { style, wallsTransparent: true };
  expect(pickedElement([hit(100, wall), hit(150, sofa), hit(200, floor)], options)?.tag.id).toBe('sofa');
  expect(pickedElement([hit(100, wall), hit(200, floor)], options)?.tag).toEqual({ kind: 'wall', id: 'w1' });
  expect(pickedElement([hit(100, wall)], options)?.tag.kind).toBe('wall');
  expect(pickedElement([hit(100, floor)], options)?.tag.kind).toBe('room');
  expect(pickedElement([hit(100, wall), hit(120, node({ stackedFloor: true })), hit(150, sofa)], { style: 'solid', wallsTransparent: true })?.tag.kind).toBe('wall');
});

it('names a room by its boundary walls, whatever order they come in', () => {
  expect(roomPickId(['b', 'a', 'c'])).toBe(roomPickId(['c', 'b', 'a']));
  expect(roomPickId(['a', 'b'])).not.toBe(roomPickId(['a', 'c']));
});

it('knows which selected elements the 3D view draws', () => {
  const floor = roomProject().floors[0];
  const base = { position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } };
  floor.furniture = [{ id: 'sofa', catalogId: 'sofa', ...base }, { id: 'outlet', catalogId: 'sym_outlet', ...base }];
  floor.doors = [{ id: 'door', wallId: 'a-0', position: 0.5, width: 80, type: 'single' } as never];
  floor.textAnnotations = [{ id: 'note', x: 0, y: 0, text: 'Note', fontSize: 16, color: '#000', rotation: 0 }];
  expect(pickKindOf(floor, 'a-0')).toBe('wall');
  expect(pickKindOf(floor, 'door')).toBe('door');
  expect(pickKindOf(floor, 'sofa')).toBe('furniture');
  expect(pickKindOf(floor, 'outlet')).toBeNull(); // a plan symbol has no 3D model
  expect(pickKindOf(floor, 'note')).toBeNull();
  expect(pickKindOf(floor, 'missing')).toBeNull();
});
