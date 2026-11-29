import { describe, expect, it } from 'vitest';
import { highlightParts, searchObjects, searchRank, searchTerms } from '../src/lib/utils/objectSearch';

const objects = [
  { id: 'coffee_table', names: ['Mesa de centro', 'Coffee Table'], labels: ['Mesas', 'Tables', 'Sala de estar', 'Living Room'] },
  { id: 'table', names: ['Mesa', 'Table'], labels: ['Mesas', 'Tables'] },
  { id: 'table_lamp', names: ['Abajur', 'Table Lamp'], labels: ['Iluminação', 'Lighting'] },
  { id: 'chair', names: ['Poltrona', 'Armchair'], labels: ['Assentos', 'Seating', 'Sala de estar', 'Living Room'] },
  { id: 'dining_chair', names: ['Cadeira de jantar', 'Dining Chair'], labels: ['Assentos', 'Seating'] },
  { id: 'stove', names: ['Fogão', 'Stove'], labels: ['Eletrodomésticos', 'Appliances', 'Cozinha', 'Kitchen'] },
  { id: 'sym_outlet', names: ['Tomada', 'Power Outlet'], labels: ['Elétrica', 'Electrical'] },
  { id: 'car_sedan', names: ['Carro (sedã)', 'Car (Sedan)'], labels: ['Veículos', 'Vehicles'] },
  { id: 'washer_dryer', names: ['Lava e seca', 'Washer/Dryer'], labels: ['Eletrodomésticos', 'Appliances'] },
];
const find = (query: string) => searchObjects(query, objects, object => object).map(object => object.id);

describe('object search', () => {
  it('ignores case, accents and punctuation in the query and in names', () => {
    expect(find('FOGAO')).toEqual(['stove']);
    expect(find('fogão')).toEqual(['stove']);
    expect(find('sedã')).toEqual(['car_sedan']);
    expect(find('car sedan')).toEqual(['car_sedan']);
    expect(find('washer dryer')).toEqual(['washer_dryer']);
    expect(searchTerms('  Sofá-cama, (2)  ')).toEqual(['sofa', 'cama', '2']);
  });

  it('finds an object by its name in the interface language or in English', () => {
    expect(find('tomada')).toEqual(['sym_outlet']);
    expect(find('Power Outlet')).toEqual(['sym_outlet']);
    expect(find('poltrona')).toEqual(['chair']);
  });

  it('matches the start of any word, every term, in any order', () => {
    expect(find('tab')).toEqual(['table', 'table_lamp', 'coffee_table']);
    expect(find('lamp table')).toEqual(['table_lamp']);
    expect(find('din ch')).toEqual(['dining_chair']);
    expect(find('lamp sofa')).toEqual([]);
  });

  it('puts names that begin with the query first, then other words, then matches inside a word', () => {
    expect(find('table')).toEqual(['table', 'table_lamp', 'coffee_table']);
    expect(find('chair')).toEqual(['dining_chair', 'chair']);
    expect(searchRank('table', objects[1])).toBe(0);
    expect(searchRank('table', objects[0])).toBe(1);
    expect(searchRank('chair', objects[3])).toBe(2);
  });

  it('does not match a fragment of fewer than three letters inside a word', () => {
    expect(find('able')).toEqual(['coffee_table', 'table', 'table_lamp']);
    expect(find('ch')).toEqual(['dining_chair']);
    expect(find('ir')).toEqual([]);
  });

  it('finds everything under a heading by the heading\'s name, after name matches', () => {
    expect(find('eletrica')).toEqual(['sym_outlet']);
    expect(find('Electrical')).toEqual(['sym_outlet']);
    expect(find('kitchen')).toEqual(['stove']);
    expect(find('living')).toEqual(['coffee_table', 'chair']);
    expect(find('mesa')).toEqual(['coffee_table', 'table']);
    expect(searchRank('seating', objects[3])).toBe(3);
    // Each term must still be found: a heading alone does not carry an unrelated word.
    expect(find('kitchen sofa')).toEqual([]);
  });

  it('returns nothing for a query without letters or digits, or one no object answers', () => {
    expect(find('')).toEqual([]);
    expect(find('   ')).toEqual([]);
    expect(find('{}')).toEqual([]);
    expect(find('{number}')).toEqual([]);
    expect(searchRank('?', objects[0])).toBeNull();
  });

  it('marks the matched letters of the displayed name, keeping its accents', () => {
    expect(highlightParts('Fogão', 'fogao')).toEqual([{ text: 'Fogão', match: true }]);
    expect(highlightParts('Coffee Table', 'tab')).toEqual([{ text: 'Coffee ', match: false }, { text: 'Tab', match: true }, { text: 'le', match: false }]);
    expect(highlightParts('Armchair', 'chair')).toEqual([{ text: 'Arm', match: false }, { text: 'chair', match: true }]);
    expect(highlightParts('Table Lamp', 'lamp ta')).toEqual([{ text: 'Ta', match: true }, { text: 'ble ', match: false }, { text: 'Lamp', match: true }]);
    // A decomposed accent stays attached to its letter.
    expect(highlightParts('Fogão', 'foga')).toEqual([{ text: 'Fogã', match: true }, { text: 'o', match: false }]);
    expect(highlightParts('Sofa', '')).toEqual([{ text: 'Sofa', match: false }]);
    expect(highlightParts('Sofa', 'bed')).toEqual([{ text: 'Sofa', match: false }]);
  });
});
