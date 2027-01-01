import { describe, expect, it } from 'vitest';
import { translate, type Locale } from '../src/lib/i18n';
import { entourageCatalog } from '../src/lib/utils/entourageCatalog';
import { furnitureCatalog, getCatalogItem } from '../src/lib/utils/furnitureCatalog';
import { objectSetIds, objectSetLabels } from '../src/lib/utils/objectSets';
import { headingFurniture, headingSymbols, headingsOfFurniture, objectHeadings, objectKinds, objectRooms, objectSetHeadings } from '../src/lib/utils/objectTaxonomy';

const catalogIds = furnitureCatalog.map(item => item.id);
const symbolIds = entourageCatalog.map(def => def.id);
const allHeadings = objectSetIds.flatMap(set => [...objectSetHeadings[set].kind, ...objectSetHeadings[set].room]);
const idsOf = (set: string) => furnitureCatalog.filter(item => (item.set ?? 'general') === set).map(item => item.id);
const listedIn = (headings: typeof allHeadings) => new Set(headings.flatMap(heading => heading.furniture));

describe('object taxonomy', () => {
  it('gives every catalog item a kind in its own set, so each by-type view is a complete index', () => {
    for (const set of objectSetIds) {
      const kinds = listedIn([...objectSetHeadings[set].kind]);
      expect(idsOf(set).filter(id => !kinds.has(id)), set).toEqual([]);
    }
  });

  it('gives every physical item a room or outdoor area in its own set, except people, who belong to no room', () => {
    for (const set of objectSetIds) {
      const rooms = listedIn([...objectSetHeadings[set].room]);
      expect(furnitureCatalog.filter(item => (item.set ?? 'general') === set && !item.symbol && item.category !== 'People' && !rooms.has(item.id)).map(item => item.id), set).toEqual([]);
    }
    const rooms = listedIn(allHeadings.filter(heading => objectSetIds.some(set => objectSetHeadings[set].room.includes(heading))));
    expect(furnitureCatalog.filter(item => item.category === 'People' && rooms.has(item.id))).toEqual([]);
  });

  it('keeps the sets apart: General lists the 281 home objects, and each other set only its own', () => {
    expect(objectSetHeadings.general).toBe(objectHeadings);
    expect(idsOf('general')).toHaveLength(281);
    for (const set of objectSetIds) {
      const own = new Set(idsOf(set));
      for (const grouping of ['kind', 'room'] as const) {
        expect([...listedIn([...objectSetHeadings[set][grouping]])].filter(id => !own.has(id)), `${set} ${grouping}`).toEqual([]);
      }
    }
    expect(objectSetHeadings.commercial.kind.map(heading => [heading.id, heading.furniture.length])).toEqual([['commercial-counters-kiosks', 4], ['commercial-racks-displays', 7],
      ['commercial-material-handling', 8], ['commercial-food-equipment', 5], ['commercial-machine-tools', 4], ['commercial-tool-tables', 2], ['commercial-office-equipment', 3]]);
    expect(objectSetHeadings.scientific.kind.map(heading => [heading.id, heading.furniture.length])).toEqual([['scientific-benches-tables', 9], ['scientific-lab-furnishings', 6],
      ['scientific-optics', 5], ['scientific-instruments', 5], ['scientific-test-equipment', 3], ['scientific-astronomy', 5]]);
    expect(objectSetHeadings.commercial.room.map(heading => heading.id)).toEqual(['retail-store', 'commercial-kitchen', 'warehouse', 'workshop', 'reception-office']);
    expect(objectSetHeadings.scientific.room.map(heading => heading.id)).toEqual(['general-lab', 'optics-lab', 'electronics-lab', 'materials-lab', 'observatory']);
    expect(objectSetHeadings.industrial.kind.map(heading => [heading.id, heading.furniture.length])).toEqual([
      ['industrial-logistics-docks', 8],
      ['industrial-industrial-storage', 8],
      ['industrial-industrial-plant-safety', 14],
    ]);
    expect(objectSetHeadings.industrial.room.map(heading => heading.id)).toEqual(['industrial-logistics', 'industrial-production', 'industrial-loading']);
    // The issue's example: a search for "rack" from the optics lab finds the server racks and the instrument rack.
    expect(headingsOfFurniture('instrument_rack').map(heading => heading.id)).toEqual(['scientific-lab-furnishings', 'optics-lab', 'electronics-lab', 'observatory']);
    expect(headingsOfFurniture('server_rack').map(heading => heading.id)).toEqual(['commercial-racks-displays', 'reception-office']);
  });

  it('lists every entourage symbol under exactly one kind', () => {
    const listed = objectKinds.flatMap(heading => heading.symbols ?? []);
    expect([...listed].sort()).toEqual([...symbolIds].sort());
  });

  it('refers only to ids the catalogs have, once per heading', () => {
    for (const heading of allHeadings) {
      expect(heading.furniture.filter(id => !catalogIds.includes(id)), heading.id).toEqual([]);
      expect((heading.symbols ?? []).filter(id => !symbolIds.includes(id)), heading.id).toEqual([]);
      expect(new Set(heading.furniture).size, heading.id).toBe(heading.furniture.length);
      expect(new Set(heading.symbols ?? []).size, heading.id).toBe(heading.symbols?.length ?? 0);
    }
    // Import previews are not placeable and stay out of the panel.
    for (const id of ['imported_object', 'stairs']) expect(headingsOfFurniture(id)).toEqual([]);
  });

  it('has no empty heading', () => {
    for (const heading of allHeadings) {
      expect(headingFurniture(heading).length + headingSymbols(heading).length, heading.id).toBeGreaterThan(0);
    }
  });

  it('names every heading, distinctly within its view, in both languages', () => {
    for (const set of objectSetIds) for (const grouping of ['kind', 'room'] as const) {
      const headings = objectSetHeadings[set][grouping];
      expect(new Set(headings.map(heading => heading.id)).size).toBe(headings.length);
      for (const language of ['en', 'pt'] as Locale[]) {
        const names = headings.map(heading => translate(language, heading.label).trim());
        expect(names.every(Boolean), `${set} ${grouping} ${language}`).toBe(true);
        expect(new Set(names).size, `${set} ${grouping} ${language}: ${names.join(', ')}`).toBe(names.length);
      }
    }
    // Heading ids are element ids in the panel, so they differ across sets too.
    expect(new Set(allHeadings.map(heading => heading.id)).size).toBe(allHeadings.length);
    for (const language of ['en', 'pt'] as Locale[]) {
      const names = objectSetIds.map(set => translate(language, objectSetLabels[set]).trim());
      expect(names.every(Boolean) && new Set(names).size === objectSetIds.length, `sets ${language}: ${names.join(', ')}`).toBe(true);
    }
  });

  it('resolves headings in their curated order and finds the headings of an item', () => {
    expect(headingFurniture(objectRooms.find(heading => heading.id === 'kitchen')!).slice(0, 3).map(item => item.id)).toEqual(['fridge', 'stove', 'oven']);
    expect(headingsOfFurniture('stove').map(heading => heading.id)).toEqual(['appliances', 'kitchen']);
    // One object may sit under several headings.
    expect(headingsOfFurniture('bench_outdoor').map(heading => heading.id)).toEqual(['seating', 'outdoor-furniture', 'patio', 'garden']);
    expect(headingsOfFurniture('sym_outlet').map(heading => heading.id)).toEqual(['electrical']);
    expect(headingsOfFurniture('sym_radiator').map(heading => heading.id)).toEqual(['hvac']);
    expect(headingsOfFurniture('sym_ethernet').map(heading => heading.id)).toEqual(['telecom']);
    expect(headingSymbols(objectKinds.find(heading => heading.id === 'entourage')!).map(def => def.id)).toContain('person');
  });

  it('leaves the catalog and each stored category as they are', () => {
    const before = JSON.stringify(furnitureCatalog);
    for (const heading of allHeadings) headingFurniture(heading);
    expect(JSON.stringify(furnitureCatalog)).toBe(before);
    expect(getCatalogItem('raised_bed')!.category).toBe('Structures');
    expect(getCatalogItem('washer_dryer')!.category).toBe('Bathroom');
  });
});
