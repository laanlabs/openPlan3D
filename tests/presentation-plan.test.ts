import { describe, expect, it, vi } from 'vitest';
import {
  PRESENTATION_THEMES,
  buildPresentationAiPrompt,
  computeGraphicScaleBar,
  resolvePresentationRoomFill,
  type PresentationOptions,
} from '$lib/utils/presentationStyles';
import { renderPresentationSheet } from '$lib/utils/presentationPlanRenderer';
import { createRoomOp } from '$lib/utils/agentHighLevelOps';
import { roomProject } from './fixtures/project';

function createMockCanvas() {
  const texts: string[] = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    setLineDash: vi.fn(),
    drawImage: vi.fn(),
    measureText: (text: string) => ({ width: text.length * 7 }),
    fillText: vi.fn((text: string) => { texts.push(String(text)); }),
    strokeText: vi.fn(),
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => ctx),
    toDataURL: vi.fn(() => 'data:image/png;base64,iVBORw0KGgo='),
  };
  return { canvas: canvas as unknown as HTMLCanvasElement, ctx, texts };
}

describe('presentationStyles', () => {
  it('resolves room fills across themes, water names, room types, and textures', () => {
    const wc = PRESENTATION_THEMES.watercolor;
    expect(resolvePresentationRoomFill({ name: 'Piscina', roomType: 'outdoor', floorTexture: 'none' }, wc)).toBe(wc.roomWater);
    expect(resolvePresentationRoomFill({ name: 'Jardín', roomType: 'outdoor', floorTexture: 'none' }, wc)).toBe(wc.roomOutdoor);
    expect(resolvePresentationRoomFill({ name: 'Garaje', roomType: 'garage', floorTexture: 'none' }, wc)).toBe(wc.roomGarage);
    expect(resolvePresentationRoomFill({ name: 'Salón', roomType: 'indoor', floorTexture: 'light-oak' }, wc)).toBe(wc.roomWood);
    expect(resolvePresentationRoomFill({ name: 'Baño', roomType: 'indoor', floorTexture: 'ceramic-white' }, wc)).toBe(wc.roomTile);
    expect(resolvePresentationRoomFill({ name: 'Custom', roomType: 'indoor', color: '#e0f7fa', floorTexture: 'none' }, wc)).toBe('#e0f7fa');
    for (const floorTexture of ['herringbone-oak', 'dark-herringbone', 'cork']) {
      expect(resolvePresentationRoomFill({ name: 'Room', roomType: 'indoor', floorTexture }, wc), floorTexture).toBe(wc.roomWood);
    }
    for (const floorTexture of ['travertine', 'terrazzo', 'limestone', 'granite', 'onyx']) {
      expect(resolvePresentationRoomFill({ name: 'Room', roomType: 'indoor', floorTexture }, wc), floorTexture).toBe(wc.roomTile);
    }

    const bp = PRESENTATION_THEMES.blueprint;
    expect(resolvePresentationRoomFill({ name: 'Pool', roomType: 'outdoor', floorTexture: 'none' }, bp)).toBe(bp.roomWater);
    expect(resolvePresentationRoomFill({ name: 'Hall', roomType: 'indoor', floorTexture: 'light-oak' }, bp)).toBe(bp.roomDefaultIndoor);
  });

  it('computes clean architectural graphic scale bars for metric and imperial units', () => {
    const metric = computeGraphicScaleBar(2.5, 220, 'metric');
    expect(metric.unitLabel).toBe('m');
    expect(metric.totalPx).toBeLessThanOrEqual(220);
    expect(metric.ticks[0].label).toBe('0');
    expect(metric.ticks[3].label).toBe(String(metric.totalValue));

    const imperial = computeGraphicScaleBar(2.5, 220, 'imperial');
    expect(imperial.unitLabel).toBe('ft');
    expect(imperial.totalPx).toBeLessThanOrEqual(220);
  });

  it('builds AI illustration prompts preserving geometry and omitting baked borders', () => {
    const wcPrompt = buildPresentationAiPrompt('watercolor-site', 'terracotta roof');
    expect(wcPrompt).toMatch(/watercolor/i);
    expect(wcPrompt).toMatch(/terracotta roof/);
    expect(wcPrompt).toMatch(/STRICTLY preserve/i);
    expect(wcPrompt).toMatch(/Do NOT add text labels/i);
    expect(buildPresentationAiPrompt('photoreal-topdown')).toMatch(/photorealistic/i);
    expect(buildPresentationAiPrompt('marker-sketch')).toMatch(/Copic/i);
    expect(buildPresentationAiPrompt('scale-model')).toMatch(/balsa wood/i);
  });
});

describe('renderPresentationSheet', () => {
  it('renders a watercolor sheet with title block, area summary, scale bar, and compass rose', () => {
    const project = createRoomOp(roomProject(), { name: 'Piscina', x: 500, y: 0, widthCm: 350, depthCm: 250, roomType: 'outdoor' }).project;
    project.north = { angle: 15 };
    const { canvas, texts } = createMockCanvas();
    const options: PresentationOptions = {
      theme: 'watercolor',
      paperSize: 'a3',
      orientation: 'landscape',
      scale: 'auto',
      title: 'Parcela Residencial',
      subtitle: 'Cambre, A Coruña',
      coordinates: '43.3510, -8.3377',
      sheetTitle: 'Planta General',
      showShadows: true,
      showDimensions: true,
      showFurniture: true,
      showCompass: true,
      showTitleBlock: true,
    };

    const result = renderPresentationSheet(canvas, project, options, 'es');
    expect(result).toMatchObject({ width: 2400, height: 1700 });
    expect(texts).toContain('PARCELA RESIDENCIAL');
    expect(texts).toContain('Cambre, A Coruña');
    expect(texts).toContain('CUADRO DE SUPERFICIES');
    expect(texts).toContain('PLANTA GENERAL');
    expect(texts).toContain('N');
    expect(texts.some((s) => /^1:\d+$/.test(s))).toBe(true);
  });

  it('handles an empty project without throwing', () => {
    const empty = roomProject();
    empty.floors[0].walls = [];
    empty.floors[0].rooms = [];
    const { canvas } = createMockCanvas();
    const res = renderPresentationSheet(canvas, empty, {
      theme: 'blueprint',
      paperSize: 'a4',
      orientation: 'portrait',
      scale: 100,
      title: 'Empty',
      subtitle: '',
      coordinates: '',
      sheetTitle: 'Plan',
      showShadows: false,
      showDimensions: false,
      showFurniture: false,
      showCompass: false,
      showTitleBlock: true,
    }, 'en');
    expect(res).toMatchObject({ width: 1700, height: 2400 });
  });
});
