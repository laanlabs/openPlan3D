import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { BASEBOARD_HEIGHT, WALL_THICKNESS, buildWallBodies } from '$lib/utils/viewer3d/sceneWalls';
import { createDefaultFloor } from '$lib/stores/project';
import type { Door, Room, Wall } from '$lib/models/types';

const wall = (over: Partial<Wall> = {}): Wall => ({ id: 'w', start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, thickness: 10, height: 250, color: '#cccccc', ...over });
const door: Door = { id: 'd', wallId: 'w', position: 0.5, width: 90, height: 200, type: 'single', swingDirection: 'left', flipSide: false };

function build(walls: Wall[], doors: Door[] = [], rooms: Room[] = []) {
  const floor = Object.assign(createDefaultFloor(0), { walls, doors, rooms });
  const group = new THREE.Group(), map = new Map<THREE.Object3D, string>();
  buildWallBodies(floor, group, map);
  const meshes = group.children as THREE.Mesh[];
  return { group, map, bodies: meshes.filter(mesh => map.has(mesh)), boards: meshes.filter(mesh => !map.has(mesh)) };
}
const size = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());

it('builds one body and one baseboard for a plain wall, at least 15 cm thick', () => {
  const { group, map, bodies, boards } = build([wall()]);
  expect(group.children).toHaveLength(2);
  expect([...map.values()]).toEqual(['w']);
  expect(bodies[0].userData).toMatchObject({ wallId: 'w', xray: true });
  expect(bodies[0].castShadow && bodies[0].receiveShadow).toBe(true);
  const body = size(bodies[0]);
  expect([body.x, body.y, body.z].map(Math.round)).toEqual([400, 250, WALL_THICKNESS]);
  const board = size(boards[0]);
  // The baseboard stands 1 cm proud of both faces and reaches 1 cm past each wall end.
  expect([board.x, board.y, board.z].map(Math.round)).toEqual([402, BASEBOARD_HEIGHT, WALL_THICKNESS + 2]);
  expect(boards[0].userData.wallId).toBeUndefined();
});

it('cuts a door out of the body and the baseboard', () => {
  const { bodies, boards } = build([wall()], [door]);
  expect(bodies).toHaveLength(3); // left of the door, above it, right of it
  expect(boards).toHaveLength(2);
  expect(bodies.every(body => body.userData.wallId === 'w')).toBe(true);
});

it('skips a wall shorter than 1 cm and gives a wall below baseboard height no baseboard', () => {
  expect(build([wall({ end: { x: 0.5, y: 0 } })]).group.children).toHaveLength(0);
  const low = build([wall({ height: 5 })]);
  expect([low.bodies.length, low.boards.length]).toEqual([1, 0]);
});

it('paints interior and exterior faces: plan drawing colours keep the defaults, a chosen colour is used', () => {
  const materials = (walls: Wall[]) => build(walls).bodies[0].material as THREE.MeshStandardMaterial[];
  const plain = materials([wall()]);
  expect(plain).toHaveLength(6);
  expect([plain[4].color.getHexString(), plain[5].color.getHexString()]).toEqual(['ffffff', 'd4cfc9']);
  const painted = materials([wall({ color: '#1e3a8a', interiorColor: '#fffdd0' })]);
  expect(painted[4].color.getHexString()).toBe('fffdd0');
  expect(painted[5].color.getHexString()).toBe(new THREE.Color('#1e3a8a').offsetHSL(0, -0.05, -0.1).getHexString());
  expect(materials([wall({ exteriorColor: '#d2691e' })])[5].color.getHexString()).toBe('d2691e');
});

it('builds a curved wall from several straight spans, all selecting the same wall', () => {
  const { bodies, boards, map } = build([wall({ curvePoint: { x: 200, y: 150 } })]);
  expect(bodies.length).toBeGreaterThan(4);
  expect(boards.length).toBe(bodies.length);
  expect(new Set(map.values())).toEqual(new Set(['w']));
});

