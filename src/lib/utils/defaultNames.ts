import { get } from 'svelte/store';
import { locale, translate, type TranslationKey } from '$lib/i18n';
import { templateLabels } from '$lib/i18n/templateLabels';
import { roomTypeNameIn, type RoomTypeKey } from '$lib/i18n/roomTypeNames';

/**
 * Names the editor makes up: a new plan, a detected room, a copy. Like a new floor's name
 * (`defaultFloorName` in floors.ts) each is written in the interface language of the moment it is
 * made. Once stored it is the user's text: no language change and no reload renames it.
 */
const text = (key: TranslationKey, variables?: Record<string, string | number>) => translate(get(locale), key, variables);

/** "Untitled Project": a plan started from scratch. */
export const defaultProjectName = (): string => text('library.untitled');

/** "Room 3": a closed ring of walls the user has not named. Not stored until the room is changed. */
export const defaultRoomName = (number: number): string => text('defaultNames.room', { number });

/** The plan a house template starts, named as the template is listed. An unknown template keeps its own name. */
export const templateProjectName = (template: string): string => templateLabels[template] ? text(templateLabels[template].name) : template;

/** "Living Room": the name a room takes from its type, in the Type menu and from a scan's section label. */
export const roomTypeName = (type: RoomTypeKey): string => roomTypeNameIn(get(locale), type);

/** A scan sent from the iPhone that carries no plan name. */
export const captureProjectName = (code: string): string => text('defaultNames.roomCapture', { code });

/** A RoomPlan import with neither a plan name nor a file name. */
export const roomPlanImportName = (): string => text('defaultNames.roomPlanImport');

const COPY_NAMES = {
  copy: 'defaultNames.copy',
  imported: 'defaultNames.importedCopy',
  recovered: 'defaultNames.recoveredCopy',
  restored: 'defaultNames.restoredCopy',
  olderTab: 'defaultNames.recoveredOlderTab',
} as const satisfies Record<string, TranslationKey>;
export type CopyKind = keyof typeof COPY_NAMES;

/** "Plan (Copy)": the original's name, whatever its language, with the reason for the copy after it. */
export const copyName = (name: string, kind: CopyKind): string => text(COPY_NAMES[kind], { name: name || defaultProjectName() });
