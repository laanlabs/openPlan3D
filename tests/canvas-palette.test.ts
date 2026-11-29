import { describe, expect, it } from 'vitest';
import { asVisibleOnDark, canvasPalette, contrastRatio, DARK_CANVAS, LIGHT_CANVAS, paletteOf, provideLightFrame, withLightFrame, type CanvasPalette } from '$lib/utils/canvasPalette';
import { drawColumn, drawDoorOnWall, drawFurnitureItem, drawRooms, drawStair, drawTextAnnotations, drawWall, drawWindowOnWall } from '$lib/utils/canvasRenderer';
import { get } from 'svelte/store';
import { projectSettings } from '$lib/stores/settings';
import type { CanvasState } from '$lib/utils/canvasInteraction';
import type { Floor, Wall } from '$lib/models/types';

// Issue #164: the editor was dark in dark mode except for the plan canvas, which stayed white.

// No browser storage here, so these are the settings a new user has.
const defaultSettings = get(projectSettings);

/** A canvas context that only records the colours it is given. */
function recorder() {
  const colours: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_, key) => key === 'measureText' ? () => ({ width: 10 }) : key === 'createPattern' ? () => null : () => {},
    set: (_, key, value) => { if ((key === 'fillStyle' || key === 'strokeStyle') && typeof value === 'string') colours.push(value); return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, colours };
}

const wall: Wall = { id: 'w', start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, thickness: 15, height: 280, color: '#444444' };
const floor = {
  id: 'f', name: 'Ground', level: 0, walls: [wall], rooms: [], furniture: [], stairs: [], columns: [], guides: [], measurements: [], annotations: [], groups: [],
  doors: [{ id: 'd', wallId: 'w', position: 0.3, width: 90, height: 210, type: 'single', swingDirection: 'left' }],
  windows: [{ id: 'n', wallId: 'w', position: 0.7, width: 120, height: 120, sillHeight: 90, type: 'standard' }],
  textAnnotations: [{ id: 't', x: 0, y: 0, text: 'Note', fontSize: 16, rotation: 0, color: '#1e293b' }],
} as unknown as Floor;

/** Everything the plan draws for one small floor, with the given palette or (as every export does) none. */
function drawn(palette?: CanvasPalette) {
  const { ctx, colours } = recorder();
  const cs: CanvasState = { ctx, width: 800, height: 600, zoom: 1, camX: 0, camY: 0, ...(palette ? { palette } : {}) };
  drawRooms(cs, floor, [{ id: 'r', name: 'Room', walls: ['w'], floorTexture: 'none', area: 12 }], null, true, true, { ...defaultSettings, showInternalDimensions: true }, new Map([['r', [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }]]]));
  drawWall(cs, wall, false, true, defaultSettings, [wall]);
  drawDoorOnWall(cs, wall, floor.doors[0]);
  drawWindowOnWall(cs, wall, floor.windows[0]);
  drawFurnitureItem(cs, { id: 'i', catalogId: 'sym_switch', position: { x: 100, y: 100 }, rotation: 0 } as never, false);
  drawStair(cs, { id: 's', position: { x: 0, y: 0 }, rotation: 0, width: 100, depth: 300, riserCount: 14, stairType: 'straight', direction: 'up' }, false);
  drawColumn(cs, { id: 'c', position: { x: 0, y: 0 }, rotation: 0, shape: 'round', diameter: 30, height: 280, color: '#cccccc' }, false);
  drawTextAnnotations(cs, floor, null, null);
  return colours;
}

