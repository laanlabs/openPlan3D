import { writable } from 'svelte/store';

/**
 * Whether the 3D view of all floors draws the roofs a project file gives (utils/plotSite.ts): the
 * "Roofs" switch there. A choice of view for this visit, like the 3D view's other switches: it is
 * not saved and not part of the project.
 */
export const roofsShown = writable(true);
