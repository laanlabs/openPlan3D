import type { Point, Wall } from '$lib/models/types';

interface Endpoint {
  point: Point;
  other: Point;
  angle: number;
}

function endpoint(point: Point, other: Point): Endpoint {
  return { point, other, angle: Math.atan2(point.y - other.y, point.x - other.x) };
}

// Extend or trim the two centre lines to their intersection. A midpoint would
// rotate both walls, especially where a short diagonal meets a snapped wall.
function intersection(a: Endpoint, b: Endpoint, distance: number): Point | undefined {
  const ax = Math.cos(a.angle), ay = Math.sin(a.angle);
  const bx = Math.cos(b.angle), by = Math.sin(b.angle);
  const det = ax * by - ay * bx;
  if (Math.abs(det) < 1e-8) return;
  const dx = b.point.x - a.point.x, dy = b.point.y - a.point.y;
  const along = (dx * by - dy * bx) / det;
  if (Math.abs(along) > distance || Math.abs((dx * ay - dy * ax) / det) > distance) return;
  return { x: a.point.x + along * ax, y: a.point.y + along * ay };
}

function bendsDiagonal(ep: Endpoint, target: Point): boolean {
  if (Math.abs(Math.sin(2 * ep.angle)) < 1e-8) return false;
  const dx = target.x - ep.other.x, dy = target.y - ep.other.y;
  if (!dx && !dy) return false;
  return Math.cos(Math.atan2(dy, dx) - ep.angle) < Math.cos(Math.PI / 180);
}

export function mergeEndpoints(walls: Wall[], distance: number, preserveAngles = false): void {
  if (distance <= 0) return;
  const endpoints = walls.flatMap(({ start, end }) => [endpoint(start, end), endpoint(end, start)]);
  const merged = new Set<Endpoint>();
  for (const [i, first] of endpoints.entries()) {
    if (merged.has(first)) continue;
    const cluster = [first];
    for (let j = i + 1; j < endpoints.length; j++) {
      const next = endpoints[j];
      if (!merged.has(next) && Math.hypot(first.point.x - next.point.x, first.point.y - next.point.y) < distance) {
        cluster.push(next);
      }
    }
    if (cluster.length < 2) continue;
    const corner = preserveAngles && cluster.length === 2 && intersection(first, cluster[1], distance);
    const target = corner || {
      x: Math.round(cluster.reduce((sum, ep) => sum + ep.point.x, 0) / cluster.length),
      y: Math.round(cluster.reduce((sum, ep) => sum + ep.point.y, 0) / cluster.length),
    };
    if (preserveAngles && cluster.some(ep => bendsDiagonal(ep, target))) continue;
    for (const ep of cluster) {
      Object.assign(ep.point, target);
      merged.add(ep);
    }
  }
}
