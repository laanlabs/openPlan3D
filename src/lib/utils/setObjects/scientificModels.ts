import type { SetModelBuilder } from './kit3d';
import { astronomyModels } from './scientific/models-astronomy';
import { benchModels } from './scientific/models-benches';
import { furnishingModels } from './scientific/models-furnishings';
import { instrumentModels } from './scientific/models-instruments';
import { opticsModels } from './scientific/models-optics';

/** 3D shapes of the Scientific set by catalog id (furnitureCatalogScientific.ts). An id without one is drawn as a box. */
export const scientificModels: Record<string, SetModelBuilder> = {
  ...benchModels, ...furnishingModels, ...opticsModels, ...instrumentModels, ...astronomyModels,
};
