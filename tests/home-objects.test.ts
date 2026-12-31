import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import Drawing from 'dxf-writer';
import { readFileSync } from 'node:fs';
import { furnitureCatalog, getCatalogItem, getFurnitureSize, isSetObject } from '$lib/utils/furnitureCatalog';
import { importedFurnitureCategory } from '$lib/utils/furnitureCategories';
import { drawFurnitureDxf } from '$lib/utils/furnitureDxf';
import { getModelFile } from '$lib/utils/furnitureModelFiles';
import { canHold, canRestOn, settleStacks } from '$lib/utils/furnitureStacking';
import { furnitureSvg } from '$lib/utils/furnitureSvg';
import { drawnIconDrawers, homeIconDrawers, isHomeDrawn } from '$lib/utils/homeObjects/icons';
import { hasHomeModel } from '$lib/utils/homeObjects/models';
import { headingsOfFurniture } from '$lib/utils/objectTaxonomy';
import { createProceduralModel } from '$lib/utils/peopleModels3d';
import { setIconDrawers } from '$lib/utils/setObjects/icons';
import { furnitureNamesFor, locales } from '$lib/i18n';

// Two home objects asked for in PR #199 and written here: an L-shaped sofa and a bidet.
const sofa = getCatalogItem('sofa_l')!, bidet = getCatalogItem('bidet')!;
const radiator = getCatalogItem('radiator_wall')!, towelRadiator = getCatalogItem('towel_radiator')!;
const placed = (catalogId: string, x = 0, y = 0, extra: object = {}) => ({ id: catalogId, catalogId, position: { x, y }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, ...extra });

/** Share of the footprint (0 … 1 across, 0 … 1 from back to front) of every point, and where the footprint's quarters have none. */
function quarters(points: readonly { x: number; z: number }[]) {
  const xs = points.map(p => p.x), zs = points.map(p => p.z);
  const minX = Math.min(...xs), minZ = Math.min(...zs), sizeX = Math.max(...xs) - minX, sizeZ = Math.max(...zs) - minZ;
  const inside = (x0: number, x1: number, z0: number, z1: number) => points.filter(p => {
    const u = (p.x - minX) / sizeX, v = (p.z - minZ) / sizeZ;
    return u > x0 && u < x1 && v > z0 && v < z1;
  }).length;
  // A margin keeps points on the quarter's own edges out; the L's inner corner is not at the middle.
  return { backLeft: inside(0.02, 0.48, 0.02, 0.4), backRight: inside(0.6, 0.98, 0.02, 0.4), frontRight: inside(0.6, 0.98, 0.52, 0.98), frontLeft: inside(0.02, 0.48, 0.52, 0.98) };
}

/** Vertex positions of the bundled GLB, read from the file's own buffers. */
function glbPoints(path: string) {
  const bytes = readFileSync(path), jsonLength = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString());
  const bin = bytes.subarray(20 + jsonLength + 8);
  const points: { x: number; y: number; z: number }[] = [];
  for (const node of json.nodes) {
    // The file has one untransformed mesh node; a turned or moved node would need its matrix applied here.
    expect(node.matrix).toBeUndefined();
    expect(node.rotation ?? [0, 0, 0, 1]).toEqual([0, 0, 0, 1]);
    expect(node.scale ?? [1, 1, 1]).toEqual([1, 1, 1]);
    expect(node.children ?? []).toEqual([]);
    if (node.mesh === undefined) continue;
    const [tx, ty, tz] = node.translation ?? [0, 0, 0];
    for (const primitive of json.meshes[node.mesh].primitives) {
      const accessor = json.accessors[primitive.attributes.POSITION], view = json.bufferViews[accessor.bufferView];
      expect(accessor.componentType).toBe(5126);
      const stride = view.byteStride ?? 12, start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
      for (let i = 0; i < accessor.count; i++) {
        points.push({ x: tx + bin.readFloatLE(start + i * stride), y: ty + bin.readFloatLE(start + i * stride + 4), z: tz + bin.readFloatLE(start + i * stride + 8) });
      }
    }
  }
  return points;
}

