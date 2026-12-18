import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import type { Floor, Project } from '$lib/models/types';
import { readProject } from '$lib/utils/projectValidation';
import { createDefaultProject } from '$lib/stores/project';
import { roofsShown } from '$lib/stores/roofView';
import { floorElevations } from '$lib/utils/floors';
import { STACKED_FLOOR_OPACITY } from '$lib/utils/floorStack';
import { pickedElement } from '$lib/utils/viewerPicking';
import { portableRenderScene } from '$lib/utils/portableRenderScene';
import { disposeModel } from '$lib/utils/furnitureModelResources';
import { sceneSignature } from '$lib/utils/sceneSignature';
import { PLOT_BOUNDARY_COLOR, PLOT_BOUNDARY_HEIGHT, REFERENCE_ROOF_COLOR, ROOF_COLOR, buildPlotBoundary, buildPlotScene, buildRoof } from '$lib/utils/viewer3d/scenePlot';

// Issue #176 in the 3D view of all floors: a roof for every floor the file gives one, and the plot
// boundary on the ground. tests/roof-geometry.test.ts holds the numbers of each roof shape.
const plot = () => readProject(JSON.parse(readFileSync('tests/fixtures/plot-two-buildings.openplan.json', 'utf8')));
const floorOf = (project: Project, id: string) => project.floors.find(floor => floor.id === id)!;
const entriesOf = (project: Project) => floorElevations(project.floors).map(({ floor, elevation }) => ({ floor, yOffset: elevation }));
const tan = (degrees: number) => Math.tan(degrees * Math.PI / 180);
const box = (object: THREE.Object3D) => { object.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(object); return [...b.min.toArray(), ...b.max.toArray()].map(v => Math.round(v * 10) / 10); };
const material = (mesh: THREE.Object3D) => (mesh as THREE.Mesh).material as THREE.MeshStandardMaterial;
const roofs = (root: THREE.Object3D) => root.children.filter(child => child.userData.roofOfFloor !== undefined) as THREE.Mesh[];
const downAt = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x, 5000, z), new THREE.Vector3(0, -1, 0));

afterEach(() => roofsShown.set(true));

