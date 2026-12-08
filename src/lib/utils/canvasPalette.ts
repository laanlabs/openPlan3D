/**
 * Colours of the on-screen 2D editor: plan canvas, rulers, mini-map and elevation view.
 *
 * Drawing code reads a palette from its CanvasState. A CanvasState without one (every export,
 * the print sheet, the PDF) gets LIGHT_CANVAS, so what is saved, shared or printed never follows
 * the theme. Colours that read well on both backgrounds (selection blue, measurement red, guides)
 * stay literals in the drawing code.
 */
export interface CanvasPalette {
  dark: boolean;
  background: string;
  /** Gap a door or window cuts in a wall. */
  gap: string;
  gridMinor: string;
  gridMajor: string;
  rulerFill: string;
  rulerCorner: string;
  /** Ruler borders and minor ticks. */
  rulerLine: string;
  rulerTick: string;
  rulerText: string;
  wallFill: string;
  wallStroke: string;
  wallSelectedFill: string;
  wallSelectedStroke: string;
  /** The padlock on a locked wall: its disc and its outline and glyph. */
  lockBadge: string;
  lockInk: string;
  /** Door leaves, jambs and hinges. */
  door: string;
  doorArc: string;
  /** Dashed tracks, thresholds and slide arrows. */
  doorHint: string;
  /** Window frames, stair and column outlines, mini-map walls. */
  outline: string;
  stairFill: string;
  stairSelectedFill: string;
  /** Furniture captions and stair labels. */
  caption: string;
  roomLabel: string;
  roomSize: string;
  entourage: string;
  /** Opaque white parts of furniture symbols: basins, switch plates. */
  paper: string;
  minimapFill: string;
  minimapBorder: string;
  elevationFace: string;
  elevationGrid: string;
  elevationOutline: string;
  /** Elevation floor line, dimension lines and their text. */
  elevationInk: string;
  /** Behind elevation dimension text; matches the elevation view's own background. */
  elevationLabel: string;
  elevationDoorFill: string;
  elevationDoorStroke: string;
  elevationWindowFill: string;
  elevationWindowStroke: string;
  /** The keyboard cursor's crosshair, and the halo that keeps it readable over walls and furniture. */
  keyCursor: string;
  keyCursorHalo: string;
  /**
   * A colour that belongs to the project or the settings (text notes, dimension lines, furniture),
   * as drawn on this canvas. Saved values are never changed.
   */
  legible(color: string): string;
}

export const LIGHT_CANVAS: CanvasPalette = {
  dark: false,
  background: '#f8f9fa',
  gap: '#fafafa',
  gridMinor: '#e8eaed',
  gridMajor: '#d1d5db',
  rulerFill: '#f1f3f5',
  rulerCorner: '#e5e7eb',
  rulerLine: '#d1d5db',
  rulerTick: '#9ca3af',
  rulerText: '#6b7280',
  wallFill: '#404040',
  wallStroke: '#333333',
  wallSelectedFill: '#93c5fd',
  wallSelectedStroke: '#3b82f6',
  lockBadge: '#fef3c7',
  lockInk: '#92400e',
  door: '#444',
  doorArc: '#666',
  doorHint: '#999',
  outline: '#555',
  stairFill: '#e5e7eb80',
  stairSelectedFill: '#bfdbfe80',
  caption: '#374151',
  roomLabel: '#9ca3af',
  roomSize: '#b0b8c4',
  entourage: '#4b5563',
  paper: '#ffffff',
  minimapFill: '#f0f1f3',
  minimapBorder: '#cbd5e1',
  elevationFace: '#f8fafc',
  elevationGrid: '#e2e8f0',
  elevationOutline: '#475569',
  elevationInk: '#1e293b',
  elevationLabel: '#ffffff',
  elevationDoorFill: '#fef3c7',
  elevationDoorStroke: '#b45309',
  elevationWindowFill: '#dbeafe',
  elevationWindowStroke: '#2563eb',
  keyCursor: '#be123c',
  keyCursorHalo: '#ffffff',
  legible: color => color,
};

