import { describe, expect, it } from 'vitest';
import { readProject } from '$lib/utils/projectValidation';
import { computeRenovationSummary, effectivePhase, isVisibleInPhaseView } from '$lib/utils/renovationPhase';
import { DEFAULT_BUDGET_RATES, buildBudgetCsv, computeProjectBudget } from '$lib/utils/budgetEngine';
import { generateProjectDossierPdf } from '$lib/utils/dossierPdf';
import { addOpeningOp, createRoomOp } from '$lib/utils/agentHighLevelOps';
import { roomProject } from './fixtures/project';

describe('renovation phasing', () => {
  it('validates optional phase fields on walls, doors, and windows', () => {
    const p: any = roomProject();
    p.floors[0].walls[0].phase = 'demolish';
    p.floors[0].walls[1].phase = 'new';
    const validated = readProject(p);
    expect(validated.floors[0].walls[0].phase).toBe('demolish');
    expect(effectivePhase(validated.floors[0].walls[2])).toBe('existing');

    p.floors[0].walls[0].phase = 'invalid_phase';
    expect(() => readProject(p)).toThrow(/phase/i);
  });

  it('filters phase views and aggregates renovation quantities', () => {
    expect(isVisibleInPhaseView('existing', 'existing')).toBe(true);
    expect(isVisibleInPhaseView('demolish', 'demolition')).toBe(true);
    expect(isVisibleInPhaseView('demolish', 'proposed')).toBe(false);
    expect(isVisibleInPhaseView('new', 'existing')).toBe(false);
    expect(isVisibleInPhaseView('new', 'proposed')).toBe(true);

    const base = addOpeningOp(roomProject(), { wallId: 'a-0', kind: 'door', widthCm: 90, heightCm: 210 }).project;
    base.floors[0].walls[0].phase = 'demolish';
    base.floors[0].walls[1].phase = 'new';
    base.floors[0].doors[0].phase = 'demolish';
    const summary = computeRenovationSummary(base);
    expect(summary.hasPhases).toBe(true);
    expect(summary.demolishWallLengthM).toBe(4);
    expect(summary.newWallLengthM).toBe(3);
    expect(summary.demolishDoors).toBe(1);
  });
});

describe('budgetEngine & dossierPdf', () => {
  it('computes itemized budget with waste, explicit prices, and tax, and exports CSV', () => {
    const withRoom = createRoomOp(roomProject(), { name: 'Salon', x: 0, y: 0, widthCm: 400, depthCm: 300 }).project;
    withRoom.floors[0].walls[0].phase = 'demolish';
    withRoom.floors[0].walls[1].phase = 'new';
    withRoom.floors[0].furniture.push({
      id: 'sofa-1',
      catalogId: 'sofa',
      position: { x: 200, y: 150 },
      rotation: 0,
      scale: { x: 1, y: 1, z: 1 },
      details: { price: 1200 },
    });

    const budget = computeProjectBudget(withRoom, { ...DEFAULT_BUDGET_RATES, taxPct: 21, flooringWastePct: 10 });
    expect(budget.byCategory.demolition).toBeGreaterThan(0);
    expect(budget.byCategory.masonry).toBeGreaterThan(0);
    expect(budget.byCategory.finishes).toBeGreaterThan(0);
    expect(budget.byCategory.furniture).toBe(1200);
    expect(budget.taxAmount).toBeCloseTo(budget.netTotal * 0.21, 1);
    expect(budget.grandTotal).toBeCloseTo(budget.netTotal + budget.taxAmount, 1);

    const csv = buildBudgetCsv(budget);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('01.01');
    expect(csv).toContain('TOTAL');

    const esBudget = computeProjectBudget(withRoom, { ...DEFAULT_BUDGET_RATES, taxPct: 21, flooringWastePct: 10 }, 'centerline', 'es');
    expect(esBudget.items.some((i) => i.description.includes('Suministro y colocación de solado'))).toBe(true);
    expect(esBudget.items.some((i) => i.description.includes('pintura'))).toBe(true);
    const esCsv = buildBudgetCsv(esBudget, 'es');
    expect(esCsv).toContain('Base imponible');
    expect(esCsv).toContain('IVA (21%)');
  });

  it('generates a multi-page client dossier PDF', () => {
    const project = createRoomOp(roomProject(), { name: 'Salon', x: 0, y: 0, widthCm: 400, depthCm: 300 }).project;
    const pdf = generateProjectDossierPdf(project, {
      presentation: {
        theme: 'watercolor',
        paperSize: 'a4',
        orientation: 'landscape',
        scale: 'auto',
        title: 'Reforma Integral',
        subtitle: 'A Coruña',
        coordinates: '43.35, -8.34',
        sheetTitle: 'Planta',
        showShadows: true,
        showDimensions: true,
        showFurniture: true,
        showCompass: true,
        showTitleBlock: true,
      },
      rates: DEFAULT_BUDGET_RATES,
      includeBudget: true,
      includePhases: true,
    }, 'es');
    expect(pdf.getNumberOfPages()).toBeGreaterThanOrEqual(3);
  });
});
