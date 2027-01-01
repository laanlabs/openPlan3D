import { translate, type Locale, type TranslationKey } from './index';
import type { Door, Window, Column } from '$lib/models/types';
import { getCatalogItem } from '$lib/utils/furnitureCatalog';
import { furnitureName } from './furnitureNames';

const keys: Extract<TranslationKey, `undoAction.${string}`>[] = [
  'undoAction.edit',
  'undoAction.group',
  'undoAction.current',
  'undoAction.customEntourage',
  'undoAction.entourage',
  'undoAction.floor',
  'undoAction.stair',
  'undoAction.wall',
  'undoAction.elevation',
  'undoAction.slab',
  'undoAction.wallHeights',
  'undoAction.deleteElement',
  'undoAction.deleteFurniture',
  'undoAction.deleteRoom',
  'undoAction.deleteWall',
  'undoAction.duplicate',
  'undoAction.importFloor',
  'undoAction.addScan',
  'undoAction.joinDoors',
  'undoAction.moveFurniture',
  'undoAction.furnitureHeight',
  'undoAction.paste',
  'undoAction.pasteProperties',
  'undoAction.removeFloor',
  'undoAction.resizeWall',
  'undoAction.resizeRoom',
  'undoAction.reverseWall',
  'undoAction.rotateFurniture',
  'undoAction.rotateSelection',
  'undoAction.split',
  'undoAction.placeFurniture',
  'undoAction.moveRoomLabel',
  'undoAction.resizeFurniture',
  'undoAction.moveGeometry',
  'undoAction.elevationDoor',
  'undoAction.elevationWindow',
  'undoAction.distribute',
  'undoAction.align',
  'undoAction.roomTemplate',
  'undoAction.industrialHall',
  'undoAction.front',
  'undoAction.back',
  'undoAction.itemDetails',
  'undoAction.itemPhoto',
  'undoAction.reusePhoto',
  'undoAction.deleteAttachment',
  'undoAction.importCustomModel',
  'undoAction.placeCustomModel',
  'undoAction.removeCustomModel',
  'undoAction.lock',
  'undoAction.unlock',
  'undoAction.renameProject',
  'undoAction.renameFloor',
  'undoAction.moveToFloor',
  'undoAction.describeProject',
  'undoAction.northAngle',
  'undoAction.northArrow',
  'undoAction.northMove',
  'undoAction.northRemove',
  'undoAction.viewSave', 'undoAction.viewRename', 'undoAction.viewUpdate', 'undoAction.viewDelete',
];
const messages = new Map(keys.map(key => [translate('en', key), key]));

const doorTypes = {
  single: 'openingCatalog.single', double: 'openingCatalog.double',
  sliding: 'openingCatalog.sliding', french: 'openingCatalog.french',
  pocket: 'openingCatalog.pocket', bifold: 'openingCatalog.bifold',
  opening: 'openingCatalog.doorway', garage: 'openingCatalog.garage',
} satisfies Record<Door['type'], TranslationKey>;
const windowTypes = {
  standard: 'openingCatalog.standard', fixed: 'openingCatalog.fixed',
  casement: 'openingCatalog.casement', sliding: 'openingCatalog.sliding',
  bay: 'openingCatalog.bay',
} satisfies Record<Window['type'], TranslationKey>;
const columnTypes = {
  round: 'columnProperties.round', square: 'columnProperties.square',
} satisfies Record<Column['shape'], TranslationKey>;
const typedMessages = new Map<string, { action: TranslationKey; type: TranslationKey }>();
for (const [kind, types, action] of [
  ['door', doorTypes, 'undoAction.addDoor'],
  ['window', windowTypes, 'undoAction.addWindow'],
  ['column', columnTypes, 'undoAction.addColumn'],
] as const) {
  for (const [type, key] of Object.entries(types)) {
    typedMessages.set(`Added ${type} ${kind}`, { action, type: key });
  }
}

/** Display-only translation: keep unknown descriptions and stored history intact. */
export function undoMessage(description: string, language: Locale): string {
  const key = messages.get(description);
  if (key) return translate(language, key);
  const typed = typedMessages.get(description);
  if (typed && language !== 'en') {
    return translate(language, typed.action, { type: translate(language, typed.type) });
  }
  const catalogId = description.startsWith('Added ') ? description.slice(6) : '';
  if (language !== 'en' && getCatalogItem(catalogId)) {
    return translate(language, 'undoAction.addCatalogItem', { name: furnitureName(catalogId, language) });
  }
  return description;
}
