import type { Point } from '$lib/models/types';

/** A strip of the cut region between two x positions: its lower and upper edges are straight, so the four
 *  y values (at `x0` and at `x1`) describe it fully. */
export interface Trapezoid { x0: number; x1: number; low0: number; low1: number; high0: number; high1: number }

interface Edge { ax: number; ay: number; bx: number; by: number; group: number }
const EPS = 1e-7;
const yAt = (e: Edge, x: number) => e.ay + (e.by - e.ay) * ((x - e.ax) / (e.bx - e.ax));

/** `outer` less its `holes`, less every polygon in `cuts`, as vertical strips. The cuts may overlap each
 *  other, leave the outline or touch it: nothing is assumed about them. Rings may wind either way. */
export function cutRegion(outer: Point[], holes: Point[][], cuts: Point[][]): Trapezoid[] {
  const edges: Edge[] = [];
  const add = (ring: Point[], group: number) => {
    if (ring.length < 3) return;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      if (Math.abs(p.x - q.x) < EPS) return; // a vertical edge bounds no strip from below or above
      edges.push(p.x < q.x ? { ax: p.x, ay: p.y, bx: q.x, by: q.y, group } : { ax: q.x, ay: q.y, bx: p.x, by: p.y, group });
    });
  };
  // Group 0 is the room (outline and holes, even-odd); each cut is its own group.
  add(outer, 0);
  for (const hole of holes) add(hole, 0);
  cuts.forEach((cut, i) => add(cut, i + 1));

  const xs: number[] = [];
  for (const ring of [outer, ...holes, ...cuts]) for (const p of ring) xs.push(p.x);
  for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) {
    const a = edges[i], b = edges[j];
    const lo = Math.max(a.ax, b.ax), hi = Math.min(a.bx, b.bx);
    if (hi - lo < EPS) continue;
    const dLo = yAt(a, lo) - yAt(b, lo), dHi = yAt(a, hi) - yAt(b, hi);
    if ((dLo > EPS && dHi < -EPS) || (dLo < -EPS && dHi > EPS)) xs.push(lo + (hi - lo) * (dLo / (dLo - dHi)));
  }
  xs.sort((a, b) => a - b);

  const strips: Trapezoid[] = [];
  const inside = new Set<number>();
  for (let i = 0; i + 1 < xs.length; i++) {
    const x0 = xs[i], x1 = xs[i + 1];
    if (x1 - x0 < EPS) continue;
    const mid = (x0 + x1) / 2;
    const crossing = edges.filter(e => e.ax <= x0 + EPS && e.bx >= x1 - EPS)
      .map(e => ({ e, y: yAt(e, mid) })).sort((a, b) => a.y - b.y);
    inside.clear();
    let open: Edge | null = null;
    for (const { e } of crossing) {
      if (inside.has(e.group)) inside.delete(e.group); else inside.add(e.group);
      const solid = inside.has(0) && inside.size === 1;
      if (solid && !open) open = e;
      else if (!solid && open) {
        const strip = { x0, x1, low0: yAt(open, x0), low1: yAt(open, x1), high0: yAt(e, x0), high1: yAt(e, x1) };
        if (strip.high0 - strip.low0 > EPS || strip.high1 - strip.low1 > EPS) strips.push(strip);
        open = null;
      }
    }
  }
  return strips;
}

export function stripsArea(strips: Trapezoid[]): number {
  return strips.reduce((sum, s) => sum + (s.x1 - s.x0) * ((s.high0 - s.low0) + (s.high1 - s.low1)) / 2, 0);
}

/** The polygons whose bounding box touches the outline's: the only ones that can cut it. */
export function overlapping(outer: Point[], cuts: Point[][]): Point[][] {
  if (!cuts.length || outer.length < 3) return [];
  const box = (points: Point[]) => points.reduce((b, p) => ({ minX: Math.min(b.minX, p.x), maxX: Math.max(b.maxX, p.x), minY: Math.min(b.minY, p.y), maxY: Math.max(b.maxY, p.y) }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
  const room = box(outer);
  return cuts.filter(cut => { const c = box(cut); return c.minX < room.maxX && c.maxX > room.minX && c.minY < room.maxY && c.maxY > room.minY; });
}

/** The part of `outer` less `holes` that lies under any of `cuts`, in the polygons' own square units. */
export function cutArea(outer: Point[], holes: Point[][], cuts: Point[][]): number {
  const near = overlapping(outer, cuts);
  if (!near.length) return 0;
  return Math.max(0, stripsArea(cutRegion(outer, holes, [])) - stripsArea(cutRegion(outer, holes, near)));
}

/** The vertical edges of the region: where a strip has no neighbour across one of its sides. `facing` is +1
 *  when the region lies to the left (the edge looks towards +x), -1 when it lies to the right. */
export function verticalEdges(strips: Trapezoid[]): { x: number; y0: number; y1: number; facing: 1 | -1 }[] {
  const left = new Map<number, [number, number][]>(), right = new Map<number, [number, number][]>();
  const keyOf = (x: number) => Math.round(x / EPS / 10);
  const xOf = new Map<number, number>();
  const push = (map: Map<number, [number, number][]>, x: number, span: [number, number]) => {
    const key = keyOf(x);
    xOf.set(key, x);
    if (span[1] - span[0] > EPS) map.set(key, [...(map.get(key) ?? []), span]);
  };
  for (const s of strips) { push(left, s.x1, [s.low1, s.high1]); push(right, s.x0, [s.low0, s.high0]); }
  const less = (spans: [number, number][], others: [number, number][]) => {
    let rest = spans;
    for (const [a, b] of others) rest = rest.flatMap(([lo, hi]): [number, number][] =>
      b <= lo + EPS || a >= hi - EPS ? [[lo, hi]] : [[lo, Math.min(hi, a)], [Math.max(lo, b), hi]]);
    return rest.filter(([lo, hi]) => hi - lo > EPS);
  };
  const result: { x: number; y0: number; y1: number; facing: 1 | -1 }[] = [];
  for (const [key, x] of xOf) {
    const l = left.get(key) ?? [], r = right.get(key) ?? [];
    for (const [y0, y1] of less(l, r)) result.push({ x, y0, y1, facing: 1 });
    for (const [y0, y1] of less(r, l)) result.push({ x, y0, y1, facing: -1 });
  }
  return result;
}
