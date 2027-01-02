import { describe, expect, it, vi } from 'vitest';
import jsPDF from 'jspdf';
import { builtInFontCovers, pdfText, pdfTextWidth, splitPdfText, type CanvasFactory } from '$lib/utils/pdfText';
import { locales, translate, type TranslationKey } from '$lib/i18n';
import { en } from '$lib/i18n/locales/en';

// A valid 1px PNG stands in for the browser's rasterizer; jsPDF still decodes and embeds it.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
/** A canvas with predictable metrics: East Asian characters are one em wide, the rest half an em. */
function fakeCanvas() {
  const drawn: { text: string; x: number; y: number; font: string; fillStyle: string; width: number; height: number; lang: string }[] = [];
  const factory = vi.fn(() => {
    const canvas = { width: 300, height: 150, lang: '' } as HTMLCanvasElement;
    const ctx = {
      font: '10px sans-serif', fillStyle: '#000', textBaseline: 'alphabetic',
      measureText(text: string) {
        const em = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)![1]);
        const width = [...text].reduce((sum, character) => sum + (character.codePointAt(0)! >= 0x2e80 ? em : em / 2), 0);
        return { width, fontBoundingBoxAscent: em * .9, fontBoundingBoxDescent: em * .2, actualBoundingBoxAscent: em * .7, actualBoundingBoxDescent: 0, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width };
      },
      fillText(text: string, x: number, y: number) { drawn.push({ text, x, y, font: this.font, fillStyle: this.fillStyle, width: canvas.width, height: canvas.height, lang: canvas.lang }); },
    };
    canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
    canvas.toDataURL = () => PNG;
    return canvas;
  });
  return { factory: factory as unknown as CanvasFactory, created: factory, drawn };
}
const images = (pdf: jsPDF) => pdf.output().match(/\/Subtype \/Image/g)?.length ?? 0;

describe('which text the built-in PDF font can write', () => {
  it.each([
    'Kitchen 12.5 m²', 'Küche & Wohnzimmer – „Süd“', 'Séjour : 20 m² « ouest » d’été…', '¿Baño? ¡Sí! Niño 3×4', 'Cozinha: ação, pão, €5',
    'Œuvre Šárka Žofie Ÿ ƒ ™ ‰ † • ‹›', 'tab\tand\nline', 'IŠ VISO: žalia „siena“',
  ])('keeps %j as vector text', text => expect(builtInFontCovers(text)).toBe(true));
  it.each([
    '居間', 'リビング', '거실', '客厅', 'Łazienka', 'Virtuvė', 'Patalpų eksplikacija', 'Ąžuolas', 'Oturma odası ğ', 'Κουζίνα', 'Кухня', 'غرفة', 'חדר', 'ห้องครัว', 'Phòng ngủ',
    'Sofa 🛋', 'a→b', 'done ✓', 'narrow space', '≈ 5 m', 'Living Room 居間', '\u0085', '\u007f',
  ])('draws %j as an image', text => expect(builtInFontCovers(text)).toBe(false));

  // The sheet's own labels: a stray character outside the font would silently turn a whole line into an image.
  const printed = (Object.keys(en) as TranslationKey[]).filter(key => key.startsWith('pdf.') || ['print.schedule', 'library.untitled', 'settings.metric', 'settings.imperial'].includes(key));
  const sample = { date: '29. November 2026', units: 'm, cm', rooms: 3, walls: 12, doors: 4, windows: 5, furniture: 9 };
  it('writes every label of the English, Portuguese, German, French and Spanish sheet as vector text', () => {
    expect(printed.length).toBeGreaterThan(10);
    for (const language of ['en', 'pt', 'de', 'fr', 'es'] as const) for (const key of printed) {
      expect(builtInFontCovers(translate(language, key, sample)), `${language} ${key}`).toBe(true);
    }
  });
  it('knows that Japanese, Korean and Chinese labels need the image path', () => {
    for (const language of ['ja', 'ko', 'zh'] as const) {
      expect(printed.filter(key => !builtInFontCovers(translate(language, key, sample))).length, language).toBeGreaterThan(printed.length / 2);
    }
  });
  it('knows that Lithuanian labels take either path, by their letters: š and ž are in the font, ą č ę ė į ų ū are not', () => {
    const covered = printed.filter(key => builtInFontCovers(translate('lt', key, sample)));
    expect(covered.length).toBeGreaterThan(3);
    expect(covered.length).toBeLessThan(printed.length - 3);
    for (const key of printed) expect(builtInFontCovers(translate('lt', key, sample)), `lt ${key}`).toBe(!/[ąčęėįųū]/i.test(translate('lt', key, sample)));
    // Every language is in one of the three tests above.
    expect(locales).toHaveLength(9);
  });
});

