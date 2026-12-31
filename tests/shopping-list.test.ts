import { describe, expect, it } from 'vitest';
import { createRoomOp } from '$lib/utils/agentHighLevelOps';
import { DEFAULT_BUDGET_RATES, computeProjectBudget } from '$lib/utils/budgetEngine';
import { generateProjectDossierPdf } from '$lib/utils/dossierPdf';
import { buildShoppingList, buildShoppingListCsv } from '$lib/utils/shoppingList';
import { roomProject } from './fixtures/project';

function makeShoppingProject() {
  let p = roomProject();
  p = createRoomOp(p, { name: 'Salon', x: 1000, y: 0, widthCm: 400, depthCm: 300 }).project;
  p = createRoomOp(p, { name: 'Dormitorio', x: 1600, y: 0, widthCm: 350, depthCm: 300 }).project;
  p.floors[0].furniture.push(
    {
      id: 'sofa-1',
      catalogId: 'sofa',
      position: { x: 1200, y: 150 },
      rotation: 0,
      scale: { x: 1, y: 1, z: 1 },
      details: { price: 899.5, link: 'https://www.ikea.com/es/es/p/sofa-123/' },
    },
    {
      id: 'table-1',
      catalogId: 'coffee_table',
      position: { x: 1200, y: 230 },
      rotation: 0,
      scale: { x: 1, y: 1, z: 1 },
      details: { price: 150 },
    },
    {
      id: 'bed-1',
      catalogId: 'bed_queen',
      position: { x: 1750, y: 150 },
      rotation: 0,
      scale: { x: 1, y: 1, z: 1 },
      details: { price: 650, link: 'https://store.example.com/bed' },
    },
    {
      id: 'loose-1',
      catalogId: 'chair',
      position: { x: 3000, y: 2000 },
      rotation: 0,
      scale: { x: 1, y: 1, z: 1 },
      details: { price: 100 },
    },
    {
      id: 'sym-1',
      catalogId: 'sym_outlet',
      position: { x: 1100, y: 100 },
      rotation: 0,
      scale: { x: 1, y: 1, z: 1 },
      details: { price: 50 },
    },
  );
  return p;
}

describe('shoppingList & budget/dossier sync', () => {
  it('groups furniture by room, excludes 2D symbols, computes subtotals, and validates links', () => {
    const project = makeShoppingProject();
    const summary = buildShoppingList(project, { unassignedLabel: 'Unassigned' });

    expect(summary.totalItems).toBe(4); // sym_outlet excluded
    expect(summary.pricedItems).toBe(4);
    expect(summary.linkedItems).toBe(2);
    expect(summary.grandTotal).toBe(1799.5);

    const salon = summary.groups.find((g) => g.roomName === 'Salon')!;
    expect(salon).toBeDefined();
    expect(salon.subtotal).toBe(1049.5);
    expect(salon.items.find((i) => i.id === 'sofa-1')?.linkHost).toBe('ikea.com');

    const bedroom = summary.groups.find((g) => g.roomName === 'Dormitorio')!;
    expect(bedroom).toBeDefined();
    expect(bedroom.subtotal).toBe(650);

    const unassigned = summary.groups.find((g) => g.roomId === null)!;
    expect(unassigned.subtotal).toBe(100);

    const csv = buildShoppingListCsv(summary, 'EUR');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Salon — Subtotal');
    expect(csv).toContain('ikea.com');
    expect(csv).toContain('1799.5');
  });

  it('syncs room names and store links into budgetEngine and adds a PDF shopping list page', () => {
    const project = makeShoppingProject();
    const budget = computeProjectBudget(project, DEFAULT_BUDGET_RATES);
    const sofaLine = budget.items.find((i) => i.id === 'item-sofa-1')!;
    expect(sofaLine).toBeDefined();
    expect(sofaLine.roomName).toBe('Salon');
    expect(sofaLine.link).toBe('https://www.ikea.com/es/es/p/sofa-123/');
    expect(sofaLine.description).toContain('Salon');

    const pdf = generateProjectDossierPdf(project, {
      presentation: {
        theme: 'watercolor',
        paperSize: 'a4',
        orientation: 'landscape',
        scale: 'auto',
        title: 'Test Dossier',
        subtitle: '',
        coordinates: '',
        sheetTitle: 'Plan',
        showShadows: true,
        showDimensions: true,
        showFurniture: true,
        showCompass: true,
        showTitleBlock: true,
      },
      rates: DEFAULT_BUDGET_RATES,
      includeBudget: true,
      includePhases: true,
    }, 'en');
    // Cover + Rooms/Phases + Budget + Shopping List = at least 4 pages (headless without canvas skips sheet page)
    expect(pdf.getNumberOfPages()).toBeGreaterThanOrEqual(4);
  });
});
