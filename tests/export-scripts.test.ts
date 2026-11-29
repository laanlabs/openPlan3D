import { beforeEach, expect, it, vi } from 'vitest';
import { exportAsSVG } from '$lib/utils/export';
import { exportDXF } from '$lib/utils/cadExport';
import { resolveRooms } from '$lib/utils/roomDetection';
import { roomProject } from './fixtures/project';

// Names in several scripts, as a user of any interface language may type them.
const NAME = '居間 Küche Łazienka Кухня';
let downloaded: Blob[], fileNames: string[];
beforeEach(() => {
  downloaded = []; fileNames = [];
  const ctx = new Proxy({ measureText: () => ({ width: 30 }) }, { get: (target, key) => target[key as keyof typeof target] ?? (() => {}) });
  vi.stubGlobal('document', {
    createElement: (tag: string) => tag === 'canvas'
      ? { width: 400, height: 300, getContext: () => ctx }
      : { click: vi.fn(), set download(value: string) { fileNames.push(value); } },
    querySelectorAll: () => [], querySelector: () => null,
  });
  vi.spyOn(URL, 'createObjectURL').mockImplementation(blob => { downloaded.push(blob as Blob); return 'blob:test'; });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
function project() {
  const value = roomProject(), floor = value.floors[0];
  value.name = '山田邸';
  floor.rooms = resolveRooms(floor).map(room => ({ ...room, name: NAME }));
  return value;
}

it('writes DXF text as UTF-8 in a file that declares the AutoCAD 2007 format, which is UTF-8', async () => {
  expect(exportDXF(project(), 'ja')).toBe(true);
  const bytes = Buffer.from(await downloaded[0].arrayBuffer());
  const dxf = bytes.toString('utf8');
  // AC1021 and later are UTF-8 by definition; earlier versions would need $DWGCODEPAGE and \U+XXXX escapes.
  expect(dxf).toMatch(/\$ACADVER\r?\n\s*1\r?\nAC1021/);
  expect(dxf).not.toContain('$DWGCODEPAGE');
  expect(dxf).toContain(`\n${NAME}\n`);
  expect(dxf).not.toContain('\\U+');
  expect(bytes.includes(Buffer.from('居間', 'utf8'))).toBe(true);
  expect(bytes.includes(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(false); // no byte-order mark: CAD readers choke on one
  expect(fileNames).toEqual(['山田邸.dxf']);
});

it('writes SVG text as UTF-8 with a generic font family, so the viewer supplies the script', async () => {
  expect(exportAsSVG(project(), 'ja')).toBe(true);
  const svg = await downloaded[0].text();
  expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  expect(svg).toContain(`font-family="sans-serif" font-weight="bold">${NAME}</text>`);
  expect(fileNames).toEqual(['山田邸.svg']);
});
