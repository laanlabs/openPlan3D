import { describe, expect, it } from 'vitest';
import { addOpeningOp, createRoomOp, placeFurnitureOp } from '$lib/utils/agentHighLevelOps';
import { autoFurnishRoomOp } from '$lib/utils/autoFurnish';
import { BRAND_PRODUCTS, extractBrandSku, getBrandProductBySku, resolveBrandVisualKind, searchBrandCatalog } from '$lib/utils/brandCatalog';
import { drawBrandFurnitureIcon2d } from '$lib/utils/brandIcons2d';
import { createBrandModel3d } from '$lib/utils/brandModels3d';
import { createPlacedFurnitureModel } from '$lib/utils/furnitureModelLoader';
import * as THREE from 'three';
import { computeProjectBudget, DEFAULT_BUDGET_RATES } from '$lib/utils/budgetEngine';
import { furnitureCatalog, getCatalogItem } from '$lib/utils/furnitureCatalog';
import { itemLinkHref } from '$lib/utils/itemLink';
import { mepExtraSymbols } from '$lib/utils/mepCatalog';
import { mepSymbolDrawers } from '$lib/utils/mepSymbolIcons';
import { buildShoppingList } from '$lib/utils/shoppingList';
import { roomProject } from './fixtures/project';

describe('retail brand catalogs', () => {
  it('validates every brand product SKU, catalog mapping, dimensions, price, and store URL', () => {
    const skus = new Set<string>();
    expect(BRAND_PRODUCTS.length).toBeGreaterThanOrEqual(70);
    for (const p of BRAND_PRODUCTS) {
      expect(skus.has(p.sku), p.sku).toBe(false);
      skus.add(p.sku);
      expect(getCatalogItem(p.catalogId), p.sku).toBeDefined();
      expect(p.width).toBeGreaterThan(0);
      expect(p.depth).toBeGreaterThan(0);
      expect(p.height).toBeGreaterThan(0);
      expect(p.priceEur).toBeGreaterThan(0);
      expect(itemLinkHref(p.link), p.link).toBeTruthy();
    }
  });

  it('filters by brand, category, query, and max price', () => {
    const ikea = searchBrandCatalog({ brand: 'ikea' });
    expect(ikea.count).toBeGreaterThan(20);
    expect(ikea.items.every((i) => i.brand === 'ikea')).toBe(true);

    const leroyBath = searchBrandCatalog({ brand: 'leroy_merlin', category: 'Bathroom' });
    expect(leroyBath.count).toBeGreaterThanOrEqual(5);

    const cheapJysk = searchBrandCatalog({ brand: 'jysk', maxPrice: 100 });
    expect(cheapJysk.count).toBeGreaterThan(0);
    expect(cheapJysk.items.every((i) => i.priceEur <= 100)).toBe(true);

    const kivik = getBrandProductBySku('IK-49440597')!;
    expect(kivik.series).toBe('KIVIK');
    expect(kivik.priceEur).toBe(599);
  });

  it('places furniture by brand SKU with real dimensions, price, link, and SKU note', () => {
    const p = createRoomOp(roomProject(), { name: 'Salon', x: 1000, y: 0, widthCm: 480, depthCm: 380 }).project;
    const roomId = p.floors[0].rooms[0].id;
    const placed = placeFurnitureOp(p, { sku: 'IK-49440597', roomId });
    const item = placed.project.floors[0].furniture[0];
    expect(item.catalogId).toBe('sofa');
    expect(item.width).toBe(228);
    expect(item.depth).toBe(95);
    expect(item.details?.price).toBe(599);
    expect(item.details?.link).toContain('ikea.com');
    expect(item.details?.note).toContain('IK-49440597');
  });

  it('auto-furnishes rooms with real brand items synced into shopping list and budget', () => {
    let p = createRoomOp(roomProject(), { name: 'Living Room', x: 1000, y: 0, widthCm: 480, depthCm: 400 }).project;
    const room = p.floors[0].rooms[0];
    p = addOpeningOp(p, { wallId: room.walls[2], kind: 'door', position: 0.25, widthCm: 90, heightCm: 210 }).project;
    p = addOpeningOp(p, { wallId: room.walls[1], kind: 'window', position: 0.5, widthCm: 140, heightCm: 120 }).project;

    const furnished = autoFurnishRoomOp(p, { roomId: room.id, brand: 'ikea', variantIndex: 0 });
    expect(furnished.applied).toBe(true);
    if (!furnished.applied) throw new Error('expected applied');
    const shopping = buildShoppingList(furnished.project);
    expect(shopping.pricedItems).toBeGreaterThanOrEqual(2);
    expect(shopping.linkedItems).toBeGreaterThanOrEqual(2);
    expect(shopping.grandTotal).toBeGreaterThan(200);

    const budget = computeProjectBudget(furnished.project, DEFAULT_BUDGET_RATES);
    expect(budget.byCategory.furniture).toBeCloseTo(shopping.grandTotal, 2);
  });

  it('draws product-specific 2D icons and builds real 3D meshes for every brand SKU', () => {
    const coords: number[] = [];
    const ctx = new Proxy(
      {
        moveTo: (x: number, y: number) => coords.push(x, y),
        lineTo: (x: number, y: number) => coords.push(x, y),
        fillRect: (x: number, y: number, w: number, h: number) => coords.push(x, y, w, h),
        strokeRect: (x: number, y: number, w: number, h: number) => coords.push(x, y, w, h),
      },
      { get: (o, k) => o[k as keyof typeof o] ?? (() => {}) },
    ) as unknown as CanvasRenderingContext2D;

    expect(extractBrandSku({ details: { note: 'IKEA · KIVIK 3-Seat Sofa · Ref. IK-49440597' } })).toBe('IK-49440597');
    expect(extractBrandSku({ details: { note: 'Generic sofa' } })).toBeNull();

    for (const p of BRAND_PRODUCTS) {
      expect(resolveBrandVisualKind(p), p.sku).toBeTruthy();
      coords.length = 0;
      drawBrandFurnitureIcon2d(ctx, p.sku, p.width, p.depth, p.color, '#1e293b', '#ffffff');
      expect(coords.every(Number.isFinite), p.sku).toBe(true);

      const group = createBrandModel3d(p.sku, {
        id: p.catalogId,
        name: p.name,
        category: p.category,
        icon: '🪑',
        color: p.color,
        width: p.width,
        depth: p.depth,
        height: p.height,
      });
      expect(group, p.sku).not.toBeNull();
      const bounds = new THREE.Box3().setFromObject(group!);
      const size = bounds.getSize(new THREE.Vector3());
      expect(size.x, p.sku).toBeCloseTo(p.width, 0);
      expect(size.y, p.sku).toBeCloseTo(p.height, 0);
      expect(size.z, p.sku).toBeCloseTo(p.depth, 0);
      expect(bounds.min.y, p.sku).toBeCloseTo(0, 1);
    }

    const placedModel = createPlacedFurnitureModel({
      id: 'kivik-1',
      catalogId: 'sofa',
      position: { x: 0, y: 0 },
      rotation: 0,
      scale: { x: 1, y: 1, z: 1 },
      width: 228,
      depth: 95,
      height: 83,
      details: { note: 'IKEA · KIVIK 3-Seat Sofa · Ref. IK-49440597' },
    });
    expect(placedModel?.name).toBe('brand_IK-49440597');
  });
});

describe('extended MEP technical symbol catalog', () => {
  it('registers all 40 new 2D symbols with vector drawers', () => {
    expect(mepExtraSymbols).toHaveLength(40);
    for (const sym of mepExtraSymbols) {
      expect(getCatalogItem(sym.id), sym.id).toBeDefined();
      expect(sym.symbol, sym.id).toBe(true);
      expect(sym.height, sym.id).toBe(0);
      expect(typeof mepSymbolDrawers[sym.id], sym.id).toBe('function');
    }
    expect(furnitureCatalog.some((i) => i.id === 'sym_ev_charger')).toBe(true);
    expect(furnitureCatalog.some((i) => i.id === 'sym_radiator')).toBe(true);
    expect(furnitureCatalog.some((i) => i.id === 'sym_ethernet')).toBe(true);
  });
});