// A room's wall colour (Room.wallColor): the faces that look into the room take it, unless the wall has its own.
const plain = (id: string, x1: number, y1: number, x2: number, y2: number, over: Partial<Wall> = {}): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 15, height: 250, color: '#444444', ...over });
const room = (id: string, walls: string[], wallColor?: string): Room => ({ id, name: id, walls, floorTexture: 'light-oak', area: 0, ...(wallColor ? { wallColor } : {}) });
/** Two rooms side by side, 400 × 300 each: an outer rectangle and the partition `p`. Fronts look into the rooms. */
const twoRoomWalls = (over: Record<string, Partial<Wall>> = {}) => [
  plain('top', 0, 0, 800, 0, over.top), plain('right', 800, 0, 800, 300, over.right), plain('bottom', 800, 300, 0, 300, over.bottom),
  plain('left', 0, 300, 0, 0, over.left), plain('p', 400, 0, 400, 300, over.p),
];
const twoRooms = (left?: string, right?: string) => [room('L', ['top', 'p', 'bottom', 'left'], left), room('R', ['top', 'right', 'bottom', 'p'], right)];
const faces = (mesh: THREE.Mesh) => (mesh.material as THREE.MeshStandardMaterial[]).map(material => material.color.getHexString());
const DEFAULTS = ['d4cfc9', 'd4cfc9', 'ffffff', 'ffffff', 'ffffff', 'd4cfc9']; // ends, top and bottom, front, back
const along = (mesh: THREE.Mesh) => { const box = new THREE.Box3().setFromObject(mesh); return [Math.round(box.min.x), Math.round(box.max.x)]; };

it('paints the faces that look into a room in its wall colour and leaves the outside, ends and top alone', () => {
  const { bodies, map } = build(twoRoomWalls(), [], twoRooms('#aa3300'));
  const of = (id: string) => bodies.filter(mesh => map.get(mesh) === id);
  // The left wall belongs to the coloured room alone: its front looks in, its back is outside.
  expect(of('left')).toHaveLength(1);
  expect(faces(of('left')[0])).toEqual(['d4cfc9', 'd4cfc9', 'ffffff', 'ffffff', 'aa3300', 'd4cfc9']);
  // The right wall belongs to the room without a colour: nothing changes.
  expect(faces(of('right')[0])).toEqual(DEFAULTS);
  // A painted face keeps the depth offset of the default it replaces.
  const [, , , , front, back] = of('p')[0].material as THREE.MeshStandardMaterial[];
  expect([front.polygonOffset, front.polygonOffsetFactor, back.polygonOffset]).toEqual([true, 1, false]);
});

it('paints the two sides of a wall between two rooms each in its room\'s colour, whichever way it was drawn', () => {
  const colours = (walls: Wall[]) => { const { bodies, map } = build(walls, [], twoRooms('#aa3300', '#0033aa')); return faces(bodies.find(mesh => map.get(mesh) === 'p')!).slice(4); };
  expect(colours(twoRoomWalls())).toEqual(['aa3300', '0033aa']); // front looks left
  expect(colours(twoRoomWalls({ p: { start: { x: 400, y: 300 }, end: { x: 400, y: 0 } } }))).toEqual(['0033aa', 'aa3300']);
});

