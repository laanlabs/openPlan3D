import type { Floor, Point, Room, Wall } from '$lib/models/types';
import { wallPointAt, wallTangentAt } from './canvasRenderer';

/**
 * Where an element is, in words: the Element List and the announcer name a door "Door, Kitchen – Hall"
 * instead of "single door 3". Rooms come from the room detection the canvas already did (names and
 * outlines are passed in); nothing here detects rooms, so naming a whole floor costs one pass over
 * its elements with a bounding-box test per room.
 */

/** The name of the room a point is in, or null. */
export type RoomLocator = (point: Point) => string | null;

/** The rooms an element belongs to: one, or the two a wall or opening lies between. `outside` when only one side is a room. */
export interface ElementPlace { rooms: string[]; outside: boolean }

/** How far past the face of a wall the two sides are sampled, in centimetres. */
const SIDE_REACH = 10;

function inside(p: Point, poly: readonly Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    if ((poly[i].y > p.y) !== (poly[j].y > p.y)
      && p.x < (poly[j].x - poly[i].x) * (p.y - poly[i].y) / (poly[j].y - poly[i].y) + poly[i].x) hit = !hit;
  }
  return hit;
}

/**
 * Build the lookup once per floor. A room nobody named (empty name) and a room without an outline
 * are left out, so their elements keep their plain names. Of nested rooms the innermost wins.
 */
export function roomLocator(rooms: readonly Pick<Room, 'id' | 'name'>[], polygons: ReadonlyMap<string, readonly Point[]>): RoomLocator {
  const shapes: { name: string; polygon: readonly Point[]; minX: number; maxX: number; minY: number; maxY: number; size: number }[] = [];
  for (const room of rooms) {
    const name = room.name?.trim(), polygon = polygons.get(room.id);
    if (!name || !polygon || polygon.length < 3) continue;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, twiceArea = 0;
    for (let i = 0; i < polygon.length; i++) {
      const p = polygon[i], q = polygon[(i + 1) % polygon.length];
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      twiceArea += p.x * q.y - q.x * p.y;
    }
    shapes.push({ name, polygon, minX, maxX, minY, maxY, size: Math.abs(twiceArea) });
  }
  // Smallest first: the first hit is the innermost room.
  shapes.sort((a, b) => a.size - b.size);
  return point => {
    for (const shape of shapes) {
      if (point.x < shape.minX || point.x > shape.maxX || point.y < shape.minY || point.y > shape.maxY) continue;
      if (inside(point, shape.polygon)) return shape.name;
    }
    return null;
  };
}

function sides(wall: Wall, t: number, locate: RoomLocator): ElementPlace | null {
  const at = wallPointAt(wall, t), along = wallTangentAt(wall, t);
  const reach = (wall.thickness || 0) / 2 + SIDE_REACH;
  const a = locate({ x: at.x - along.y * reach, y: at.y + along.x * reach });
  const b = locate({ x: at.x + along.y * reach, y: at.y - along.x * reach });
  if (a && b) return { rooms: a === b ? [a] : [a, b], outside: false };
  const one = a ?? b;
  return one ? { rooms: [one], outside: true } : null;
}

/** The rooms on the two sides of a wall, taken at its middle. */
export function wallPlace(wall: Wall, locate: RoomLocator): ElementPlace | null {
  return sides(wall, 0.5, locate);
}

/** The rooms on the two sides of a door or window. */
export function openingPlace(opening: { wallId: string; position: number }, wall: Wall | undefined, locate: RoomLocator): ElementPlace | null {
  return wall ? sides(wall, Math.max(0, Math.min(1, Number.isFinite(opening.position) ? opening.position : 0.5)), locate) : null;
}

/** The room a piece of furniture, a stair, a column or a symbol stands in. */
export function pointPlace(position: Point | undefined, locate: RoomLocator): ElementPlace | null {
  const room = position ? locate(position) : null;
  return room ? { rooms: [room], outside: false } : null;
}

/** The place of one element of a floor by id: for callers that name a single element (the announcer). */
export function placeOf(id: string, floor: Floor, locate: RoomLocator): ElementPlace | null {
  const wall = floor.walls.find(item => item.id === id);
  if (wall) return wallPlace(wall, locate);
  const opening = floor.doors.find(item => item.id === id) ?? floor.windows.find(item => item.id === id);
  if (opening) return openingPlace(opening, floor.walls.find(item => item.id === opening.wallId), locate);
  const placed = floor.furniture.find(item => item.id === id) ?? floor.stairs?.find(item => item.id === id)
    ?? floor.columns?.find(item => item.id === id) ?? floor.entourage?.find(item => item.id === id);
  return placed ? pointPlace(placed.position, locate) : null;
}

/** The words the names are built from; the caller translates them. */
export interface PlaceWords {
  /** "Door, Kitchen" */
  where: (item: string, place: string) => string;
  /** "Kitchen – Hall" */
  between: (a: string, b: string) => string;
  outside: string;
  /** "Chair 2" */
  numbered: (item: string, number: number) => string;
}

/**
 * "Kitchen", "Kitchen – Hall" or, with `nameOutside` (doors), "Kitchen – outside". Null without a room.
 */
export function placeText(place: ElementPlace | null, words: PlaceWords, nameOutside = false): string | null {
  if (!place?.rooms.length) return null;
  if (place.rooms.length > 1) return words.between(place.rooms[0], place.rooms[1]);
  return nameOutside && place.outside ? words.between(place.rooms[0], words.outside) : place.rooms[0];
}

export interface NamedRow { id: string; /** "Door", "Sofa" */ item: string; /** From placeText; null when no room is known. */ place: string | null; /** Today's name, used without a place. */ fallback: string }

/**
 * The list names of one group, in order. An element with a known place is "item, place"; two that
 * would read the same are numbered ("Chair 1, Dining room", "Chair 2, Dining room"). The others keep
 * their fallback name.
 */
export function whereNames(rows: readonly NamedRow[], words: PlaceWords): string[] {
  const key = (row: NamedRow) => `${row.item}\u0000${row.place}`;
  const total = new Map<string, number>();
  for (const row of rows) if (row.place) total.set(key(row), (total.get(key(row)) ?? 0) + 1);
  const seen = new Map<string, number>();
  return rows.map(row => {
    if (!row.place) return row.fallback;
    const k = key(row);
    if (total.get(k) === 1) return words.where(row.item, row.place);
    const number = (seen.get(k) ?? 0) + 1;
    seen.set(k, number);
    return words.where(words.numbered(row.item, number), row.place);
  });
}

/** How many elements the Element List lists for a floor (rooms are not elements). */
export function floorElementCount(floor: Floor | null | undefined): number {
  if (!floor) return 0;
  return [floor.walls, floor.doors, floor.windows, floor.furniture, floor.entourage, floor.stairs, floor.columns,
    floor.guides, floor.measurements, floor.annotations, floor.textAnnotations].reduce((sum, list) => sum + (list?.length ?? 0), 0);
}
