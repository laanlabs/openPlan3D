import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Floor, Project, Stair } from '$lib/models/types';
import { readProject } from '$lib/utils/projectValidation';
import { stairFloors } from '$lib/utils/stairFloors';
import { floorsJoinedBy, openingOutlines, planVoids, slabOpenings, slabRooms, stairCuts, stairsArrivingFromAbove } from '$lib/utils/stairOpenings';
import { stairReachesFloor, stairRises } from '$lib/utils/stairLevels';
import { stairwellView } from '$lib/utils/stairwell';
import { sceneSignature } from '$lib/utils/sceneSignature';

// Issue #183 on a plot with several buildings (#176): a stair belongs to the building its floor is in.
const stair = (extra: Partial<Stair> = {}): Stair =>
  ({ id: 'garage-stair', position: { x: 1800, y: 800 }, rotation: 0, width: 100, depth: 300, riserCount: 16, direction: 'up', stairType: 'straight', ...extra });

/** The plot example with a stair in the garage. `garageUpper` adds a floor over the garage; the house always
 *  gets an upper floor, at the same height, whose slab reaches over the garage. */
function plot(garageUpper = true, garageStair = stair()): Project {
  const plan = JSON.parse(readFileSync('tests/fixtures/plot-two-buildings.openplan.json', 'utf8'));
  const copy = (id: string) => ({ ...structuredClone(plan.floors.find((f: Floor) => f.id === id)), rooms: [], doors: [], windows: [], furniture: [], stairs: [] });
  plan.floors.find((f: Floor) => f.id === 'garage-eg').stairs = [garageStair];
  const houseUpper = { ...copy('house-eg'), id: 'house-og', name: 'First Floor', level: 1, elevation: 250 };
  houseUpper.walls = [[400, 400], [2400, 400], [2400, 1200], [400, 1200]].map(([x, y], i, all) => ({ id: `ho-${i}`, start: { x, y },
    end: { x: all[(i + 1) % 4][0], y: all[(i + 1) % 4][1] }, thickness: 20, height: 250, color: '#94a3b8' }));
  plan.floors.push(houseUpper);
  if (garageUpper) plan.floors.push({ ...copy('garage-eg'), id: 'garage-og', name: 'Loft', level: 1, elevation: 250, stairs: [],
    walls: copy('garage-eg').walls.map((w: { id: string }) => ({ ...w, id: `go-${w.id}` })) });
  return readProject(plan);
}
const footprint = [{ x: 1750, y: 650 }, { x: 1850, y: 650 }, { x: 1850, y: 950 }, { x: 1750, y: 950 }];

describe('the floors a stair can reach', () => {
  it('are those of its own building', () => {
    const project = plot();
    expect(stairFloors(project, 'garage-eg').map(f => f.id)).toEqual(['garage-eg', 'garage-og']);
    expect(stairFloors(project, 'house-og').map(f => f.id)).toEqual(['house-eg', 'house-og']);
    expect(stairFloors(project, 'plot').map(f => f.id)).toEqual(['plot']);
  });

  it('are all floors in a project without buildings, as before', () => {
    const project = plot();
    delete (project as any).buildings;
    expect(stairFloors(project, 'garage-eg')).toBe(project.floors);
    expect(stairFloors(project, undefined)).toBe(project.floors);
    expect(stairFloors(null, 'x')).toEqual([]);
  });
});

describe('a garage stair on a plot', () => {
  it('opens the garage\'s upper floor and leaves the house\'s floor on the same level whole', () => {
    const project = plot(), garage = stairFloors(project, 'garage-og'), house = stairFloors(project, 'house-og');
    expect(openingOutlines(garage, 'garage-og')).toEqual([footprint]);
    expect(planVoids(garage, 'garage-og', slabRooms(project.floors.find(f => f.id === 'garage-og')!)).map(v => v.stair.id)).toEqual(['garage-stair']);
    expect(stairCuts(stairFloors(project, 'garage-eg'), 'garage-eg')).toEqual({ floor: [], ceiling: [footprint] });
    expect(openingOutlines(house, 'house-og')).toEqual([]);
    expect(planVoids(house, 'house-og', slabRooms(project.floors.find(f => f.id === 'house-og')!))).toEqual([]);
    expect(stairCuts(house, 'house-eg')).toEqual({ floor: [], ceiling: [] });
    expect(stairwellView(house, 'house-og')).toBeNull();
    expect(stairwellView(garage, 'garage-og')!.stairs.map(s => s.id)).toEqual(['garage-stair']);
    // Unscoped, the stair would also have cut the house's floor at that height: the fault this guards against.
    expect(slabOpenings(project.floors, 'house-og')).toHaveLength(1);
  });

  it('rises to its own building\'s next floor, not to another building\'s', () => {
    const project = plot(), garage = stairFloors(project, 'garage-eg');
    expect(stairRises(garage, 'garage-eg').up).toBe(250);
    expect(floorsJoinedBy(garage, 'garage-eg', stair()).map(f => f.id)).toEqual(['garage-eg', 'garage-og']);
    // A garage without an upper floor: nothing above, whatever the house has.
    const single = plot(false), alone = stairFloors(single, 'garage-eg');
    expect(stairReachesFloor(alone, 'garage-eg', 'up')).toBe(false);
    expect(stairRises(alone, 'garage-eg').up).toBe(260);
    expect(floorsJoinedBy(alone, 'garage-eg', stair())).toEqual([]);
    expect(slabOpenings(stairFloors(single, 'house-og'), 'house-og')).toEqual([]);
  });

  it('a Down stair lands in its own building only', () => {
    const project = plot();
    project.floors.find(f => f.id === 'house-og')!.stairs = [stair({ id: 'house-down', direction: 'down' })];
    expect(stairsArrivingFromAbove(stairFloors(project, 'house-eg'), 'house-eg').map(a => a.stair.id)).toEqual(['house-down']);
    expect(stairsArrivingFromAbove(stairFloors(project, 'garage-eg'), 'garage-eg')).toEqual([]);
  });

  it('rebuilds the 3D view of its own building\'s floors only', () => {
    const sign = (project: Project, id: string) => sceneSignature(project, project.floors.find(f => f.id === id)!, false, 'metric');
    const before = plot(), after = plot(true, stair({ riserCount: 17 }));
    expect(sign(after, 'garage-og')).not.toBe(sign(before, 'garage-og'));
    expect(sign(after, 'house-og')).toBe(sign(before, 'house-og'));
    expect(sign(after, 'house-eg')).toBe(sign(before, 'house-eg'));
  });
});
