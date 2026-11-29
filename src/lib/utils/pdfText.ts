import type { jsPDF } from 'jspdf';

/**
 * Text in exported PDFs. jsPDF's built-in Helvetica is a WinAnsi font: Latin-1 and a few
 * typographic extras. It writes anything else (Japanese, Greek, Polish ł, an emoji) as
 * two-byte codes that the font shows as garbage. Such a line is drawn by the browser
 * with system fonts instead and placed as an image at the same position and size, so every
 * script the device can display also prints, with nothing to download. Covered text stays
 * vector text: sharp at any zoom, selectable and searchable. An image line is neither.
 */

// Windows-1252 characters outside Latin-1 that jsPDF maps for its built-in fonts.
const WIN_ANSI_EXTRA = new Set([...'ƒ–—‘’‚“”„†‡•…€‰‹›ˆ™ŒœŠšŸŽž˜'].map(character => character.codePointAt(0)!));

/** True when the built-in font has a glyph for every character, so jsPDF can write the text itself. */
export function builtInFontCovers(text: string): boolean {
  for (const character of text) {
    const code = character.codePointAt(0)!;
    if (code < 0x7f || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(code)) continue;
    return false;
  }
  return true;
}

export type CanvasFactory = () => HTMLCanvasElement;
export interface PdfTextOptions {
  align?: 'left' | 'center' | 'right';
  /** BCP 47 tag of the interface: picks the regional glyph shapes of characters Chinese and Japanese share. */
  lang?: string;
  /** Tests supply a canvas; the app uses the document's. */
  canvas?: CanvasFactory;
}

const domCanvas: CanvasFactory = () => document.createElement('canvas');
/** Canvas pixels per PDF point: 288 dpi keeps 7 pt text crisp in print without large files. */
const DENSITY = 4;
const MARGIN = 2;

function cssFont(pdf: jsPDF, pixels: number): string {
  const style = pdf.getFont().fontStyle ?? 'normal';
  return `${style.includes('italic') ? 'italic ' : ''}${style.includes('bold') ? 'bold ' : ''}${pixels}px Helvetica, Arial, sans-serif`;
}

function context(pdf: jsPDF, options: PdfTextOptions, pixels: number) {
  const canvas = (options.canvas ?? domCanvas)();
  if (options.lang) canvas.lang = options.lang;
  const ctx = canvas.getContext('2d')!;
  const prepare = () => {
    ctx.font = cssFont(pdf, pixels);
    // Not every browser has the canvas `lang` attribute; the element's language is the fallback.
    if (options.lang && 'lang' in ctx) (ctx as CanvasRenderingContext2D & { lang: string }).lang = options.lang;
  };
  prepare();
  return { canvas, ctx, prepare };
}

interface Raster { data: string; width: number; height: number; left: number; baseline: number; advance: number }
const rasters = new WeakMap<jsPDF, Map<string, Raster>>();

/** One line drawn with system fonts. Sizes are canvas pixels; `left` and `baseline` locate the text origin. */
function rasterize(pdf: jsPDF, text: string, options: PdfTextOptions): Raster {
  const pixels = pdf.getFontSize() * DENSITY, color = pdf.getTextColor();
  const cache = rasters.get(pdf) ?? rasters.set(pdf, new Map()).get(pdf)!;
  const key = `${cssFont(pdf, pixels)}|${color}|${options.lang ?? ''}|${text}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const { canvas, ctx, prepare } = context(pdf, options, pixels);
  const metrics = ctx.measureText(text);
  const finite = (value: number | undefined, fallback: number) => Number.isFinite(value) ? value! : fallback;
  // Tall marks (Thai, Vietnamese) and overhanging italics can leave the font's own box.
  const ascent = Math.max(finite(metrics.fontBoundingBoxAscent, pixels), finite(metrics.actualBoundingBoxAscent, 0));
  const descent = Math.max(finite(metrics.fontBoundingBoxDescent, pixels * .3), finite(metrics.actualBoundingBoxDescent, 0));
  const left = Math.max(0, finite(metrics.actualBoundingBoxLeft, 0));
  const right = Math.max(metrics.width, finite(metrics.actualBoundingBoxRight, 0));
  canvas.width = Math.max(1, Math.ceil(left + right) + MARGIN * 2);
  canvas.height = Math.max(1, Math.ceil(ascent + descent) + MARGIN * 2);
  prepare(); // Resizing a canvas resets its state.
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(text, MARGIN + left, MARGIN + ascent);
  const raster = { data: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height, left: MARGIN + left, baseline: MARGIN + ascent, advance: metrics.width };
  cache.set(key, raster);
  return raster;
}

/** Width in the document's unit, whichever way the text will be drawn. */
export function pdfTextWidth(pdf: jsPDF, text: string, options: PdfTextOptions = {}): number {
  if (builtInFontCovers(text)) return pdf.getTextWidth(text);
  const pixels = pdf.getFontSize() * DENSITY;
  return context(pdf, options, pixels).ctx.measureText(text).width / (DENSITY * pdf.internal.scaleFactor);
}

/** `pdf.text` for one line: the baseline starts (or, by `align`, is centred or ends) at x, y. Returns how it was drawn. */
export function pdfText(pdf: jsPDF, text: string, x: number, y: number, options: PdfTextOptions = {}): 'vector' | 'image' {
  if (builtInFontCovers(text)) {
    pdf.text(text, x, y, options.align ? { align: options.align } : undefined);
    return 'vector';
  }
  const raster = rasterize(pdf, text, options);
  const scale = DENSITY * pdf.internal.scaleFactor; // canvas pixels per document unit
  const start = options.align === 'right' ? x - raster.advance / scale : options.align === 'center' ? x - raster.advance / scale / 2 : x;
  pdf.addImage(raster.data, 'PNG', start - raster.left / scale, y - raster.baseline / scale, raster.width / scale, raster.height / scale, undefined, 'FAST');
  return 'image';
}

const segments = (text: string, granularity: 'word' | 'grapheme'): string[] =>
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? [...new Intl.Segmenter(undefined, { granularity }).segment(text)].map(part => part.segment)
    : granularity === 'word' ? text.split(/(\s+)/).filter(Boolean) : [...text];

/**
 * `pdf.splitTextToSize` for any script. jsPDF measures with the built-in font's widths, which
 * know nothing of other scripts, and breaks only at spaces, which Chinese and Japanese do not use.
 */
export function splitPdfText(pdf: jsPDF, text: string, maxWidth: number, options: PdfTextOptions = {}): string[] {
  if (builtInFontCovers(text)) return pdf.splitTextToSize(text, maxWidth) as string[];
  const pixels = pdf.getFontSize() * DENSITY, limit = maxWidth * DENSITY * pdf.internal.scaleFactor;
  const { ctx } = context(pdf, options, pixels);
  const fits = (line: string) => ctx.measureText(line).width <= limit;
  const lines: string[] = [];
  for (const paragraph of text.split(/\r\n|\r|\n/)) {
    let line = '';
    const push = () => { lines.push(line.trimEnd()); line = ''; };
    for (const word of segments(paragraph, 'word')) {
      if (fits(line + word.trimEnd())) { line += word; continue; }
      if (line.trim()) push();
      if (!word.trim()) continue; // A break replaces the space it falls on.
      if (fits(word)) { line = word; continue; }
      // One unbroken run wider than the column: break between characters, never inside one.
      for (const character of segments(word, 'grapheme')) {
        if (line && !fits(line + character)) push();
        line += character;
      }
    }
    push();
  }
  return lines;
}
