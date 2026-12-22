import type { SetIconDrawer } from './kit2d';
import { equipmentIcons } from './commercial/icons-equipment';
import { handlingIcons } from './commercial/icons-handling';
import { retailIcons } from './commercial/icons-retail';

/** Plan symbols of the Commercial set by catalog id (furnitureCatalogCommercial.ts). An id without one is drawn as a rectangle. */
export const commercialIcons: Record<string, SetIconDrawer> = { ...retailIcons, ...handlingIcons, ...equipmentIcons };
