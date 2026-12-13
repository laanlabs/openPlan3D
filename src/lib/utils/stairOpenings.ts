import type { Floor, Point, Stair } from '$lib/models/types';
import { floorElevations } from './floors';
import { stairIsFlipped } from './stairPlanGeometry';
import { stairRises, stairSpan } from './stairLevels';
import { winderLayout } from './stairWinder';
import { cutArea, cutRegion, overlapping, stripsArea } from './polygonCut';
import { resolveRoomGeometry } from './roomDetection';
import { roomHoles } from './roomNesting';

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

/** No step is this tall. A stair whose risers would be taller is a short run (a porch, a split level) whose
 *  automatic height happens to span the storey: it is not the way up, and opens no floor. In cm. */
export const MAX_REAL_RISER = 30;

/** The stair's riser height, in cm: its rise over its riser count. */
export function stairRiserHeight(floors: Floor[], floorId: string, stair: Stair): number {
  return stairSpan(stair, stairRises(floors, floorId)).rise / Math.max(1, stair.riserCount);
}

/** What the stair does to the floors it passes, and when nothing, why:
 *  - `cut`: it opens every floor it joins but the lowest;
 *  - `closed`: its opening is switched off;
 *  - `unreached`: it joins no other floor (none there, or its own height stops short);
 *  - `steep`: it would reach, but with risers no real stair has. */
export type StairOpeningState = 'cut' | 'closed' | 'unreached' | 'steep';
export function stairOpeningState(floors: Floor[], floorId: string, stair: Stair): StairOpeningState {
  if (!stairCutsOpening(stair)) return 'closed';
  if (!floorsJoinedBy(floors, floorId, stair).length) return 'unreached';
  return stairRiserHeight(floors, floorId, stair) > MAX_REAL_RISER + 1e-6 ? 'steep' : 'cut';
}
/** The floors the stair really connects: those it joins, unless its steps would be impossibly tall. */
function floorsConnectedBy(floors: Floor[], floorId: string, stair: Stair): Floor[] {
  const joined = floorsJoinedBy(floors, floorId, stair);
  return joined.length && stairRiserHeight(floors, floorId, stair) > MAX_REAL_RISER + 1e-6 ? [] : joined;
}

const outlineArea = (polygon: Point[]) => stripsArea(cutRegion(polygon, [], []));
/** Whether two footprints are plainly one stair: more than half of the smaller lies under the other. An Up
 *  stair and the Down stair drawn for it on the floor above seldom line up to the centimetre. */
export function sameFootprint(a: Point[], b: Point[]): boolean {
  if (!overlapping(a, [b]).length) return false;
  const shared = cutArea(a, [], [b]);
  return shared > 0.5 * Math.min(outlineArea(a), outlineArea(b));
}

/** The openings stairs cut in one floor's slab: an Up stair from a floor below that reaches this floor or
 *  passes it, and a Down stair that starts on this floor or above and reaches a floor below. Stairs on top
 *  of each other share one opening: where two footprints are one stair (see `sameFootprint`), the stair
 *  that stands on this floor gives the outline, since that is the one drawn here. This is geometry only:
 *  an opening over a room that has no floor (**Open to floor below**), or over no room at all, cuts
 *  nothing, because there is nothing there to cut (see `openingsOverFloor`). */
export function slabOpenings(floors: Floor[], floorId: string): StairOpening[] {
  const openings: StairOpening[] = [];
  for (const { floor } of floorElevations(floors)) {
    for (const stair of floor.stairs ?? []) {
      if (!stairCutsOpening(stair)) continue;
      const joined = floorsConnectedBy(floors, floor.id, stair);
      if (joined.findIndex(f => f.id === floorId) < 1) continue; // not reached, or the floor it stands on
      const opening = { stair, floorId: floor.id, polygon: stairOutline(stair) };
      const twin = openings.findIndex(other => sameFootprint(other.polygon, opening.polygon));
      if (twin < 0) openings.push(opening);
      else if (floor.id === floorId && openings[twin].floorId !== floorId) openings[twin] = opening;
    }
  }
  return openings;
}

/** Outlines of the openings in one floor, for the room areas and the 3D slabs: what lies under one is not floor. */
export function openingOutlines(floors: Floor[] | undefined, floorId: string | undefined): Point[][] {
  return floors && floorId ? slabOpenings(floors, floorId).map(opening => opening.polygon) : [];
}

/** A room that has a floor: its outline, and the rooms that stand inside it. */
export interface SlabRoom { polygon: Point[]; holes: Point[][] }
/** A floor's rooms that have a floor: every room but those open to the floor below. */
export function slabRooms(floor: Pick<Floor, 'walls' | 'rooms'>): SlabRoom[] {
  const geometry = resolveRoomGeometry(floor), holes = roomHoles(geometry.map(item => item.polygon));
  return geometry.map(({ room, polygon }, i) => ({ room, polygon, holes: holes[i] }))
    .filter(({ room, polygon }) => !room.floorOpening && polygon.length >= 3).map(({ polygon, holes }) => ({ polygon, holes }));
}

/** The openings that lie over floor: at least partly over one of `slabRooms`. The one rule for what is
 *  shown as an opening (the plan's void in the editor and every export, the well of the 3D view): a stair
 *  under an open room, or under no room, has no floor over it to open. Areas and 3D slabs need no such
 *  filter: they cut rooms that have a floor, and nothing else. */
export function openingsOverFloor<T extends { polygon: Point[] }>(openings: T[], rooms: SlabRoom[]): T[] {
  return openings.filter(opening => rooms.some(room => cutArea(room.polygon, room.holes, [opening.polygon]) > 1));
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

/** Openings to draw as a void on a floor's plan: those of stairs that stand on another floor, where they
 *  lie over one of `rooms` (the floor's rooms that have a floor, see `slabRooms`). A stair of this floor in the same
 *  place is its own drawing of the opening. */
export function planVoids(floors: Floor[], floorId: string, rooms: SlabRoom[]): StairOpening[] {
  const own = (floors.find(f => f.id === floorId)?.stairs ?? []).map(stairOutline);
  return openingsOverFloor(slabOpenings(floors, floorId), rooms)
    .filter(opening => opening.floorId !== floorId && !own.some(outline => sameFootprint(outline, opening.polygon)));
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
      if (stair.direction !== 'down' || floorsConnectedBy(floors, floor.id, stair)[0]?.id !== floorId) continue;
      const outline = stairOutline(stair);
      if (own.some(other => sameFootprint(other, outline))) continue;
      arriving.push({ stair: { ...stair, direction: 'up' }, source: stair, floorId: floor.id });
    }
  }
  return arriving;
}
