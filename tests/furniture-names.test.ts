import { expect, it } from 'vitest';
import { furnitureCatalog, getCatalogItem } from '../src/lib/utils/furnitureCatalog';
import { furnitureName } from '../src/lib/i18n/furnitureNames';
import { furnitureNamesFor, locales } from '../src/lib/i18n';
import { undoMessage } from '../src/lib/i18n/undoMessages';

it('covers every built-in and import-preview ID without changing catalog data', () => {
  const before = JSON.stringify(furnitureCatalog);
  const ids = [...furnitureCatalog.map(item => item.id), 'imported_object', 'stairs'];
  for (const language of locales.filter(language => language !== 'en')) {
    expect(Object.keys(furnitureNamesFor(language)).sort(), language).toEqual(ids.sort());
    for (const id of ids) expect(furnitureName(id, language).trim(), `${language} ${id}`).not.toBe('');
  }
  for (const id of ids) expect(furnitureName(id, 'en')).toBe(getCatalogItem(id)!.name);
  expect(furnitureName('sofa', 'de')).toBe('Sofa');
  expect(furnitureName('fridge', 'ja')).toBe('冷蔵庫');
  expect(furnitureName('sink_k', 'pt')).toBe('Pia de cozinha');
  expect(furnitureName('sink_b', 'pt')).toBe('Pia de banheiro');
  expect(undoMessage('Added sofa', 'pt')).toBe('Item adicionado: Sofá');
  expect(undoMessage('Added sofa', 'en')).toBe('Added sofa');
  expect(furnitureName('custom {private}', 'pt')).toBe('custom {private}');
  expect(undoMessage('Added custom {private}', 'pt')).toBe('Added custom {private}');
  expect(JSON.stringify(furnitureCatalog)).toBe(before);
});