describe('drawing a line of PDF text', () => {
  it('lets jsPDF write covered text and never touches a canvas', () => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' }), { factory, created } = fakeCanvas();
    expect(pdfText(pdf, 'Küche 12 m²', 20, 30, { canvas: factory })).toBe('vector');
    expect(pdfText(pdf, 'Total', 100, 30, { canvas: factory, align: 'right' })).toBe('vector');
    expect(created).not.toHaveBeenCalled();
    expect(images(pdf)).toBe(0);
    expect(pdf.output()).toContain('(K\xFCche 12 m\xB2) Tj');
    expect(pdfTextWidth(pdf, 'Total', { canvas: factory })).toBe(pdf.getTextWidth('Total'));
  });

  it('draws other scripts with the canvas and places the image on the same baseline at the same size', () => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' }), { factory, drawn } = fakeCanvas();
    const addImage = vi.spyOn(pdf, 'addImage');
    pdf.setFontSize(10); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(40);
    expect(pdfText(pdf, '居間 A', 20, 30, { canvas: factory, lang: 'ja' })).toBe('image');
    // 10 pt at four canvas pixels per point: a 40px bold face in the PDF's text colour.
    expect(drawn).toEqual([{ text: '居間 A', x: 2, y: 2 + 36, font: 'bold 40px Helvetica, Arial, sans-serif', fillStyle: '#282828', width: 124, height: 48, lang: 'ja' }]);
    const perMm = 4 * 72 / 25.4;
    const [data, format, x, y, width, height] = addImage.mock.calls[0] as unknown as [string, string, number, number, number, number];
    expect([data, format]).toEqual([PNG, 'PNG']);
    expect(x).toBeCloseTo(20 - 2 / perMm);           // the text starts at x, inside the image's margin
    expect(y + 38 / perMm).toBeCloseTo(30);          // the baseline sits on y
    expect(width).toBeCloseTo(124 / perMm);          // 3 em of 10 pt type is 120px plus the margins
    expect(height).toBeCloseTo(48 / perMm);
    expect(pdfTextWidth(pdf, '居間 A', { canvas: factory })).toBeCloseTo(30 / 72 * 25.4); // 3 em of 10 pt, in mm
    expect(images(pdf)).toBe(1);
    // No two-byte text operator: that is what the built-in font printed as garbage.
    expect(pdf.output()).not.toMatch(/\xFE\xFF|<feff/i);
    expect(pdf.output()).not.toContain(' Tj');
  });

  it('aligns an image line like pdf.text does', () => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' }), { factory } = fakeCanvas();
    const addImage = vi.spyOn(pdf, 'addImage');
    pdf.setFontSize(10);
    const perMm = 4 * 72 / 25.4, advance = 80 / perMm; // two wide characters
    pdfText(pdf, '面積', 100, 30, { canvas: factory, align: 'right' });
    pdfText(pdf, '面積', 100, 40, { canvas: factory, align: 'center' });
    const left = addImage.mock.calls.map(call => (call as unknown[])[2] as number);
    expect(left[0]).toBeCloseTo(100 - advance - 2 / perMm);
    expect(left[1]).toBeCloseTo(100 - advance / 2 - 2 / perMm);
  });

  it('rasterizes a repeated line once per size, weight and colour', () => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' }), { factory, drawn } = fakeCanvas();
    for (let page = 0; page < 3; page++) pdfText(pdf, '間取り図', 14, 20, { canvas: factory });
    expect(drawn).toHaveLength(1);
    pdf.setFontSize(8);
    pdfText(pdf, '間取り図', 14, 30, { canvas: factory });
    pdf.setTextColor(255);
    pdfText(pdf, '間取り図', 14, 40, { canvas: factory });
    expect(drawn.map(item => [item.font, item.fillStyle])).toEqual([
      ['64px Helvetica, Arial, sans-serif', '#000000'], ['32px Helvetica, Arial, sans-serif', '#000000'], ['32px Helvetica, Arial, sans-serif', '#ffffff'],
    ]);
  });
});

describe('wrapping PDF text', () => {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  pdf.setFontSize(9);
  const perMm = 4 * 72 / 25.4, em = 36 / perMm;
  it('leaves covered text to jsPDF', () => {
    const { factory, created } = fakeCanvas();
    const text = 'A long room name that needs more than one line in the schedule';
    expect(splitPdfText(pdf, text, 40, { canvas: factory })).toEqual(pdf.splitTextToSize(text, 40));
    expect(created).not.toHaveBeenCalled();
  });
  it('breaks text without spaces between characters so every line fits', () => {
    const { factory } = fakeCanvas();
    const text = '広いリビングダイニングキッチンと和室のある間取り';
    const lines = splitPdfText(pdf, text, em * 8, { canvas: factory });
    expect(lines.join('')).toBe(text);
    expect(lines.length).toBeGreaterThan(2);
    for (const line of lines) expect(pdfTextWidth(pdf, line, { canvas: factory })).toBeLessThanOrEqual(em * 8 + 1e-9);
  });
  it('prefers spaces, drops the space at a break and keeps characters whole', () => {
    const { factory } = fakeCanvas();
    expect(splitPdfText(pdf, 'Кухня и гостиная', em * 4, { canvas: factory })).toEqual(['Кухня и', 'гостиная']);
    expect(splitPdfText(pdf, 'одна\nдве', em * 20, { canvas: factory })).toEqual(['одна', 'две']);
    const family = '👨‍👩‍👧‍👦', flags = '🇯🇵🇰🇷🇨🇳';
    for (const line of splitPdfText(pdf, family.repeat(3) + flags, em * 1.2, { canvas: factory })) {
      expect([family, '🇯🇵', '🇰🇷', '🇨🇳']).toContain(line);
    }
    expect(splitPdfText(pdf, '', 10, { canvas: factory })).toEqual(pdf.splitTextToSize('', 10));
  });
});
