import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Floor, Wall } from '$lib/models/types';
import { readProject } from '$lib/utils/projectValidation';
import { createDefaultProject } from '$lib/stores/project';
import { FLAT_ROOF_THICKNESS, HALF_HIP_SHARE, MANSARD_BREAK_HEIGHT, MANSARD_MAX_RUN_SHARE, MANSARD_TOP_PITCH, ROOF_SHAPES, SHED_HIGH_SIDE,
  type PlanRect, type RoofShape, type RoofSpec } from '$lib/utils/plotSite';
import { eavesHeight, floorRoof, hasRoofs, ridgeAxis, roofFootprint, roofRise, roofSolid, roofTriangles, type RoofSolid } from '$lib/utils/roofGeometry';

// Issue #176: a project file may give a floor a simple roof, set by a few values. This is the shape of
// each roof as numbers; tests/viewer3d-plot.test.ts covers the meshes made from it.
const plot = () => readProject(JSON.parse(readFileSync('tests/fixtures/plot-two-buildings.openplan.json', 'utf8')));
const floorOf = (id: string) => plot().floors.find(floor => floor.id === id)!;
const wall = (x1: number, y1: number, x2: number, y2: number, extra: Partial<Wall> = {}): Wall =>
  ({ id: `w${x1}-${y1}-${x2}-${y2}`, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 20, height: 250, color: '#444444', ...extra });
const tan = (degrees: number) => Math.tan(degrees * Math.PI / 180);
const spec = (shape: RoofShape, pitch = 30, extra: Partial<RoofSpec> = {}): RoofSpec => ({ shape, pitch, overhang: 0, ridge: null, ...extra });

/** 10 m along x, 6 m along y: the ridge runs along x unless the file says otherwise. */
const WIDE: PlanRect = { minX: 100, minY: 200, maxX: 1100, maxY: 800 };
const L = 1000, S = 600, HALF = 300;

const extent = (solid: RoofSolid) => {
  const of = (axis: 'x' | 'y' | 'z') => solid.points.map(point => point[axis]);
  return { minX: Math.min(...of('x')), minY: Math.min(...of('y')), maxX: Math.max(...of('x')), maxY: Math.max(...of('y')), minZ: Math.min(...of('z')), maxZ: Math.max(...of('z')) };
};
/** Every edge lies between exactly two faces: the solid has no hole and no loose face. */
function looseEdges(solid: RoofSolid) {
  const uses = new Map<string, number>();
  for (const face of solid.faces) for (const [i, a] of face.entries()) {
    const b = face[(i + 1) % face.length], key = a < b ? `${a}-${b}` : `${b}-${a}`;
    uses.set(key, (uses.get(key) ?? 0) + 1);
  }
  return [...uses].filter(([, count]) => count !== 2).map(([key]) => key);
}
/** How far any corner of a face lies from the plane through its first three corners, in cm. */
function unevenness(solid: RoofSolid) {
  let worst = 0;
  for (const face of solid.faces) {
    const [a, b, c] = face.map(index => solid.points[index]);
    const u = [b.x - a.x, b.y - a.y, b.z - a.z], v = [c.x - a.x, c.y - a.y, c.z - a.z];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], size = Math.hypot(...n);
    for (const index of face) {
      const p = solid.points[index];
      worst = Math.max(worst, Math.abs((p.x - a.x) * n[0] + (p.y - a.y) * n[1] + (p.z - a.z) * n[2]) / size);
    }
  }
  return worst;
}
/** The volume enclosed by triangles wound counter-clockwise seen from outside; negative if they face inwards. */
function volume(triangles: number[]) {
  let total = 0;
  for (let i = 0; i < triangles.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = triangles.slice(i, i + 9);
    total += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  }
  return total;
}
/** The triangles whose front does not face away from the middle of the solid. */
function inwardTriangles(triangles: number[]) {
  const count = triangles.length / 3, centre = [0, 1, 2].map(axis => triangles.reduce((sum, value, i) => i % 3 === axis ? sum + value : sum, 0) / count);
  let inward = 0;
  for (let i = 0; i < triangles.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = triangles.slice(i, i + 9);
    const n = [(by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)];
    if (n[0] * (ax - centre[0]) + n[1] * (ay - centre[1]) + n[2] * (az - centre[2]) <= 0) inward++;
  }
  return inward;
}

