import type { SetIconDrawer } from './kit2d';
import { benchIcons } from './scientific/icons-benches';
import { furnishingIcons } from './scientific/icons-furnishings';
import { instrumentIcons } from './scientific/icons-instruments';

/** Plan symbols of the Scientific set by catalog id (furnitureCatalogScientific.ts). An id without one is drawn as a rectangle. */
export const scientificIcons: Record<string, SetIconDrawer> = { ...benchIcons, ...furnishingIcons, ...instrumentIcons };
