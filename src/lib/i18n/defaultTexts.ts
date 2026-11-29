import { loadedLocales, translate } from './index';

/**
 * A new text note starts with a placeholder word in the interface language. It is still that
 * placeholder if it reads as the default of any language used in this session (the user may have
 * switched language since) or as the English one that older plans carry.
 */
export function isDefaultNoteText(text: string): boolean {
  return text === 'Text' || loadedLocales().some(language => translate(language, 'annotationProperties.defaultText') === text);
}
