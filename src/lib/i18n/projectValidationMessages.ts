import { sentenceGap, translate, type Locale, type TranslationKey } from './index';

const reasons: Exclude<Extract<TranslationKey, `projectValidation.${string}`>, 'projectValidation.prefix' | 'projectValidation.sentence'>[] = [
  'projectValidation.object',
  'projectValidation.nonempty',
  'projectValidation.text',
  'projectValidation.number',
  'projectValidation.positive',
  'projectValidation.array',
  'projectValidation.boolean',
  'projectValidation.choice',
  'projectValidation.read',
  'projectValidation.floor',
  'projectValidation.duplicateFloor',
  'projectValidation.duplicateBuilding',
  'projectValidation.tooMany',
  'projectValidation.integer',
  'projectValidation.duplicateElement',
  'projectValidation.wall',
  'projectValidation.positiveInteger',
  'projectValidation.duplicateSymbol',
  'projectValidation.date',
  'projectValidation.validDate',
  'projectValidation.unsupported',
  'projectValidation.model',
  'projectValidation.duplicateView',
  'projectValidation.viewTarget',
];
const suffixes = reasons.map(key => ({ key, text: ` ${translate('en', key)}.` }));

/** Keep the exact field path, including user-defined attachment names. */
export function projectValidationMessage(message: string, language: Locale): string {
  const prefix = `${translate('en', 'projectValidation.prefix')} `;
  if (!message.startsWith(prefix)) return message;
  const detail = message.slice(prefix.length);
  const reason = suffixes.find(value => detail.endsWith(value.text));
  // The sentence key carries each language's spacing and full stop; an unknown reason stays as written.
  return reason
    ? translate(language, 'projectValidation.sentence', { path: detail.slice(0, -reason.text.length), reason: translate(language, reason.key) })
    : `${translate(language, 'projectValidation.prefix')}${sentenceGap(language)}${detail}`;
}
