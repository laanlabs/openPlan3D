import { describe, expect, it } from 'vitest';
import { ROOM_TYPE_NAMES, roomTypeOf } from '../src/lib/i18n/roomTypeNames';
import { ROOM_TYPES } from '../src/lib/utils/itemDetails';
import { translate, type Locale } from '../src/lib/i18n';
import { languages } from '../src/lib/i18n/languages';
import { DEFAULT_ROOM_NAMES, isMadeUpRoomName, ROOM_TYPE_CHOICES, roomTypeUpdate } from '../src/lib/utils/roomType';

const nameOf = (type: string) => `<${type}>`;

describe('one room type (#174, point 3)', () => {
  it('offers every type the native app knows, once', () => {
    expect(ROOM_TYPE_CHOICES.map(choice => choice.type).sort()).toEqual([...ROOM_TYPES].sort());
    expect(Object.keys(ROOM_TYPE_NAMES).sort()).toEqual([...ROOM_TYPES].sort());
  });

  it('reads the chosen type first, then the type the room is named after', () => {
    expect(roomTypeOf({ name: 'Kitchen & Dining', details: { roomType: 'kitchen' } })).toBe('kitchen');
    expect(roomTypeOf({ name: 'Küche' })).toBe('kitchen');
    expect(roomTypeOf({ name: 'Küche', details: { roomType: 'pantry' } })).toBe('pantry');
    expect(roomTypeOf({ name: 'Küche', details: { roomType: null } })).toBe('kitchen');
    // A value this version does not know is kept in the file but is not a type here.
    expect(roomTypeOf({ name: 'Den', details: { roomType: 'observatory' } })).toBeNull();
    expect(roomTypeOf({ name: 'toString' })).toBeNull();
  });

  it('knows the default room name of every interface language', () => {
    // The raw wording, placeholder included: a number passed as the variable comes back in its place.
    const worded = languages.map(language => translate(language.code as Locale, 'defaultNames.room', { number: '{number}' }));
    expect([...DEFAULT_ROOM_NAMES].sort()).toEqual([...new Set(worded)].sort());
    expect(worded.length).toBe(8);
  });

  it('tells a name the editor made up from one the user wrote', () => {
    for (const name of ['', '  ', 'Room 3', 'room 12', 'Raum 3', 'Ambiente 4', 'Pièce 2', 'Habitación 10', '部屋1', '방 7', '房间2', 'Bedroom', 'Schlafzimmer', '寝室']) expect(isMadeUpRoomName(name), name).toBe(true);
    for (const name of ['Kitchen & Dining', 'Room', 'Room 3b', 'Anna', 'Bedroom 2']) expect(isMadeUpRoomName(name), name).toBe(false);
  });

  it('stores the type and renames only a room without a name of its own', () => {
    expect(roomTypeUpdate({ name: 'Room 3' }, 'office', nameOf)).toEqual({ name: '<office>', details: { roomType: 'office' } });
    expect(roomTypeUpdate({ name: 'Bedroom', details: { note: 'north' } }, 'office', nameOf)).toEqual({ name: '<office>', details: { note: 'north', roomType: 'office' } });
    expect(roomTypeUpdate({ name: 'Kitchen & Dining', details: { roomType: 'kitchen', ceilingHeight: 250 } }, 'diningRoom', nameOf))
      .toEqual({ details: { roomType: 'diningRoom', ceilingHeight: 250 } });
  });

  it('hands back plain data even when the room is reactive state', () => {
    const photos = new Proxy(['a.jpg'], {});
    const update = roomTypeUpdate({ name: 'Den', details: { photos } }, 'office', nameOf);
    expect(update.details.photos).toEqual(['a.jpg']);
    expect(update.details.photos).not.toBe(photos);
    expect(() => structuredClone(update)).not.toThrow();
  });

  it('clears the stored type for Custom and leaves the name alone', () => {
    expect(roomTypeUpdate({ name: 'Room 3', details: { roomType: 'office', note: 'x' } }, null, nameOf)).toEqual({ details: { roomType: null, note: 'x' } });
  });
});
