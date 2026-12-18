import { beforeEach, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { Vector3 } from 'three';
import { baseboardSegment, buildWallSegments, openingOnWall, roomCeilingHeight, wallPathSpans, wallProfileSpans, doorPanelPose } from '$lib/utils/wallProfiles';
import { createSlopedBoxGeometry } from '$lib/utils/slopedWallGeometry';
import { addDoor, addWindow, addWall, currentProject, createDefaultProject, reverseWall, splitWall, updateWall, undo } from '$lib/stores/project';
import { getWallHeightAt, type Door, type Wall, type Window } from '$lib/models/types';
import { drawDoorOnWall } from '$lib/utils/canvasRenderer';

const wall = (overrides: Partial<Wall> = {}): Wall => ({ id: 'a', start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, height: 300, startHeight: 100, endHeight: 300, thickness: 20, color: '#444444', ...overrides });
const door = (overrides: Partial<Door> = {}): Door => ({ id: 'd', wallId: 'a', position: 0.25, width: 100, height: 210, type: 'single', swingDirection: 'left', flipSide: false, ...overrides });
const window = (overrides: Partial<Window> = {}): Window => ({ id: 'w', wallId: 'a', position: 0.25, width: 100, sillHeight: 100, height: 200, type: 'standard', ...overrides });
beforeEach(() => currentProject.set(createDefaultProject()));

it('fits the entire rectangular opening beneath the low edge of the slope', () => {
  expect(openingOnWall(400, 100, 300, 0.5, 200, 0, 220)).toEqual({ left: 100, right: 300, bottom: 0, top: 150 });
  expect(openingOnWall(400, 300, 100, 0.5, 200, 0, 220)).toEqual({ left: 100, right: 300, bottom: 0, top: 150 });
  expect(openingOnWall(400, 100, 300, 0.25, 100, 200, 100)).toBeNull();
});

it('subtracts overlapping doors and windows once, without duplicate wall strips', () => {
  const doors = [door()], windows = [window(), window({ id: 'w2', position: 0.375, sillHeight: 150, height: 50 })];
  const originals = JSON.stringify({ doors, windows });
  const pieces = buildWallSegments(400, 200, 400, doors, windows);
  const area = pieces.reduce((sum, p) => sum + p.width * ((p.topYLeft + p.topYRight) / 2 - p.bottomY), 0);
  expect(area).toBe(95_000); // 120,000 trapezoid - 22,500 union - 2,500 extension
  expect(JSON.stringify({ doors, windows })).toBe(originals);
  for (const p of pieces) {
    expect(p.width).toBeGreaterThan(0);
    expect(p.topYLeft).toBeGreaterThanOrEqual(p.bottomY);
    expect(p.topYRight).toBeGreaterThanOrEqual(p.bottomY);
    expect(p.topYLeft).toBeLessThanOrEqual(200 + (p.offsetX - p.width / 2) / 2);
    expect(p.topYRight).toBeLessThanOrEqual(200 + (p.offsetX + p.width / 2) / 2);
  }
});

it('positions clipped end openings at the clipped span centre and ignores openings above the wall', () => {
  const pieces = buildWallSegments(400, 200, 400, [door({ position: 0, height: 150 })], [window({ sillHeight: 500 })]);
  expect(pieces[0]).toEqual({ width: 50, offsetX: 25, bottomY: 150, topYLeft: 200, topYRight: 225 });
  expect(pieces[1]).toEqual({ width: 350, offsetX: 225, bottomY: 0, topYLeft: 225, topYRight: 400 });
});

it('cuts 8 cm baseboards at doors and low windows, the same way on straight and curved walls', () => {
  const doors = [door({ position: 0.125, width: 60 })];
  const windows = [
    window({ id: 'floor', position: 0.375, width: 60, sillHeight: 0 }),
    window({ id: 'low', position: 0.625, width: 60, sillHeight: 5 }),
    window({ id: 'high', position: 0.875, width: 60, sillHeight: 90 }),
  ];
  const board = buildWallSegments(400, 8, 8, doors, windows);
  // [left, right, bottom, top]: gaps under the door and the floor-level window, a strip
  // up to a 5 cm sill, and no cut under a sill above the board.
  expect(board.map(p => [p.offsetX - p.width / 2, p.offsetX + p.width / 2, p.bottomY, p.topYLeft])).toEqual([
    [0, 20, 0, 8], [80, 120, 0, 8], [180, 220, 0, 8], [220, 280, 0, 5], [280, 400, 0, 8],
  ]);
  // Straight walls use buildWallSegments and curved walls use wallProfileSpans; both
  // must cut a straight wall's baseboard identically.
  const spans = wallProfileSpans(wall({ height: 8, startHeight: 8, endHeight: 8 }), doors, windows);
  expect(spans).toHaveLength(1);
  expect(spans[0].segments).toEqual(board);
});

it.each([[0, 350], [350, 0], [200, 350], [280, 280]])('builds the actual mesh within the %s → %s profile with outward triangles', (start, end) => {
  const geo = createSlopedBoxGeometry(400, 20, 0, start, end);
  const positions = geo.getAttribute('position'), indices = geo.getIndex()!, normals = geo.getAttribute('normal');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i);
    expect(Number.isFinite(y)).toBe(true);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(y).toBeLessThanOrEqual(start + (end - start) * (x + 200) / 400 + 0.0001);
  }
  for (let i = 0; i < indices.count; i += 3) {
    const a = new Vector3().fromBufferAttribute(positions, indices.getX(i));
    const b = new Vector3().fromBufferAttribute(positions, indices.getX(i + 1));
    const c = new Vector3().fromBufferAttribute(positions, indices.getX(i + 2));
    const face = b.sub(a).cross(c.sub(a));
    if (face.lengthSq() < 1e-10) continue; // zero-height triangular tip
    expect(face.normalize().dot(new Vector3().fromBufferAttribute(normals, indices.getX(i)))).toBeGreaterThan(0.99);
  }
  geo.dispose();
});

