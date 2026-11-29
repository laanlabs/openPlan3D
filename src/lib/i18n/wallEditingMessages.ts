import { translate, type Locale, type TranslationKey } from './index';

// What resizeWallLength can answer from the wall Length field. Display only: the editing code keeps its English.
const messages: Record<string, TranslationKey> = {
  'Wall length must be at least 1 cm.': 'wallProperties.minimum',
  'This wall is too short to resize. Move its endpoint first.': 'wallProperties.tooShort',
  'This length would create invalid wall coordinates.': 'wallProperties.invalidCoordinates',
  'This length would collapse a joined wall. Choose another length or fixed endpoint.': 'wallProperties.collapse',
};

/** An unknown message is shown as written. */
export function wallEditingMessage(message: string, language: Locale): string {
  return Object.hasOwn(messages, message) ? translate(language, messages[message]) : message;
}