describe('a roof in the scene', () => {
  it('sits on the highest wall of its floor, over the footprint, in the roof colour', () => {
    const roof = buildRoof(floorOf(plot(), 'house-eg'), 0, null)!;
    expect(roof.position.toArray()).toEqual([0, 250, 0]);
    // Scene axes are (plan x, height, plan y): eaves at 250, ridge tan 35° × 455 above them.
    expect(box(roof)).toEqual([345, 250, 345, 1455, Math.round((250 + tan(35) * 455) * 10) / 10, 1255]);
    expect(material(roof).color.getHex()).toBe(ROOF_COLOR);
    expect([material(roof).transparent, material(roof).opacity, material(roof).side]).toEqual([false, 1, THREE.FrontSide]);
    expect(roof.castShadow && roof.receiveShadow).toBe(true);
    // A raised floor carries its roof up with it.
    expect(buildRoof(floorOf(plot(), 'house-eg'), 300, null)!.position.y).toBe(550);
  });

  it('is a closed surface lit from outside: flat faces, normals pointing away from the roof', () => {
    const roof = buildRoof(floorOf(plot(), 'house-eg'), 0, null)!, geometry = roof.geometry;
    const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
    expect(geometry.getIndex()).toBeNull();
    expect(position.count).toBe(3 * (2 + 2 + 2 + 1 + 1)); // underside and two slopes as two triangles each, two gable ends
    const centre = new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute).getCenter(new THREE.Vector3());
    for (let i = 0; i < position.count; i++) {
      const out = new THREE.Vector3().fromBufferAttribute(position, i).sub(centre), n = new THREE.Vector3().fromBufferAttribute(normal, i);
      expect(n.length()).toBeCloseTo(1, 5);
      expect(n.dot(out)).toBeGreaterThan(0);
    }
    // Slopes look up, the underside looks straight down, the gable ends are upright.
    const ys = [...new Set(Array.from({ length: normal.count }, (_, i) => Math.round(normal.getY(i) * 1000) / 1000))].sort((a, b) => a - b);
    expect(ys).toEqual([-1, 0, Math.round(Math.cos(35 * Math.PI / 180) * 1000) / 1000]);
  });

  it('over a floor drawn as reference is grey and translucent or solid like that floor, and counts as part of it', () => {
    const garage = floorOf(plot(), 'garage-eg');
    const translucent = buildRoof(garage, 0, 'translucent')!, solid = buildRoof(garage, 0, 'solid')!;
    expect(material(translucent).color.getHex()).toBe(REFERENCE_ROOF_COLOR);
    expect([material(translucent).transparent, material(translucent).opacity, material(translucent).depthWrite]).toEqual([true, STACKED_FLOOR_OPACITY, false]);
    expect([material(solid).transparent, material(solid).opacity, material(solid).depthWrite]).toEqual([false, 1, true]);
    expect([translucent.userData.stackedFloor, solid.userData.stackedFloor]).toEqual([true, true]);
    expect(buildRoof(garage, 0, null)!.userData.stackedFloor).toBeUndefined();
    expect(box(solid)).toEqual([1668, 250, 468, 2332, 270, 1132]); // a slab 20 cm thick on walls 250 high
  });

  it('is not built for a floor without a roof the file can be read for', () => {
    const project = plot();
    expect(buildRoof(floorOf(project, 'plot'), 0, null)).toBeNull();
    const house = floorOf(project, 'house-eg') as Floor & { roof?: unknown };
    house.roof = { shape: 'gable', pitch: 95 };
    expect(buildRoof(house, 0, null)).toBeNull();
    house.roof = { shape: 'gable', pitch: 35 }; house.walls = [];
    expect(buildRoof(house, 0, null)).toBeNull();
  });
});

describe('the plot boundary in the scene', () => {
  it('is a closed dashed line just above the ground', () => {
    const corners = [{ x: 0, y: 0 }, { x: 2600, y: 0 }, { x: 2600, y: 1600 }, { x: 0, y: 1600 }];
    const line = buildPlotBoundary(corners)!;
    expect(line).toBeInstanceOf(THREE.Line);
    expect(line).not.toBeInstanceOf(THREE.Mesh);
    const position = line.geometry.getAttribute('position');
    expect(Array.from({ length: position.count }, (_, i) => [position.getX(i), position.getY(i), position.getZ(i)]))
      .toEqual([...corners, corners[0]].map(p => [p.x, PLOT_BOUNDARY_HEIGHT, p.y]));
    // Dashes run on round the corner: the distance along the line grows to the full perimeter.
    const distance = line.geometry.getAttribute('lineDistance');
    expect(Array.from({ length: distance.count }, (_, i) => distance.getX(i))).toEqual([0, 2600, 4200, 6800, 8400]);
    const dashed = line.material as THREE.LineDashedMaterial;
    expect(dashed).toBeInstanceOf(THREE.LineDashedMaterial);
    expect(dashed.color.getHex()).toBe(PLOT_BOUNDARY_COLOR);
    expect(buildPlotBoundary(null)).toBeNull();
  });

  it('answers no ray, so it is never in the way of a click', () => {
    const root = new THREE.Group();
    root.add(buildPlotBoundary([{ x: 0, y: 0 }, { x: 2600, y: 0 }, { x: 2600, y: 1600 }, { x: 0, y: 1600 }])!);
    root.updateMatrixWorld(true);
    expect(downAt(1300, 0).intersectObjects(root.children, true)).toEqual([]);
    expect(downAt(0, 0).intersectObjects(root.children, true)).toEqual([]);
  });
});

