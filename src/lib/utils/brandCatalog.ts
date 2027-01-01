/** Search, lookup, and auto-furnish matching helpers for retail brand catalogs. */

import type { FurnitureItem, ItemDetails } from '$lib/models/types';
import { BRANDS, BRAND_PRODUCTS, type BrandId, type BrandMeta, type BrandProduct } from './brandCatalogData';

export { BRANDS, BRAND_PRODUCTS };
export type { BrandId, BrandMeta, BrandProduct };

const brandById = new Map<BrandId, BrandMeta>(BRANDS.map((b) => [b.id, b]));
const productBySku = new Map<string, BrandProduct>(BRAND_PRODUCTS.map((p) => [p.sku.toUpperCase(), p]));

export function getBrandMeta(brand: BrandId): BrandMeta {
  return brandById.get(brand) ?? BRANDS[0];
}

export function getBrandProductBySku(sku: string): BrandProduct | undefined {
  return productBySku.get(sku.trim().toUpperCase());
}

export function formatBrandNote(product: BrandProduct): string {
  const brand = getBrandMeta(product.brand);
  return `${brand.name} · ${product.name} · Ref. ${product.sku}`;
}

export function buildBrandItemDetails(product: BrandProduct): ItemDetails {
  return {
    price: product.priceEur,
    link: product.link,
    note: formatBrandNote(product),
  };
}

export interface SearchBrandCatalogArgs {
  brand?: BrandId | 'all';
  category?: string;
  catalogId?: string;
  query?: string;
  maxPrice?: number;
  limit?: number;
}

export function searchBrandCatalog(args: SearchBrandCatalogArgs = {}) {
  const q = args.query?.trim().toLowerCase() ?? '';
  const brandFilter = args.brand && args.brand !== 'all' ? args.brand : null;
  const catFilter = args.category?.trim().toLowerCase() ?? '';
  const catalogIdFilter = args.catalogId?.trim() ?? '';
  const maxPrice = typeof args.maxPrice === 'number' && Number.isFinite(args.maxPrice) ? args.maxPrice : null;
  const limit = Math.min(Math.max(1, Math.floor(args.limit ?? 60)), 150);

  const categories = [...new Set(BRAND_PRODUCTS.map((p) => p.category))];
  const items = BRAND_PRODUCTS.filter((p) => {
    if (brandFilter && p.brand !== brandFilter) return false;
    if (catFilter && p.category.toLowerCase() !== catFilter) return false;
    if (catalogIdFilter && p.catalogId !== catalogIdFilter) return false;
    if (maxPrice !== null && p.priceEur > maxPrice) return false;
    if (!q) return true;
    const brandName = getBrandMeta(p.brand).name;
    return `${p.sku} ${brandName} ${p.series} ${p.name} ${p.catalogId} ${p.category}`.toLowerCase().includes(q);
  }).slice(0, limit);

  return {
    count: items.length,
    brands: [...BRANDS],
    categories,
    items,
  };
}

/**
 * Pick the best-matching brand product for a base catalog ID.
 * Prefers the chosen brand, falling back to any brand when `'mixed'` or unavailable.
 */
export function pickBrandProductForCatalogId(
  catalogId: string,
  preference: BrandId | 'mixed',
  maxWidth?: number,
  maxDepth?: number,
): BrandProduct | null {
  const all = BRAND_PRODUCTS.filter((p) => p.catalogId === catalogId);
  if (!all.length) return null;
  const pool =
    preference === 'mixed'
      ? all
      : all.filter((p) => p.brand === preference).length > 0
        ? all.filter((p) => p.brand === preference)
        : all;

  const fits = (p: BrandProduct) =>
    (maxWidth === undefined || p.width <= maxWidth) &&
    (maxDepth === undefined || p.depth <= maxDepth);

  const fitting = pool.filter(fits);
  const candidates = fitting.length ? fitting : pool;
  return [...candidates].sort((a, b) => a.priceEur - b.priceEur)[0] ?? null;
}

const SKU_IN_NOTE_RE = /\bRef\.\s*([A-Z]{2,4}-\d{6,10})\b/i;