describe('where a roof stands: the footprint and the eaves', () => {
  it('is the rectangle around the outer faces of the walls, grown by the overhang on every side', () => {
    const house = floorOf('house-eg'); // centre lines 400–1400 by 400–1200, walls 30 thick
    expect(roofFootprint(house.walls)).toEqual({ minX: 385, minY: 385, maxX: 1415, maxY: 1215 });
    expect(roofFootprint(house.walls, 40)).toEqual({ minX: 345, minY: 345, maxX: 1455, maxY: 1255 });
  });

  it('ends at a free wall end, and counts a thin wall as thick as the view draws it', () => {
    const walkway = floorOf('walk-eg'); // two walls 15 thick from x 1400 to 1700, at y 740 and 860
    expect(roofFootprint(walkway.walls)).toEqual({ minX: 1400, minY: 732.5, maxX: 1700, maxY: 867.5 });
    const thin = [wall(0, 0, 400, 0, { thickness: 8 })];
    expect(roofFootprint(thin)).toEqual({ minX: 0, minY: -4, maxX: 400, maxY: 4 });
    expect(roofFootprint(thin, 0, 15)).toEqual({ minX: 0, minY: -7.5, maxX: 400, maxY: 7.5 });
  });

  it('follows slanted and curved walls by their faces', () => {
    // 3-4-5: the faces of a wall 20 thick lie 10 from its centre line, at (−8, 6) and (8, −6) from each end.
    const slanted = roofFootprint([wall(0, 0, 300, 400)])!;
    expect([slanted.minX, slanted.minY, slanted.maxX, slanted.maxY].map(v => Math.round(v * 1e6) / 1e6)).toEqual([-8, -6, 308, 406]);
    // A curve bulging to y = −200 at its control point reaches half as far, plus half the wall.
    const curved = roofFootprint([wall(0, 0, 400, 0, { curvePoint: { x: 200, y: -200 } })])!;
    expect(curved.minY).toBeGreaterThan(-112);
    expect(curved.minY).toBeLessThan(-100);
    expect(curved.maxY).toBeLessThan(11);
    expect([curved.minX, curved.maxX].map(Math.round)).toEqual([-7, 407]); // the ends are cut square to the curve
  });

  it('has no footprint without walls, and passes over a wall too short to be drawn', () => {
    expect(roofFootprint([])).toBeNull();
    expect(roofFootprint([wall(50, 50, 50, 50), wall(0, 0, 0.5, 0)])).toBeNull();
    expect(roofFootprint([wall(50, 50, 50, 50), wall(0, 0, 400, 0)])).toEqual({ minX: 0, minY: -10, maxX: 400, maxY: 10 });
    expect(eavesHeight([])).toBeNull();
    expect(eavesHeight([wall(50, 50, 50, 50, { height: 900 })])).toBeNull();
  });

  it('puts the eaves at the top of the highest wall', () => {
    expect(eavesHeight(floorOf('house-eg').walls)).toBe(250);
    expect(eavesHeight([wall(0, 0, 400, 0, { height: 240 }), wall(400, 0, 400, 300, { height: 240, startHeight: 240, endHeight: 310 }), wall(50, 50, 50, 50, { height: 900 })])).toBe(310);
  });
});

