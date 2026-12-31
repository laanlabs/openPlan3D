/** Itemized renovation budget engine with editable unit prices, waste allowance, VAT/IVA, and CSV export. */

import { translate, type Locale } from '$lib/i18n';
import type { Project } from '$lib/models/types';
import { computeAreasAndQuantities } from './agentHighLevelOps';
import { getCatalogItem } from './furnitureCatalog';
import { itemLinkHref } from './itemLink';
import { computeRenovationSummary } from './renovationPhase';
import { resolveRoomGeometry } from './roomDetection';
import { resolveItemRoom } from './shoppingList';
import type { WallMeasureMode } from './wallClearSpan';

export interface BudgetRates {
  currency: 'EUR' | 'USD' | 'GBP';
  taxPct: number;
  flooringWastePct: number;
  demolishWallM2: number;
  newWallM2: number;
  flooringM2: number;
  wallPaintM2: number;
  baseboardMl: number;
  newDoorUd: number;
  newWindowUd: number;
  demolishOpeningUd: number;
}

export const DEFAULT_BUDGET_RATES: BudgetRates = {
  currency: 'EUR',
  taxPct: 21,
  flooringWastePct: 10,
  demolishWallM2: 38,
  newWallM2: 65,
  flooringM2: 52,
  wallPaintM2: 14,
  baseboardMl: 12,
  newDoorUd: 420,
  newWindowUd: 680,
  demolishOpeningUd: 95,
};

const STORAGE_KEY = 'o3d_budget_rates';

export function loadBudgetRates(): BudgetRates {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_BUDGET_RATES };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BUDGET_RATES };
    return { ...DEFAULT_BUDGET_RATES, ...(JSON.parse(raw) as Partial<BudgetRates>) };
  } catch {
    return { ...DEFAULT_BUDGET_RATES };
  }
}

export function saveBudgetRates(rates: BudgetRates): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rates));
  } catch {
    // ignore storage failures
  }
}

export type BudgetCategory = 'demolition' | 'masonry' | 'finishes' | 'openings' | 'furniture';

export interface BudgetLineItem {
  id: string;
  code: string;
  category: BudgetCategory;
  description: string;
  unit: 'm2' | 'ml' | 'ud';
  quantity: number;
  wastePct?: number;
  unitPrice: number;
  subtotal: number;
  roomName?: string;
  link?: string;
}

