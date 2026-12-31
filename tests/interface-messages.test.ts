import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { locale, locales, translate } from '$lib/i18n';
import { wallEditingMessage } from '$lib/i18n/wallEditingMessages';
import { assistantShareMessage } from '$lib/i18n/assistantShareMessages';
import { aiRenderMessage, aiRenderMessages } from '$lib/i18n/aiRenderMessages';
import { itemDetailMessages } from '$lib/i18n/itemDetailMessages';
import { roomPlanValidationMessage } from '$lib/i18n/roomPlanValidationMessages';
import { projectServiceMessage } from '$lib/i18n/projectServiceMessages';
import { furnitureCaption } from '$lib/i18n/furnitureNames';
import { isDefaultNoteText } from '$lib/i18n/defaultTexts';
import { validateRoomPlan } from '$lib/utils/roomplanValidation';
import type { FurnitureItem } from '$lib/models/types';

afterEach(() => { void locale.set('en'); });
const source = (file: string) => readFileSync(file, 'utf8');
/** Every single-quoted sentence a file can throw or return, as written in its code. */
const sentences = (file: string) => [...source(file).matchAll(/'((?:[A-Z][^'\n]{14,})[.!])'/g)].map(match => match[1]);

describe('messages looked up by their English text', () => {
  // The lookup is by wording: if the code's wording changes, the message would quietly go back to English.
  it('covers what the wall length field can answer', () => {
    const thrown = sentences('src/lib/utils/wallEditing.ts');
    for (const text of ['Wall length must be at least 1 cm.', 'This wall is too short to resize. Move its endpoint first.',
      'This length would create invalid wall coordinates.', 'This length would collapse a joined wall. Choose another length or fixed endpoint.']) {
      expect(thrown).toContain(text);
      expect(wallEditingMessage(text, 'en')).toBe(text === 'Wall length must be at least 1 cm.' ? translate('en', 'wallProperties.minimum') : text);
      for (const language of locales.filter(code => code !== 'en')) expect(wallEditingMessage(text, language), language).not.toBe(text);
    }
    expect(wallEditingMessage('This wall is too short to resize. Move its endpoint first.', 'de')).toBe('Diese Wand ist zu kurz, um ihre Länge zu ändern. Verschieben Sie zuerst ihren Endpunkt.');
    expect(wallEditingMessage('Something new.', 'de')).toBe('Something new.');
  });

  it('covers every sharing error the app itself writes', () => {
    for (const text of sentences('src/lib/services/assistantShare.ts')) {
      expect(assistantShareMessage(text, 'en'), text).toBe(text);
      expect(assistantShareMessage(text, 'ja'), text).not.toBe(text);
    }
    expect(sentences('src/lib/services/assistantShare.ts').length).toBeGreaterThanOrEqual(6);
    expect(assistantShareMessage('Sharing failed (HTTP 500).', 'fr')).toBe('Échec du partage (HTTP 500).');
    expect(assistantShareMessage('Sharing failed (HTTP 500).', 'en')).toBe('Sharing failed (HTTP 500).');
    // The sharing server's own words are not ours to translate.
    expect(assistantShareMessage('Share not found.', 'fr')).toBe('Share not found.');
  });

  it('covers every photo and attachment error', () => {
    const thrown = sentences('src/lib/services/itemPhotos.ts');
    expect(thrown.length).toBeGreaterThanOrEqual(16);
    for (const text of thrown) {
      expect(Object.hasOwn(itemDetailMessages, text), text).toBe(true);
      expect(translate('en', itemDetailMessages[text])).toBe(text === 'This attachment is still used by an item or tracing image. Remove those references first.'
        ? 'This file is still used by an item or tracing image. Remove those references first.' : text);
      expect(translate('ko', itemDetailMessages[text]), text).not.toBe(text);
    }
  });

  it('covers every provider error, with its status and hint', () => {
    const thrown = sentences('src/lib/utils/openaiClient.ts');
    const hints = thrown.filter(text => /^(Check the (provider|base)|The provider rate)/.test(text) && !/timed out/.test(text));
    expect(hints).toHaveLength(4);
    for (const text of thrown.filter(text => !hints.includes(text))) {
      expect(Object.hasOwn(aiRenderMessages, text), text).toBe(true);
      expect(aiRenderMessage(text, 'en')).toBe(text);
      expect(aiRenderMessage(text, 'zh'), text).not.toBe(text);
    }
    for (const hint of hints) {
      const message = `Provider request failed (HTTP 429). ${hint}`;
      expect(aiRenderMessage(message, 'en')).toBe(message);
      expect(aiRenderMessage(message, 'de')).toBe(`Anfrage an den Anbieter fehlgeschlagen (HTTP 429). ${aiRenderMessage(message, 'de').split('). ')[1]}`);
      expect(aiRenderMessage(message, 'de')).not.toContain(hint);
    }
    expect(aiRenderMessage('API error: 503 — upstream said {no}', 'es')).toBe('Error de la API: 503 — upstream said {no}');
    expect(aiRenderMessage('The model is overloaded.', 'es')).toBe('The model is overloaded.');
  });

  it('covers the Gemini refusals with a short sentence in every language', () => {
    const thrown = sentences('src/lib/utils/viewer3d/aiRender.ts');
    for (const text of thrown) {
      expect(Object.hasOwn(aiRenderMessages, text), text).toBe(true);
      expect(aiRenderMessage(text, 'en')).toBe(text);
      expect(aiRenderMessage(text, 'es'), text).not.toBe(text);
    }
    const generic = 'Gemini request failed (HTTP 400). Check the API key and model in Settings → AI.';
    expect(aiRenderMessage(generic, 'en')).toBe(generic);
    expect(aiRenderMessage(generic, 'es')).toBe('Gemini rechazó la solicitud (HTTP 400). Revisa la clave y el modelo en Configuración → IA.');
  });

  it('translates a RoomPlan validation sentence and keeps the field path', () => {
    const reasons = [...source('src/lib/utils/roomplanValidation.ts').matchAll(/'((?:must|needs|has|is) [^'\n]+)'/g)].map(match => match[1]);
    expect(new Set(reasons).size).toBe(22);
    for (const reason of new Set(reasons)) {
      const message = `Invalid RoomPlan file: walls[2].dimensions ${reason}.`;
      expect(roomPlanValidationMessage(message, 'en')).toBe(message);
      for (const language of ['pt', 'de', 'fr', 'es', 'ja', 'ko', 'zh'] as const) {
        const shown = roomPlanValidationMessage(message, language);
        expect(shown, `${language} ${reason}`).toContain('walls[2].dimensions');
        expect(shown, `${language} ${reason}`).not.toContain(reason);
      }
    }
    let thrown = '';
    try { validateRoomPlan({ walls: 'no' }); } catch (error) { thrown = (error as Error).message; }
    expect(thrown).toMatch(/^Invalid RoomPlan file: .+\. No project was imported\.$/);
    expect(projectServiceMessage(thrown, 'en')).toBe(thrown);
    const japanese = projectServiceMessage(thrown, 'ja');
    expect(japanese.startsWith('無効なRoomPlanファイル：')).toBe(true);
    expect(japanese.endsWith(`。${translate('ja', 'welcome.noImport')}`)).toBe(true);
    expect(roomPlanValidationMessage('Invalid RoomPlan file: x is odd.', 'de')).toBe('Invalid RoomPlan file: x is odd.');
  });
});

