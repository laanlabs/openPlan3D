import { afterEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import jsPDF from 'jspdf';
import { languageTag, locale, locales, matchLocale, sentenceGap, translate, type TranslationKey } from '$lib/i18n';
import { isLocale } from '$lib/i18n/languages';
import { en } from '$lib/i18n/locales/en';
import { lt } from '$lib/i18n/locales/lt';
import { readHostMessage } from '$lib/embed/messages';
import { projectValidationMessage } from '$lib/i18n/projectValidationMessages';
import { projectServiceMessage } from '$lib/i18n/projectServiceMessages';
import { undoMessage } from '$lib/i18n/undoMessages';
import { furnitureName } from '$lib/i18n/furnitureNames';
import { roomTypeOfName } from '$lib/i18n/roomTypeNames';
import { isMadeUpRoomName } from '$lib/utils/roomType';
import { floorNameIn } from '$lib/utils/floors';
import { builtInFontCovers, pdfText, splitPdfText, type CanvasFactory } from '$lib/utils/pdfText';
import { addFloor, createDefaultProject, currentProject, loadProject } from '$lib/stores/project';

// Refs #220. Lithuanian is the ninth interface language. What is particular to it is checked here;
// what every language must satisfy is in the per-language tests (locale-dictionaries, languages, …).

afterEach(() => { void locale.set('en'); });

const keys = Object.keys(en) as TranslationKey[];
const words: Record<TranslationKey, string> = lt;

describe('choosing Lithuanian', () => {
  it('is a language of its own, named in Lithuanian, with a plain tag and a space between sentences', () => {
    expect(locales).toContain('lt');
    expect(isLocale('lt')).toBe(true);
    expect(languageTag('lt')).toBe('lt');
    expect(sentenceGap('lt')).toBe(' ');
    expect(translate('lt', 'settings.language')).toBe('Kalba');
  });

  it.each([
    [['lt'], 'lt'], [['lt-LT'], 'lt'], [['lt-LT', 'en-US', 'en'], 'lt'], [['LT-lt'], 'lt'], [['lt_LT'], 'lt'], [['ru-LT', 'lt'], 'lt'],
    // The first supported language wins, and a neighbour is not Lithuanian.
    [['en-US', 'lt-LT'], 'en'], [['de', 'lt'], 'de'], [['lv-LV'], 'en'], [['lv', 'pl', 'lt-LT'], 'lt'], [['ltg'], 'en'],
  ] as [string[], string][])('matches a browser set to %j to %s', (preferred, expected) => {
    expect(matchLocale(preferred)).toBe(expected);
  });

  it('is accepted as the embed language option, by its code only', () => {
    const load = (language: unknown) => readHostMessage({ type: 'openplan3d', version: 1, kind: 'load', project: { id: 'p', name: 'Plan', floors: [] }, settings: { language } });
    expect(load('lt')).toMatchObject({ kind: 'load', load: { settings: { language: 'lt' } } });
    for (const refused of ['lt-LT', 'LT', 'lit', 'Lietuvių']) expect(load(refused), refused).toMatchObject({ kind: 'error', code: 'invalid-message' });
    // The embed list is written out on its own: it must name every interface language.
    for (const language of locales) expect(load(language), language).toMatchObject({ kind: 'load', load: { settings: { language } } });
  });

  it('formats dates and numbers the Lithuanian way', () => {
    const tag = languageTag('lt');
    expect(new Date(2026, 10, 29).toLocaleDateString(tag, { year: 'numeric', month: 'long', day: 'numeric' })).toBe('2026 m. lapkričio 29 d.');
    expect(new Date(2026, 10, 29).toLocaleDateString(tag)).toBe('2026-11-29');
    expect((12.5).toLocaleString(tag)).toBe('12,5');
    // ą sorts with a, š after s, ž last: names in a list are in alphabet order, not code point order.
    expect(['žalia', 'šaka', 'zuikis', 'ąžuolas', 'siena', 'baldai'].sort((a, b) => a.localeCompare(b, tag))).toEqual(['ąžuolas', 'baldai', 'siena', 'šaka', 'zuikis', 'žalia']);
  });
});

describe('Lithuanian floor names', () => {
  it('counts the ground floor as the first and names what is below ground a cellar', () => {
    expect(floorNameIn('lt', 0)).toBe('1 aukštas');
    expect(floorNameIn('lt', 1)).toBe('2 aukštas');
    expect(floorNameIn('lt', 2)).toBe('3 aukštas');
    expect(floorNameIn('lt', 9)).toBe('10 aukštas');
    expect(floorNameIn('lt', -1)).toBe('Rūsys');
    expect(floorNameIn('lt', -2)).toBe('Rūsys 2');
    expect(floorNameIn('lt', -3)).toBe('Rūsys 3');
  });

  it('names the floors of a new plan as they are added', async () => {
    await locale.set('lt');
    loadProject(createDefaultProject());
    addFloor();
    addFloor(undefined, 'empty', 'below');
    const project = get(currentProject)!;
    expect(project.name).toBe('Projektas be pavadinimo');
    expect(project.floors.map(floor => [floor.level, floor.name])).toEqual([[0, '1 aukštas'], [1, '2 aukštas'], [-1, 'Rūsys']]);
    // The names are the user's text from then on.
    await locale.set('en');
    expect(get(currentProject)!.floors.map(floor => floor.name)).toEqual(['1 aukštas', '2 aukštas', 'Rūsys']);
  });

  it('keeps a storey (aukštas) and the surface you walk on (grindys) apart', () => {
    // English says "floor" for both. These keys are about the surface or its covering …
    const surface: TranslationKey[] = ['contextMenu.changeFloorTexture', 'pdf.columnTexture', 'roomProperties.floorMaterial', 'roomProperties.colorAsFloor',
      'furnitureProperties.elevation', 'viewerEdit.height', 'viewerEdit.move', 'floors.elevation', 'undoAction.elevation', 'viewerNav.cameraPosition'];
    for (const key of surface) {
      expect(words[key], key).toMatch(/grind/i);
      expect(words[key], key).not.toMatch(/aukšt(as|o|ą|e|ai|ų|us|ams|uose)\b/i);
    }
    // … and these about a storey.
    const storey: TranslationKey[] = ['floorControls.add', 'floorControls.rename', 'floorControls.floors', 'floorControls.count', 'floorControls.current',
      'floorMove.label', 'viewerNav.activeFloor', 'viewerNav.allFloors', 'undoAction.floor', 'undoAction.removeFloor', 'roomPlanDialog.floor', 'layerVisibility.below'];
    for (const key of storey) {
      expect(words[key], key).toMatch(/aukšt/i);
      expect(words[key], key).not.toMatch(/grind/i);
    }
    // The slab between storeys is a third word.
    for (const key of ['floors.thickness', 'undoAction.slab', 'stairProperties.opening'] as const) expect(words[key], key).toMatch(/perdang/i);
    // No key says "ground floor" as English counts it.
    for (const key of keys) expect(words[key], key).not.toMatch(/pirmo aukšto grind|žemės aukšt|0 aukšt/i);
  });
});

describe('Lithuanian counted text', () => {
  // Lithuanian has three forms (1 projektas, 2 projektai, 10 projektų) and the app picks between two keys by
  // `count === 1`. A number in front of a noun would be wrong for 10–20 or for 21, so the noun comes first in
  // the genitive plural, which is right for every number: "Projektų: 12".
  const counted = keys.filter(key => en[key].includes('{count}'));
  // What may follow a number: an abbreviated unit, or "iš" (7 of 12).
  const afterNumber = /\{count\}(?! (?!min\.|val\.|d\.|s$|iš )\p{L})/u;

  it('never puts a counted noun after the number', () => {
    expect(counted.length).toBeGreaterThan(50);
    const wrong = counted.filter(key => !afterNumber.test(words[key]) || !words[key].includes('{count}'));
    expect(wrong.map(key => `${key}: ${words[key]}`)).toEqual([]);
    // The rule catches the tempting wording, in all three forms, and lets the right one through.
    for (const text of ['{count} projektas', '{count} projektai', '{count} projektų', 'Atkurta {count} projektų.', '{count} sienos · {count} durys']) {
      expect(afterNumber.test(text) && !/\{count\} \p{L}/u.test(text), text).toBe(false);
    }
    for (const text of ['Projektų: {count}', 'Atkurta projektų: {count}.', 'prieš {count} min.', 'prieš {count} val.', 'Siena {count} iš {count}', 'Nuotraukos ({count})', 'Pasirinkta: {count}']) {
      expect(afterNumber.test(text), text).toBe(true);
    }
  });

  it('words both keys of a pair for any number', () => {
    const pairs = keys.filter(key => key.endsWith('One') && Object.hasOwn(en, key.replace(/One$/, 'Many')));
    expect(pairs.length).toBeGreaterThanOrEqual(15);
    for (const one of pairs) {
      const many = one.replace(/One$/, 'Many') as TranslationKey;
      // The "Many" key is shown for 0, 2–9, 10–20 and 21: it must hold for all of them, so it is noun first.
      if (en[many].includes('{count}')) expect(words[many], many).toMatch(/\p{L}: \{count\}/u);
      // A "One" key that shows the number reads the same; one without a number may use the singular.
      if (en[one].includes('{count}')) expect(words[one], one).toBe(words[many]);
      else expect(words[one], one).toMatch(/\b1\b/);
    }
    for (const [one, many] of [['roomChoices.item', 'roomChoices.items'], ['objectControls.result', 'objectControls.results'], ['models.foundOne', 'models.found']] as const) {
      expect(words[one], one).toBe(words[many]);
    }
  });

  it('reads right for the numbers the two-form rule gets wrong', () => {
    for (const count of [0, 1, 2, 9, 10, 11, 20, 21, 22, 101]) {
      expect(translate('lt', count === 1 ? 'library.countOne' : 'library.countMany', { count })).toBe(`Projektų: ${count}`);
      expect(translate('lt', count === 1 ? 'canvasStatus.wallsOne' : 'canvasStatus.wallsMany', { count })).toBe(`Sienų: ${count}`);
      expect(translate('lt', count === 1 ? 'canvasStatus.roomsOne' : 'canvasStatus.roomsMany', { count })).toBe(`Patalpų: ${count}`);
    }
    expect(translate('lt', 'pdf.summary', { rooms: 21, walls: 10, doors: 1, windows: 2, furniture: 12 }))
      .toBe('Patalpų: 21  ·  sienų: 10  ·  durų: 1  ·  langų: 2  ·  baldų: 12');
    expect(translate('lt', 'package.summary', { floors: 1, walls: 21, assets: 10 })).toBe('Aukštų: 1 · sienų: 21 · priedų failų: 10');
    // Other numbers that stand for a count are noun first too.
    for (const key of ['pdf.summary', 'package.summary', 'floorControls.count'] as const) expect(words[key], key).not.toMatch(/\{\w+\} \p{Ll}{3,}/u);
  });
});

describe('Lithuanian wording', () => {
  it('uses the terms of the trade', () => {
    const terms: [TranslationKey, string][] = [
      ['layers.walls', 'Sienos'], ['layers.doors', 'Durys'], ['layers.windows', 'Langai'], ['layers.rooms', 'Patalpos'], ['layers.stairs', 'Laiptai'],
      ['layers.furniture', 'Baldai'], ['announce.wall', 'Siena'], ['announce.door', 'Durys'], ['announce.window', 'Langas'], ['announce.room', 'Patalpa'],
      ['toolbarView.elevationView', 'Sienos išklotinė'], ['settings.centerline', 'Ašinė linija'], ['print.schedule', 'Patalpų eksplikacija'],
      ['pdf.schedule', 'Patalpų eksplikacija'], ['settings.dimensions', 'Matmenys'], ['projectToolbar.undo', 'Anuliuoti'], ['commandPalette.undo', 'Anuliuoti'],
      ['shortcuts.undo', 'Anuliuoti'], ['library.cancel', 'Atšaukti'], ['transfer.cancel', 'Atšaukti'], ['roomPlanDialog.cancel', 'Atšaukti'], ['customModel.cancel', 'Atšaukti'],
      ['defaultNames.room', 'Patalpa {number}'],
    ];
    for (const [key, text] of terms) expect(words[key], key).toBe(text);
    expect(words['itemDetails.ceiling']).toContain('lubų');
    expect(words['floors.thickness']).toContain('Perdangos');
    expect(words['roomProperties.sizeJoinedHelp']).toContain('Angos');
    expect(words['exportNotice.allHidden']).toContain('sluoksn');
    // Undo and cancel are different words, and redo is not "restore" (atkurti), which backups use.
    expect(words['projectToolbar.redo']).toBe('Perdaryti');
    for (const key of keys) if (/^Undo\b/.test(en[key])) expect(words[key], key).toMatch(/^(Anuliuoti|Veiksmų istorija)/);
  });

  it('addresses the user formally and quotes „like this“', () => {
    for (const key of keys) {
      const text = words[key];
      // Opening „ and closing “ come in pairs; English ” and guillemets are not used.
      expect(text.split('„').length, key).toBe(text.split('“').length);
      expect(text, key).not.toMatch(/[”«»‚‘]/);
      expect(text.indexOf('“') === -1 || text.indexOf('„') < text.indexOf('“'), key).toBe(true);
      // Straight quotes only where English has inch marks.
      if (text.includes('"')) expect(key).toBe('wallProperties.entryHelp');
      // No informal imperative or "tu": Pasirinkite, not Pasirink.
      expect(text, key).not.toMatch(/(^|[\s„(])(Pasirink|Spustelėk|Įvesk|Bandyk|Patikrink|Atsisiųsk|Išsaugok|Vilk|Uždaryk|Naudok|Eksportuok|Pridėk|Tavo|Tu|Tau)(?=$|[\s,.!?:;“)])/u);
    }
    expect(words['library.renameHelp']).toMatch(/^Pasirinkite /);
    expect(words['library.duplicated']).toBe('Dublikatas pavadintas „{name}“.');
  });

  it('keeps product names and file formats as they are', () => {
    for (const key of keys) {
      for (const name of ['OpenPlan3D', 'OpenKitchen3D', 'OpenLandscape3D', 'OpenCatio3D', 'RoomPlan', 'Gemini', 'OpenAI', 'Claude', 'Blender', 'AutoCAD', 'SketchUp', 'FreeCAD', 'iPhone', 'JSON', 'GLB', 'DXF', 'DWG', 'WebGL']) {
        if (en[key].includes(name)) expect(words[key], `${key} ${name}`).toContain(name);
      }
    }
  });

  it('is a translation: almost nothing reads as English does', () => {
    // Placeholders aside, a string with a word of four letters or more that is the same in both languages.
    const same = keys.filter(key => words[key] === en[key] && /\p{L}{4,}/u.test(en[key].replace(/\{\w+\}/g, '')));
    // A paper size, a unit and two product names.
    expect(same.sort()).toEqual(['print.letter', 'settings.goToGoogleAiStudio', 'settings.goToOpenaiPlatform', 'settings.imperial']);
  });

  it('translates messages that are matched by their English text, and keeps the field path', () => {
    const invalid = 'Invalid project: floors[0].name must be nonempty text.';
    expect(projectValidationMessage(invalid, 'lt')).toBe('Netinkamas projektas: floors[0].name turi būti netuščias tekstas.');
    expect(projectValidationMessage('Invalid project: floors is odd.', 'lt')).toBe('Netinkamas projektas: floors is odd.');
    const unsaved = translate('en', 'projectService.openUnsaved'), failed = translate('en', 'projectService.fileFailed');
    expect(projectServiceMessage(`${unsaved} ${failed}`, 'lt')).toBe('Dabartinio plano išsaugoti nepavyko. Nepavyko perskaityti šio failo.');
    expect(undoMessage('Added wall', 'lt')).toBe('Pridėta siena');
    expect(undoMessage('Added sofa', 'lt')).toBe('Pridėta: Sofa');
    expect(furnitureName('fridge', 'lt')).toBe('Šaldytuvas');
    expect(furnitureName('coffee_table', 'lt')).toBe('Kavos staliukas');
  });

  it('knows a room by its Lithuanian type name and its made-up name', () => {
    expect(roomTypeOfName('Virtuvė')).toBe('kitchen');
    expect(roomTypeOfName('vonios kambarys')).toBe('bathroom');
    expect(roomTypeOfName('Prieškambaris')).toBe('entryway');
    expect(isMadeUpRoomName('Patalpa 3')).toBe(true);
    expect(isMadeUpRoomName('Patalpa prie sodo')).toBe(false);
  });
});

describe('Lithuanian text in a PDF', () => {
  // A valid 1px PNG stands in for the browser's rasterizer; jsPDF still decodes and embeds it.
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
  function fakeCanvas() {
    const drawn: { text: string; lang: string }[] = [];
    const factory = vi.fn(() => {
      const canvas = { width: 300, height: 150, lang: '' } as HTMLCanvasElement;
      const ctx = {
        font: '10px sans-serif', fillStyle: '#000', textBaseline: 'alphabetic',
        measureText(text: string) {
          const em = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)![1]), width = [...text].length * em / 2;
          return { width, fontBoundingBoxAscent: em * .9, fontBoundingBoxDescent: em * .2, actualBoundingBoxAscent: em * .7, actualBoundingBoxDescent: 0, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width };
        },
        fillText(text: string) { drawn.push({ text, lang: canvas.lang }); },
      };
      canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
      canvas.toDataURL = () => PNG;
      return canvas;
    });
    return { factory: factory as unknown as CanvasFactory, created: factory, drawn };
  }
  const images = (pdf: jsPDF) => pdf.output().match(/\/Subtype \/Image/g)?.length ?? 0;

  it('knows which Lithuanian letters the built-in font has', () => {
    // Windows-1252 has š and ž (and Š, Ž); the other seven letters, in either case, are outside it.
    for (const letter of 'šžŠŽ') expect(builtInFontCovers(letter), letter).toBe(true);
    for (const letter of 'ąčęėįųūĄČĘĖĮŲŪ') expect(builtInFontCovers(letter), letter).toBe(false);
    expect(builtInFontCovers('IŠ VISO')).toBe(true);
    expect(builtInFontCovers('Sukurta su OpenPlan3D „Namas“ – 12,5 m²')).toBe(true);
    for (const text of ['Patalpų eksplikacija', 'Virtuvė', 'Svetainė 20 m²', 'Grindų tekstūra', 'Rūsys', 'Ąžuolas', 'Vonios kambarys ė']) expect(builtInFontCovers(text), text).toBe(false);
  });

  it('draws a line with such a letter as an image, in Lithuanian, and writes no wrong glyph', () => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' }), { factory, drawn } = fakeCanvas();
    const addImage = vi.spyOn(pdf, 'addImage');
    expect(pdfText(pdf, 'Patalpų eksplikacija', 14, 20, { canvas: factory, lang: languageTag('lt') })).toBe('image');
    expect(pdfText(pdf, 'Virtuvė', 14, 30, { canvas: factory, lang: languageTag('lt') })).toBe('image');
    expect(drawn).toEqual([{ text: 'Patalpų eksplikacija', lang: 'lt' }, { text: 'Virtuvė', lang: 'lt' }]);
    expect(addImage).toHaveBeenCalledTimes(2);
    expect(images(pdf)).toBeGreaterThanOrEqual(1); // the stand-in PNG is the same for both lines, and jsPDF stores it once
    // No text operator at all: neither the two-byte codes the font showed as garbage, nor a line with the letter dropped.
    expect(pdf.output()).not.toMatch(/\xFE\xFF|<feff/i);
    expect(pdf.output()).not.toContain(' Tj');
  });

  it('decides line by line: a line the font covers stays vector text beside an image line', () => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' }), { factory, drawn } = fakeCanvas();
    expect(pdfText(pdf, translate('lt', 'pdf.total'), 14, 20, { canvas: factory, lang: 'lt' })).toBe('vector');
    expect(pdfText(pdf, translate('lt', 'pdf.columnArea'), 60, 20, { canvas: factory, lang: 'lt' })).toBe('vector');
    expect(pdfText(pdf, translate('lt', 'pdf.columnTexture'), 100, 20, { canvas: factory, lang: 'lt' })).toBe('image');
    expect(drawn.map(item => item.text)).toEqual(['Grindų tekstūra']);
    expect(images(pdf)).toBe(1);
    expect(pdf.output()).toContain('(I\x8A VISO) Tj'); // Š is 0x8A in Windows-1252
    expect(pdf.output()).toContain('(Plotas) Tj');
  });

  it('wraps a long Lithuanian room name with the canvas so each line is drawn whole', () => {
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' }), { factory } = fakeCanvas();
    pdf.setFontSize(9);
    const name = 'Svetainė su virtuve ir valgomuoju antrame aukšte šalia balkono';
    const lines = splitPdfText(pdf, name, 40, { canvas: factory, lang: 'lt' });
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(' ')).toBe(name);
  });

  it('sorts every label of the Lithuanian sheet into one of the two paths by its letters alone', () => {
    const printed = keys.filter(key => key.startsWith('pdf.') || ['print.schedule', 'library.untitled', 'settings.metric', 'settings.imperial'].includes(key));
    const sample = { date: '2026 m. lapkričio 29 d.', units: 'm, cm', rooms: 3, walls: 12, doors: 4, windows: 5, furniture: 9 };
    const vector = printed.filter(key => builtInFontCovers(translate('lt', key, sample)));
    for (const key of printed) expect(builtInFontCovers(translate('lt', key, sample)), key).toBe(!/[ąčęėįųū]/i.test(translate('lt', key, sample)));
    // Both paths are really used by the sheet, so both are what a Lithuanian PDF looks like.
    expect(vector).toEqual(expect.arrayContaining(['pdf.total', 'pdf.columnArea', 'pdf.columnType', 'pdf.createdWith', 'settings.metric']));
    expect(printed.filter(key => !vector.includes(key))).toEqual(expect.arrayContaining(['pdf.schedule', 'pdf.date', 'pdf.summary', 'pdf.columnTexture', 'print.schedule']));
  });
});