describe('the seven shapes', () => {
  const gableRise = tan(30) * HALF, k = HALF_HIP_SHARE;
  // Mansard at 30°: the steep slopes would need 346 cm to rise 200, so they stop at half the half-span.
  const run = Math.min(MANSARD_BREAK_HEIGHT / tan(30), MANSARD_MAX_RUN_SHARE * HALF), breakHeight = run * tan(30);
  const topRise = tan(Math.min(MANSARD_TOP_PITCH, 30)) * (HALF - run);
  const frustum = breakHeight / 6 * (L * S + (L - 2 * run) * (S - 2 * run) + 4 * (L - run) * (S - run));
  const hipVolume = (rise: number, length: number, span: number) => rise * span * (3 * length - span) / 6;
  const expected: Record<RoofShape, { rise: number; volume: number; faces: number }> = {
    gable: { rise: gableRise, volume: L * S * gableRise / 2, faces: 5 },
    halfHip: { rise: gableRise, volume: L * HALF * gableRise - 2 * k ** 3 * HALF ** 2 * gableRise / 3, faces: 7 },
    hip: { rise: gableRise, volume: hipVolume(gableRise, L, S), faces: 5 },
    shed: { rise: tan(30) * S, volume: L * S * tan(30) * S / 2, faces: 5 },
    flat: { rise: FLAT_ROOF_THICKNESS, volume: L * S * FLAT_ROOF_THICKNESS, faces: 6 },
    pyramid: { rise: gableRise, volume: L * S * gableRise / 3, faces: 5 },
    mansard: { rise: breakHeight + topRise, volume: frustum + hipVolume(topRise, L - 2 * run, S - 2 * run), faces: 9 },
  };

  it.each(ROOF_SHAPES.map(shape => [shape]))('%s: a closed solid on the eaves, as high and as large as its pitch says', shape => {
    const solid = roofSolid(spec(shape), WIDE)!, triangles = roofTriangles(solid);
    expect(looseEdges(solid)).toEqual([]);
    expect(unevenness(solid)).toBeLessThan(1e-9);
    expect(solid.faces).toHaveLength(expected[shape].faces);
    // It covers its footprint exactly and stands on the eaves.
    const box = extent(solid);
    expect([box.minX, box.minY, box.maxX, box.maxY, box.minZ]).toEqual([100, 200, 1100, 800, 0]);
    expect(box.maxZ).toBeCloseTo(expected[shape].rise, 9);
    expect(roofRise(solid)).toBe(box.maxZ);
    // Its triangles all face outwards and enclose the volume the shape has on paper.
    expect(triangles.length % 9).toBe(0);
    expect(inwardTriangles(triangles)).toBe(0);
    expect(volume(triangles)).toBeCloseTo(expected[shape].volume, 3);
    expect(triangles.every(Number.isFinite)).toBe(true);
  });

  it('a ridge roof rises tan(pitch) × half the span across the ridge; a shed over the whole span', () => {
    for (const pitch of [5, 22.5, 35, 45, 60, 80]) {
      expect(roofRise(roofSolid(spec('gable', pitch), WIDE)!)).toBeCloseTo(tan(pitch) * 300, 9);
      expect(roofRise(roofSolid(spec('gable', pitch, { ridge: 'y' }), WIDE)!)).toBeCloseTo(tan(pitch) * 500, 9);
      expect(roofRise(roofSolid(spec('halfHip', pitch), WIDE)!)).toBeCloseTo(tan(pitch) * 300, 9);
      expect(roofRise(roofSolid(spec('hip', pitch), WIDE)!)).toBeCloseTo(tan(pitch) * 300, 9);
      expect(roofRise(roofSolid(spec('pyramid', pitch), WIDE)!)).toBeCloseTo(tan(pitch) * 300, 9);
      expect(roofRise(roofSolid(spec('shed', pitch), WIDE)!)).toBeCloseTo(tan(pitch) * 600, 9);
    }
  });

  it('gable: the ridge runs along `ridge`, from one gable end to the other, over the middle', () => {
    const top = (solid: RoofSolid) => solid.points.filter(point => point.z > 0).map(point => [point.x, point.y]);
    expect(top(roofSolid(spec('gable'), WIDE)!)).toEqual([[1100, 500], [100, 500]]);
    expect(top(roofSolid(spec('gable', 30, { ridge: 'x' }), WIDE)!)).toEqual([[1100, 500], [100, 500]]);
    expect(top(roofSolid(spec('gable', 30, { ridge: 'y' }), WIDE)!)).toEqual([[600, 800], [600, 200]]);
    // Without `ridge`: along the longer side, and along x on a square.
    expect(ridgeAxis(spec('gable'), WIDE)).toBe('x');
    expect(ridgeAxis(spec('gable'), { minX: 0, minY: 0, maxX: 600, maxY: 1000 })).toBe('y');
    expect(ridgeAxis(spec('gable'), { minX: 0, minY: 0, maxX: 700, maxY: 700 })).toBe('x');
    expect(ridgeAxis(spec('shed', 10, { ridge: 'y' }), WIDE)).toBe('y');
  });

  it('hip: the ridge is shorter than the roof by half the span at each end', () => {
    const ridge = roofSolid(spec('hip'), WIDE)!.points.filter(point => point.z > 0);
    expect(ridge.map(point => [point.x, point.y])).toEqual([[800, 500], [400, 500]]);
    // Equal pitch on all four sides: the end slopes rise as steeply as the long ones.
    expect(ridge[0].z / (1100 - 800)).toBeCloseTo(tan(30), 12);
  });

  it('half-hip: the gable ends are cut off over the top third, by a hip at the roof\'s own pitch', () => {
    const solid = roofSolid(spec('halfHip'), WIDE)!, rise = tan(30) * 300;
    const clipped = solid.points.filter(point => point.z > 0 && point.z < rise);
    expect(clipped).toHaveLength(4);
    for (const point of clipped) {
      expect(point.z).toBeCloseTo((1 - HALF_HIP_SHARE) * rise, 9);
      expect([100, 1100]).toContain(point.x); // on the gable ends
      expect(Math.abs(point.y - 500)).toBeCloseTo(HALF_HIP_SHARE * 300, 9);
    }
    // The ridge stops as far from each end as the small hip is high over its run: 100 cm here.
    expect(solid.points.filter(point => point.z === rise).map(point => Math.round(point.x)).sort((a, b) => a - b)).toEqual([200, 1000]);
  });

  it(`shed: the high edge runs along the ridge axis, on the ${SHED_HIGH_SIDE === 'min' ? 'smaller' : 'larger'} coordinate across it`, () => {
    const high = (solid: RoofSolid) => solid.points.filter(point => point.z > 0).map(point => [point.x, point.y]);
    const [y, x] = SHED_HIGH_SIDE === 'min' ? [200, 100] : [800, 1100];
    expect(high(roofSolid(spec('shed', 10), WIDE)!)).toEqual([[100, y], [1100, y]]);
    expect(high(roofSolid(spec('shed', 10, { ridge: 'y' }), WIDE)!)).toEqual([[x, 200], [x, 800]]);
  });

  it('pyramid: one apex over the centre', () => {
    const apex = roofSolid(spec('pyramid'), WIDE)!.points.filter(point => point.z > 0);
    expect(apex).toEqual([{ x: 600, y: 500, z: tan(30) * 300 }]);
  });

  it('mansard: `pitch` is the steep lower slope on all four sides, up to the break; a low hip above', () => {
    const solid = roofSolid(spec('mansard', 70), WIDE)!, steep = MANSARD_BREAK_HEIGHT / tan(70);
    const deck = solid.points.filter(point => Math.abs(point.z - MANSARD_BREAK_HEIGHT) < 1e-9);
    expect(deck).toHaveLength(4);
    const box = extent({ points: deck, faces: [] });
    for (const [found, wanted] of [[box.minX, 100 + steep], [box.maxX, 1100 - steep], [box.minY, 200 + steep], [box.maxY, 800 - steep]]) expect(found).toBeCloseTo(wanted, 9);
    expect(roofRise(solid)).toBeCloseTo(MANSARD_BREAK_HEIGHT + tan(MANSARD_TOP_PITCH) * (300 - steep), 9);
    // A pitch below the top's own keeps the roof convex: the top is then no steeper than the skirt.
    const shallow = roofSolid(spec('mansard', 10), WIDE)!;
    expect(roofRise(shallow)).toBeCloseTo(tan(10) * 300, 9);
    expect(inwardTriangles(roofTriangles(shallow))).toBe(0);
  });

  it('`ridge` turns gable, half-hip and shed only', () => {
    for (const shape of ROOF_SHAPES) {
      const turned = JSON.stringify(roofSolid(spec(shape, 30, { ridge: 'y' }), WIDE)) !== JSON.stringify(roofSolid(spec(shape), WIDE));
      expect([shape, turned]).toEqual([shape, ['gable', 'halfHip', 'shed'].includes(shape)]);
    }
  });
});

