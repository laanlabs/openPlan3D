import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Stair } from '$lib/models/types';
import { DEFAULT_WINDERS, winderLayout, winderRunLength, winderSetting, winderSteps } from '$lib/utils/stairWinder';
import { stairContainsLocalPoint, stairFlights, stairHasHandedness, stairLocalBounds, stairPlanRegions } from '$lib/utils/stairPlanGeometry';
import { stairOutline } from '$lib/utils/stairOpenings';
import { readProject } from '$lib/utils/projectValidation';
import { PROPERTY_RULES } from '$lib/utils/pasteProperties';
import { applyNativeEdits, nativeToWeb, webToNative } from '$lib/utils/projectPackageBridge';
import { buildStairs } from '$lib/utils/viewer3d/sceneStairs';
import { drawStair } from '$lib/utils/canvasRenderer';
import { canvasSymbolSvg } from '$lib/utils/canvasSymbolSvg';
import { createDefaultFloor } from '$lib/stores/project';
import { roomProject } from './fixtures/project';

// Issue #183: a quarter-turn stair with winders, the fifth stair type.
const stair = (extra: Partial<Stair> = {}): Stair =>
  ({ id: 's', position: { x: 0, y: 0 }, rotation: 0, width: 100, depth: 300, riserCount: 14, direction: 'up', stairType: 'winder', ...extra });
const area = (polygon: { x: number; y: number }[]) => Math.abs(polygon.reduce((sum, p, i) => {
  const q = polygon[(i + 1) % polygon.length];
  return sum + p.x * q.y - q.x * p.y;
}, 0)) / 2;