function modelPoints(model: THREE.Object3D) {
  const points: THREE.Vector3[] = [];
  model.updateMatrixWorld(true);
  model.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const position = child.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(child.matrixWorld));
  });
  return points;
}

/** Every coordinate a plan symbol passes to the canvas, as plan x and y (3D z). */
function symbolPoints(catalogId: string, w: number, d: number) {
  const points: { x: number; z: number }[] = [];
  const see = (x: number, y: number) => { points.push({ x, z: y }); };
  const commands: Record<string, unknown> = {
    moveTo: see, lineTo: see,
    quadraticCurveTo: (cx: number, cy: number, x: number, y: number) => { see(cx, cy); see(x, y); },
    arc: (x: number, y: number, r: number) => { see(x - r, y - r); see(x + r, y + r); },
    ellipse: (x: number, y: number, rx: number, ry: number) => { see(x - rx, y - ry); see(x + rx, y + ry); },
  };
  const ctx = new Proxy({ fillStyle: '', strokeStyle: '', lineWidth: 1 } as Record<string, unknown>, {
    get: (target, key: string) => key in target ? target[key] : commands[key] ?? (() => {}),
    set: (target, key: string, value) => { target[key] = value; return true; },
  });
  drawnIconDrawers[catalogId](ctx as unknown as CanvasRenderingContext2D, w, d, '#9d7cf4', '#ffffff');
  return points;
}

