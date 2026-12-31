import { describe, expect, it } from 'vitest';
import type { Door, Floor, Point, Project, Wall, Window } from '$lib/models/types';
import { houseTemplates } from '$lib/utils/houseTemplates';
import { readProject } from '$lib/utils/projectValidation';
import { resolveRoomGeometry } from '$lib/utils/roomDetection';
import { openingDistances } from '$lib/utils/openingClearDistance';
import { furniturePlanBounds } from '$lib/utils/furniturePlanBounds';
import { wallLength } from '$lib/utils/wallEditing';

/**
 * Every shipped house template must be a home somebody could build (issue #172): openings in clear
 * stretches of wall, no wall drawn twice, every room reachable from the entrance, no slivers.
 *
 * How things are measured here, so the numbers can be argued with:
 *
 * - A template is read as the app reads it: `create()` goes through `readProject()` (what
 *   `openProject()` does before the editor gets it) and all checks run on the result.
 * - Rooms are the ones the app's own detection finds (`resolveRoomGeometry`, the call the 2D canvas
 *   makes). Detection only knows enclosed faces, so spaces joined without a wall between them (a
 *   living room and its kitchen, with or without a stub wall as a divider) are ONE room and need no
 *   door between them. A wide gap is never needed to join two detected rooms: every connection
 *   between two rooms, or a room and outside, is a door in the wall they share. Any door type counts.
 * - Clear distance of a door or window is what Properties states in "Edge to edge" mode
 *   (`openingDistances`): from the opening's edge to the face of the nearest wall that meets or
 *   crosses its wall on that side (corner, T on either face, crossing), or to the wall's end. That is
 *   stricter than measuring to the joint's centre line by half the other wall's thickness.
 * - A room's width is the short side of the bounding box of its detected polygon. Walls in the
 *   templates are straight and parallel to the axes (checked below), and the polygon follows wall
 *   centre lines, so this is a centre-to-centre width: the same lines the app's room area uses.
 * - Which rooms a door joins: one point 20 cm beyond each face of its wall at the door's centre; the
 *   room whose polygon contains the point, or "outside" when none does.
 * - A wall must touch another wall at one end at least; one that touches none stands loose in a room.
 * - Furniture: the plan symbol's bounding box (`furniturePlanBounds`) must lie inside one room clear
 *   of every wall's body, must not overlap another piece, and must stay out of the space a door
 *   needs on both sides of its wall: the leaf's length for hinged doors, 60 cm for the others.
 */

const MIN_CLEAR = 5;
const MIN_ROOM_WIDTH = 120;
const OUTSIDE = 'outside';
const EPS = 0.01;

type Opening = (Door | Window) & { kind: 'door' | 'window' };
interface Face { id: string; polygon: Point[]; area: number; label: string }
interface Box { minX: number; maxX: number; minY: number; maxY: number }

const fmt = (n: number) => String(Math.round(n * 10) / 10);
const at = (p: Point) => `(${fmt(p.x)}, ${fmt(p.y)})`;
const wallName = (w: Wall) => `wall ${at(w.start)}→${at(w.end)}`;

function load(create: () => Project): { source: Project; project: Project; floor: Floor } {
  const source = create(), project = readProject(source);
  return { source, project, floor: project.floors[0] };
}

function openingsOf(floor: Floor): Opening[] {
  return [...floor.doors.map(d => ({ ...d, kind: 'door' as const })), ...floor.windows.map(w => ({ ...w, kind: 'window' as const }))];
}

function openingName(o: Opening, wall: Wall): string {
  const centre = wallLength(wall) * o.position;
  return `${o.kind} (${o.type}, ${fmt(o.width)} cm) at ${fmt(centre)} cm on ${wallName(wall)}`;
}

