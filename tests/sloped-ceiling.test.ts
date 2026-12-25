import { beforeEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildRoomSurfaces } from '$lib/utils/viewer3d/sceneRooms';
import { ceilingHeightAt, roomCeilingPlane } from '$lib/utils/roomCeilingPlane';
import { roomCeilingHeight } from '$lib/utils/wallProfiles';
import { stairCuts } from '$lib/utils/stairOpenings';
import { createDefaultFloor } from '$lib/stores/project';
import type { Floor, Stair, Wall } from '$lib/models/types';

// Issue #207: a room whose wall tops lie in one sloped plane gets a ceiling in that plane.
beforeEach(() => {
  const context = new Proxy({}, { get: () => () => {}, set: () => true });
  vi.stubGlobal('Image', class {});
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
});

/** A closed loop of walls. Each corner is [x, y, height]; a wall runs from its corner to the next. */
function loop(id: string, corners: [number, number, number][], extra: (index: number) => Partial<Wall> = () => ({})): Wall[] {
  return corners.map(([x, y, h], i) => {
    const [nx, ny, nh] = corners[(i + 1) % corners.length];
    return { id: `${id}-${i}`, start: { x, y }, end: { x: nx, y: ny }, thickness: 20, height: Math.max(h, nh), startHeight: h, endHeight: nh, color: '#cccccc', ...extra(i) };
  });
}
const ids = (walls: Wall[]) => walls.map(wall => wall.id);
// Three rooms side by side: level, one slope (160 cm rising to 340 cm), and a ridge (160, 340, 160).
const level = loop('level', [[0, 0, 250], [400, 0, 250], [400, 400, 250], [0, 400, 250]]);
const slope = loop('slope', [[600, 0, 160], [1200, 0, 340], [1200, 400, 340], [600, 400, 160]]);
const ridge = loop('ridge', [[1400, 0, 160], [1700, 0, 340], [2000, 0, 160], [2000, 400, 160], [1700, 400, 340], [1400, 400, 160]]);

const settings = { wallMeasureMode: 'centerline', units: 'metric' } as const;
function scene(walls: Wall[], floors?: Floor[]) {
  const floor = floors ? floors[0] : Object.assign(createDefaultFloor(0), { id: 'f0', walls }) as Floor;
  const group = new THREE.Group();
  buildRoomSurfaces(floor, group, settings, floors ? stairCuts(floors, floor.id) : undefined);
  group.updateMatrixWorld(true);
  const ceilings: THREE.Mesh[] = [];
  group.traverse(object => { if (object instanceof THREE.Mesh && object.userData.renderExclude === true) ceilings.push(object); });
  /** The ceiling heights a person standing at plan (x, y) sees looking straight up. */
  const above = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x, 10, y), new THREE.Vector3(0, 1, 0))
    .intersectObjects(ceilings, false).map(hit => hit.point.y);
  return { ceilings, above };
}

it('finds the plane of a single slope and none for a ridge', () => {
  const plane = roomCeilingPlane(ids(slope), slope)!;
  expect(plane.a).toBeCloseTo(0.3);
  expect(plane.b).toBeCloseTo(0);
  expect(ceilingHeightAt(plane, 900, 200)).toBeCloseTo(250);
  expect(roomCeilingPlane(ids(ridge), ridge)).toBeUndefined();
  // A level room is a plane too, but the flat ceiling answers first and is unchanged.
  expect(roomCeilingHeight(ids(level), level)).toBe(250);
  expect(roomCeilingHeight(ids(slope), slope)).toBeUndefined();
});

it('draws the sloped ceiling in 3D, keeps the level one and leaves the ridge room open', () => {
  const { ceilings, above } = scene([...level, ...slope, ...ridge]);
  expect(ceilings).toHaveLength(2);
  expect(above(200, 200)).toHaveLength(1);
  expect(above(200, 200)[0]).toBeCloseTo(250);
  // 160 cm at x = 600 rising to 340 cm at x = 1200, the same across the room's depth.
  for (const [x, y, height] of [[900, 200, 250], [700, 50, 190], [1100, 350, 310], [620, 200, 166]]) {
    expect(above(x, y)).toHaveLength(1);
    expect(above(x, y)[0]).toBeCloseTo(height, 3);
  }
  expect(above(1550, 200)).toHaveLength(0);
  expect(above(1850, 200)).toHaveLength(0);
});

it('treats the sloped ceiling like the flat one: seen from inside only, left out of renders, faded with the walls', () => {
  const { ceilings } = scene(slope);
  expect(ceilings).toHaveLength(1);
  const [ceiling] = ceilings;
  expect((ceiling.material as THREE.MeshStandardMaterial).side).toBe(THREE.BackSide);
  expect(ceiling.userData).toMatchObject({ renderExclude: true, xray: true });
  expect(ceiling.userData.pick).toBeUndefined();
  // Its normals are those of the slope, not of a level face: 0.3 of rise per unit of run.
  const normal = new THREE.Vector3().fromBufferAttribute(ceiling.geometry.getAttribute('normal'), 0).applyQuaternion(ceiling.quaternion);
  expect(Math.abs(normal.x / normal.y)).toBeCloseTo(0.3);
  expect(normal.z).toBeCloseTo(0);
});