describe('the L-shaped sofa and the bidet', () => {
  it('are General catalog objects with their default sizes', () => {
    expect(sofa).toMatchObject({ name: 'L-Shaped Sofa', category: 'Living Room', width: 240, depth: 160, height: 80 });
    expect(bidet).toMatchObject({ name: 'Bidet', category: 'Bathroom', width: 40, depth: 60, height: 45 });
    for (const item of [sofa, bidet]) {
      expect(item.symbol).toBeUndefined();
      expect(isSetObject(item.id)).toBe(false);
      expect(furnitureCatalog.filter(other => other.id === item.id)).toHaveLength(1);
    }
    expect(getFurnitureSize(placed('sofa_l', 0, 0, { width: 300 }) as never)).toEqual({ width: 300, depth: 160, height: 80 });
    // A file that names the id opens as that object, not as an unrecognized item.
    expect(importedFurnitureCategory('sofa_l', 240)).toEqual({ catalogId: 'sofa_l' });
    expect(importedFurnitureCategory('bidet', 40)).toEqual({ catalogId: 'bidet' });
  });

  it('map the sofa to the corner-sofa model and give the bidet no model file', () => {
    expect(getModelFile('sofa_l')).toBe('loungeSofaCorner');
    expect(getModelFile('bidet')).toBeNull();
    const provenance = JSON.parse(readFileSync('docs/furniture-provenance.json', 'utf8'));
    expect(provenance.models.loungeSofaCorner).toMatchObject({ pack: 'furniture-kit' });
    const manifest = JSON.parse(readFileSync('docs/furniture-manifest.json', 'utf8'));
    const entry = (id: string) => manifest.items.find((item: { id: string }) => item.id === id);
    expect(entry('sofa_l')).toMatchObject({ webRepresentation: 'glb-with-procedural-fallback', model: 'loungeSofaCorner', dimensionsCm: { width: 240, depth: 160, height: 80 } });
    expect(entry('bidet')).toMatchObject({ webRepresentation: 'procedural', model: null, dimensionsCm: { width: 40, depth: 60, height: 45 } });
    expect(manifest.models.loungeSofaCorner).toMatchObject({ provenanceStatus: 'official-archive-byte-match', catalogIds: ['sofa_l'] });
  });

  it('have a plan symbol and a 3D shape of their own, outside the sets', () => {
    expect(Object.keys(homeIconDrawers).sort()).toEqual([
      'air_conditioner_indoor', 'air_conditioner_outdoor', 'bathroom_vanity', 'bidet', 'blinds', 'boiler', 'bunk_bed', 'cat_tree',
      'changing_table', 'coat_rack', 'coffee_maker', 'console_table', 'crib', 'dryer', 'drying_rack', 'filing_cabinet', 'fire_extinguisher',
      'grab_bar', 'high_chair', 'ironing_board', 'kettle', 'kitchen_island', 'laundry_sink', 'microwave', 'mirror_cabinet', 'pet_bed', 'pet_carrier',
      'printer', 'radiator_wall', 'range_hood', 'room_divider', 'safety_gate', 'shoe_rack', 'shower_screen', 'sideboard', 'sofa_l', 'tall_cabinet',
      'thermostat', 'toaster', 'towel_radiator', 'towel_rail', 'umbrella_stand', 'vent_grille', 'wall_shelf', 'whiteboard',
    ]);
    for (const id of ['sofa_l', 'bidet']) {
      expect(isHomeDrawn(id) && hasHomeModel(id), id).toBe(true);
      expect(Object.hasOwn(setIconDrawers, id), id).toBe(false);
      expect(drawnIconDrawers[id]).toBe(homeIconDrawers[id]);
    }
    for (const id of ['sofa', 'toilet', 'belt_conveyor', 'unknown']) expect(isHomeDrawn(id) || hasHomeModel(id), id).toBe(false);
    // The sets' symbols are still reached through the same table.
    expect(drawnIconDrawers.belt_conveyor).toBe(setIconDrawers.belt_conveyor);
  });

  it.each([['sofa_l', sofa], ['bidet', bidet]] as const)('%s: the 3D shape stands on the floor and fills its box at any size', (id, item) => {
    for (const [fw, fd, fh] of [[1, 1, 1], [2.5, 0.6, 2.5], [0.5, 2, 0.5]]) {
      const def = { ...item, width: item.width * fw, depth: item.depth * fd, height: item.height * fh };
      const model = createProceduralModel(id, def);
      const bounds = new THREE.Box3().setFromObject(model), size = bounds.getSize(new THREE.Vector3());
      expect(bounds.min.y).toBeCloseTo(0, 6);
      expect(size.y).toBeGreaterThanOrEqual(def.height * 0.97);
      expect(bounds.max.y).toBeLessThanOrEqual(def.height + 1e-4);
      for (const [low, high, full] of [[bounds.min.x, bounds.max.x, def.width], [bounds.min.z, bounds.max.z, def.depth]]) {
        expect(low).toBeCloseTo(-full / 2, 4);
        expect(high).toBeCloseTo(full / 2, 4);
      }
      let meshes = 0, shadowed = 0;
      model.traverse(child => { if (child instanceof THREE.Mesh) { meshes++; if (child.castShadow && child.receiveShadow) shadowed++; } });
      expect(meshes).toBeGreaterThan(4); // not the plain box of an object without a shape
      expect(shadowed).toBe(meshes);
    }
  });

  it('adds the wall radiators as home objects with their own plan symbol and 3D shape', () => {
    for (const item of [radiator, towelRadiator]) {
      expect(item.category).toBe('HVAC');
      expect(item.symbol).toBeUndefined();
      expect(isHomeDrawn(item.id) && hasHomeModel(item.id), item.id).toBe(true);
      expect(Object.hasOwn(setIconDrawers, item.id), item.id).toBe(false);
      const bounds = new THREE.Box3().setFromObject(createProceduralModel(item.id, item));
      expect(bounds.min.y).toBeCloseTo(0, 6);
      expect(bounds.max.y).toBeGreaterThanOrEqual(item.height * 0.99);
      expect(bounds.max.y).toBeLessThanOrEqual(item.height + 1e-4);
    }
    // Both hang on a wall, and both are found under climate and in the rooms where they belong.
    expect(headingsOfFurniture('radiator_wall').map(heading => heading.id)).toEqual(expect.arrayContaining(['hvac', 'living', 'bedroom']));
    expect(headingsOfFurniture('towel_radiator').map(heading => heading.id)).toEqual(expect.arrayContaining(['hvac', 'bathroom', 'laundry']));
  });

  it('adds the next home batch with floor-standing shapes that stay inside their catalog box', () => {
    const ids = [
      'microwave', 'range_hood', 'crib', 'changing_table', 'bathroom_vanity', 'towel_rail', 'coat_rack', 'shoe_rack',
      'air_conditioner_indoor', 'air_conditioner_outdoor', 'boiler', 'thermostat',
    ];
    for (const id of ids) {
      const item = getCatalogItem(id)!;
      expect(item, id).toBeDefined();
      expect(item.symbol, id).toBeUndefined();
      expect(isHomeDrawn(id) && hasHomeModel(id), id).toBe(true);
      expect(() => furnitureSvg(id, item.width, item.depth, '#336699'), id).not.toThrow();
      const model = createProceduralModel(id, item);
      const bounds = new THREE.Box3().setFromObject(model), size = bounds.getSize(new THREE.Vector3());
      expect(bounds.min.y, id).toBeGreaterThanOrEqual(-0.01);
      expect(bounds.max.y, id).toBeLessThanOrEqual(item.height * 1.01);
      expect(size.x, id).toBeLessThanOrEqual(item.width * 1.01);
      expect(size.z, id).toBeLessThanOrEqual(item.depth * 1.01);
    }
    expect(headingsOfFurniture('crib').map(heading => heading.id)).toEqual(expect.arrayContaining(['beds', 'nursery', 'bedroom', 'nursery-room']));
    expect(headingsOfFurniture('coat_rack').map(heading => heading.id)).toEqual(expect.arrayContaining(['entry', 'storage', 'hallway']));
    expect(headingsOfFurniture('air_conditioner_indoor').map(heading => heading.id)).toEqual(expect.arrayContaining(['hvac', 'kitchen']));
  });

  it('adds the remaining home objects with floor-standing shapes that stay inside their catalog box', () => {
    const ids = [
      'kitchen_island', 'tall_cabinet', 'coffee_maker', 'kettle', 'toaster', 'mirror_cabinet', 'shower_screen', 'bunk_bed',
      'high_chair', 'console_table', 'umbrella_stand', 'dryer', 'laundry_sink', 'drying_rack', 'ironing_board', 'sideboard',
      'wall_shelf', 'room_divider', 'blinds', 'filing_cabinet', 'printer', 'whiteboard', 'fire_extinguisher', 'grab_bar',
      'safety_gate', 'pet_bed', 'cat_tree', 'pet_carrier', 'vent_grille',
    ];
    for (const id of ids) {
      const item = getCatalogItem(id)!;
      expect(item, id).toBeDefined();
      expect(item.symbol, id).toBeUndefined();
      expect(isHomeDrawn(id) && hasHomeModel(id), id).toBe(true);
      expect(() => furnitureSvg(id, item.width, item.depth, '#336699'), id).not.toThrow();
      const model = createProceduralModel(id, item);
      const bounds = new THREE.Box3().setFromObject(model), size = bounds.getSize(new THREE.Vector3());
      expect(bounds.min.y, id).toBeGreaterThanOrEqual(-0.01);
      expect(bounds.max.y, id).toBeLessThanOrEqual(item.height * 1.01);
      expect(size.x, id).toBeLessThanOrEqual(item.width * 1.01);
      expect(size.z, id).toBeLessThanOrEqual(item.depth * 1.01);
    }
    expect(headingsOfFurniture('dryer').map(heading => heading.id)).toEqual(expect.arrayContaining(['laundry-items', 'appliances', 'laundry']));
    expect(headingsOfFurniture('pet_bed').map(heading => heading.id)).toEqual(expect.arrayContaining(['pets', 'living']));
    expect(headingsOfFurniture('safety_gate').map(heading => heading.id)).toEqual(expect.arrayContaining(['safety', 'hallway']));
  });

  it('lays the sofa out like its model: backs at the back and on the right, open floor at the front left', () => {
    const model = quarters(glbPoints('static/models/loungeSofaCorner.glb'));
    const shape = quarters(modelPoints(createProceduralModel('sofa_l', sofa)));
    const symbol = quarters(symbolPoints('sofa_l', sofa.width, sofa.depth));
    for (const [name, found] of [['model file', model], ['3D shape', shape], ['plan symbol', symbol]] as const) {
      expect(found.frontLeft, `${name}: front left`).toBe(0);
      for (const quarter of ['backLeft', 'backRight', 'frontRight'] as const) expect(found[quarter], `${name}: ${quarter}`).toBeGreaterThan(0);
    }
    // The backs are the tallest parts, in the file and in the shape: along the back edge and down the right edge.
    const top = (points: readonly { x: number; y: number; z: number }[], where: (u: number, v: number) => boolean) => {
      const box = new THREE.Box3().setFromPoints(points.map(p => new THREE.Vector3(p.x, p.y, p.z))), size = box.getSize(new THREE.Vector3());
      return Math.max(...points.filter(p => where((p.x - box.min.x) / size.x, (p.z - box.min.z) / size.z)).map(p => (p.y - box.min.y) / size.y));
    };
    for (const points of [glbPoints('static/models/loungeSofaCorner.glb'), modelPoints(createProceduralModel('sofa_l', sofa))]) {
      expect(top(points, (_u, v) => v < 0.08)).toBeCloseTo(1, 2); // back edge
      expect(top(points, (u, _v) => u > 0.92)).toBeCloseTo(1, 2); // right edge
      const leftArm = top(points, (u, v) => u < 0.12 && v > 0.13 && v < 0.48), frontArm = top(points, (u, v) => v > 0.88 && u > 0.5 && u < 0.89);
      for (const arm of [leftArm, frontArm]) { expect(arm).toBeGreaterThan(0.6); expect(arm).toBeLessThan(0.9); } // above the seat, below the backs
      expect(top(points, (u, v) => u > 0.2 && u < 0.8 && v > 0.15 && v < 0.4)).toBeLessThan(0.6); // the seat of the long run
    }
  });

  it('gives the bidet a hollow bowl with the tap at the back', () => {
    const model = createProceduralModel('bidet', bidet);
    const points = modelPoints(model);
    // Ceramic stops at the rim; only the tap stands above it, and only at the back.
    const aboveRim = points.filter(p => p.y > bidet.height * 0.85);
    expect(aboveRim.length).toBeGreaterThan(0);
    expect(Math.max(...aboveRim.map(p => p.z))).toBeLessThan(0);
    // The basin floor is well below the rim at the middle.
    const middle = points.filter(p => Math.hypot(p.x, p.z) < 2 && p.y > 1);
    expect(Math.max(...middle.map(p => p.y))).toBeLessThan(bidet.height * 0.7);
    // The catalog colour is used, so a recoloured bidet changes colour.
    const colours = (color: string) => { const found = new Set<string>(); createProceduralModel('bidet', { ...bidet, color }).traverse(child => { if (child instanceof THREE.Mesh) found.add((child.material as THREE.MeshStandardMaterial).color.getHexString()); }); return [...found]; };
    expect(colours('#e5e7eb')).not.toEqual(colours('#336699'));
    // On the plan the tap is drawn in the back half too.
    const symbol = symbolPoints('bidet', 40, 60), small = symbol.filter(p => Math.abs(p.x) < 4 && p.z < -18);
    expect(small.length).toBeGreaterThan(0);
  });

  it.each([['sofa_l', sofa], ['bidet', bidet]] as const)('%s: the plan symbol stays inside its footprint and exports to SVG and DXF', (id, item) => {
    for (const [width, depth] of [[item.width, item.depth], [item.width * 3, item.depth * 0.5], [6, 4]]) {
      const points = symbolPoints(id, width, depth);
      const reachX = Math.max(...points.map(p => Math.abs(p.x))), reachY = Math.max(...points.map(p => Math.abs(p.z)));
      expect(reachX).toBeLessThanOrEqual(width / 2 + 1e-6);
      expect(reachY).toBeLessThanOrEqual(depth / 2 + 1e-6);
      expect(reachX).toBeCloseTo(width / 2, 6);
      expect(reachY).toBeCloseTo(depth / 2, 6);
      const svg = furnitureSvg(id, width, depth, item.color);
      expect((svg.match(/<(path|rect)/g) ?? []).length).toBeGreaterThanOrEqual(6); // more than the plain rectangle of an object without a symbol
      expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    }
    const drawing = new Drawing();
    drawFurnitureDxf(drawing, placed(id, 100, 100, { rotation: 30, scale: { x: -1, y: 1, z: 1 } }) as never);
    expect(drawing.toDxfString()).not.toMatch(/NaN|Infinity|undefined/);
    expect(furnitureSvg(id, item.width, item.depth, item.color)).not.toBe(furnitureSvg('unknown-item', item.width, item.depth, item.color));
  });

  it('stack as seating and as a floor fixture', () => {
    const table = placed('dining_table'), lamp = placed('table_lamp'), counter = placed('counter', 0, 0, { width: 240 });
    // Seating: stays on the floor beside a table, and nothing rests on its cushions.
    expect(canRestOn(placed('sofa_l'), { ...table, width: 400, depth: 300 })).toBe(false);
    expect(canHold(placed('sofa_l'))).toBe(false);
    expect(canRestOn(lamp, placed('sofa_l'))).toBe(false);
    expect(settleStacks([placed('sofa_l')], [placed('sofa_l'), lamp]).size).toBe(0);
    // Fixture: plumbed to the floor, so it is not lifted onto a counter it overlaps, and its open bowl holds nothing.
    expect(canRestOn(placed('bidet'), counter)).toBe(false);
    expect(settleStacks([counter], [counter, placed('bidet', 10, 0)]).size).toBe(0);
    expect(canHold(placed('bidet'))).toBe(false);
    // Both stand at a deck's height like everything else on it.
    const deck = placed('deck_patio', 0, 0);
    expect(canRestOn(placed('sofa_l'), { ...deck, width: 600, depth: 600 })).toBe(true);
    expect(canRestOn(placed('bidet'), deck)).toBe(true);
  });

  it('are listed under seating and the living room, and under plumbing and the bathroom', () => {
    expect(headingsOfFurniture('sofa_l').map(heading => heading.id)).toEqual(['seating', 'living']);
    expect(headingsOfFurniture('bidet').map(heading => heading.id)).toEqual(['plumbing', 'bathroom']);
  });

  it('are named in every language', () => {
    for (const language of locales.filter(language => language !== 'en')) {
      const names = furnitureNamesFor(language) as Record<string, string>;
      for (const id of ['sofa_l', 'bidet', 'radiator_wall', 'towel_radiator']) expect(names[id]?.trim(), `${language} ${id}`).toBeTruthy();
      expect(names.sofa_l, language).not.toBe(names.sofa);
      expect(names.bidet, language).not.toBe(names.toilet);
      expect(names.radiator_wall, language).not.toBe(names.sym_radiator);
      expect(names.towel_radiator, language).not.toBe(names.radiator_wall);
    }
    expect((furnitureNamesFor('pt') as Record<string, string>).sofa_l).toBe('Sofá em L');
  });
});
