import { translate, type Locale, type TranslationKey } from './index';

/**
 * The name each room type has in every interface language (`roomTypeLabel.*` and
 * `itemDetailValue.*` in the locale files; a test keeps this list equal to them). A room is given
 * such a name in the language of the moment, and the name is then the user's text. Whatever the
 * language is later, the name still tells the type: for the room's tint and floor pattern, the
 * Type menu, and the section label written to interchange files.
 */
export const ROOM_TYPE_NAMES = {
  livingRoom: ['Living Room', 'Sala de estar', 'Wohnzimmer', 'Séjour', 'リビング', '거실', '客厅', 'Svetainė'],
  bedroom: ['Bedroom', 'Quarto', 'Schlafzimmer', 'Chambre', 'Dormitorio', '寝室', '침실', '卧室', 'Miegamasis'],
  kitchen: ['Kitchen', 'Cozinha', 'Küche', 'Cuisine', 'Cocina', 'キッチン', '주방', '厨房', 'Virtuvė'],
  bathroom: ['Bathroom', 'Banheiro', 'Badezimmer', 'Salle de bains', 'Baño', 'バスルーム', '욕실', '卫生间', 'Vonios kambarys'],
  diningRoom: ['Dining Room', 'Sala de jantar', 'Esszimmer', 'Salle à manger', 'Comedor', 'ダイニング', '다이닝룸', '餐厅', 'Valgomasis'],
  laundryRoom: ['Laundry', 'Laundry Room', 'Lavanderia', 'Waschküche', 'Buanderie', 'Lavadero', 'ランドリー', 'ランドリールーム', '세탁실', '洗衣房', 'Skalbykla'],
  office: ['Office', 'Escritório', 'Arbeitszimmer', 'Bureau', 'Despacho', '書斎', '서재', '书房', 'Darbo kambarys'],
  hallway: ['Hallway', 'Corredor', 'Flur', 'Couloir', 'Pasillo', '廊下', '복도', '走廊', 'Koridorius'],
  garage: ['Garage', 'Garagem', 'Garaje', 'ガレージ', '차고', '车库', 'Garažas'],
  closet: ['Closet', 'Abstellraum', 'Placard', 'Armario', 'クローゼット', '수납공간', '衣帽间', 'Drabužinė'],
  pantry: ['Pantry', 'Despensa', 'Speisekammer', 'Cellier', 'パントリー', '팬트리', '储藏室', 'Sandėliukas'],
  entryway: ['Entryway', 'Entrada', 'Diele', 'Entrée', '玄関', '현관', '玄关', 'Prieškambaris'],
} as const satisfies Record<string, readonly string[]>;

/** The native app's room types, as RoomPlan section labels and `details.roomType` spell them. */
export type RoomTypeKey = keyof typeof ROOM_TYPE_NAMES;

/** Where the wording of a type's name lives: the Type menu's label, else the "Room use" value. */
export const ROOM_TYPE_NAME_KEYS: Record<RoomTypeKey, TranslationKey> = {
  livingRoom: 'roomTypeLabel.living', bedroom: 'roomTypeLabel.bedroom', kitchen: 'roomTypeLabel.kitchen', bathroom: 'roomTypeLabel.bathroom',
  diningRoom: 'roomTypeLabel.dining', laundryRoom: 'roomTypeLabel.laundry', office: 'roomTypeLabel.office', hallway: 'roomTypeLabel.hallway',
  garage: 'roomTypeLabel.garage', closet: 'roomTypeLabel.closet', pantry: 'itemDetailValue.pantry', entryway: 'itemDetailValue.entryway',
};

const byName = new Map<string, RoomTypeKey>();
for (const [type, names] of Object.entries(ROOM_TYPE_NAMES)) {
  byName.set(type.toLowerCase(), type as RoomTypeKey);
  for (const name of names) byName.set(name.toLowerCase(), type as RoomTypeKey);
}

export const isRoomTypeKey = (value: unknown): value is RoomTypeKey => typeof value === 'string' && Object.hasOwn(ROOM_TYPE_NAMES, value);

/** The type a room is named after, in any interface language (or by the type's key), else null. */
export function roomTypeOfName(name: string | null | undefined): RoomTypeKey | null {
  return byName.get((name ?? '').trim().toLowerCase()) ?? null;
}

/**
 * The type of a room: the one chosen for it (`details.roomType`, which also travels to the native
 * app), else the type it is named after. One answer for the Type menu, the tint, the floor pattern
 * and interchange files.
 */
export function roomTypeOf(room: { name?: string | null; details?: { roomType?: string | null } | null }): RoomTypeKey | null {
  const chosen = room.details?.roomType;
  return isRoomTypeKey(chosen) ? chosen : roomTypeOfName(room.name);
}

/** The name a room of this type is given in one language. */
export function roomTypeNameIn(language: Locale, type: RoomTypeKey): string {
  return translate(language, ROOM_TYPE_NAME_KEYS[type]);
}