describe('degenerate inputs', () => {
  it('a footprint without size has no roof', () => {
    for (const rect of [{ minX: 0, minY: 0, maxX: 0, maxY: 500 }, { minX: 0, minY: 0, maxX: 500, maxY: 0 }, { minX: 500, minY: 0, maxX: 0, maxY: 500 },
      { minX: 0, minY: 0, maxX: NaN, maxY: 500 }, { minX: -Infinity, minY: 0, maxX: 500, maxY: 500 }]) {
      for (const shape of ROOF_SHAPES) expect(roofSolid(spec(shape), rect)).toBeNull();
    }
    expect(roofSolid(spec('gable', NaN), WIDE)).toBeNull();
  });

  it('pitch 0 on any pitched shape is the flat slab', () => {
    const flat = roofSolid(spec('flat', 0), WIDE)!;
    expect(extent(flat)).toEqual({ minX: 100, minY: 200, maxX: 1100, maxY: 800, minZ: 0, maxZ: FLAT_ROOF_THICKNESS });
    for (const shape of ROOF_SHAPES) expect(roofSolid(spec(shape, 0), WIDE)).toEqual(flat);
    // `flat` ignores whatever pitch it is given.
    expect(roofSolid(spec('flat', 45), WIDE)).toEqual(flat);
  });

  it('a pitch so shallow that the roof would rise under a centimetre is the slab too', () => {
    const flat = roofSolid(spec('flat', 0), WIDE)!;
    // 0.05° is under 3 mm over a half-span of 3 m and 5 mm over the shed's whole 6 m; 0.5° is 26 mm.
    for (const shape of ROOF_SHAPES) expect(roofSolid(spec(shape, 0.05), WIDE)).toEqual(flat);
    expect(roofRise(roofSolid(spec('gable', 0.5), WIDE)!)).toBeCloseTo(tan(0.5) * 300, 9);
    expect(roofSolid(spec('gable', 0.5), WIDE)!.faces).toHaveLength(5);
  });

  it('a hip roof on a square plan is a pyramid', () => {
    const square = { minX: 0, minY: 0, maxX: 700, maxY: 700 };
    const hip = roofSolid(spec('hip', 40), square)!, pyramid = roofSolid(spec('pyramid', 40), square)!;
    expect(hip.points.filter(point => point.z > 0)).toEqual([{ x: 350, y: 350, z: tan(40) * 350 }]);
    expect(hip.faces).toHaveLength(5);
    expect(volume(roofTriangles(hip))).toBeCloseTo(volume(roofTriangles(pyramid)), 6);
    expect(looseEdges(hip)).toEqual([]);
  });

  it('stays closed and convex on awkward plans: very short, very small, very steep', () => {
    const plans = [{ minX: 0, minY: 0, maxX: 60, maxY: 900 }, { minX: 0, minY: 0, maxX: 900, maxY: 60 }, { minX: 0, minY: 0, maxX: 1, maxY: 1 }, { minX: -5e5, minY: 5e5, maxX: -5e5 + 800, maxY: 5e5 + 650 }];
    for (const rect of plans) for (const shape of ROOF_SHAPES) for (const pitch of [0.5, 35, 80]) for (const ridge of ['x', 'y', null] as const) {
      const solid = roofSolid(spec(shape, pitch, { ridge }), rect)!, triangles = roofTriangles(solid), label = `${shape} ${pitch}° ridge ${ridge} on ${JSON.stringify(rect)}`;
      expect(looseEdges(solid), label).toEqual([]);
      expect(unevenness(solid), label).toBeLessThan(1e-6);
      expect(inwardTriangles(triangles), label).toBe(0);
      expect(volume(triangles), label).toBeGreaterThan(0);
      expect(extent(solid), label).toMatchObject(rect);
    }
    // A half-hip whose ridge is shorter than its two small hips: they meet in the middle.
    const short = roofSolid(spec('halfHip', 35, { ridge: 'x' }), { minX: 0, minY: 0, maxX: 60, maxY: 900 })!;
    expect(short.points.filter(point => point.z === roofRise(short))).toEqual([{ x: 30, y: 450, z: tan(35) * 450 }]);
  });
});

