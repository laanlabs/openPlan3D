import { translate, type Locale, type TranslationKey } from './index';
import { ROOM_RESIZE_ERRORS } from '$lib/utils/roomRectangle';

// What resizeWallLength and resizeRoomWalls can answer from the wall Length and room Width/Depth fields. Display only: the editing code keeps its English.
const messages: Record<string, TranslationKey> = {
  'Wall length must be at least 1 cm.': 'wallProperties.minimum',
  'This wall is too short to resize. Move its endpoint first.': 'wallProperties.tooShort',
  'This length would create invalid wall coordinates.': 'wallProperties.invalidCoordinates',
  'This length would collapse a joined wall. Choose another length or fixed endpoint.': 'wallProperties.collapse',
  [ROOM_RESIZE_ERRORS.minimum]: 'roomProperties.sizeMinimum',
  [ROOM_RESIZE_ERRORS.notRectangle]: 'roomProperties.sizeBroken',
  [ROOM_RESIZE_ERRORS.noWall]: 'roomProperties.sizeNoWall',
  [ROOM_RESIZE_ERRORS.locked]: 'roomProperties.sizeLocked',
  [ROOM_RESIZE_ERRORS.collapse]: 'roomProperties.sizeCollapse',
  [ROOM_RESIZE_ERRORS.broken]: 'roomProperties.sizeBroken',
  [ROOM_RESIZE_ERRORS.invalid]: 'wallProperties.invalidCoordinates',
  'This wall is locked. Unlock it to change its length.': 'wallLock.lengthLocked',
  'A locked wall is joined to the corner that would move. Choose the other fixed endpoint or unlock that wall.': 'wallLock.lengthJoined',
};

/** An unknown message is shown as written. */
export function wallEditingMessage(message: string, language: Locale): string {
  return Object.hasOwn(messages, message) ? translate(language, messages[message]) : message;
}