it.each([[0, 350], [350, 0], [280, 280]])('divides the front and the back of a %s → %s piece into runs and leaves its outline alone', (start, end) => {
  const whole = createSlopedBoxGeometry(400, 20, 0, start, end), cut = createSlopedBoxGeometry(400, 20, 0, start, end, [-100, 50]);
  const positions = cut.getAttribute('position'), indices = cut.getIndex()!, normals = cut.getAttribute('normal');
  // Four faces as before, then three runs on the front and three on the back, each a group of its own.
  expect(cut.groups.map(group => [group.start, group.count, group.materialIndex])).toEqual(Array.from({ length: 10 }, (_, i) => [i * 6, 6, i]));
  const run = (group: number) => {
    const corners = Array.from({ length: 6 }, (_, i) => new Vector3().fromBufferAttribute(positions, indices.getX(group * 6 + i)));
    return { x: [Math.min(...corners.map(p => p.x)), Math.max(...corners.map(p => p.x))], z: corners[0].z, top: Math.max(...corners.map(p => p.y)) };
  };
  expect([4, 5, 6].map(group => run(group).x)).toEqual([[-200, -100], [-100, 50], [50, 200]]);
  expect([7, 8, 9].map(group => run(group).x)).toEqual([[-200, -100], [-100, 50], [50, 200]]);
  expect([4, 5, 6, 7, 8, 9].map(group => run(group).z)).toEqual([10, 10, 10, -10, -10, -10]);
  // The runs follow the slope: each is as high at a cut as the whole piece is there.
  const topAt = (x: number) => start + (end - start) * (x + 200) / 400;
  expect(run(4).top).toBeCloseTo(Math.max(topAt(-200), topAt(-100)), 4);
  expect(run(6).top).toBeCloseTo(Math.max(topAt(50), topAt(200)), 4);
  // Every triangle still faces outward, and the box is the same box.
  for (let i = 0; i < indices.count; i += 3) {
    const a = new Vector3().fromBufferAttribute(positions, indices.getX(i));
    const b = new Vector3().fromBufferAttribute(positions, indices.getX(i + 1));
    const c = new Vector3().fromBufferAttribute(positions, indices.getX(i + 2));
    const face = b.sub(a).cross(c.sub(a));
    if (face.lengthSq() < 1e-10) continue;
    expect(face.normalize().dot(new Vector3().fromBufferAttribute(normals, indices.getX(i)))).toBeGreaterThan(0.99);
  }
  whole.computeBoundingBox(); cut.computeBoundingBox();
  expect(cut.boundingBox!.min.toArray()).toEqual(whole.boundingBox!.min.toArray());
  expect(cut.boundingBox!.max.toArray()).toEqual(whole.boundingBox!.max.toArray());
  whole.dispose(); cut.dispose();
});

