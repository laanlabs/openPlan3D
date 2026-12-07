import { afterEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { locale, locales, translate, type Locale, type TranslationKey } from '$lib/i18n';
import { ROOM_TYPE_NAMES, ROOM_TYPE_NAME_KEYS, roomTypeOfName, type RoomTypeKey } from '$lib/i18n/roomTypeNames';
import { ROOM_TYPES } from '$lib/utils/itemDetails';
import { copyName, captureProjectName, defaultProjectName, defaultRoomName, roomPlanImportName, roomTypeName, templateProjectName } from '$lib/utils/defaultNames';
import { createDefaultProject, currentProject, detectedRoomsStore, loadProject, updateRoom } from '$lib/stores/project';
import { houseTemplates } from '$lib/utils/houseTemplates';
import { resolveRooms } from '$lib/utils/roomDetection';
import { readProject } from '$lib/utils/projectValidation';
import { createProjectFromRoomPlan } from '$lib/utils/roomplanImport';
import { projectToPreparedRoomPlan } from '$lib/utils/interchange';
import { nativeToWeb, webToNative } from '$lib/utils/projectPackageBridge';
import { planStatistics } from '$lib/utils/planStatistics';
import { getRoomFill } from '$lib/utils/canvasRenderer';
import { levelName } from '$lib/skills/shared';
import { rectangleWalls, roomProject } from './fixtures/project';

afterEach(() => { void locale.set('en'); });

// What each source of a default name gives in four of the eight languages.
const expected: Record<'en' | 'de' | 'ja' | 'pt', {
  project: string; room: string; template: string; ground: string; upper: string; basement: string; kitchen: string;
  copy: string; imported: string; recovered: string; restored: string; olderTab: string; capture: string; roomPlan: string;
}> = {
  en: { project: 'Untitled Project', room: 'Room 1', template: '2-Bedroom House', ground: 'Ground Floor', upper: 'Floor 1', basement: 'Basement', kitchen: 'Kitchen',
    copy: 'Plan (Copy)', imported: 'Plan (Imported copy)', recovered: 'Plan (Recovered copy)', restored: 'Plan (Restored copy)', olderTab: 'Plan (Recovered from older tab)',
    capture: 'Room Capture AB2C', roomPlan: 'RoomPlan Import' },
  de: { project: 'Unbenanntes Projekt', room: 'Raum 1', template: 'Haus mit 2 Schlafzimmern', ground: 'Erdgeschoss', upper: '1. Obergeschoss', basement: 'Untergeschoss', kitchen: 'Küche',
    copy: 'Plan (Kopie)', imported: 'Plan (importierte Kopie)', recovered: 'Plan (gesicherte Kopie)', restored: 'Plan (wiederhergestellte Kopie)', olderTab: 'Plan (aus älterem Tab wiederhergestellt)',
    capture: 'Raumaufnahme AB2C', roomPlan: 'RoomPlan-Import' },
  ja: { project: '無題のプロジェクト', room: '部屋1', template: '2LDKの一戸建て', ground: '1階', upper: '2階', basement: '地下1階', kitchen: 'キッチン',
    copy: 'Plan（コピー）', imported: 'Plan（読み込んだコピー）', recovered: 'Plan（復旧したコピー）', restored: 'Plan（復元したコピー）', olderTab: 'Plan（以前のタブから復旧）',
    capture: '部屋のキャプチャ AB2C', roomPlan: 'RoomPlanの読み込み' },
  pt: { project: 'Projeto sem título', room: 'Ambiente 1', template: 'Casa com 2 quartos', ground: 'Térreo', upper: 'Pavimento 1', basement: 'Subsolo', kitchen: 'Cozinha',
    copy: 'Plan (Cópia)', imported: 'Plan (Cópia importada)', recovered: 'Plan (Cópia recuperada)', restored: 'Plan (Cópia restaurada)', olderTab: 'Plan (Recuperado de uma aba antiga)',
    capture: 'Captura de ambiente AB2C', roomPlan: 'Importação do RoomPlan' },
};
const cases = Object.entries(expected) as [keyof typeof expected, typeof expected.en][];

// A RoomPlan capture: one 4 x 3 m room. Metres on the XZ plane, a column-major transform centred on the wall.
const scanWall = (identifier: string, x1: number, z1: number, x2: number, z2: number) => {
  const length = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / length, uz = (z2 - z1) / length;
  return { identifier, category: { wall: {} }, dimensions: [length, 2.5, 0],
    transform: [ux, 0, uz, 0, 0, 1, 0, 0, -uz, 0, ux, 0, (x1 + x2) / 2, 1.25, (z1 + z2) / 2, 1] };
};
const scan = (sections: object[], extra: object = {}) => ({
  walls: [scanWall('n', 0, 0, 4, 0), scanWall('e', 4, 0, 4, 3), scanWall('s', 4, 3, 0, 3), scanWall('w', 0, 3, 0, 0)],
  doors: [], windows: [], objects: [], sections, ...extra,
});

describe.each(cases)('default names in %s', (language, names) => {
  it('names a new plan, its floor and a copy', async () => {
    await locale.set(language);
    expect(defaultProjectName()).toBe(names.project);
    const project = createDefaultProject();
    expect([project.name, project.floors[0].name]).toEqual([names.project, names.ground]);
    expect(createDefaultProject('Mine').name).toBe('Mine');
    expect([copyName('Plan', 'copy'), copyName('Plan', 'imported'), copyName('Plan', 'recovered'), copyName('Plan', 'restored'), copyName('Plan', 'olderTab')])
      .toEqual([names.copy, names.imported, names.recovered, names.restored, names.olderTab]);
    // A plan without a name is copied under the default one; a name with braces is kept as typed.
    expect(copyName('', 'copy')).toBe(names.copy.replace('Plan', names.project));
    expect(copyName('{name} {count}', 'copy')).toBe(names.copy.replace('Plan', '{name} {count}'));
  });

  it('names a detected room, and a room after its type', async () => {
    await locale.set(language);
    expect(defaultRoomName(1)).toBe(names.room);
    expect(resolveRooms({ walls: rectangleWalls(), rooms: [] }).map(room => room.name)).toEqual([names.room]);
    expect(roomTypeName('kitchen')).toBe(names.kitchen);
    expect(roomTypeOfName(names.kitchen)).toBe('kitchen');
  });

  it('names a template\'s plan, floor and rooms', async () => {
    await locale.set(language);
    expect(templateProjectName('2-Bedroom House')).toBe(names.template);
    const project = houseTemplates.find(template => template.name === '2-Bedroom House')!.create();
    expect([project.name, project.floors.map(floor => floor.name)]).toEqual([names.template, [names.ground]]);
    const rooms = resolveRooms(project.floors[0]).map(room => room.name);
    expect(rooms.length).toBeGreaterThan(2);
    expect(rooms).toEqual(rooms.map((_, index) => names.room.replace('1', String(index + 1))));
    // The template itself is still found by its own name, which the picker translates when it lists it.
    expect(houseTemplates.map(template => template.name)).toContain('2-Bedroom House');
  });

  it('names what a scan from the iPhone leaves unnamed, and keeps the names it carries', async () => {
    await locale.set(language);
    expect([captureProjectName('AB2C'), roomPlanImportName()]).toEqual([names.capture, names.roomPlan]);
    const unnamed = createProjectFromRoomPlan(scan([{ label: 'kitchen', center: [2, 0, 1.5], story: 0 }]), '');
    expect([unnamed.name, unnamed.floors[0].name, unnamed.floors[0].rooms.map(room => room.name)]).toEqual([names.roomPlan, names.ground, [names.kitchen]]);
    const named = createProjectFromRoomPlan(scan([{ label: 'kitchen', displayName: 'Cook\'s corner', center: [2, 0, 1.5], story: 0 }],
      { stories: [{ index: 0, name: 'Street level' }] }), 'Aunt\'s flat');
    expect([named.name, named.floors[0].name, named.floors[0].rooms.map(room => room.name)]).toEqual(['Aunt\'s flat', 'Street level', ['Cook\'s corner']]);
    // A label that is not a room type has no name to translate.
    expect(createProjectFromRoomPlan(scan([{ label: 'unidentified', center: [2, 0, 1.5], story: 0 }]), 'x').floors[0].rooms[0].name).toBe('unidentified');
  });

  it('names a storey a project package leaves unnamed, and keeps the names it carries', async () => {
    await locale.set(language);
    const source = roomProject();
    source.floors[0].name = 'Shop';
    const { plan, mapping } = webToNative(source, undefined);
    expect(nativeToWeb(plan, mapping, 'Package').floors.map(floor => floor.name)).toEqual(['Shop']);
    // Walls on levels 1 and -1 that the package lists no level for.
    const more = structuredClone(plan);
    more.walls.push({ ...more.walls[0], id: '00000000-0000-4000-8000-0000000000a1', level: 1 }, { ...more.walls[0], id: '00000000-0000-4000-8000-0000000000a2', level: -1 });
    expect(nativeToWeb(more, mapping, 'Package').floors.map(floor => [floor.level, floor.name]).sort((a, b) => Number(a[0]) - Number(b[0]))).toEqual([[-1, names.basement], [0, 'Shop'], [1, names.upper]]);
    // The statistics block names an unlisted level as the native app does: in the app's language.
    const levels = planStatistics(source, more, mapping).levels.map(level => [level.index, level.name]);
    expect(levels).toEqual([[-1, names.basement], [0, 'Shop'], [1, names.upper]]);
  });
});

describe('names that exist are never translated', () => {
  it('keeps stored names through a language change and a reload, and stores a room\'s name when the room is first changed', async () => {
    await locale.set('de');
    const project = houseTemplates[0].create();
    loadProject(project);
    const detected = resolveRooms(get(currentProject)!.floors[0]);
    detectedRoomsStore.set(detected);
    expect(detected[0].name).toBe('Raum 1');
    // Nothing is stored for a room nobody touched.
    expect(get(currentProject)!.floors[0].rooms).toEqual([]);
    updateRoom(detected[0].id, { color: '#ffeecc' });
    updateRoom(detected[1].id, { name: roomTypeName('kitchen') });
    const stored = () => get(currentProject)!.floors[0].rooms.map(room => room.name);
    expect(stored()).toEqual(['Raum 1', 'Küche']);

    await locale.set('en');
    const after = get(currentProject)!;
    expect([after.name, after.floors[0].name, stored()]).toEqual(['Einzimmerwohnung', 'Erdgeschoss', ['Raum 1', 'Küche']]);
    const reread = readProject(JSON.parse(JSON.stringify(after)));
    expect([reread.name, reread.floors[0].name, reread.floors[0].rooms.map(room => room.name)]).toEqual(['Einzimmerwohnung', 'Erdgeschoss', ['Raum 1', 'Küche']]);
    // The rooms the user changed keep their names; the ones nobody touched read in the language now shown.
    const shown = resolveRooms(reread.floors[0]).map(room => room.name);
    expect(shown.filter(name => name === 'Raum 1' || name === 'Küche')).toHaveLength(2);
    expect(shown.filter(name => /^Room \d+$/.test(name))).toHaveLength(shown.length - 2);
    expect(shown.some(name => /^Raum/.test(name) && name !== 'Raum 1')).toBe(false);
  });

  it('reads a file without names the same in every language', async () => {
    const file = { id: 'p', floors: [{ id: 'a', walls: [] }, { id: 'b', walls: [] }], activeFloorId: 'a' };
    await locale.set('de');
    const read = readProject(structuredClone(file));
    expect([read.name, read.floors.map(floor => floor.name)]).toEqual(['Untitled Project', ['Ground Floor', 'Floor 1']]);
  });

  it('tells assistants the stored level names, with the English fallback of the skill scripts', async () => {
    await locale.set('de');
    expect(levelName([{ index: 0, name: 'Erdgeschoss' }], 0)).toBe('Erdgeschoss');
    expect([levelName([], 0), levelName([], 2), levelName([{ index: 1 }], 1)]).toEqual(['Ground Floor', 'Level 2', 'Level 1']);
  });
});

describe('room type names', () => {
  it('lists the name of every type in every language, as the locale files have it', async () => {
    expect(Object.keys(ROOM_TYPE_NAMES).sort()).toEqual([...ROOM_TYPES].sort());
    for (const language of locales) {
      await locale.set(language);
      for (const type of ROOM_TYPES as RoomTypeKey[]) {
        const wordings = [translate(language, ROOM_TYPE_NAME_KEYS[type]), translate(language, `itemDetailValue.${type}` as TranslationKey)];
        for (const name of wordings) {
          expect(ROOM_TYPE_NAMES[type] as readonly string[], `${language} ${type}`).toContain(name);
          expect(roomTypeOfName(name), `${language} ${name}`).toBe(type);
        }
      }
    }
    const all = Object.values(ROOM_TYPE_NAMES).flat().map(name => name.toLowerCase());
    expect(new Set(all).size, 'no name means two types').toBe(all.length);
  });

  it('knows a room by its type name whatever the interface language is', async () => {
    const tint = (name: string) => getRoomFill({ id: 'r', name, walls: [], floorTexture: 'hardwood', area: 1 }, 0);
    for (const language of ['en', 'ja'] as Locale[]) {
      await locale.set(language);
      expect(tint('Küche')).toBe(tint('Kitchen'));
      expect(tint('キッチン')).toBe(tint('Kitchen'));
      expect(tint('Raum 1')).not.toBe(tint('Kitchen'));
      expect([roomTypeOfName(' wohnzimmer '), roomTypeOfName('livingRoom'), roomTypeOfName('Den'), roomTypeOfName('')]).toEqual(['livingRoom', 'livingRoom', null, null]);
    }
  });

  it('writes the room type, not the language, to an interchange file', async () => {
    await locale.set('de');
    const project = roomProject();
    project.floors[0].rooms = [{ ...resolveRooms(project.floors[0])[0], name: 'Küche' }];
    const sections = (projectToPreparedRoomPlan(project) as { sections: { label: string; displayName: string }[] }).sections;
    expect(sections.map(section => [section.label, section.displayName])).toEqual([['kitchen', 'Küche']]);
    // Read back in English, the room is still the user's "Küche".
    await locale.set('en');
    const back = createProjectFromRoomPlan(projectToPreparedRoomPlan(project), 'Back');
    expect(back.floors[0].rooms.map(room => room.name)).toEqual(['Küche']);
  });
});