it('paints a wall that runs along two rooms room by room, as one piece without a seam', () => {
  const { bodies, boards, map } = build(twoRoomWalls(), [], twoRooms('#aa3300', '#0033aa'));
  // Still one mesh per wall: only the two long faces of the top wall are divided where the partition joins it.
  expect(bodies).toHaveLength(5);
  expect(boards).toHaveLength(5);
  const top = bodies.find(mesh => map.get(mesh) === 'top')!;
  expect(along(top)).toEqual([0, 800]);
  expect(top.userData).toMatchObject({ wallId: 'top', xray: true });
  // Ends, top and bottom, then the front runs from the wall's start, then the back runs (the outside).
  expect(faces(top)).toEqual(['d4cfc9', 'd4cfc9', 'ffffff', 'ffffff', 'aa3300', '0033aa', 'd4cfc9', 'd4cfc9']);
  const runs = top.geometry.groups.map(group => {
    const index = top.geometry.getIndex()!, position = top.geometry.getAttribute('position');
    const xs = Array.from({ length: group.count }, (_, i) => position.getX(index.getX(group.start + i)));
    const zs = Array.from({ length: group.count }, (_, i) => position.getZ(index.getX(group.start + i)));
    return [group.materialIndex, Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  });
  // Local x runs from -400 to 400; the front is at +z, the back at -z.
  expect(runs.slice(4)).toEqual([[4, -400, 0, 7.5, 7.5], [5, 0, 400, 7.5, 7.5], [6, -400, 0, -7.5, -7.5], [7, 0, 400, -7.5, -7.5]]);
  // The other faces still span the whole piece.
  expect(runs.slice(0, 4).map(run => [run[1], run[2]])).toEqual([[400, 400], [-400, -400], [-400, 400], [-400, 400]]);
  // The bottom wall runs right to left: the right room comes first along it.
  expect(faces(bodies.find(mesh => map.get(mesh) === 'bottom')!).slice(4, 6)).toEqual(['0033aa', 'aa3300']);

  // The same colour in both rooms divides nothing; neither does a plan without wall colours, which is built
  // from the same geometry as before the feature.
  const same = build(twoRoomWalls(), [], twoRooms('#aa3300', '#aa3300')).bodies;
  expect(same.every(mesh => (mesh.material as THREE.Material[]).length === 6 && mesh.geometry.groups.length === 6)).toBe(true);
  const without = build(twoRoomWalls(), [], twoRooms());
  expect(without.bodies).toHaveLength(5);
  expect(without.bodies.every(mesh => faces(mesh).join() === DEFAULTS.join() && mesh.geometry instanceof THREE.BoxGeometry)).toBe(true);
});

it('lets a wall keep a colour or material of its own on that face', () => {
  const colours = (id: string, over: Partial<Wall>) => {
    const { bodies, map } = build(twoRoomWalls({ [id]: over }), [], twoRooms('#aa3300', '#0033aa'));
    return (bodies.find(mesh => map.get(mesh) === id)!.material as THREE.MeshStandardMaterial[]).slice(4);
  };
  // Its own interior colour stays; the other face has nothing of its own and takes the room's.
  expect(colours('p', { interiorColor: '#fffdd0' }).map(m => m.color.getHexString())).toEqual(['fffdd0', '0033aa']);
  expect(colours('p', { exteriorColor: '#d2691e' }).map(m => m.color.getHexString())).toEqual(['aa3300', 'd2691e']);
  // A wall colour of its own covers both faces, a texture too.
  expect(colours('p', { color: '#1e3a8a' }).map(m => m.color.getHexString())).toEqual(['1e3a8a', new THREE.Color('#1e3a8a').offsetHSL(0, -0.05, -0.1).getHexString()]);
  // A texture is drawn on a canvas and may load a photo; neither exists here, so stand-ins take their place.
  vi.stubGlobal('Image', class { src = ''; });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }) }) });
  const textured = colours('p', { interiorTexture: 'red-brick', interiorColor: '#8B4513' });
  expect(textured[0].map).toBeTruthy();
  expect(textured[1].color.getHexString()).toBe('0033aa');
  // A wall with both faces set is not divided, whatever the rooms beside it.
  const { bodies, map } = build(twoRoomWalls({ top: { interiorColor: '#fffdd0', exteriorColor: '#d2691e' } }), [], twoRooms('#aa3300', '#0033aa'));
  expect(faces(bodies.find(mesh => map.get(mesh) === 'top')!)).toHaveLength(6);
});

it('paints a curved wall and a wall with a door the same way', () => {
  // A D-shaped room: a straight wall along the top and a wall curving below it.
  const dRoom = (curve: Wall) => {
    const { bodies, map } = build([plain('flat', 0, 0, 400, 0), curve], [{ ...door, wallId: 'flat' }], [room('D', ['flat', 'curve'], '#aa3300')]);
    return { curve: bodies.filter(mesh => map.get(mesh) === 'curve'), flat: bodies.filter(mesh => map.get(mesh) === 'flat') };
  };
  // Drawn right to left, every span of the curve looks into the room with its front.
  const inward = dRoom(plain('curve', 400, 0, 0, 0, { curvePoint: { x: 200, y: 300 } }));
  expect(inward.curve.length).toBeGreaterThan(4);
  expect(inward.curve.every(mesh => faces(mesh).slice(4).join() === 'aa3300,d4cfc9')).toBe(true);
  expect(inward.flat).toHaveLength(3); // beside and above the door
  expect(inward.flat.every(mesh => faces(mesh).slice(4).join() === 'aa3300,d4cfc9')).toBe(true);
  // Drawn left to right, it looks into the room with its back.
  const outward = dRoom(plain('curve', 0, 0, 400, 0, { curvePoint: { x: 200, y: 300 } }));
  expect(outward.curve.length).toBe(inward.curve.length);
  expect(outward.curve.every(mesh => faces(mesh).slice(4).join() === 'ffffff,aa3300')).toBe(true);
});