function inside(p: Point, polygon: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

function faces(floor: Floor): Face[] {
  return resolveRoomGeometry(floor).map(({ room, polygon }) => {
    const xs = polygon.map(p => p.x), ys = polygon.map(p => p.y);
    return { id: room.id, polygon, area: room.area,
      label: `room ${fmt(Math.min(...xs))}…${fmt(Math.max(...xs))} × ${fmt(Math.min(...ys))}…${fmt(Math.max(...ys))} (${room.area} m²)` };
  });
}

/** The smallest detected room containing the point, or "outside". */
function roomAt(p: Point, rooms: Face[]): string {
  const hits = rooms.filter(r => inside(p, r.polygon)).sort((a, b) => a.area - b.area);
  return hits[0]?.id ?? OUTSIDE;
}

/** The rooms (or "outside") on the two faces of the opening's wall. */
function sides(o: Opening, wall: Wall, rooms: Face[]): [string, string] {
  const length = wallLength(wall), ux = (wall.end.x - wall.start.x) / length, uy = (wall.end.y - wall.start.y) / length;
  const c = { x: wall.start.x + ux * length * o.position, y: wall.start.y + uy * length * o.position };
  const reach = wall.thickness / 2 + 20;
  return [roomAt({ x: c.x - uy * reach, y: c.y + ux * reach }, rooms), roomAt({ x: c.x + uy * reach, y: c.y - ux * reach }, rooms)];
}

const overlaps = (a: Box, b: Box) => a.minX < b.maxX - EPS && b.minX < a.maxX - EPS && a.minY < b.maxY - EPS && b.minY < a.maxY - EPS;

/** The wall's body: its centre line widened by half its thickness (axis-parallel walls only). */
function wallBody(w: Wall): Box {
  const h = w.thickness / 2;
  return { minX: Math.min(w.start.x, w.end.x) - h, maxX: Math.max(w.start.x, w.end.x) + h,
    minY: Math.min(w.start.y, w.end.y) - h, maxY: Math.max(w.start.y, w.end.y) + h };
}

/** The floor a door needs free on both sides of its wall. */
function doorZone(d: Door, wall: Wall): Box {
  const length = wallLength(wall), ux = (wall.end.x - wall.start.x) / length, uy = (wall.end.y - wall.start.y) / length;
  const c = { x: wall.start.x + ux * length * d.position, y: wall.start.y + uy * length * d.position };
  const leaf = d.type === 'single' ? d.width : d.type === 'double' || d.type === 'french' || d.type === 'bifold' ? d.width / 2 : 60;
  const along = d.width / 2, across = wall.thickness / 2 + leaf;
  const dx = Math.abs(ux) * along + Math.abs(uy) * across, dy = Math.abs(uy) * along + Math.abs(ux) * across;
  return { minX: c.x - dx, maxX: c.x + dx, minY: c.y - dy, maxY: c.y + dy };
}

// ── The checks. Each returns one line per problem; an empty list is a pass. ──

export function wallShapeFindings(floor: Floor): string[] {
  return floor.walls.filter(w => w.curvePoint || (Math.abs(w.start.x - w.end.x) > EPS && Math.abs(w.start.y - w.end.y) > EPS) || !(wallLength(w) > 0))
    .map(w => `${wallName(w)} is curved, slanted or has no length`);
}

/** A wall that touches no other wall at either end stands loose in a room. */
export function looseWallFindings(floor: Floor): string[] {
  const touches = (p: Point, w: Wall) => {
    const length = wallLength(w), ux = (w.end.x - w.start.x) / length, uy = (w.end.y - w.start.y) / length;
    const along = (p.x - w.start.x) * ux + (p.y - w.start.y) * uy, off = Math.abs((p.y - w.start.y) * ux - (p.x - w.start.x) * uy);
    return off <= w.thickness / 2 + EPS && along >= -EPS && along <= length + EPS;
  };
  return floor.walls.filter(w => !floor.walls.some(o => o.id !== w.id && (touches(w.start, o) || touches(w.end, o))))
    .map(w => `${wallName(w)} touches no other wall`);
}

export function clearanceFindings(floor: Floor): string[] {
  const found: string[] = [];
  for (const o of openingsOf(floor)) {
    const wall = floor.walls.find(w => w.id === o.wallId);
    if (!wall) { found.push(`${o.kind} ${o.id} is on a wall that does not exist`); continue; }
    const d = openingDistances(wall, o, floor.walls, 'edge');
    const length = wallLength(wall), centre = length * o.position;
    // The wall's own ends as well, for a wall whose end meets nothing.
    const a = Math.min(d.fromA, centre - o.width / 2), b = Math.min(d.fromB, length - centre - o.width / 2);
    if (a < MIN_CLEAR - EPS || b < MIN_CLEAR - EPS) {
      found.push(`${openingName(o, wall)}: ${fmt(a)} cm clear towards the start, ${fmt(b)} cm towards the end`);
    }
  }
  return found;
}

export function overlapFindings(floor: Floor): string[] {
  const found: string[] = [], all = openingsOf(floor);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    if (a.wallId !== b.wallId) continue;
    const wall = floor.walls.find(w => w.id === a.wallId);
    if (!wall) continue;
    const length = wallLength(wall), gap = Math.abs(a.position - b.position) * length - (a.width + b.width) / 2;
    if (gap < -EPS) found.push(`${openingName(a, wall)} overlaps ${openingName(b, wall)} by ${fmt(-gap)} cm`);
  }
  return found;
}

