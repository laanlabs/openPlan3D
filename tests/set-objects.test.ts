import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import Drawing from 'dxf-writer';
import { furnitureCatalog, getCatalogItem, isSetObject } from '$lib/utils/furnitureCatalog';
import { commercialCatalog } from '$lib/utils/furnitureCatalogCommercial';
import { scientificCatalog } from '$lib/utils/furnitureCatalogScientific';
import { industrialCatalog } from '$lib/utils/furnitureCatalogIndustrial';
import { drawFurnitureDxf } from '$lib/utils/furnitureDxf';
import { furnitureSvg } from '$lib/utils/furnitureSvg';
import { canRestOn } from '$lib/utils/furnitureStacking';
import { createProceduralModel } from '$lib/utils/peopleModels3d';
import { setIconDrawers } from '$lib/utils/setObjects/icons';
import { hasSetModel } from '$lib/utils/setObjects/models';

// Issue #195: the Commercial and Scientific sets. Every object is drawn by the app, on the plan and in 3D.
const setObjects = [...commercialCatalog, ...scientificCatalog, ...industrialCatalog];

describe('the Commercial, Scientific and Industrial sets', () => {
  it('add 33 Commercial, 33 Scientific and 30 Industrial objects to the General catalog', () => {
    expect(commercialCatalog).toHaveLength(33);
    expect(scientificCatalog).toHaveLength(33);
    expect(industrialCatalog).toHaveLength(30);
    expect(furnitureCatalog.filter(item => !item.set)).toHaveLength(281);
    expect(furnitureCatalog).toHaveLength(377);
    expect(new Set(furnitureCatalog.map(item => item.id)).size).toBe(377);
    expect(commercialCatalog.every(item => item.set === 'commercial') && scientificCatalog.every(item => item.set === 'scientific') && industrialCatalog.every(item => item.set === 'industrial')).toBe(true);
    expect(isSetObject('belt_conveyor')).toBe(true);
    expect(isSetObject('sofa')).toBe(false);
    expect(getCatalogItem('microscope')?.name).toBe('Microscope');
  });

  it('give every object a plan symbol and a 3D shape of its own', () => {
    expect(setObjects.filter(item => !Object.hasOwn(setIconDrawers, item.id)).map(item => item.id)).toEqual([]);
    expect(setObjects.filter(item => !hasSetModel(item.id)).map(item => item.id)).toEqual([]);
    expect(Object.keys(setIconDrawers).filter(id => !isSetObject(id))).toEqual([]);
  });

  // The selection box, snapping and stacking use the catalog size, so the shape has to fill it and stay inside it.
  it.each(setObjects.map(item => [item.id, item] as const))('%s: the 3D shape stands on the floor and fills its box at any size', (_id, item) => {
    for (const factor of [1, 2.5]) {
      const def = { ...item, width: item.width * factor, depth: item.depth * (factor === 1 ? 1 : 0.6), height: item.height * factor };
      const model = createProceduralModel(item.id, def);
      const bounds = new THREE.Box3().setFromObject(model), size = bounds.getSize(new THREE.Vector3());
      const slack = 0.02 * Math.max(def.width, def.depth, def.height) + 0.5;
      expect(bounds.min.y).toBeGreaterThanOrEqual(-0.01);
      expect(bounds.min.y).toBeLessThanOrEqual(slack);
      expect(bounds.max.y).toBeLessThanOrEqual(def.height + slack);
      expect(Math.max(-bounds.min.x, bounds.max.x)).toBeLessThanOrEqual(def.width / 2 + slack);
      expect(Math.max(-bounds.min.z, bounds.max.z)).toBeLessThanOrEqual(def.depth / 2 + slack);
      expect(size.x).toBeGreaterThanOrEqual(def.width * 0.85);
      expect(size.y).toBeGreaterThanOrEqual(def.height * 0.85);
      expect(size.z).toBeGreaterThanOrEqual(def.depth * 0.85);
      let meshes = 0;
      model.traverse(child => { if (child instanceof THREE.Mesh) { meshes++; expect(child.castShadow).toBe(true); } });
      // More than a box, and light enough for a warehouse full of them.
      expect(meshes).toBeGreaterThanOrEqual(3);
      expect(meshes).toBeLessThanOrEqual(90);
    }
  });

  it.each(setObjects.map(item => [item.id, item] as const))('%s: the plan symbol is written to SVG and DXF', (_id, item) => {
    for (const [width, depth] of [[item.width, item.depth], [item.width * 3, item.depth * 0.5], [6, 4]]) {
      const svg = furnitureSvg(item.id, width, depth, item.color);
      // More than the plain rectangle of an object without a symbol.
      expect((svg.match(/<(path|rect|text)/g) ?? []).length).toBeGreaterThanOrEqual(width > 10 ? 3 : 1);
      expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    }
    const drawing = new Drawing();
    drawFurnitureDxf(drawing, { id: 'x', catalogId: item.id, position: { x: 100, y: 100 }, rotation: 30, scale: { x: -1, y: 1, z: 1 } });
    expect(drawing.toDxfString()).not.toMatch(/NaN|Infinity|undefined/);
  });

  it('keeps every plan symbol inside its footprint', () => {
    // Coordinates a drawer passes to the context, with the transforms it sets; text is left out.
    for (const item of setObjects) {
      const w = item.width, d = item.depth, reach = { x: 0, y: 0 };
      const stack: DOMMatrix[] = [];
      let m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
      const see = (x: number, y: number) => { reach.x = Math.max(reach.x, Math.abs(m.a * x + m.c * y + m.e)); reach.y = Math.max(reach.y, Math.abs(m.b * x + m.d * y + m.f)); };
      const ctx = new Proxy({ fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '' } as Record<string, unknown>, {
        get: (target, key: string) => key in target ? target[key] : ({
          save: () => stack.push({ ...m } as unknown as DOMMatrix), restore: () => { m = (stack.pop() as unknown as typeof m) ?? m; },
          translate: (x: number, y: number) => { m = { ...m, e: m.a * x + m.c * y + m.e, f: m.b * x + m.d * y + m.f }; },
          rotate: (angle: number) => { const cos = Math.cos(angle), sin = Math.sin(angle); m = { a: m.a * cos + m.c * sin, b: m.b * cos + m.d * sin, c: m.c * cos - m.a * sin, d: m.d * cos - m.b * sin, e: m.e, f: m.f }; },
          moveTo: see, lineTo: see,
          quadraticCurveTo: (cx: number, cy: number, x: number, y: number) => { see(cx, cy); see(x, y); },
          arc: (x: number, y: number, r: number) => { see(x - r, y - r); see(x + r, y + r); },
          ellipse: (x: number, y: number, rx: number, ry: number) => { const r = Math.max(rx, ry); see(x - r, y - r); see(x + r, y + r); },
          fillRect: (x: number, y: number, rw: number, rh: number) => { see(x, y); see(x + rw, y + rh); },
          strokeRect: (x: number, y: number, rw: number, rh: number) => { see(x, y); see(x + rw, y + rh); },
        } as Record<string, unknown>)[key] ?? (() => {}),
        set: (target, key: string, value) => { target[key] = value; return true; },
      });
      setIconDrawers[item.id]?.(ctx as unknown as CanvasRenderingContext2D, w, d, item.color, '#ffffff');
      expect(reach.x, `${item.id} x`).toBeLessThanOrEqual(w / 2 + 0.75);
      expect(reach.y, `${item.id} y`).toBeLessThanOrEqual(d / 2 + 0.75);
      expect(reach.x, `${item.id} fills x`).toBeGreaterThanOrEqual(w / 2 * 0.85);
      expect(reach.y, `${item.id} fills y`).toBeGreaterThanOrEqual(d / 2 * 0.85);
    }
  });

  it('rests bench-top instruments on a bench and leaves floor equipment on the floor', () => {
    const item = (catalogId: string) => ({ id: catalogId, catalogId, position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } });
    const rests = (top: string, base: string) => canRestOn(item(top), item(base));
    expect(rests('microscope', 'lab_bench')).toBe(true);
    expect(rests('oscilloscope', 'esd_bench_shelves')).toBe(true);
    expect(rests('laser_head', 'optical_table')).toBe(true);
    expect(rests('espresso_machine', 'counter')).toBe(true);
    expect(rests('shipping_pallet', 'lift_table')).toBe(true);
    // A stool tucked under a bench, a cart pushed against a table and a machine stay on the floor.
    expect(rests('lab_stool', 'lab_bench')).toBe(false);
    expect(rests('rolling_tool_cart', 'tool_table_drawers')).toBe(false);
    expect(rests('drill_press', 'table_saw')).toBe(false);
    // Nothing stands on a rack of clothes, a pallet rack's top beams or a telescope.
    expect(rests('table_lamp', 'garment_rack')).toBe(false);
    expect(rests('shipping_pallet', 'pallet_rack')).toBe(false);
    expect(rests('all_sky_camera', 'reflecting_telescope')).toBe(false);
    // A General object still rests on a set's table.
    expect(rests('table_lamp', 'reception_desk')).toBe(true);
  });
});
