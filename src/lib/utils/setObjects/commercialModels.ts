import type { SetModelBuilder } from './kit3d';
import { foodModels } from './commercial/models-food';
import { handlingModels } from './commercial/models-handling';
import { officeModels } from './commercial/models-office';
import { retailModels } from './commercial/models-retail';
import { workshopModels } from './commercial/models-workshop';

/** 3D shapes of the Commercial set by catalog id (furnitureCatalogCommercial.ts). An id without one is drawn as a box. */
export const commercialModels: Record<string, SetModelBuilder> = {
  ...retailModels, ...handlingModels, ...foodModels, ...workshopModels, ...officeModels,
};