export function duplicateWallFindings(floor: Floor): string[] {
  const found: string[] = [];
  for (let i = 0; i < floor.walls.length; i++) for (let j = i + 1; j < floor.walls.length; j++) {
    const a = floor.walls[i], b = floor.walls[j], la = wallLength(a), lb = wallLength(b);
    if (!(la > 0) || !(lb > 0)) continue;
    const ux = (a.end.x - a.start.x) / la, uy = (a.end.y - a.start.y) / la;
    const parallel = Math.abs(ux * (b.end.y - b.start.y) - uy * (b.end.x - b.start.x)) / lb < 1e-6;
    const off = (p: Point) => Math.abs((p.y - a.start.y) * ux - (p.x - a.start.x) * uy);
    if (!parallel || off(b.start) > 1 || off(b.end) > 1) continue;
    const along = (p: Point) => (p.x - a.start.x) * ux + (p.y - a.start.y) * uy;
    const shared = Math.min(la, Math.max(along(b.start), along(b.end))) - Math.max(0, Math.min(along(b.start), along(b.end)));
    if (shared > 1) found.push(`${wallName(a)} and ${wallName(b)} lie on top of each other for ${fmt(shared)} cm`);
  }
  return found;
}

export function reachabilityFindings(floor: Floor): string[] {
  const rooms = faces(floor), found: string[] = [];
  if (rooms.length === 0) return ['no room is detected'];
  const links = new Map<string, Set<string>>([[OUTSIDE, new Set()], ...rooms.map(r => [r.id, new Set<string>()] as [string, Set<string>])]);
  for (const door of floor.doors) {
    const wall = floor.walls.find(w => w.id === door.wallId);
    if (!wall) continue;
    const [a, b] = sides({ ...door, kind: 'door' }, wall, rooms);
    if (a === b) { found.push(`${openingName({ ...door, kind: 'door' }, wall)} leads nowhere: the same space is on both sides`); continue; }
    links.get(a)!.add(b); links.get(b)!.add(a);
  }
  if (links.get(OUTSIDE)!.size === 0) found.push('there is no entrance: no door leads outside');
  const seen = new Set([OUTSIDE]), queue = [OUTSIDE];
  while (queue.length) for (const next of links.get(queue.pop()!)!) if (!seen.has(next)) { seen.add(next); queue.push(next); }
  for (const room of rooms) if (!seen.has(room.id)) found.push(`${room.label} cannot be reached through doors from the entrance`);
  return found;
}

export function windowFindings(floor: Floor): string[] {
  const rooms = faces(floor), found: string[] = [];
  for (const w of floor.windows) {
    const wall = floor.walls.find(x => x.id === w.wallId);
    if (!wall) continue;
    const [a, b] = sides({ ...w, kind: 'window' }, wall, rooms);
    if ((a === OUTSIDE) === (b === OUTSIDE)) found.push(`${openingName({ ...w, kind: 'window' }, wall)} is not between a room and outside`);
  }
  return found;
}

export function roomWidthFindings(floor: Floor): string[] {
  return faces(floor).flatMap(room => {
    const xs = room.polygon.map(p => p.x), ys = room.polygon.map(p => p.y);
    const narrow = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    return narrow < MIN_ROOM_WIDTH - EPS ? [`${room.label} is only ${fmt(narrow)} cm wide`] : [];
  });
}

