import * as THREE from 'three';
import type { FurnitureDef } from '../furnitureCatalog';
import { commercialModels } from './commercialModels';
import { scientificModels } from './scientificModels';
import { industrialModels } from './industrialModels';
import type { SetModelBuilder } from './kit3d';

const builders: Record<string, SetModelBuilder> = { ...commercialModels, ...scientificModels, ...industrialModels };

export const hasSetModel = (catalogId: string) => Object.hasOwn(builders, catalogId);

/** The app-drawn 3D shape of an object from the Commercial or Scientific set, standing on the floor. */
export function createSetModel(catalogId: string, def: FurnitureDef): THREE.Group {
  const group = new THREE.Group();
  builders[catalogId](group, def.width, def.depth, def.height, def.color);
  group.traverse(child => {
    if (child instanceof THREE.Mesh) { child.castShadow = true; child.receiveShadow = true; }
  });
  return group;
}