describe('names the app writes onto the plan', () => {
  const item = (catalogId: string) => ({ id: 'i', catalogId, position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } }) as FurnitureItem;
  it('captions furniture in the given language, in every export', () => {
    expect(furnitureCaption(item('fridge'), null, 'en')).toBe('Fridge');
    expect(furnitureCaption(item('fridge'), null, 'de')).toBe('Kühlschrank');
    expect(furnitureCaption(item('gone'), null, 'en')).toBe('Unknown furniture');
    expect(furnitureCaption(item('gone'), null, 'ja')).toBe('不明な家具');
    const project = { customModels: [{ id: 'm', name: 'Walnut {desk}' }] } as never;
    expect(furnitureCaption({ ...item('fridge'), customModelId: 'm' }, project, 'ja')).toBe('Walnut {desk}');
    // PNG, PDF, print, SVG and DXF all go through this one function.
    for (const file of ['src/lib/utils/export.ts', 'src/lib/utils/scaledPrint.ts', 'src/lib/utils/cadExport.ts']) {
      expect(source(file)).toContain('furnitureCaption(');
      expect(source(file)).not.toContain("'Unknown furniture'");
    }
  });

  it('recognises a new note\'s placeholder text in the languages of this session, and the English of older plans', async () => {
    expect(isDefaultNoteText('Text')).toBe(true);
    await locale.set('fr');
    expect(translate('fr', 'annotationProperties.defaultText')).toBe('Texte');
    expect(isDefaultNoteText('Texte')).toBe(true);
    expect(isDefaultNoteText('テキスト')).toBe(true);
    expect(isDefaultNoteText('Pantry')).toBe(false);
    expect(isDefaultNoteText('')).toBe(false);
  });
});