export function furnitureFindings(floor: Floor): string[] {
  const rooms = faces(floor), found: string[] = [];
  const items = floor.furniture.map(item => ({ item, box: furniturePlanBounds(item), name: `${item.catalogId} at ${at(item.position)}` }));
  for (const { box, name } of items) {
    const corners = [{ x: box.minX, y: box.minY }, { x: box.maxX, y: box.minY }, { x: box.maxX, y: box.maxY }, { x: box.minX, y: box.maxY },
      { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }].map(p => roomAt(p, rooms));
    if (corners[0] === OUTSIDE || corners.some(id => id !== corners[0])) found.push(`${name} is not inside one room`);
    for (const wall of floor.walls) if (overlaps(box, wallBody(wall))) found.push(`${name} runs into ${wallName(wall)}`);
    for (const door of floor.doors) {
      const wall = floor.walls.find(w => w.id === door.wallId);
      if (wall && overlaps(box, doorZone(door, wall))) found.push(`${name} blocks the ${openingName({ ...door, kind: 'door' }, wall)}`);
    }
  }
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    if (overlaps(items[i].box, items[j].box)) found.push(`${items[i].name} overlaps ${items[j].name}`);
  }
  return found;
}

export function allFindings(floor: Floor): string[] {
  return [...wallShapeFindings(floor), ...looseWallFindings(floor), ...clearanceFindings(floor), ...overlapFindings(floor), ...duplicateWallFindings(floor),
    ...reachabilityFindings(floor), ...windowFindings(floor), ...roomWidthFindings(floor), ...furnitureFindings(floor)];
}

// ── The checks catch what they are for (a check that cannot fail proves nothing). ──

describe('the layout checks themselves', () => {
  const w = (id: string, x1: number, y1: number, x2: number, y2: number): Wall =>
    ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 15, height: 280, color: '#444444' });
  const door = (id: string, wallId: string, position: number, width = 90): Door =>
    ({ id, wallId, position, width, height: 210, type: 'single', swingDirection: 'left', flipSide: false });
  const window = (id: string, wallId: string, position: number, width = 120): Window =>
    ({ id, wallId, position, width, height: 120, sillHeight: 90, type: 'standard' });
  const floor = (walls: Wall[], doors: Door[] = [], windows: Window[] = [], furniture: Floor['furniture'] = []): Floor =>
    ({ id: 'f', name: 'Ground', level: 0, walls, rooms: [], doors, windows, furniture, stairs: [], columns: [], guides: [],
      measurements: [], annotations: [], textAnnotations: [], groups: [] });
  // Two rooms side by side, 400 × 300 each, sharing the wall at x = 400.
  const box = () => [w('top', 0, 0, 800, 0), w('right', 800, 0, 800, 300), w('bottom', 800, 300, 0, 300), w('left', 0, 300, 0, 0), w('mid', 400, 0, 400, 300)];

  it('accepts a sound two-room plan', () => {
    const plan = floor(box(), [door('front', 'bottom', 0.75), door('inner', 'mid', 0.5)], [window('w', 'top', 0.25)],
      [{ id: 'bed', catalogId: 'bed_queen', position: { x: 150, y: 100 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }]);
    expect(allFindings(plan)).toEqual([]);
  });
  it('finds an opening over a T-joint, at a corner and at a free wall end', () => {
    expect(clearanceFindings(floor(box(), [door('d', 'top', 0.5)]))).toHaveLength(1);
    expect(clearanceFindings(floor(box(), [], [window('w', 'top', 0.08)]))).toHaveLength(1);
    // 12.5 cm from the corner's centre line is exactly 5 cm from the other wall's face.
    expect(clearanceFindings(floor(box(), [door('d', 'top', (12.5 + 45) / 800)]))).toEqual([]);
    expect(clearanceFindings(floor(box(), [door('d', 'top', (12 + 45) / 800)]))).toHaveLength(1);
    const stub = w('stub', 100, 300, 100, 150);
    expect(clearanceFindings(floor([...box(), stub], [door('d', 'stub', 0.69)]))).toHaveLength(1);
  });
  it('finds a wall that stands loose', () => {
    expect(looseWallFindings(floor([...box(), w('island', 100, 150, 300, 150)]))).toHaveLength(1);
    expect(looseWallFindings(floor([...box(), w('stub', 100, 300, 100, 150)]))).toEqual([]);
  });
  it('finds overlapping openings and walls drawn twice', () => {
    expect(overlapFindings(floor(box(), [door('d', 'top', 0.2)], [window('w', 'top', 0.3)]))).toHaveLength(1);
    expect(duplicateWallFindings(floor([...box(), w('again', 400, 100, 400, 300)]))).toHaveLength(1);
    expect(duplicateWallFindings(floor([...box(), w('part', 300, 0, 500, 0)]))).toHaveLength(1);
    expect(duplicateWallFindings(floor(box()))).toEqual([]);
  });
  it('finds a room without a door, a home without an entrance and a door that leads nowhere', () => {
    expect(reachabilityFindings(floor(box(), [door('front', 'bottom', 0.75)]))).toHaveLength(1);
    expect(reachabilityFindings(floor(box(), [door('inner', 'mid', 0.5)]))).toHaveLength(3);
    const stub = w('stub', 100, 300, 100, 150);
    expect(reachabilityFindings(floor([...box(), stub], [door('front', 'bottom', 0.75), door('inner', 'mid', 0.5), door('none', 'stub', 0.5)]))).toHaveLength(1);
  });
  it('finds a window in an inside wall and a room that is too narrow', () => {
    expect(windowFindings(floor(box(), [], [window('w', 'mid', 0.5)]))).toHaveLength(1);
    expect(roomWidthFindings(floor([...box(), w('sliver', 700, 0, 700, 300)]))).toHaveLength(1);
  });
  it('finds furniture through a wall, in a doorway and on other furniture', () => {
    const item = (id: string, catalogId: string, x: number, y: number) => ({ id, catalogId, position: { x, y }, rotation: 0, scale: { x: 1, y: 1, z: 1 } });
    const doors = [door('front', 'bottom', 0.75), door('inner', 'mid', 0.5)];
    expect(furnitureFindings(floor(box(), doors, [], [item('a', 'bed_queen', 400, 60)])).length).toBeGreaterThan(0);
    expect(furnitureFindings(floor(box(), doors, [], [item('a', 'sink_b', 200, 250)]))).toHaveLength(1);
    expect(furnitureFindings(floor(box(), doors, [], [item('a', 'bed_queen', 150, 100), item('b', 'sink_b', 150, 100)]))).toHaveLength(1);
    expect(furnitureFindings(floor(box(), doors, [], [item('a', 'bed_queen', 1000, 100)]))).toHaveLength(1);
  });
});

