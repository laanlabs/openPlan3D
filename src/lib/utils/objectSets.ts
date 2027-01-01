import type { TranslationKey } from '$lib/i18n';

/**
 * The Objects panel and the 3D picker show one set of objects at a time. General is the home
 * catalog and opens first; the other sets hold equipment for shops, kitchens, warehouses,
 * workshops and laboratories. A set is presentation only: it is never saved in a project, and an
 * object placed from any set is an ordinary furniture item with its catalog id.
 */
export type ObjectSetId = 'general' | 'commercial' | 'scientific' | 'industrial';

export const objectSetIds: readonly ObjectSetId[] = ['general', 'commercial', 'scientific', 'industrial'];

export const objectSetLabels: Record<ObjectSetId, TranslationKey> = {
  general: 'objectSets.general',
  commercial: 'objectSets.commercial',
  scientific: 'objectSets.scientific',
  industrial: 'objectSets.industrial',
};
