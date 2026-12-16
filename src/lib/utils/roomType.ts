import { translate, type Locale } from '$lib/i18n';
import { languages } from '$lib/i18n/languages';
import { roomTypeOf, roomTypeOfName, type RoomTypeKey } from '$lib/i18n/roomTypeNames';
import type { ItemDetails, Room } from '$lib/models/types';

/** The Type menu of a room, in menu order. "Custom" (no type) is added by the menu itself. */
export const ROOM_TYPE_CHOICES: readonly { type: RoomTypeKey; icon: string }[] = [
  { type: 'livingRoom', icon: '🛋️' }, { type: 'bedroom', icon: '🛏️' }, { type: 'kitchen', icon: '🍳' },
  { type: 'bathroom', icon: '🚿' }, { type: 'diningRoom', icon: '🍽️' }, { type: 'office', icon: '💻' },
  { type: 'hallway', icon: '🚶' }, { type: 'entryway', icon: '🚪' }, { type: 'closet', icon: '👔' },
  { type: 'pantry', icon: '🥫' }, { type: 'laundryRoom', icon: '🧺' }, { type: 'garage', icon: '🚗' },
];

const madeUp = languages.map(language => {
  const [before, after] = translate(language.code as Locale, 'defaultNames.room', { number: '\u0000' }).split('\u0000');
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escape(before ?? '')}\\d+${escape(after ?? '')}$`, 'i');
});

/** A name the user did not write: empty, "Room 3" in any interface language, or the name of a type. */
export function isMadeUpRoomName(name: string | null | undefined): boolean {
  const text = (name ?? '').trim();
  return !text || roomTypeOfName(text) !== null || madeUp.some(pattern => pattern.test(text));
}

/**
 * What choosing a type in the Type menu changes, as one update (one undo step). The type is stored
 * in the room's details. The room also takes the type's name, unless the user has given it a name
 * of their own: "Kitchen & Dining" stays, "Room 3" and "Bedroom" are replaced.
 * `null` is "Custom": the stored type is cleared and the name is left alone.
 */
export function roomTypeUpdate(room: Pick<Room, 'name' | 'details'>, type: RoomTypeKey | null, nameOf: (type: RoomTypeKey) => string): { name?: string; details: ItemDetails } {
  // A plain copy: the room may be reactive editor state, whose nested lists (photos) cannot be cloned on save or export.
  const details: ItemDetails = { ...JSON.parse(JSON.stringify(room.details ?? {})), roomType: type };
  return type && isMadeUpRoomName(room.name) ? { name: nameOf(type), details } : { details };
}

export { roomTypeOf };