export interface ProjectBudget {
  currency: BudgetRates['currency'];
  taxPct: number;
  items: BudgetLineItem[];
  byCategory: Record<BudgetCategory, number>;
  netTotal: number;
  taxAmount: number;
  grandTotal: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function formatMoney(amount: number, currency: BudgetRates['currency']): string {
  const symbol = currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
  return `${r2(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${symbol}`;
}

export function computeProjectBudget(
  project: Project,
  rates: BudgetRates = DEFAULT_BUDGET_RATES,
  mode: WallMeasureMode = 'centerline',
  language: Locale = 'en',
): ProjectBudget {
  const quantities = computeAreasAndQuantities(project, { mode });
  const phases = computeRenovationSummary(project);
  const items: BudgetLineItem[] = [];

  const push = (item: Omit<BudgetLineItem, 'subtotal'>) => {
    if (item.quantity <= 0) return;
    const subtotal = r2(item.quantity * item.unitPrice);
    items.push({ ...item, quantity: r2(item.quantity), subtotal });
  };

  // Demolition
  if (phases.demolishWallAreaM2 > 0) {
    push({
      id: 'demo-walls',
      code: '01.01',
      category: 'demolition',
      description: translate(language, 'budget.demoWalls'),
      unit: 'm2',
      quantity: phases.demolishWallAreaM2,
      unitPrice: rates.demolishWallM2,
    });
  }
  const demoOpenings = phases.demolishDoors + phases.demolishWindows;
  if (demoOpenings > 0) {
    push({
      id: 'demo-openings',
      code: '01.02',
      category: 'demolition',
      description: translate(language, 'budget.demoOpenings'),
      unit: 'ud',
      quantity: demoOpenings,
      unitPrice: rates.demolishOpeningUd,
    });
  }

  // Masonry / new partitions
  if (phases.newWallAreaM2 > 0) {
    push({
      id: 'new-walls',
      code: '02.01',
      category: 'masonry',
      description: translate(language, 'budget.newWalls'),
      unit: 'm2',
      quantity: phases.newWallAreaM2,
      unitPrice: rates.newWallM2,
    });
  }

  // Finishes
  const wasteMult = 1 + Math.max(0, rates.flooringWastePct) / 100;
  if (quantities.totals.usableAreaM2 > 0) {
    push({
      id: 'fin-flooring',
      code: '03.01',
      category: 'finishes',
      description: translate(language, 'budget.flooring', { waste: rates.flooringWastePct }),
      unit: 'm2',
      quantity: quantities.totals.usableAreaM2 * wasteMult,
      wastePct: rates.flooringWastePct,
      unitPrice: rates.flooringM2,
    });
  }
  if (quantities.totals.netWallAreaM2 > 0) {
    push({
      id: 'fin-paint',
      code: '03.02',
      category: 'finishes',
      description: translate(language, 'budget.paint'),
      unit: 'm2',
      quantity: quantities.totals.netWallAreaM2,
      unitPrice: rates.wallPaintM2,
    });
  }
  if (quantities.totals.wallLengthM > 0) {
    push({
      id: 'fin-baseboard',
      code: '03.03',
      category: 'finishes',
      description: translate(language, 'budget.baseboard'),
      unit: 'ml',
      quantity: quantities.totals.wallLengthM,
      unitPrice: rates.baseboardMl,
    });
  }

  // Openings (use phase-tagged new counts when project uses phasing, else total counts)
  const doorQty = phases.hasPhases ? phases.newDoors : quantities.totals.doorCount;
  const windowQty = phases.hasPhases ? phases.newWindows : quantities.totals.windowCount;
  if (doorQty > 0) {
    push({
      id: 'open-doors',
      code: '04.01',
      category: 'openings',
      description: translate(language, 'budget.doors'),
      unit: 'ud',
      quantity: doorQty,
      unitPrice: rates.newDoorUd,
    });
  }
  if (windowQty > 0) {
    push({
      id: 'open-windows',
      code: '04.02',
      category: 'openings',
      description: translate(language, 'budget.windows'),
      unit: 'ud',
      quantity: windowQty,
      unitPrice: rates.newWindowUd,
    });
  }

  // Explicit item prices from details.price (synced with room name & store link)
  let explicitIdx = 1;
  for (const floor of project.floors) {
    const faces = resolveRoomGeometry(floor);
    for (const item of [...floor.furniture, ...floor.doors, ...floor.windows, ...floor.rooms]) {
      const price = item.details?.price;
      if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
        const isFurniture = 'catalogId' in item;
        const isOpening = 'wallId' in item;
        const label = 'name' in item && item.name
          ? item.name
          : isFurniture
            ? (getCatalogItem(item.catalogId)?.name ?? item.catalogId)
            : item.id;
        const roomInfo = isFurniture
          ? resolveItemRoom(faces, { position: item.position }, '')
          : isOpening
            ? resolveItemRoom(faces, { wallId: item.wallId }, '')
            : { roomId: item.id, roomName: '' };
        const roomSuffix = roomInfo.roomName ? ` — ${roomInfo.roomName}` : '';
        const link = itemLinkHref(item.details?.link) ?? undefined;
        push({
          id: `item-${item.id}`,
          code: `05.${String(explicitIdx++).padStart(2, '0')}`,
          category: 'furniture',
          description: `${label}${roomSuffix} (${floor.name})`,
          unit: 'ud',
          quantity: 1,
          unitPrice: price,
          ...(roomInfo.roomName ? { roomName: roomInfo.roomName } : {}),
          ...(link ? { link } : {}),
        });
      }
    }
  }

  const byCategory: Record<BudgetCategory, number> = {
    demolition: 0,
    masonry: 0,
    finishes: 0,
    openings: 0,
    furniture: 0,
  };
  for (const item of items) {
    byCategory[item.category] = r2(byCategory[item.category] + item.subtotal);
  }
  const netTotal = r2(items.reduce((sum, item) => sum + item.subtotal, 0));
  const taxAmount = r2(netTotal * (Math.max(0, rates.taxPct) / 100));
  const grandTotal = r2(netTotal + taxAmount);

  return { currency: rates.currency, taxPct: rates.taxPct, items, byCategory, netTotal, taxAmount, grandTotal };
}

function escapeCsv(value: string | number): string {
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildBudgetCsv(budget: ProjectBudget, language: Locale = 'en'): string {
  const lines = [
    [
      translate(language, 'budget.colCode'),
      'Category',
      translate(language, 'budget.colItem'),
      translate(language, 'budget.colUnit'),
      translate(language, 'budget.colQty'),
      `${translate(language, 'budget.colUnitPrice')} (${budget.currency})`,
      `${translate(language, 'budget.colSubtotal')} (${budget.currency})`,
    ].join(','),
    ...budget.items.map((item) =>
      [item.code, item.category, item.description, item.unit, item.quantity, item.unitPrice, item.subtotal].map(escapeCsv).join(','),
    ),
    '',
    ['', '', translate(language, 'budget.net'), '', '', '', budget.netTotal].map(escapeCsv).join(','),
    ['', '', translate(language, 'budget.tax', { pct: budget.taxPct }), '', '', '', budget.taxAmount].map(escapeCsv).join(','),
    ['', '', translate(language, 'budget.total'), '', '', '', budget.grandTotal].map(escapeCsv).join(','),
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadBudgetCsv(budget: ProjectBudget, projectName: string, language: Locale = 'en'): void {
  const csv = buildBudgetCsv(budget, language);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safe = (projectName || 'floorplan').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'floorplan';
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safe}-budget.csv`;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
