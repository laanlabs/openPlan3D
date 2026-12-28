// Room floors, slabs and ceilings with the openings stairs cut in them. Only a room a stair opening touches
// is built here; every other room keeps the geometry it always had.
import * as THREE from 'three';
import type { Point } from '$lib/models/types';
import { cutRegion, verticalEdges, type Trapezoid } from '$lib/utils/polygonCut';

const box = (points: Point[]) => ({ minX: Math.min(...points.map(p => p.x)), maxX: Math.max(...points.map(p => p.x)),
  minY: Math.min(...points.map(p => p.y)), maxY: Math.max(...points.map(p => p.y)) });

/** The openings that can touch this room, by bounding box. */
export function cutsRoom(polygon: Point[], openings: Point[][]): Point[][] {
  if (!openings.length || polygon.length < 3) return [];
  const room = box(polygon);
  return openings.filter(opening => {
    const o = box(opening);
    return o.minX < room.maxX && o.maxX > room.minX && o.minY < room.maxY && o.maxY > room.minY;
  });
}

type V = [number, number, number];
/** Triangles from quads, each wound so its normal agrees with `facing`. */
function mesh(quads: { corners: [V, V, V, V]; facing: V; uv?: (v: V) => [number, number] }[]): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], uv: number[] = [];
  for (const { corners: [a, b, c, d], facing, uv: uvOf } of quads) {
    for (const [p, q, r] of [[a, b, c], [a, c, d]]) {
      const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const front = n[0] * facing[0] + n[1] * facing[1] + n[2] * facing[2] >= 0;
      for (const corner of front ? [p, q, r] : [p, r, q]) {
        position.push(...corner); normal.push(...facing);
        uv.push(...(uvOf ? uvOf(corner) : [0, 0]));
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geometry;
}

/** A flat face of the room less the openings, laid out like `ShapeGeometry` of the room's shape with plan y
 *  negated: it lies in the xy plane facing +z, and its UVs are its positions. Used for the floor finish and
 *  the ceiling, which the caller rotates onto the floor plane. */
export function cutSurfaceGeometry(polygon: Point[], holes: Point[][], cuts: Point[][]): THREE.BufferGeometry {
  return mesh(cutRegion(polygon, holes, cuts).map(s => ({
    corners: [[s.x0, -s.low0, 0], [s.x1, -s.low1, 0], [s.x1, -s.high1, 0], [s.x0, -s.high0, 0]],
    facing: [0, 0, 1], uv: (v: V) => [v[0], v[1]] as [number, number],
  })));
}

/** The room's slab less the openings, placed like `createRoomSlabGeometry`: its top at y = 0, `thickness`
 *  downwards, plan y along world z. The openings' sides are closed, so the slab's thickness shows in them. */
export function cutSlabGeometry(polygon: Point[], holes: Point[][], cuts: Point[][], thickness = 5): THREE.BufferGeometry | null {
  if (!Number.isFinite(thickness) || thickness <= 0) return null;
  const strips: Trapezoid[] = cutRegion(polygon, holes, cuts);
  if (!strips.length) return null;
  const t = -thickness;
  const quads: Parameters<typeof mesh>[0] = [];
  for (const s of strips) {
    quads.push({ corners: [[s.x0, 0, s.low0], [s.x1, 0, s.low1], [s.x1, 0, s.high1], [s.x0, 0, s.high0]], facing: [0, 1, 0] });
    quads.push({ corners: [[s.x0, t, s.low0], [s.x1, t, s.low1], [s.x1, t, s.high1], [s.x0, t, s.high0]], facing: [0, -1, 0] });
    // The strip's lower and upper edges are always on the region's boundary.
    for (const [y0, y1, sign] of [[s.low0, s.low1, -1], [s.high0, s.high1, 1]] as const) {
      const length = Math.hypot(s.x1 - s.x0, y1 - y0);
      quads.push({ corners: [[s.x0, 0, y0], [s.x1, 0, y1], [s.x1, t, y1], [s.x0, t, y0]],
        facing: [-(y1 - y0) / length * sign, 0, (s.x1 - s.x0) / length * sign] });
    }
  }
  for (const edge of verticalEdges(strips)) {
    quads.push({ corners: [[edge.x, 0, edge.y0], [edge.x, 0, edge.y1], [edge.x, t, edge.y1], [edge.x, t, edge.y0]], facing: [edge.facing, 0, 0] });
  }
  return mesh(quads);
}

/** Lifts a flat face laid out as above (`ShapeGeometry` of the room, or `cutSurfaceGeometry`) onto a sloped
 *  plane: each vertex gets as z the plane's height over its plan point. The caller's quarter turn onto the
 *  floor plane then makes that z the height, so the mesh stays at y = 0. Used for a sloped ceiling. */
export function slopeSurfaceGeometry(geometry: THREE.BufferGeometry, heightAt: (x: number, y: number) => number): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setZ(i, heightAt(position.getX(i), -position.getY(i)));
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.boundingBox = null;
  geometry.boundingSphere = null;
  return geometry;
}