describe('plan canvas palette', () => {
  it('follows the theme', () => {
    expect(canvasPalette('light')).toBe(LIGHT_CANVAS);
    expect(canvasPalette('dark')).toBe(DARK_CANVAS);
    expect(contrastRatio(DARK_CANVAS.background, '#ffffff')!).toBeGreaterThan(15);
    expect(contrastRatio(LIGHT_CANVAS.background, '#000000')!).toBeGreaterThan(15);
  });

  it('gives a drawing surface without a palette the light one, so exports never follow the theme', () => {
    expect(paletteOf({})).toBe(LIGHT_CANVAS);
    expect(paletteOf({ palette: DARK_CANVAS })).toBe(DARK_CANVAS);
    const exported = drawn(), light = drawn(LIGHT_CANVAS), dark = drawn(DARK_CANVAS);
    expect(exported).toEqual(light);
    expect(dark).not.toEqual(light);
    // The colours every export has used so far.
    for (const colour of ['#404040', '#333333', '#fafafa', '#444', '#666', '#555', '#374151', '#9ca3af', '#b0b8c4', '#1e293b', '#ffffff', '#e5e7eb80']) expect(exported).toContain(colour);
    expect(dark).toContain(DARK_CANVAS.wallFill);
    expect(dark).not.toContain('#404040');
  });

  it('keeps every dark line and label clear of the dark background', () => {
    const inks: (keyof CanvasPalette)[] = ['wallFill', 'wallStroke', 'wallSelectedFill', 'door', 'doorArc', 'outline', 'caption', 'roomLabel', 'roomSize', 'entourage', 'rulerText'];
    for (const ink of inks) expect(contrastRatio(DARK_CANVAS[ink] as string, DARK_CANVAS.background)!, ink).toBeGreaterThanOrEqual(3);
    for (const ink of ['elevationInk', 'elevationOutline', 'elevationDoorStroke', 'elevationWindowStroke'] as const) expect(contrastRatio(DARK_CANVAS[ink], DARK_CANVAS.elevationFace)!, ink).toBeGreaterThanOrEqual(3);
    // Unselected and selected walls must still differ.
    expect(DARK_CANVAS.wallFill).not.toBe(DARK_CANVAS.wallSelectedFill);
  });

  it('draws a flipped stair in the same colours as an unflipped one', () => {
    for (const stairType of ['l-shaped', 'u-shaped', 'spiral'] as const) for (const palette of [LIGHT_CANVAS, DARK_CANVAS]) {
      const colours = (flipped: boolean) => {
        const { ctx, colours } = recorder();
        drawStair({ ctx, width: 800, height: 600, zoom: 1, camX: 0, camY: 0, palette }, { id: 's', position: { x: 0, y: 0 }, rotation: 0, width: 100, depth: 300, riserCount: 14, stairType, direction: 'up', flipped }, false);
        return colours;
      };
      expect(colours(true), `${stairType} ${palette.dark ? 'dark' : 'light'}`).toEqual(colours(false));
      expect(colours(true)).toContain(palette.outline);
    }
  });

  it('draws nothing dark on the dark canvas for a default floor', () => {
    for (const colour of drawn(DARK_CANVAS)) {
      const ratio = contrastRatio(colour.slice(0, 7), DARK_CANVAS.background);
      // Fills that match the background (gaps, plates) and translucent tints are surfaces, not ink.
      if (ratio === null || colour.length > 7 || colour === DARK_CANVAS.gap || colour === DARK_CANVAS.paper) continue;
      expect(ratio, colour).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('colours that belong to the project', () => {
  const onLight = (colour: string) => contrastRatio(colour, LIGHT_CANVAS.background)!;
  const onDark = (colour: string) => contrastRatio(colour, DARK_CANVAS.background)!;

  it('are left alone on the light canvas', () => {
    for (const colour of ['#1e293b', '#000000', '#ff0000', 'rebeccapurple']) expect(LIGHT_CANVAS.legible(colour)).toBe(colour);
  });

  it('turns the default dimension and text colour into a light equivalent on dark', () => {
    const shown = DARK_CANVAS.legible(defaultSettings.dimensionLineColor);
    expect(shown).not.toBe(defaultSettings.dimensionLineColor);
    expect(onDark(shown)).toBeGreaterThanOrEqual(onLight(defaultSettings.dimensionLineColor) - 0.3);
    expect(onDark(shown)).toBeGreaterThan(12);
  });

  it('keeps a picked colour that already reads at least as well on dark', () => {
    for (const colour of ['#ffffff', '#facc15', '#ef4444', '#3b82f6', '#22c55e', '#f97316']) expect(asVisibleOnDark(colour), colour).toBe(colour);
  });

  it('lightens a picked dark colour to the contrast it had on the light canvas, keeping its hue', () => {
    expect(asVisibleOnDark('#000000')).toBe('#ffffff');
    for (const colour of ['#1e3a8a', '#166534', '#7f1d1d', '#422006', '#374151', '#475569']) {
      const shown = asVisibleOnDark(colour);
      expect(onDark(shown), colour).toBeGreaterThanOrEqual(Math.min(onLight(colour), 17) - 0.3);
      expect(onDark(shown), colour).toBeLessThanOrEqual(onLight(colour) + 0.5);
    }
    const channels = (colour: string) => [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16));
    const [r, g, b] = channels(asVisibleOnDark('#1e3a8a'));
    expect(b).toBeGreaterThan(g); expect(g).toBeGreaterThan(r); // still a blue
    const [red, green] = channels(asVisibleOnDark('#7f1d1d'));
    expect(red).toBeGreaterThan(green); // still a red
  });

  it('keeps transparency, accepts short hex and passes other notations through', () => {
    expect(asVisibleOnDark('#1e293b80')).toMatch(/^#[0-9a-f]{6}80$/);
    expect(asVisibleOnDark('#1e293b80').slice(0, 7)).toBe(asVisibleOnDark('#1e293b'));
    expect(asVisibleOnDark('#000')).toBe('#ffffff');
    expect(asVisibleOnDark('#fff')).toBe('#fff');
    for (const colour of ['rgb(0, 0, 0)', 'black', '', 'not a colour']) expect(asVisibleOnDark(colour)).toBe(colour);
    expect(contrastRatio('black', '#fff')).toBeNull();
  });
});

describe('copies of the screen', () => {
  it('are taken from the light frame of a themed canvas, and directly from any other canvas', () => {
    const themed = {} as HTMLCanvasElement, plain = {} as HTMLCanvasElement;
    const order: string[] = [];
    provideLightFrame(themed, use => { order.push('light'); use(); order.push('restored'); });
    withLightFrame(themed, () => order.push('copied'));
    withLightFrame(plain, () => order.push('plain'));
    expect(order).toEqual(['light', 'copied', 'restored', 'plain']);
  });
});
