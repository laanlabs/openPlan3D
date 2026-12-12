import type { Floor, Point, Stair } from '$lib/models/types';
import { floorElevations } from './floors';
import { stairIsFlipped } from './stairPlanGeometry';
import { stairRises, stairSpan } from './stairLevels';
import { winderLayout } from './stairWinder';

/** How far short of a floor a stair may stop and still count as reaching it, in cm. */
const REACH_TOLERANCE = 0.5;

/** The stair's footprint as one outline in its own coordinates (before rotation and flipping). A U-shaped
 *  stair takes its whole rectangle: the gap between its runs is open too. */
function localOutline(stair: Stair): Point[] {
  const w = stair.width, d = stair.depth;
  const rect = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  switch (stair.stairType) {
    case 'l-shaped': return [{ x: -w / 2, y: d / 2 }, { x: w / 2, y: d / 2 }, { x: w / 2, y: w / 2 }, { x: w / 2 + d / 2, y: w / 2 },
      { x: w / 2 + d / 2, y: -w / 2 }, { x: -w / 2, y: -w / 2 }];
    case 'u-shaped': return rect(-w / 2, -d / 2 - w * .1, w / 2, d / 2);
    case 'spiral': {
      const r = Math.min(w, d) / 2;
      return Array.from({ length: 24 }, (_, i) => ({ x: r * Math.cos(i * Math.PI / 12), y: r * Math.sin(i * Math.PI / 12) }));
    }
    case 'winder': return winderLayout(stair).outline;
    default: return rect(-w / 2, -d / 2, w / 2, d / 2);
  }
}

/** The stair's footprint on the plan, in plan cm. */
export function stairOutline(stair: Stair): Point[] {
  const angle = stair.rotation * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
  const mirror = stairIsFlipped(stair) ? -1 : 1;
  return localOutline(stair).map(p => ({ x: stair.position.x + mirror * p.x * c - p.y * s, y: stair.position.y + mirror * p.x * s + p.y * c }));
}

/** A hole a stair needs in a floor: its footprint, the stair, and the floor the stair is drawn on. */
export interface StairOpening { stair: Stair; floorId: string; polygon: Point[] }

/** The floors a stair joins, lowest first: every floor whose surface lies within the stair's rise. A stair
 *  with a manual height that stops short of the next floor joins nothing, and so does a stair with no
 *  neighbouring floor to reach. */
export function floorsJoinedBy(floors: Floor[], floorId: string, stair: Stair): Floor[] {
  const entries = floorElevations(floors);
  const own = entries.find(entry => entry.floor.id === floorId);
  if (!own) return [];
  const { base, rise } = stairSpan(stair, stairRises(floors, floorId));
  const bottom = own.elevation + base, top = bottom + rise;
  // A floor at the stair's own height is not one it climbs to (two floors given the same elevation).
  const joined = entries.filter(entry => entry.elevation >= bottom - REACH_TOLERANCE && entry.elevation <= top + REACH_TOLERANCE
    && (entry === own || Math.abs(entry.elevation - own.elevation) > REACH_TOLERANCE));
  return joined.length > 1 ? joined.map(entry => entry.floor) : [];
}

/** Whether the stair cuts an opening where it passes through a floor. */
export const stairCutsOpening = (stair: Pick<Stair, 'closedAbove'>) => stair.closedAbove !== true;

function inside(point: Point, polygon: Point[]): boolean {
  let odd = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < a.x + (b.x - a.x) * (point.y - a.y) / (b.y - a.y)) odd = !odd;
  }
  return odd;
}
const centre = (polygon: Point[]) => ({ x: polygon.reduce((s, p) => s + p.x, 0) / polygon.length, y: polygon.reduce((s, p) => s + p.y, 0) / polygon.length });
const sameOutline = (a: Point[], b: Point[]) => a.length === b.length
  && a.every(p => b.some(q => Math.abs(p.x - q.x) < 1 && Math.abs(p.y - q.y) < 1));