it('uses continuous curved spans and heights in either direction', () => {
  const original = wall({ curvePoint: { x: 160, y: 200 } });
  const spans = wallPathSpans(original);
  expect(spans).toHaveLength(16);
  expect(spans[0].start).toEqual(original.start);
  expect(spans.at(-1)!.end).toEqual(original.end);
  expect(spans[8].start.y).toBe(100);
  for (let i = 1; i < spans.length; i++) {
    expect(spans[i].start).toEqual(spans[i - 1].end);
    expect(spans[i].startHeight).toBe(spans[i - 1].endHeight);
  }
  const reversed = wallPathSpans({ ...original, start: original.end, end: original.start, startHeight: 300, endHeight: 100 }).reverse();
  spans.forEach((span, i) => { expect(span.start).toEqual(reversed[i].end); expect(span.startHeight).toBe(reversed[i].endHeight); });
});

it('evaluates ceilings per room, excluding sloped or uneven boundaries only', () => {
  const flat = wall({ id: 'flat', startHeight: 280, endHeight: 280 });
  expect(roomCeilingHeight(['flat'], [wall(), flat])).toBe(280);
  expect(roomCeilingHeight(['a'], [wall(), flat])).toBeUndefined();
  expect(roomCeilingHeight(['flat', 'other'], [flat, wall({ id: 'other', startHeight: 200, endHeight: 200 })])).toBeUndefined();
  expect(roomCeilingHeight(['missing'], [flat])).toBeUndefined();
});

it('ignores invalid heights and split parameters without corrupting the project', () => {
  const id = addWall({ x: 0, y: 0 }, { x: 400, y: 0 });
  const before = JSON.stringify(get(currentProject));
  for (const value of [-1, NaN, Infinity]) updateWall(id, { startHeight: value });
  expect(splitWall(id, NaN)).toBeNull();
  expect(JSON.stringify(get(currentProject))).toBe(before);
  expect(getWallHeightAt(wall({ startHeight: NaN }), 0)).toBe(300);
});

it('retains shared texture and exact slope at a non-midpoint split, with undo', () => {
  const id = addWall({ x: 0, y: 0 }, { x: 400, y: 0 });
  updateWall(id, { startHeight: 100, endHeight: 300, texture: 'brick', interiorColor: '#123456' });
  const next = splitWall(id, 0.25)!;
  const walls = get(currentProject)!.floors[0].walls;
  expect(walls.find(w => w.id === next)).toMatchObject({ texture: 'brick', interiorColor: '#123456', startHeight: 150, endHeight: 300 });
  expect(walls.find(w => w.id === id)).toMatchObject({ startHeight: 100, endHeight: 150 });
  undo();
  expect(get(currentProject)!.floors[0].walls).toHaveLength(1);
  expect(get(currentProject)!.floors[0].walls[0]).toMatchObject({ startHeight: 100, endHeight: 300 });
});

it('keeps the rendered door hinge and open leaf in place when reversing a wall', () => {
  const id = addWall({ x: 0, y: 0 }, { x: 400, y: 200 });
  updateWall(id, { startHeight: 100, endHeight: 300, interiorColor: '#123456', exteriorColor: '#abcdef' });
  addDoor(id, 0.25, 'single');
  const render = () => {
    const paths: number[][] = [];
    const ctx = new Proxy({}, { get: (_, key) => (...args: number[]) => { if (key === 'moveTo' || key === 'lineTo') paths.push(args); }, set: () => true });
    const f = get(currentProject)!.floors[0];
    drawDoorOnWall({ ctx, zoom: 1, camX: 0, camY: 0, width: 0, height: 0 } as any, f.walls[0], f.doors[0]);
    return paths.slice(-2).flat();
  };
  const before = render();
  const f = get(currentProject)!.floors[0];
  const pose = doorPanelPose(f.walls[0], f.doors[0]);
  reverseWall(id);
  const reversedPose = doorPanelPose(f.walls[0], f.doors[0]);
  expect(reversedPose.x).toBeCloseTo(pose.x, 8);
  expect(reversedPose.z).toBeCloseTo(pose.z, 8);
  expect(Math.cos(reversedPose.yaw)).toBeCloseTo(Math.cos(pose.yaw), 8);
  expect(Math.sin(reversedPose.yaw)).toBeCloseTo(Math.sin(pose.yaw), 8);
  render().forEach((value, i) => expect(value).toBeCloseTo(before[i], 8));
  expect(get(currentProject)!.floors[0].walls[0]).toMatchObject({ startHeight: 300, endHeight: 100, interiorColor: '#abcdef', exteriorColor: '#123456' });
});

