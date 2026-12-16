import { describe, expect, it } from 'vitest';
import { translate, type Locale } from '../src/lib/i18n';
import { entourageCatalog } from '../src/lib/utils/entourageCatalog';
import { furnitureCatalog, getCatalogItem } from '../src/lib/utils/furnitureCatalog';
import { headingFurniture, headingSymbols, headingsOfFurniture, objectHeadings, objectKinds, objectRooms } from '../src/lib/utils/objectTaxonomy';

const catalogIds = furnitureCatalog.map(item => item.id);
const symbolIds = entourageCatalog.map(def => def.id);
const allHeadings = [...objectKinds, ...objectRooms];
const listedIn = (headings: typeof allHeadings) => new Set(headings.flatMap(heading => heading.furniture));

describe('object taxonomy', () => {
  it('gives every catalog item a kind, so the by-type view is a complete index', () => {
    const kinds = listedIn([...objectKinds]);
    expect(catalogIds.filter(id => !kinds.has(id))).toEqual([]);
  });

  it('gives every physical item a room or outdoor area, except people, who belong to no room', () => {
    const rooms = listedIn([...objectRooms]);
    expect(furnitureCatalog.filter(item => !item.symbol && item.category !== 'People' && !rooms.has(item.id)).map(item => item.id)).toEqual([]);
    expect(furnitureCatalog.filter(item => item.category === 'People' && rooms.has(item.id))).toEqual([]);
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
    for (const grouping of ['kind', 'room'] as const) {
      const headings = objectHeadings[grouping];
      expect(new Set(headings.map(heading => heading.id)).size).toBe(headings.length);
      for (const language of ['en', 'pt'] as Locale[]) {
        const names = headings.map(heading => translate(language, heading.label).trim());
        expect(names.every(Boolean), `${grouping} ${language}`).toBe(true);
        expect(new Set(names).size, `${grouping} ${language}: ${names.join(', ')}`).toBe(names.length);
      }
    }
  });

  it('resolves headings in their curated order and finds the headings of an item', () => {
    expect(headingFurniture(objectRooms.find(heading => heading.id === 'kitchen')!).slice(0, 3).map(item => item.id)).toEqual(['fridge', 'stove', 'oven']);
    expect(headingsOfFurniture('stove').map(heading => heading.id)).toEqual(['appliances', 'kitchen']);
    // One object may sit under several headings.
    expect(headingsOfFurniture('bench_outdoor').map(heading => heading.id)).toEqual(['seating', 'outdoor-furniture', 'patio', 'garden']);
    expect(headingsOfFurniture('sym_outlet').map(heading => heading.id)).toEqual(['electrical']);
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