/** The openings stairs cut in one floor's slab: an Up stair from a floor below that reaches this floor or
 *  passes it, and a Down stair that starts on this floor or above and reaches a floor below. Stairs on top
 *  of each other share one opening. `openRooms` are this floor's rooms that are already open to the floor
 *  below: a stair under one of them adds nothing. */
export function slabOpenings(floors: Floor[], floorId: string, openRooms: Point[][] = []): StairOpening[] {
  const openings: StairOpening[] = [];
  for (const { floor } of floorElevations(floors)) {
    for (const stair of floor.stairs ?? []) {
      if (!stairCutsOpening(stair)) continue;
      const joined = floorsJoinedBy(floors, floor.id, stair);
      if (joined.findIndex(f => f.id === floorId) < 1) continue; // not reached, or the floor it stands on
      const polygon = stairOutline(stair);
      if (openRooms.some(room => inside(centre(polygon), room))) continue;
      if (openings.some(other => sameOutline(other.polygon, polygon))) continue;
      openings.push({ stair, floorId: floor.id, polygon });
    }
  }
  return openings;
}

/** Outlines of the openings in one floor, for the room areas: what lies under one is not floor. */
export function openingOutlines(floors: Floor[] | undefined, floorId: string | undefined): Point[][] {
  return floors && floorId ? slabOpenings(floors, floorId).map(opening => opening.polygon) : [];
}

/** The floor directly above, by elevation. */
export function floorAbove(floors: Floor[], floorId: string): Floor | undefined {
  const entries = floorElevations(floors);
  const index = entries.findIndex(entry => entry.floor.id === floorId);
  return index >= 0 ? entries[index + 1]?.floor : undefined;
}

/** The holes the 3D view cuts for one floor: in its own slab, and in the ceiling over it. */
export function stairCuts(floors: Floor[] | undefined, floorId: string): { floor: Point[][]; ceiling: Point[][] } {
  if (!floors) return { floor: [], ceiling: [] };
  return { floor: openingOutlines(floors, floorId), ceiling: ceilingOpenings(floors, floorId).map(opening => opening.polygon) };
}

/** The openings in the ceiling over one floor: those of the slab above it. */
export function ceilingOpenings(floors: Floor[], floorId: string): StairOpening[] {
  const above = floorAbove(floors, floorId);
  return above ? slabOpenings(floors, above.id) : [];
}

/** Openings to draw as a void on a floor's plan: those of stairs that stand on another floor. A Down stair
 *  on this floor is its own drawing of the opening. */
export function planVoids(floors: Floor[], floorId: string, openRooms: Point[][] = []): StairOpening[] {
  const own = (floors.find(f => f.id === floorId)?.stairs ?? []).map(stairOutline);
  return slabOpenings(floors, floorId, openRooms)
    .filter(opening => opening.floorId !== floorId && !own.some(outline => sameOutline(outline, opening.polygon)));
}

/** Down stairs from floors above that land on this floor, as the Up stairs they are when seen from here.
 *  One that lands where this floor already has a stair of its own is left out. */
export function stairsArrivingFromAbove(floors: Floor[], floorId: string): { stair: Stair; source: Stair; floorId: string }[] {
  const entries = floorElevations(floors);
  const index = entries.findIndex(entry => entry.floor.id === floorId);
  if (index < 0) return [];
  const own = (entries[index].floor.stairs ?? []).map(stairOutline);
  const arriving: { stair: Stair; source: Stair; floorId: string }[] = [];
  for (const { floor } of entries.slice(index + 1)) {
    for (const stair of floor.stairs ?? []) {
      if (stair.direction !== 'down' || floorsJoinedBy(floors, floor.id, stair)[0]?.id !== floorId) continue;
      const outline = stairOutline(stair);
      if (own.some(other => sameOutline(other, outline))) continue;
      arriving.push({ stair: { ...stair, direction: 'up' }, source: stair, floorId: floor.id });
    }
  }
  return arriving;
}