it('slopes across both plan directions when the heights ask for it', () => {
  // A plane rising 20 cm per metre along x and 10 cm per metre along y.
  const both = loop('both', [[0, 0, 200], [500, 0, 300], [500, 300, 330], [0, 300, 230]]);
  const plane = roomCeilingPlane(ids(both), both)!;
  expect(plane.a).toBeCloseTo(0.2);
  expect(plane.b).toBeCloseTo(0.1);
  expect(scene(both).above(250, 150)[0]).toBeCloseTo(265, 3);
});

it('leaves a room open when its walls disagree about the height at a corner', () => {
  // The first wall ends at 340 cm where the second starts at 300 cm.
  const walls = loop('step', [[0, 0, 160], [600, 0, 340], [600, 400, 340], [0, 400, 160]], i => i === 1 ? { startHeight: 300 } : {});
  expect(roomCeilingPlane(ids(walls), walls)).toBeUndefined();
  expect(scene(walls).ceilings).toHaveLength(0);
});

it('leaves a room open when four corner heights do not lie in one plane', () => {
  const twisted = loop('twist', [[0, 0, 200], [400, 0, 300], [400, 400, 200], [0, 400, 300]]);
  expect(roomCeilingPlane(ids(twisted), twisted)).toBeUndefined();
  expect(scene(twisted).ceilings).toHaveLength(0);
});

it('allows heights typed in whole centimetres to miss the plane by up to a centimetre', () => {
  // A five-sided room under a plane rising 0.27 cm per cm: the exact corner heights are not whole numbers.
  const corners: [number, number][] = [[0, 0], [333, 0], [455, 177], [333, 400], [0, 400]];
  const rounded = loop('five', corners.map(([x, y]) => [x, y, Math.round(180 + 0.27 * x)]));
  const plane = roomCeilingPlane(ids(rounded), rounded)!;
  expect(plane.a).toBeCloseTo(0.27, 2);
  expect(scene(rounded).above(200, 200)[0]).toBeCloseTo(234, 0);
  const off = loop('five', corners.map(([x, y], i) => [x, y, Math.round(180 + 0.27 * x) + (i === 2 ? 8 : 0)]));
  expect(roomCeilingPlane(ids(off), off)).toBeUndefined();
});

it('judges a curved wall by the tops that are drawn', () => {
  const corners: [number, number, number][] = [[0, 0, 160], [600, 0, 340], [600, 400, 340], [0, 400, 160]];
  // A side wall that bulges sideways, evenly: its top still rises with x alone, so it stays in the plane
  // and the ceiling reaches out over the bulge.
  const even = loop('even', corners, i => i === 0 ? { curvePoint: { x: 300, y: -150 } } : {});
  expect(roomCeilingPlane(ids(even), even)!.a).toBeCloseTo(0.3);
  const built = scene(even);
  expect(built.ceilings).toHaveLength(1);
  expect(built.above(300, -50)[0]).toBeCloseTo(250, 3);
  // The same wall bulging towards one end rises unevenly along x and leaves the plane.
  const uneven = loop('uneven', corners, i => i === 0 ? { curvePoint: { x: 100, y: -150 } } : {});
  expect(roomCeilingPlane(ids(uneven), uneven)).toBeUndefined();
  // The level high wall bulging outwards stays at 340 cm where the plane has risen further.
  const bulged = loop('bulge', corners, i => i === 1 ? { curvePoint: { x: 700, y: 200 } } : {});
  expect(roomCeilingPlane(ids(bulged), bulged)).toBeUndefined();
  expect(scene(bulged).ceilings).toHaveLength(0);
});

it('needs every boundary wall and a room with some area', () => {
  expect(roomCeilingPlane([...ids(slope), 'missing'], slope)).toBeUndefined();
  expect(roomCeilingPlane([], slope)).toBeUndefined();
  const line = loop('line', [[0, 0, 200], [300, 0, 250], [600, 0, 300]]);
  expect(roomCeilingPlane(ids(line), line)).toBeUndefined();
});

it('is not thrown off by a plan far from the origin', () => {
  const far = loop('far', [[900600, -500000, 160], [901200, -500000, 340], [901200, -499600, 340], [900600, -499600, 160]]);
  const plane = roomCeilingPlane(ids(far), far)!;
  expect(ceilingHeightAt(plane, 900900, -499800)).toBeCloseTo(250, 3);
  expect(scene(far).above(900900, -499800)[0]).toBeCloseTo(250, 1);
});

it('cuts a stair opening out of a sloped ceiling', () => {
  const stair: Stair = { id: 's', position: { x: 700, y: 200 }, rotation: 0, width: 100, depth: 300, riserCount: 16, direction: 'up', stairType: 'straight' };
  const upperWalls = loop('upper', [[600, 0, 250], [1200, 0, 250], [1200, 400, 250], [600, 400, 250]]);
  const floors = [
    Object.assign(createDefaultFloor(0), { id: 'f0', walls: slope, stairs: [stair] }) as Floor,
    Object.assign(createDefaultFloor(1), { id: 'f1', walls: upperWalls }) as Floor,
  ];
  const { ceilings, above } = scene(slope, floors);
  expect(ceilings).toHaveLength(1);
  expect(above(700, 200)).toHaveLength(0);
  expect(above(1000, 200)).toHaveLength(1);
  expect(above(1000, 200)[0]).toBeCloseTo(280, 3);
  expect(above(630, 30)[0]).toBeCloseTo(169, 3);
});