describe('the plot in the view of all floors', () => {
  const build = (project: Project, active = 'house-eg', style: 'translucent' | 'solid' = 'translucent', withRoofs?: boolean) => {
    const root = new THREE.Group();
    if (withRoofs === undefined) buildPlotScene(root, project, entriesOf(project), active, style);
    else buildPlotScene(root, project, entriesOf(project), active, style, withRoofs);
    return root;
  };

  it('draws the three roofs of the example and its boundary; only the active floor\'s roof has the roof colour', () => {
    const root = build(plot());
    expect(roofs(root).map(roof => [roof.userData.roofOfFloor, material(roof).color.getHex(), roof.userData.stackedFloor ?? false])).toEqual([
      ['house-eg', ROOF_COLOR, false], ['garage-eg', REFERENCE_ROOF_COLOR, true], ['walk-eg', REFERENCE_ROOF_COLOR, true]]);
    expect(root.children).toHaveLength(4);
    expect(root.children[3].userData.plotBoundary).toBe(true);
    // Everything is a direct child of the scene group, where the viewer's picking and disposal look.
    expect(root.children.every(child => child.parent === root && child.children.length === 0)).toBe(true);
    // Another building shown: its roof is the coloured one.
    expect(roofs(build(plot(), 'garage-eg', 'solid')).map(roof => [material(roof).color.getHex(), material(roof).transparent])).toEqual([
      [REFERENCE_ROOF_COLOR, false], [ROOF_COLOR, false], [REFERENCE_ROOF_COLOR, false]]);
  });

  it('stands each roof on its own floor\'s elevation', () => {
    const project = plot();
    Object.assign(floorOf(project, 'garage-eg'), { elevation: -120 });
    const upper = { ...structuredClone(floorOf(project, 'house-eg')), id: 'house-og', name: 'Upper', level: 1, elevation: 260, roof: { shape: 'hip', pitch: 30 } };
    project.floors.push(upper as Floor);
    const ys = Object.fromEntries(roofs(build(project)).map(roof => [roof.userData.roofOfFloor, roof.position.y]));
    expect(ys).toEqual({ 'house-eg': 250, 'garage-eg': 130, 'walk-eg': 250, 'house-og': 510 });
  });

  it('leaves the roofs out when the view\'s Roofs switch is off, and keeps the boundary', () => {
    expect(build(plot(), 'house-eg', 'translucent', false).children.map(child => child.userData.plotBoundary)).toEqual([true]);
    roofsShown.set(false);
    expect(roofs(build(plot()))).toHaveLength(0);
    roofsShown.set(true);
    expect(roofs(build(plot()))).toHaveLength(3);
  });

  it('adds nothing to a project without these fields', () => {
    const plain = createDefaultProject('Plain');
    plain.floors[0].walls = floorOf(plot(), 'house-eg').walls;
    expect(build(plain, plain.floors[0].id).children).toEqual([]);
  });

  it('frames the whole plot: the boundary and the roofs count towards the scene\'s size', () => {
    expect(box(build(plot()))).toEqual([0, PLOT_BOUNDARY_HEIGHT, 0, 2600, Math.round((250 + tan(35) * 455) * 10) / 10, 1600]);
  });
});