for (const kind of ['door', 'window'] as const) it(`does not split through a ${kind} or mutate its geometry`, () => {
  const id = addWall({ x: 0, y: 0 }, { x: 400, y: 0 });
  if (kind === 'door') addDoor(id, .5); else addWindow(id, .5);
  const before = JSON.stringify(get(currentProject));
  expect(splitWall(id, .5)).toBeNull();
  expect(splitWall(id, .51)).toBeNull();
  expect(JSON.stringify(get(currentProject))).toBe(before);
  expect(splitWall(id, .8)).not.toBeNull();
  undo();
  expect(JSON.stringify(get(currentProject))).toBe(before);
});

for (const kind of ['door', 'window'] as const) it(`allows splitting at either ${kind} edge without clipping`, () => {
  for (const side of [-1, 1]) {
    currentProject.set(createDefaultProject());
    const id = addWall({ x: 0, y: 0 }, { x: 400, y: 0 });
    if (kind === 'door') addDoor(id, .5); else addWindow(id, .5);
    const floor = get(currentProject)!.floors[0];
    const opening = kind === 'door' ? floor.doors[0] : floor.windows[0];
    const width = opening.width;
    expect(splitWall(id, .5 + side * width / 800)).not.toBeNull();
    const owner = floor.walls.find(w => w.id === opening.wallId)!;
    const length = owner.end.x - owner.start.x;
    expect(owner.start.x + opening.position * length).toBeCloseTo(200, 8);
    expect(opening.width).toBe(width);
    expect(opening.position * length - width / 2).toBeGreaterThanOrEqual(-1e-7);
    expect(opening.position * length + width / 2).toBeLessThanOrEqual(length + 1e-7);
  }
});

it('keeps baseboard ends out of the wall end and reveal planes', () => {
  // A floor-level opening from 100 to 200 on a 400 cm wall: baseboard segments 0–100 and 200–400.
  const ends = buildWallSegments(400, 8, 8, [], [window({ position: 0.375, sillHeight: 0, height: 200 })])
    .map(segment => baseboardSegment(segment, { from: 0, length: 400 }, 400))
    .map(({ width, offsetX }) => [offsetX - width / 2, offsetX + width / 2]);
  expect(ends).toEqual([[-1, 99.5], [200.5, 401]]);
  // A piece narrower than 1 cm between two openings has no width left.
  expect(baseboardSegment({ width: 0.8, offsetX: 150 }, { from: 0, length: 400 }, 400).width).toBeLessThanOrEqual(0);
  // Joints between spans of a curved wall stay flush.
  expect(baseboardSegment({ width: 50, offsetX: 25 }, { from: 100, length: 50 }, 300)).toEqual({ width: 50, offsetX: 25 });
});

it('drops a baseboard piece the opening cut uses up instead of moving it past the wall end', () => {
  // positionOnWall keeps a door's centre at 90% of the wall or less: a 79.4 cm door dragged to the
  // end of a 400 cm wall leaves a piece [399.7, 400]. Growing it 1 cm at the wall end before the
  // 0.5 cm cut at the door put the whole board at [400.2, 401], outside the wall.
  const [, end] = buildWallSegments(400, 8, 8, [door({ position: 0.9, width: 79.4 })], []);
  expect(end.offsetX - end.width / 2).toBeCloseTo(399.7);
  expect(end.offsetX + end.width / 2).toBeCloseTo(400);
  expect(baseboardSegment(end, { from: 0, length: 400 }, 400).width).toBe(0);
  // The same at the wall's start, and on the end spans of a curved wall.
  expect(baseboardSegment({ width: 0.3, offsetX: 0.15 }, { from: 0, length: 400 }, 400).width).toBe(0);
  expect(baseboardSegment({ width: 0.4, offsetX: 49.8 }, { from: 250, length: 50 }, 300).width).toBe(0);
  // A piece wider than the cut keeps the rest and still reaches 1 cm past the wall end.
  expect(baseboardSegment({ width: 2, offsetX: 399 }, { from: 0, length: 400 }, 400)).toEqual({ width: 2.5, offsetX: 399.75 });
});