// ── The shipped templates. ──

describe.each(houseTemplates.map(template => [template.name, template] as const))('%s template', (_, template) => {
  it('opens as the app opens it and passes project validation unchanged', () => {
    const { source, project } = load(template.create);
    expect(project).toEqual(source);
    expect(readProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
    expect(project.floors).toHaveLength(1);
    expect(project.activeFloorId).toBe(project.floors[0].id);
  });
  it('has only straight walls along the axes', () => expect(wallShapeFindings(load(template.create).floor)).toEqual([]));
  it('has no wall standing loose', () => expect(looseWallFindings(load(template.create).floor)).toEqual([]));
  it('keeps every door and window 5 cm clear of wall ends and wall joints', () => expect(clearanceFindings(load(template.create).floor)).toEqual([]));
  it('has no overlapping openings', () => expect(overlapFindings(load(template.create).floor)).toEqual([]));
  it('draws no wall twice', () => expect(duplicateWallFindings(load(template.create).floor)).toEqual([]));
  it('lets every room be reached through doors from the entrance', () => expect(reachabilityFindings(load(template.create).floor)).toEqual([]));
  it('has windows in outside walls only', () => expect(windowFindings(load(template.create).floor)).toEqual([]));
  it('has no room narrower than 1.2 m', () => expect(roomWidthFindings(load(template.create).floor)).toEqual([]));
  it('keeps furniture inside its room, off the walls and out of doorways', () => expect(furnitureFindings(load(template.create).floor)).toEqual([]));
  it('states an area within a tenth of the floor area the app shows', () => {
    const total = faces(load(template.create).floor).reduce((sum, room) => sum + room.area, 0);
    const stated = Number(/[\d.]+/.exec(template.area)?.[0]);
    expect(Math.abs(total - stated) / stated).toBeLessThan(0.1);
  });
});

/** The rooms each template promises in its description, as detected-room counts. */
it.each([
  ['Studio Apartment', 3], ['1-Bedroom Apartment', 3], ['2-Bedroom House', 5], ['Open Concept Home', 5], ['L-Shaped House', 7],
  ['Auto Repair Workshop', 4], ['Manufacturing Plant', 4], ['Smart Logistics Warehouse', 4],
])('%s has %i detected rooms', (name, count) => {
  const template = houseTemplates.find(t => t.name === name)!;
  expect(faces(load(template.create).floor)).toHaveLength(count);
});