/** Extract the verified brand SKU from a furniture item's `details.note` (if present). */
export function extractBrandSku(item: Pick<FurnitureItem, 'details'> | null | undefined): string | null {
  const note = item?.details?.note;
  if (typeof note !== 'string' || !note) return null;
  const match = SKU_IN_NOTE_RE.exec(note);
  if (!match) return null;
  const product = getBrandProductBySku(match[1]);
  return product ? product.sku : null;
}

export type BrandVisualKind =
  | 'sofa_kivik' | 'sofa_nordic' | 'sofa_l_chaise'
  | 'chair_wingback' | 'chair_poang' | 'chair_boucle'
  | 'table_coffee_oval' | 'table_coffee_minimal'
  | 'tv_unit_modern' | 'bookshelf_billy' | 'shelf_kallax' | 'sideboard_doors'
  | 'bed_platform' | 'bed_panel' | 'nightstand_drawers' | 'dresser_wide' | 'wardrobe_tall'
  | 'dining_table_rect' | 'dining_chair_nordic' | 'desk_modern' | 'office_chair_mesh'
  | 'kitchen_module' | 'bath_vanity' | 'bath_shower' | 'bath_tub' | 'bath_wc'
  | 'mirror_arch' | 'lamp_hektar' | 'pergola_slatted' | 'workbench_industrial';

/** Map every retail brand product to its real architectural silhouette. */
export function resolveBrandVisualKind(product: BrandProduct): BrandVisualKind {
  const s = `${product.series} ${product.name}`.toUpperCase();
  if (product.catalogId === 'sofa_l') return 'sofa_l_chaise';
  if (product.catalogId === 'sofa' || product.catalogId === 'loveseat') {
    return /KIVIK|EKTORP/.test(s) ? 'sofa_kivik' : 'sofa_nordic';
  }
  if (product.catalogId === 'chair') {
    if (/STRANDMON/.test(s)) return 'chair_wingback';
    if (/POÄNG|POANG/.test(s)) return 'chair_poang';
    return 'chair_boucle';
  }
  if (product.catalogId === 'coffee_table') {
    return /STOCKHOLM|TUPAI/.test(s) ? 'table_coffee_oval' : 'table_coffee_minimal';
  }
  if (product.catalogId === 'tv_stand') return 'tv_unit_modern';
  if (product.catalogId === 'bookshelf') return /KUB|TRAPPEDAL/.test(s) ? 'shelf_kallax' : 'bookshelf_billy';
  if (product.catalogId === 'storage') return /KALLAX/.test(s) ? 'shelf_kallax' : 'sideboard_doors';
  if (product.catalogId === 'bed_queen' || product.catalogId === 'bed_twin') {
    return /HEMNES|KONGSBERG/.test(s) ? 'bed_panel' : 'bed_platform';
  }
  if (product.catalogId === 'nightstand') return 'nightstand_drawers';
  if (product.catalogId === 'dresser') return 'dresser_wide';
  if (product.catalogId === 'wardrobe') return 'wardrobe_tall';
  if (product.catalogId === 'dining_table' || product.catalogId === 'patio_table') return 'dining_table_rect';
  if (product.catalogId === 'dining_chair' || product.catalogId === 'patio_chair') return 'dining_chair_nordic';
  if (product.catalogId === 'desk') return 'desk_modern';
  if (product.catalogId === 'office_chair') return 'office_chair_mesh';
  if (product.catalogId === 'counter' || product.catalogId === 'stove' || product.catalogId === 'oven' || product.catalogId === 'fridge' || product.catalogId === 'dishwasher' || product.catalogId === 'sink_k' || product.catalogId === 'washer_dryer') {
    return 'kitchen_module';
  }
  if (product.catalogId === 'sink_b') return 'bath_vanity';
  if (product.catalogId === 'shower') return 'bath_shower';
  if (product.catalogId === 'bathtub') return 'bath_tub';
  if (product.catalogId === 'toilet' || product.catalogId === 'bidet') return 'bath_wc';
  if (product.catalogId === 'mirror') return 'mirror_arch';
  if (product.catalogId === 'floor_lamp' || product.catalogId === 'pendant_light' || product.catalogId === 'ceiling_light' || product.catalogId === 'recessed_light') {
    return 'lamp_hektar';
  }
  if (product.catalogId === 'pergola') return 'pergola_slatted';
  if (product.catalogId === 'workbench' || product.catalogId === 'tool_cabinet') return 'workbench_industrial';
  return 'sideboard_doors';
}