describe('picking, export and disposal with roofs in the scene', () => {
  /** A wall of the active floor under the house roof, the roofs and the boundary. */
  function scene(style: 'translucent' | 'solid', active = 'house-eg') {
    const root = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1000, 250, 30), new THREE.MeshStandardMaterial());
    wall.position.set(900, 125, 400); wall.userData.wallId = 'house-n';
    root.add(wall);
    const project = plot();
    buildPlotScene(root, project, entriesOf(project), active, style);
    root.updateMatrixWorld(true);
    return root;
  }

  it('a click passes through the active floor\'s roof to the wall below it', () => {
    const hits = downAt(900, 400).intersectObjects(scene('solid').children, true);
    expect(hits[0].object.userData.roofOfFloor).toBe('house-eg'); // the roof is what the ray meets first
    expect(pickedElement(hits, { style: 'solid' })?.tag).toEqual({ kind: 'wall', id: 'house-n' });
    expect(pickedElement(hits, { style: 'translucent', wallsTransparent: true })?.tag).toEqual({ kind: 'wall', id: 'house-n' });
  });

  it('a roof of another floor behaves like that floor: solid hides what is behind it, translucent does not', () => {
    // With the garage active, the house roof is a reference roof over the tagged wall.
    const solid = downAt(900, 400).intersectObjects(scene('solid', 'garage-eg').children, true);
    expect(solid[0].object.userData.stackedFloor).toBe(true);
    expect(pickedElement(solid, { style: 'solid' })).toBeNull();
    const translucent = downAt(900, 400).intersectObjects(scene('translucent', 'garage-eg').children, true);
    expect(pickedElement(translucent, { style: 'translucent' })?.tag).toEqual({ kind: 'wall', id: 'house-n' });
  });

  it('roofs are in the render-scene export as plain geometry; the boundary line is not', () => {
    const exported = portableRenderScene(scene('translucent'), 'stacked-floors');
    // One wall, three roofs and the export's own support slab.
    expect(exported.meshes.map(mesh => mesh.material)).toEqual(['wall', 'proxy', 'proxy', 'proxy', 'floor']);
    const house = exported.meshes[1];
    expect(Math.max(...house.vertices.map(vertex => vertex[1]))).toBeCloseTo((250 + tan(35) * 455) / 100, 3); // metres
    expect(house.faces).toHaveLength(8);
  });

  it('roofs and boundary are released with the scene', () => {
    const root = scene('translucent'), disposed: string[] = [];
    for (const child of root.children as (THREE.Mesh | THREE.Line)[]) {
      vi.spyOn(child.geometry, 'dispose').mockImplementation(() => { disposed.push(`geometry ${child.userData.roofOfFloor ?? (child.userData.plotBoundary ? 'boundary' : 'wall')}`); });
      vi.spyOn(child.material as THREE.Material, 'dispose').mockImplementation(() => { disposed.push(`material ${child.userData.roofOfFloor ?? (child.userData.plotBoundary ? 'boundary' : 'wall')}`); });
    }
    disposeModel(root);
    expect(disposed.sort()).toEqual(['boundary', 'garage-eg', 'house-eg', 'walk-eg', 'wall'].flatMap(name => [`geometry ${name}`, `material ${name}`]).sort());
  });
});

describe('when the scene is rebuilt', () => {
  const signature = (project: Project, stacked: boolean) => sceneSignature(project, project.floors[1], stacked, 'metric');

  it('a changed roof or boundary rebuilds the view of all floors, and not the view of one floor', () => {
    for (const change of [
      (p: any) => { p.floors[2].roof.overhang = 60; },
      (p: any) => { p.floors[3].roof = { shape: 'gable', pitch: 20 }; },
      (p: any) => { p.site.boundary[1].x = 3000; },
      (p: any) => { delete p.site.boundary; },
    ]) {
      const project = plot(), stacked = signature(project, true), alone = signature(project, false);
      change(project);
      expect(signature(project, true)).not.toBe(stacked);
      expect(signature(project, false)).toBe(alone);
    }
    // What the boundary reader passes over does not rebuild anything.
    const project: any = plot(), stacked = signature(project, true);
    project.site.referenceHeight = 99; project.site.name = 'Renamed';
    expect(signature(project, true)).toBe(stacked);
  });

  it('a project without a boundary has the signature it had', () => {
    const plain = createDefaultProject('Plain');
    expect(sceneSignature(plain, plain.floors[0], true, 'metric')).not.toContain('plotBoundary');
    expect(signature(plot(), true)).toContain('"plotBoundary":[{"x":0,"y":0}');
  });
});
