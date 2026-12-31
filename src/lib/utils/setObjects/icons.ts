import { commercialIcons } from './commercialIcons';
import { scientificIcons } from './scientificIcons';
import { industrialIcons } from './industrialIcons';
import type { SetIconDrawer } from './kit2d';

/** Plan symbols of every object outside the General set, by catalog id. No three.js here: the 2D editor loads this. */
export const setIconDrawers: Record<string, SetIconDrawer> = { ...commercialIcons, ...scientificIcons, ...industrialIcons };
