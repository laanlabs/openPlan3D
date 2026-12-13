import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cutArea, cutRegion, stripsArea, verticalEdges } from '$lib/utils/polygonCut';
import { cutSlabGeometry, cutSurfaceGeometry, cutsRoom } from '$lib/utils/viewer3d/cutSlab';

const rect = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const room = rect(0, 0, 500, 400);

describe('cutting openings out of a room outline', () => {
  it('keeps the whole room without cuts, whichever way it winds', () => {
    expect(stripsArea(cutRegion(room, [], []))).toBeCloseTo(200000);
    expect(stripsArea(cutRegion([...room].reverse(), [], []))).toBeCloseTo(200000);
  });

  it('takes a cut inside the room off its area', () => {
    expect(stripsArea(cutRegion(room, [], [rect(20, 50, 120, 350)]))).toBeCloseTo(200000 - 30000);
    expect(cutArea(room, [], [rect(20, 50, 120, 350)])).toBeCloseTo(30000);
  });

  it('counts overlapping cuts once and ignores what lies outside the room', () => {
    expect(cutArea(room, [], [rect(0, 0, 100, 100), rect(50, 0, 150, 100)])).toBeCloseTo(15000);
    expect(cutArea(room, [], [rect(0, 0, 100, 100), rect(0, 0, 100, 100)])).toBeCloseTo(10000);
    expect(cutArea(room, [], [rect(450, 350, 600, 500)])).toBeCloseTo(2500);
    expect(cutArea(room, [], [rect(600, 0, 700, 100)])).toBe(0);
  });

  it('does not count a cut over a hole in the room twice', () => {
    const hole = rect(200, 100, 300, 200);
    expect(stripsArea(cutRegion(room, [hole], []))).toBeCloseTo(190000);
    expect(cutArea(room, [hole], [rect(250, 100, 350, 200)])).toBeCloseTo(5000);
  });

  it('handles a rotated cut and a room that is not convex', () => {
    const diamond = [{ x: 250, y: 100 }, { x: 350, y: 200 }, { x: 250, y: 300 }, { x: 150, y: 200 }];
    expect(cutArea(room, [], [diamond])).toBeCloseTo(20000);
    const lRoom = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 200 }, { x: 200, y: 200 }, { x: 200, y: 400 }, { x: 0, y: 400 }];
    expect(stripsArea(cutRegion(lRoom, [], []))).toBeCloseTo(120000);
    expect(cutArea(lRoom, [], [rect(150, 150, 250, 250)])).toBeCloseTo(7500);
  });

  it('finds the vertical sides of the region, the opening\'s included', () => {
    const edges = verticalEdges(cutRegion(room, [], [rect(100, 100, 200, 200)]));
    const at = (x: number) => edges.filter(e => Math.abs(e.x - x) < 1e-6).map(e => [e.y0, e.y1, e.facing]);
    expect(at(0)).toEqual([[0, 400, -1]]);
    expect(at(500)).toEqual([[0, 400, 1]]);
    expect(at(100)).toEqual([[100, 200, 1]]);
    expect(at(200)).toEqual([[100, 200, -1]]);
  });
});

describe('cut slab geometry', () => {
  const down = (mesh: THREE.Mesh, x: number, z: number) => {
    mesh.updateMatrixWorld();
    return new THREE.Raycaster(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0)).intersectObject(mesh);
  };

  it('picks the openings whose box touches the room', () => {
    expect(cutsRoom(room, [rect(20, 50, 120, 350), rect(600, 0, 700, 100)])).toHaveLength(1);
    expect(cutsRoom(room, [])).toEqual([]);
  });

  it('builds a slab with a hole through it, top at zero and closed sides', () => {
    const geometry = cutSlabGeometry(room, [], [rect(20, 50, 120, 350)], 20)!;
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.toArray()).toEqual([0, -20, 0]);
    expect(geometry.boundingBox!.max.toArray()).toEqual([500, 0, 400]);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    expect(down(mesh, 70, 200)).toHaveLength(0);
    expect(down(mesh, 300, 200)[0].point.y).toBeCloseTo(0);
    // Looking sideways from inside the hole, every direction meets the slab's cut face.
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const hits = new THREE.Raycaster(new THREE.Vector3(70, -10, 200), new THREE.Vector3(dx, 0, dz)).intersectObject(mesh);
      expect(hits.length).toBeGreaterThan(0);
      expect(hits[0].distance).toBeCloseTo(dx ? 50 : 150);
    }
    expect(cutSlabGeometry(room, [], [rect(-10, -10, 600, 500)], 20)).toBeNull();
  });

  it('lays a cut floor face out like a shape geometry of the room', () => {
    const geometry = cutSurfaceGeometry(room, [], [rect(20, 50, 120, 350)]);
    const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
    for (let i = 0; i < position.count; i++) {
      expect(position.getZ(i)).toBe(0);
      expect(position.getY(i)).toBeLessThanOrEqual(0);
      expect([uv.getX(i), uv.getY(i)]).toEqual([position.getX(i), position.getY(i)]);
    }
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    mesh.rotation.x = -Math.PI / 2;
    expect(down(mesh, 70, 200)).toHaveLength(0);
    expect(down(mesh, 300, 200)).toHaveLength(1);
  });
});