describe('the roof of a floor', () => {
  it('reads the example: a gable over the house, a flat roof over the garage, a shed over the walkway', () => {
    const house = floorRoof(floorOf('house-eg'))!;
    expect(house.spec).toEqual({ shape: 'gable', pitch: 35, overhang: 40, ridge: 'x' });
    expect(house.rect).toEqual({ minX: 345, minY: 345, maxX: 1455, maxY: 1255 });
    expect(house.eaves).toBe(250);
    expect(roofRise(house.solid)).toBeCloseTo(tan(35) * 455, 9); // ridge 318.6 cm above the eaves, 568.6 above the floor

    const garage = floorRoof(floorOf('garage-eg'))!; // walls 24 thick, overhang 20
    expect(garage.rect).toEqual({ minX: 1668, minY: 468, maxX: 2332, maxY: 1132 });
    expect([garage.eaves, roofRise(garage.solid)]).toEqual([250, FLAT_ROOF_THICKNESS]);

    const walkway = floorRoof(floorOf('walk-eg'))!; // no `ridge`: along the longer side, x
    expect(walkway.rect).toEqual({ minX: 1390, minY: 722.5, maxX: 1710, maxY: 877.5 });
    expect(roofRise(walkway.solid)).toBeCloseTo(tan(10) * 155, 9);
    expect(walkway.solid.points.filter(point => point.z > 0).map(point => point.y)).toEqual([722.5, 722.5].map(y => SHED_HIGH_SIDE === 'min' ? y : 877.5));

    expect(floorRoof(floorOf('plot'))).toBeNull();
    expect(hasRoofs(plot())).toBe(true);
  });

  it('has none without walls, without a readable roof, or in a project that never had one', () => {
    const roofed = (change: (floor: Floor & { roof?: unknown }) => void) => { const floor = floorOf('house-eg'); change(floor); return floorRoof(floor); };
    expect(roofed(() => {})).not.toBeNull();
    expect(roofed(floor => { floor.walls = []; })).toBeNull();
    expect(roofed(floor => { floor.walls = [wall(5, 5, 5, 5)]; })).toBeNull();
    expect(roofed(floor => { floor.roof = { shape: 'dome', pitch: 30 }; })).toBeNull();
    expect(roofed(floor => { delete floor.roof; })).toBeNull();
    expect(hasRoofs(createDefaultProject('Plain'))).toBe(false);
    expect(hasRoofs(null)).toBe(false);
    const p = plot();
    for (const floor of p.floors as (Floor & { roof?: unknown })[]) if (floor.roof) floor.roof = { shape: 'gable' }; // no pitch
    expect(hasRoofs(p)).toBe(false);
  });

  it('grows with the thickness the view gives a thin wall', () => {
    const floor = floorOf('walk-eg');
    for (const item of floor.walls) item.thickness = 6;
    expect(floorRoof(floor)!.rect).toEqual({ minX: 1390, minY: 727, maxX: 1710, maxY: 873 });
    expect(floorRoof(floor, 15)!.rect).toEqual({ minX: 1390, minY: 722.5, maxX: 1710, maxY: 877.5 });
  });
});
