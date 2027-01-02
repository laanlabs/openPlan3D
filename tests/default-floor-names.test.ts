import { afterEach, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { locale, locales, type Locale } from '$lib/i18n';
import { defaultFloorName, floorNameIn, MAX_FLOOR_NAME_LENGTH } from '$lib/utils/floors';
import { addFloor, createDefaultFloor, createDefaultProject, currentProject, loadProject } from '$lib/stores/project';
import { houseTemplates } from '$lib/utils/houseTemplates';
import { readProject } from '$lib/utils/projectValidation';

afterEach(() => { void locale.set('en'); });

// Levels 2, 1, 0, -1, -2 as each language names storeys. Japanese, Korean, Chinese and Lithuanian count the ground floor as the first.
const names: Record<Locale, string[]> = {
  en: ['Floor 2', 'Floor 1', 'Ground Floor', 'Basement', 'Basement 2'],
  pt: ['Pavimento 2', 'Pavimento 1', 'Térreo', 'Subsolo', 'Subsolo 2'],
  de: ['2. Obergeschoss', '1. Obergeschoss', 'Erdgeschoss', 'Untergeschoss', '2. Untergeschoss'],
  fr: ['Étage 2', 'Étage 1', 'Rez-de-chaussée', 'Sous-sol', 'Sous-sol 2'],
  es: ['Planta 2', 'Planta 1', 'Planta baja', 'Sótano', 'Sótano 2'],
  ja: ['3階', '2階', '1階', '地下1階', '地下2階'],
  ko: ['3층', '2층', '1층', '지하 1층', '지하 2층'],
  zh: ['3层', '2层', '1层', '地下1层', '地下2层'],
  lt: ['3 aukštas', '2 aukštas', '1 aukštas', 'Rūsys', 'Rūsys 2'],
};

it.each(locales)('names default floors in %s', language => {
  expect([2, 1, 0, -1, -2].map(level => floorNameIn(language, level))).toEqual(names[language]);
  // No two storeys of one building share a default name, and every name fits the field.
  const tower = Array.from({ length: 30 }, (_, index) => floorNameIn(language, index - 10));
  expect(new Set(tower).size).toBe(tower.length);
  for (const name of tower) expect(name.length).toBeLessThanOrEqual(MAX_FLOOR_NAME_LENGTH);
});

it('keeps the English defaults exactly as they were', () => {
  expect(get(locale)).toBe('en');
  expect([2, 1, 0, -1, -2].map(defaultFloorName)).toEqual(names.en);
  expect(createDefaultProject('Plan').floors[0].name).toBe('Ground Floor');
});

it('names a floor in the interface language when it is created, and never renames it afterwards', async () => {
  await locale.set('de');
  loadProject(createDefaultProject('Haus'));
  addFloor();
  addFloor(undefined, 'empty', 'below');
  const created = () => get(currentProject)!.floors.map(floor => [floor.level, floor.name]);
  expect(created()).toEqual([[0, 'Erdgeschoss'], [1, '1. Obergeschoss'], [-1, 'Untergeschoss']]);
  // The names are the user's text now: another language, or English again, changes nothing.
  await locale.set('ja');
  expect(created()).toEqual([[0, 'Erdgeschoss'], [1, '1. Obergeschoss'], [-1, 'Untergeschoss']]);
  addFloor();
  expect(created().at(-1)).toEqual([2, '3階']);
  await locale.set('en');
  const reread = readProject(JSON.parse(JSON.stringify(get(currentProject))));
  expect(reread.floors.map(floor => floor.name)).toEqual(['Erdgeschoss', '1. Obergeschoss', 'Untergeschoss', '3階']);
});

it('names a template\'s floor in the interface language, like a floor added to it', async () => {
  await locale.set('fr');
  expect(houseTemplates[0].create().floors[0].name).toBe('Rez-de-chaussée');
  expect(createDefaultFloor(1).name).toBe('Étage 1');
});

it('still reads a file without floor names with the English defaults, whatever the interface language', async () => {
  const file = { id: 'p', name: 'Old plan', floors: [{ id: 'a', walls: [] }, { id: 'b', walls: [] }], activeFloorId: 'a' };
  const english = readProject(structuredClone(file)).floors.map(floor => floor.name);
  expect(english).toEqual(['Ground Floor', 'Floor 1']);
  await locale.set('ko');
  // An existing plan must open the same on every device and in every language.
  expect(readProject(structuredClone(file)).floors.map(floor => floor.name)).toEqual(english);
});