export const DARK_CANVAS: CanvasPalette = {
  dark: true,
  background: '#111827',
  gap: '#111827',
  gridMinor: '#1a2332',
  gridMajor: '#273142',
  rulerFill: '#1f2937',
  rulerCorner: '#111827',
  rulerLine: '#374151',
  rulerTick: '#6b7280',
  rulerText: '#9ca3af',
  wallFill: '#aab3c0',
  wallStroke: '#d5dae1',
  wallSelectedFill: '#3b82f6',
  wallSelectedStroke: '#93c5fd',
  lockBadge: '#422006',
  lockInk: '#fcd34d',
  door: '#d1d5db',
  doorArc: '#9ca3af',
  doorHint: '#6b7280',
  outline: '#cbd5e1',
  stairFill: '#37415180',
  stairSelectedFill: '#1d4ed880',
  caption: '#d1d5db',
  roomLabel: '#cbd5e1',
  roomSize: '#8b95a5',
  entourage: '#b6bfcc',
  paper: '#1f2937',
  minimapFill: '#1f2937',
  minimapBorder: '#4b5563',
  elevationFace: '#273244',
  elevationGrid: '#374357',
  elevationOutline: '#94a3b8',
  elevationInk: '#e2e8f0',
  // html.dark gives the elevation view's bg-white this colour (app.css).
  elevationLabel: '#1f2937',
  elevationDoorFill: '#4a3a16',
  elevationDoorStroke: '#f59e0b',
  elevationWindowFill: '#1e3a5f',
  elevationWindowStroke: '#60a5fa',
  keyCursor: '#fda4af',
  keyCursorHalo: '#111827',
  legible: color => asVisibleOnDark(color),
};

export function canvasPalette(theme: 'light' | 'dark'): CanvasPalette {
  return theme === 'dark' ? DARK_CANVAS : LIGHT_CANVAS;
}

/** Palette of a drawing surface; light unless the surface asked for another. */
export function paletteOf(cs: { palette?: CanvasPalette }): CanvasPalette {
  return cs.palette ?? LIGHT_CANVAS;
}

const lightFrames = new WeakMap<HTMLCanvasElement, (use: () => void) => void>();

/** A themed on-screen canvas says how to show its light frame while something copies it. */
export function provideLightFrame(canvas: HTMLCanvasElement, frame: (use: () => void) => void): void {
  lightFrames.set(canvas, frame);
}

/** Runs `use` while `canvas` shows its light-palette frame, so a copy of the screen (the library thumbnail) never follows the theme. */
export function withLightFrame(canvas: HTMLCanvasElement, use: () => void): void {
  const frame = lightFrames.get(canvas);
  if (frame) frame(use); else use();
}

type RGB = [number, number, number];

/** #rgb, #rrggbb and #rrggbbaa; other notations are left to the canvas. */
function parseHex(color: string): { rgb: RGB; alpha: string } | null {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(color);
  if (short) return { rgb: [1, 2, 3].map(i => parseInt(short[i] + short[i], 16)) as RGB, alpha: '' };
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i.exec(color);
  return long ? { rgb: [1, 2, 3].map(i => parseInt(long[i], 16)) as RGB, alpha: long[4] ?? '' } : null;
}

/** WCAG relative luminance. */
function luminance([r, g, b]: RGB): number {
  const linear = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG contrast ratio of two hex colours (1 to 21), or null when either is not hex. */
export function contrastRatio(a: string, b: string): number | null {
  const first = parseHex(a), second = parseHex(b);
  if (!first || !second) return null;
  const la = luminance(first.rgb), lb = luminance(second.rgb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function toHsl([r, g, b]: RGB): [number, number, number] {
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r / 255 ? ((g - b) / 255 / d) % 6 : max === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

function fromHsl(h: number, s: number, l: number): RGB {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map(v => Math.round((v + m) * 255)) as RGB;
}

const visibleOnDark = new Map<string, string>();

/**
 * The same colour, lightened only as far as needed to stand out from the dark canvas as much as it
 * does from the light one. Hue and saturation are kept, so a navy note turns sky blue and the
 * default near-black dimension colour turns near-white, while colours that already read at least
 * as well on dark (red, yellow, white) are returned unchanged.
 */
export function asVisibleOnDark(color: string): string {
  const known = visibleOnDark.get(color);
  if (known) return known;
  const parsed = parseHex(color);
  let result = color;
  if (parsed) {
    const light = luminance(parseHex(LIGHT_CANVAS.background)!.rgb), dark = luminance(parseHex(DARK_CANVAS.background)!.rgb);
    const own = luminance(parsed.rgb);
    const onLight = (Math.max(own, light) + 0.05) / (Math.min(own, light) + 0.05);
    // White is the most a colour can reach; black on the light canvas asks for slightly more.
    const wanted = Math.min(1, onLight * (dark + 0.05) - 0.05);
    if (own < wanted - 1e-4) {
      const [h, s, l] = toHsl(parsed.rgb);
      let low = l, high = 1;
      for (let i = 0; i < 20; i++) {
        const mid = (low + high) / 2;
        if (luminance(fromHsl(h, s, mid)) < wanted) low = mid; else high = mid;
      }
      result = '#' + fromHsl(h, s, high).map(v => v.toString(16).padStart(2, '0')).join('') + parsed.alpha;
    }
  }
  // Colours come from a handful of settings and catalogue entries; free-form picks are bounded here.
  if (visibleOnDark.size > 2000) visibleOnDark.clear();
  visibleOnDark.set(color, result);
  return result;
}
