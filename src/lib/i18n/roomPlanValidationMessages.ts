import { translate, type Locale, type TranslationKey } from './index';

// Reasons src/lib/utils/roomplanValidation.ts gives after a field path. Six are worded like project validation.
const reasons: Record<string, TranslationKey> = {
  'must be an object': 'projectValidation.object',
  'must be an array': 'projectValidation.array',
  'must be text': 'projectValidation.text',
  'must be an integer': 'projectValidation.integer',
  'must be a boolean': 'projectValidation.boolean',
  'must refer to a wall on the same floor': 'projectValidation.wall',
  'needs boolean straighten and orthogonal choices': 'roomPlanValidation.options',
  'needs an integer index and a name': 'roomPlanValidation.story',
  'needs an identifier': 'roomPlanValidation.identifier',
  'needs a finite centre and room label': 'roomPlanValidation.section',
  'must list a finite width and height, and optionally depth, in metres': 'roomPlanValidation.dimensions',
  'must have a positive width': 'roomPlanValidation.width',
  'must have a positive height': 'roomPlanValidation.height',
  'must have a positive depth': 'roomPlanValidation.depth',
  'must have a nonnegative length': 'roomPlanValidation.length',
  'must have a nonnegative depth': 'roomPlanValidation.depthZero',
  'must be a nonnegative number in metres': 'roomPlanValidation.metres',
  'must be a finite 4×4 transform with a horizontal direction': 'roomPlanValidation.transform',
  'is not supported for this opening': 'roomPlanValidation.opening',
  'is not supported by this version of the editor': 'roomPlanValidation.version',
  'has a duplicate identifier': 'roomPlanValidation.duplicate',
  'has a duplicate floor index': 'roomPlanValidation.duplicateFloor',
};
const prefix = 'Invalid RoomPlan file: ';
const suffixes = Object.entries(reasons).map(([text, key]) => ({ key, text: ` ${text}.` }))
  .sort((a, b) => b.text.length - a.text.length);

/** "Invalid RoomPlan file: <path> <reason>." with the path kept exactly; anything else is returned unchanged. */
export function roomPlanValidationMessage(message: string, language: Locale): string {
  if (!message.startsWith(prefix)) return message;
  const detail = message.slice(prefix.length);
  const reason = suffixes.find(value => detail.endsWith(value.text));
  return reason
    ? translate(language, 'roomPlanValidation.sentence', { path: detail.slice(0, -reason.text.length), reason: translate(language, reason.key) })
    : message;
}