describe('winder count and how the risers are shared out', () => {
  it('is 3 when unset and stays within 2 to 6', () => {
    expect(DEFAULT_WINDERS).toBe(3);
    expect(winderSetting({})).toBe(3);
    expect([1, 2, 4, 6, 9, 2.6, NaN].map(winders => winderSetting({ winders }))).toEqual([2, 2, 4, 6, 6, 3, 3]);
  });

  it('gives the winders their steps and shares the rest between the two runs', () => {
    expect(winderSteps({ riserCount: 14 })).toEqual({ first: 6, winders: 3, second: 5 });
    expect(winderSteps({ riserCount: 16, winders: 6 })).toEqual({ first: 5, winders: 6, second: 5 });
    expect(winderSteps({ riserCount: 15, winders: 2 })).toEqual({ first: 7, winders: 2, second: 6 });
  });

  it('keeps a step for each run on a stair with few risers, and never loses a riser', () => {
    expect(winderSteps({ riserCount: 5, winders: 6 })).toEqual({ first: 1, winders: 3, second: 1 });
    expect(winderSteps({ riserCount: 3 })).toEqual({ first: 1, winders: 1, second: 1 });
    for (let riserCount = 1; riserCount <= 30; riserCount++) for (const winders of [undefined, 2, 4, 6]) {
      const steps = winderSteps({ riserCount, winders });
      expect(steps.first + steps.winders + steps.second).toBe(riserCount);
      expect(Math.min(steps.first, steps.second)).toBeGreaterThanOrEqual(0);
      expect(steps.winders).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('winder layout on the plan', () => {
  it('is a run, a corner square and a second run at a right angle', () => {
    const layout = winderLayout(stair());
    expect(winderRunLength(stair())).toBe(100);
    expect(layout.regions).toEqual([{ x: -50, y: 50, width: 100, height: 100 }, { x: -50, y: -50, width: 100, height: 100 }, { x: 50, y: -50, width: 100, height: 100 }]);
    expect(area(layout.outline)).toBe(30000);
    expect(layout.runs).toEqual([
      { start: { x: 0, y: 150 }, dir: { x: 0, y: -1 }, width: 100, length: 100, risers: 6, firstRiser: 0 },
      { start: { x: 50, y: 0 }, dir: { x: 1, y: 0 }, width: 100, length: 100, risers: 5, firstRiser: 9 }]);
    expect(stairLocalBounds(stair())).toEqual({ minX: -50, minY: -50, maxX: 150, maxY: 150 });
    expect(stairContainsLocalPoint(stair(), 100, 0)).toBe(true);
    expect(stairContainsLocalPoint(stair(), 100, 100)).toBe(false); // inside the turn
  });

  it.each([2, 3, 4, 5, 6])('fills the corner with %i winders that narrow to a short tread at the post', winders => {
    const layout = winderLayout(stair({ winders, riserCount: 16 }));
    expect(layout.winders).toHaveLength(winders);
    expect(layout.lines).toHaveLength(winders + 1);
    const post = layout.post;
    expect(post).toEqual({ x: 35, y: 35, width: 15, height: 15 });
    // Together the winders are the corner square less the post, without overlap.
    expect(layout.winders.reduce((sum, w) => sum + area(w.polygon), 0)).toBeCloseTo(100 * 100 - 15 * 15, 6);
    layout.winders.forEach((winder, i) => {
      expect(winder.atRiser).toBe(layout.runs[0].risers + i);
      for (const p of winder.polygon) {
        expect(Math.abs(p.x)).toBeLessThanOrEqual(50 + 1e-9);
        expect(Math.abs(p.y)).toBeLessThanOrEqual(50 + 1e-9);
      }
      // The narrow end runs along the post: 30 cm of post sides shared by the winders, never a point.
      const [a, b] = [layout.lines[i][0], layout.lines[i + 1][0]];
      expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y)).toBeCloseTo(30 / winders, 6);
      // The wide end is wider.
      const [c, d] = [layout.lines[i][1], layout.lines[i + 1][1]];
      expect(Math.abs(c.x - d.x) + Math.abs(c.y - d.y)).toBeGreaterThan(30 / winders);
    });
    // The first and last lines part the winders from the runs.
    expect(layout.lines[0]).toEqual([{ x: 35, y: 50 }, { x: -50, y: 50 }]);
    expect(layout.lines[winders][0]).toEqual({ x: 50, y: 35 });
    expect(layout.lines[winders][1].x).toBeCloseTo(50);
    expect(layout.lines[winders][1].y).toBe(-50);
  });

  it('keeps short runs on a stair that is barely deeper than wide', () => {
    expect(winderRunLength(stair({ depth: 100 }))).toBe(10);
    expect(winderLayout(stair({ depth: 50 })).runs.every(run => run.length === 10)).toBe(true);
  });

  it('mirrors left to right when flipped', () => {
    expect(stairHasHandedness(stair())).toBe(true);
    expect(stairPlanRegions(stair({ flipped: true }))[2]).toEqual({ x: -150, y: -50, width: 100, height: 100 });
    expect(stairFlights(stair({ flipped: true })).runs[1]).toMatchObject({ start: { x: -50, y: 0 }, dir: { x: -1, y: 0 } });
    expect(stairFlights(stair()).landings).toEqual([]);
    const xs = (s: Stair) => stairOutline(s).map(p => p.x);
    expect([Math.min(...xs(stair())), Math.max(...xs(stair()))]).toEqual([-50, 150]);
    expect([Math.min(...xs(stair({ flipped: true }))), Math.max(...xs(stair({ flipped: true })))]).toEqual([-150, 50]);
  });
});

describe('winder stair in 3D', () => {
  function build(extra: Partial<Stair> = {}) {
    const floors = [0, 280].map((elevation, level) => Object.assign(createDefaultFloor(level), { elevation }));
    floors[0].stairs = [stair(extra)];
    const group = new THREE.Group();
    buildStairs(floors, floors[0], group);
    const meshes: THREE.Mesh[] = [];
    group.updateMatrixWorld(true);
    group.traverse(o => { if (o instanceof THREE.Mesh) meshes.push(o); });
    return { group, meshes };
  }
  const box = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object);

  it('climbs the whole rise in equal steps: run, winders, run, with a post in the corner', () => {
    const { group, meshes } = build();
    expect(meshes).toHaveLength(2 * 6 + 2 * 3 + 1 + 2 * 5); // tread and riser per step, and the post
    expect(box(group).min.y).toBeCloseTo(0);
    expect(box(group).max.y).toBeCloseTo(280);
    // Each of the 14 steps has a tread whose top is one riser above the last.
    const tops = meshes.map(mesh => box(mesh)).filter(b => Math.abs(b.max.y - b.min.y - 3) < 1e-6).map(b => b.max.y).sort((a, b) => a - b);
    expect(tops).toHaveLength(14);
    tops.forEach((top, i) => expect(top).toBeCloseTo((i + 1) * 20, 6));
  });

  it('stays on its plan footprint, flipped or not', () => {
    for (const flipped of [false, true]) {
      const { meshes } = build({ flipped, winders: 5, riserCount: 16 });
      const regions = stairPlanRegions(stair({ flipped }));
      for (const mesh of meshes) {
        const position = mesh.geometry.getAttribute('position');
        for (let i = 0; i < position.count; i++) {
          const v = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
          expect(regions.some(r => v.x >= r.x - 1.5 && v.x <= r.x + r.width + 1.5 && v.z >= r.y - 1.5 && v.z <= r.y + r.height + 1.5),
            `${flipped ? 'flipped ' : ''}vertex ${v.x.toFixed(1)}, ${v.z.toFixed(1)}`).toBe(true);
        }
      }
      // The winders turn towards the second run: their treads rise while moving to that side.
      const winders = meshes.filter(mesh => mesh.geometry.type === 'ExtrudeGeometry').map(mesh => box(mesh)).sort((a, b) => a.max.y - b.max.y);
      expect(winders).toHaveLength(5);
      const centreX = (b: THREE.Box3) => (b.min.x + b.max.x) / 2;
      expect(Math.sign(centreX(winders[4]) - centreX(winders[0]))).toBe(flipped ? -1 : 1);
    }
  });
});

describe('winder stair on the plan symbol', () => {
  const svg = (extra: Partial<Stair> = {}) => canvasSymbolSvg(ctx => drawStair({ ctx, width: 0, height: 0, zoom: 1, camX: 0, camY: 0 }, stair({ position: { x: 100, y: 200 }, ...extra }), false));

  it('draws the treads, the winder lines, the post, a walking line with a quarter circle, and a caption', () => {
    const drawn = svg();
    expect(drawn).not.toMatch(/NaN|Infinity/);
    // Outline twice (fill, stroke), 5 + 4 run treads, 4 winder lines, the walking line and its arrow head.
    expect((drawn.match(/<path/g) ?? []).length).toBe(2 + 9 + 4 + 2);
    expect(drawn).toContain('<rect x="35" y="35" width="15" height="15"');
    expect(drawn).toMatch(/A 50 50 0 0 1 /);
    expect(drawn).toContain('>UP (winder)</text>');
    expect(svg({ direction: 'down' })).toContain('>DN (winder)</text>');
    expect(svg({ direction: 'down' })).not.toEqual(drawn.replace('UP', 'DN'));
  });

  it('draws more lines for more winders, and mirrors a flipped stair', () => {
    expect((svg({ winders: 6, riserCount: 17 }).match(/<path/g) ?? []).length).toBe(2 + (5 + 4) + 7 + 2);
    expect(svg({ flipped: true })).toMatch(/A 50 50 0 0 0 /);
    expect(svg({ flipped: true })).toContain('<rect x="-50" y="35" width="15" height="15"');
  });
});

describe('winder fields in a project file', () => {
  const project = (extra: object) => {
    const p: any = roomProject();
    p.floors[0].stairs = [{ ...stair({ position: { x: 50, y: 75 } }), ...extra }];
    return p;
  };

  it('accepts the type, and winders from 2 to 6 or unset', () => {
    expect(readProject(project({})).floors[0].stairs![0]).toMatchObject({ stairType: 'winder' });
    expect(readProject(project({})).floors[0].stairs![0]).not.toHaveProperty('winders');
    for (const winders of [2, 3, 6]) expect(readProject(project({ winders })).floors[0].stairs![0].winders).toBe(winders);
    // Another type keeps the number it was given.
    expect(readProject(project({ stairType: 'straight', winders: 4 })).floors[0].stairs![0].winders).toBe(4);
  });

  it.each([1, 7, 2.5, '3', null])('rejects winders = %s', winders => {
    expect(() => readProject(project({ winders }))).toThrow('stairs[0].winders');
  });

  it('is copied by Paste Properties and survives a trip through the iPhone app', () => {
    expect(PROPERTY_RULES.stair.copied).toContain('winders');
    const source = project({ winders: 5, flipped: true });
    const { plan, mapping } = webToNative(source, undefined);
    expect(JSON.stringify(plan)).not.toContain('winder');
    const before = nativeToWeb(plan, mapping, source.name);
    const edited = structuredClone(plan);
    edited.walls[0].thickness = 0.3;
    const merged = applyNativeEdits(source, before, nativeToWeb(edited, mapping, source.name));
    expect(merged.floors[0].stairs).toEqual(source.floors[0].stairs);
  });
});
