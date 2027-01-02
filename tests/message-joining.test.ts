import { expect, it } from 'vitest';
import { locales, sentenceGap, translate } from '$lib/i18n';
import { projectValidationMessage } from '$lib/i18n/projectValidationMessages';
import { projectServiceMessage } from '$lib/i18n/projectServiceMessages';
import { readProject } from '$lib/utils/projectValidation';

const invalid = 'Invalid project: floors[0].name must be nonempty text.';

it('writes a validation message with each language\'s own spacing and full stop', () => {
  expect(projectValidationMessage(invalid, 'en')).toBe(invalid);
  expect(projectValidationMessage(invalid, 'pt')).toBe('Projeto inválido: floors[0].name deve ser um texto não vazio.');
  expect(projectValidationMessage(invalid, 'de')).toBe('Ungültiges Projekt: floors[0].name muss ein nicht leerer Text sein.');
  expect(projectValidationMessage(invalid, 'lt')).toBe('Netinkamas projektas: floors[0].name turi būti netuščias tekstas.');
  expect(projectValidationMessage(invalid, 'fr')).toBe('Projet non valide : floors[0].name doit être un texte non vide.');
  expect(projectValidationMessage(invalid, 'ja')).toBe('無効なプロジェクト：floors[0].name は空でないテキストである必要があります。');
  expect(projectValidationMessage(invalid, 'zh')).toBe('项目无效：floors[0].name 必须是非空文本。');
  expect(projectValidationMessage(invalid, 'ko')).toBe('잘못된 프로젝트: floors[0].name 값은 비어 있지 않은 텍스트여야 합니다.');
  // A path is user data: braces in it are not placeholders.
  expect(projectValidationMessage('Invalid project: attachments.{reason} must be text.', 'es')).toBe('Proyecto no válido: attachments.{reason} debe ser texto.');
});

it('translates every reason the validator can give', () => {
  expect(projectValidationMessage('Invalid project: interchange.version is not supported.', 'de')).toBe('Ungültiges Projekt: interchange.version wird nicht unterstützt.');
  expect(projectValidationMessage('Invalid project: floors[0].furniture[0].customModelId must refer to a model in this project.', 'ja'))
    .toBe('無効なプロジェクト：floors[0].furniture[0].customModelId はこのプロジェクト内のモデルを参照する必要があります。');
  const cases: unknown[] = [
    null, { floors: [] }, { id: 1 },
    { id: 'p', name: 'P', floors: [{ id: 'f', name: 'F', level: 0, walls: [], rooms: [], doors: [], windows: [], furniture: [{ id: 'i', catalogId: 'sofa', position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 }, customModelId: 'gone' }] }], activeFloorId: 'f' },
  ];
  for (const value of cases) {
    let message = '';
    try { readProject(value); } catch (error) { message = (error as Error).message; }
    if (!message.startsWith('Invalid project: ')) continue;
    // A reason without a translation would leave the English sentence behind the German prefix.
    expect(projectValidationMessage(message, 'de'), message).not.toContain(message.slice('Invalid project: '.length).split(' ').slice(1).join(' '));
  }
});

it('keeps a reason it does not know as written', () => {
  expect(projectValidationMessage('Invalid project: floors is odd.', 'de')).toBe('Ungültiges Projekt: floors is odd.');
  expect(projectValidationMessage('Invalid project: floors is odd.', 'ja')).toBe('無効なプロジェクト：floors is odd.');
  expect(projectValidationMessage('Something else.', 'ja')).toBe('Something else.');
});

it('joins sentences with a space, except in Japanese and Chinese', () => {
  expect(locales.filter(language => sentenceGap(language) === '')).toEqual(['ja', 'zh']);
  const unsaved = translate('en', 'projectService.openUnsaved'), failed = translate('en', 'projectService.fileFailed');
  const message = `${unsaved} ${failed} ${translate('en', 'welcome.noImport')}`;
  expect(projectServiceMessage(message, 'en')).toBe(message);
  expect(projectServiceMessage(message, 'de')).toBe(['projectService.openUnsaved', 'projectService.fileFailed', 'welcome.noImport'].map(key => translate('de', key as never)).join(' '));
  const japanese = projectServiceMessage(message, 'ja');
  expect(japanese).toBe(['projectService.openUnsaved', 'projectService.fileFailed', 'welcome.noImport'].map(key => translate('ja', key as never)).join(''));
  expect(japanese).not.toContain(' ');
  expect(projectServiceMessage(`Invalid project package: ${translate('en', 'projectService.packageSize')}`, 'zh'))
    .toBe(translate('zh', 'projectService.packageInvalid') + translate('zh', 'projectService.packageSize'));
});

it('recognises the closing sentence a dialog added in any interface language', () => {
  const failed = translate('en', 'projectService.fileFailed');
  for (const shown of locales) for (const key of ['welcome.noImport', 'restore.retry', 'package.retry'] as const) {
    // The dialog appends its own language's sentence; the user may switch language before reading it.
    const message = `${failed} ${translate(shown, key)}`;
    for (const reader of ['en', 'fr', 'ko', 'lt'] as const) {
      expect(projectServiceMessage(message, reader), `${shown} -> ${reader}`).toBe(`${translate(reader, 'projectService.fileFailed')} ${translate(reader, key)}`);
    }
  }
});

it('translates service messages that used to stay in English, matched by the exact text the code throws', async () => {
  const { readFileSync } = await import('node:fs');
  const sources: [string, string, string][] = [
    ['src/lib/services/projectOpening.ts', 'This project is no longer in your library.', 'Dieses Projekt befindet sich nicht mehr in Ihrer Bibliothek.'],
    ['src/lib/services/localDatabase.ts', 'The storage transaction was interrupted. Try saving again.', 'Der Speichervorgang wurde unterbrochen. Versuchen Sie, erneut zu speichern.'],
    ['src/lib/stores/saveStatus.ts', 'A copy was saved, but you made more edits while it was saving. Save another copy to keep the latest version.', translate('de', 'projectService.copyOutdated')],
    ['src/lib/utils/roomplanImport.ts', 'This dataset contains an edited iPhone plan. On iPhone, choose Export Editable Plan (JSON) to import its edits; the room.json in this ZIP is the original scan.', translate('de', 'projectService.zipEditedPlan')],
    ['src/lib/utils/roomplanImport.ts', 'The ZIP must contain exactly one room.json capture.', 'Das ZIP muss genau eine room.json-Aufnahme enthalten.'],
    ['src/lib/components/toolbar/TopBar.svelte', 'Could not export this project package.', 'Dieses Projektpaket konnte nicht exportiert werden.'],
  ];
  for (const [file, english, german] of sources) {
    // The lookup is by text: if the code's wording changes, this fails instead of the message going back to English.
    expect(readFileSync(file, 'utf8'), file).toContain(`'${english}'`);
    expect(projectServiceMessage(english, 'de')).toBe(german);
    expect(german).not.toBe(english);
    expect(projectServiceMessage(english, 'en')).toBe(english);
    expect(projectServiceMessage(english, 'ja')).not.toMatch(/[A-Za-z]{6,} [a-z]{3,} [a-z]{3,}/);
  }
});
